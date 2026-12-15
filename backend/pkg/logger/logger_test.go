package logger

import (
	"bytes"
	"encoding/json"
	"log/slog"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"strings"
	"sync"
	"testing"

	"github.com/go-chi/chi/v5"
	chiMiddleware "github.com/go-chi/chi/v5/middleware"
	"github.com/google/uuid"
	"github.com/kritagyasingh/finance-tracker-backend/pkg/response"
)

func TestSanitizeCorrelationID(t *testing.T) {
	cases := []struct {
		name string
		raw  string
		ok   bool
	}{
		{"valid uuid", "0193a2b1-7c10-7000-8000-123456789abc", true},
		{"valid mobile client id", "mob_m4xyz_ab12cd34", true},
		{"empty", "", false},
		{"too short", "abc", false},
		{"too long", strings.Repeat("a", 65), false},
		{"crlf log injection", "valid1234\r\nlevel=INFO msg=forged", false},
		{"xss attempt", "<script>alert(1)</script>", false},
		{"spaces inside", "bad id 12345", false},
	}

	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			got, ok := SanitizeCorrelationID(tc.raw)
			if ok != tc.ok {
				t.Fatalf("expected ok=%v, got %v (val=%q)", tc.ok, ok, got)
			}
		})
	}
}

func TestCorrelationMiddleware_EnvelopeLoggingAndPanicRecovery(t *testing.T) {
	logPath := filepath.Join(t.TempDir(), "logs", "api.log")
	appLog, closer := Init(Options{
		Environment: "production",
		LogFilePath: logPath,
		Level:       "info",
		MaxSizeMB:   5,
		MaxBackups:  2,
		MaxAgeDays:  7,
		Compress:    false,
	})
	defer func() { _ = closer.Close() }()

	r := chi.NewRouter()
	r.Use(CorrelationIDMiddleware)
	r.Use(RequestLoggerMiddleware(appLog))
	r.Use(RecovererMiddleware(appLog))
	r.Use(chiMiddleware.Compress(5))

	// Simulated auth middleware downstream binding user_id onto mutable RequestMeta
	r.Use(func(next http.Handler) http.Handler {
		return http.HandlerFunc(func(w http.ResponseWriter, req *http.Request) {
			if uidStr := req.Header.Get("X-Test-User"); uidStr != "" {
				uid := uuid.MustParse(uidStr)
				req = req.WithContext(SetContextUserID(req.Context(), uid))
			}
			next.ServeHTTP(w, req)
		})
	})

	r.Get("/ok", func(w http.ResponseWriter, req *http.Request) {
		FromContext(req.Context()).Info("handler_step_done")
		response.JSON(w, http.StatusOK, "All good", map[string]string{"ping": "pong"}, nil)
	})
	r.Get("/fail", func(w http.ResponseWriter, req *http.Request) {
		response.Error(w, http.StatusUnprocessableEntity, response.CodeValidationFailed, "Bad payload", nil)
	})
	r.Get("/boom", func(w http.ResponseWriter, req *http.Request) {
		panic("simulated database nil pointer")
	})

	// 1. Incoming valid client correlation ID propagates to header, JSON envelope, and log file
	userID := uuid.New()
	req := httptest.NewRequest(http.MethodGet, "/ok", nil)
	req.Header.Set(HeaderCorrelationID, "client-trace-12345")
	req.Header.Set("X-Test-User", userID.String())
	rec := httptest.NewRecorder()
	r.ServeHTTP(rec, req)

	if rec.Code != http.StatusOK || rec.Header().Get(HeaderCorrelationID) != "client-trace-12345" {
		t.Fatalf("unexpected header/code: %d header=%q", rec.Code, rec.Header().Get(HeaderCorrelationID))
	}
	var okEnv response.ResponseEnvelope
	if err := json.Unmarshal(rec.Body.Bytes(), &okEnv); err != nil {
		t.Fatalf("json unmarshal err: %v", err)
	}
	if okEnv.RequestID != "client-trace-12345" {
		t.Fatalf("expected request_id='client-trace-12345', got %q", okEnv.RequestID)
	}

	// 2. Malicious CRLF correlation header replaced cleanly on error response
	reqBad := httptest.NewRequest(http.MethodGet, "/fail", nil)
	reqBad.Header.Set(HeaderCorrelationID, "evil\r\nforged=true")
	recBad := httptest.NewRecorder()
	r.ServeHTTP(recBad, reqBad)
	if recBad.Code != http.StatusUnprocessableEntity {
		t.Fatalf("expected 422, got %d", recBad.Code)
	}
	var errEnv response.ResponseEnvelope
	_ = json.Unmarshal(recBad.Body.Bytes(), &errEnv)
	if errEnv.RequestID == "" || strings.Contains(errEnv.RequestID, "evil") {
		t.Fatalf("malicious header leaked or missing request_id: %q", errEnv.RequestID)
	}

	// 3. Panic recovery writes stack + correlation_id and returns 500 JSON with request_id
	reqBoom := httptest.NewRequest(http.MethodGet, "/boom", nil)
	reqBoom.Header.Set(HeaderCorrelationID, "panic-trace-99999")
	recBoom := httptest.NewRecorder()
	r.ServeHTTP(recBoom, reqBoom)
	if recBoom.Code != http.StatusInternalServerError {
		t.Fatalf("expected 500 after panic recovery, got %d", recBoom.Code)
	}
	var boomEnv response.ResponseEnvelope
	_ = json.Unmarshal(recBoom.Body.Bytes(), &boomEnv)
	if boomEnv.RequestID != "panic-trace-99999" || boomEnv.Error == nil || boomEnv.Error.Code != response.CodeInternalServerError {
		t.Fatalf("unexpected panic envelope: %+v", boomEnv)
	}

	// 4. Parallel race stress check across 20 concurrent requests
	var wg sync.WaitGroup
	for i := 0; i < 20; i++ {
		wg.Add(1)
		go func(idx int) {
			defer wg.Done()
			cReq := httptest.NewRequest(http.MethodGet, "/ok", nil)
			cReq.Header.Set("X-Test-User", uuid.NewString())
			cRec := httptest.NewRecorder()
			r.ServeHTTP(cRec, cReq)
			if cRec.Code != http.StatusOK || cRec.Header().Get(HeaderCorrelationID) == "" {
				t.Errorf("concurrent request %d missing correlation id or status", idx)
			}
		}(i)
	}
	wg.Wait()

	// Flush and verify lumberjack JSON lines on disk contain expected entries & user_id propagation
	_ = closer.Close()
	rawLogBytes, err := os.ReadFile(logPath)
	if err != nil {
		t.Fatalf("expected lumberjack log file at %s: %v", logPath, err)
	}
	logStr := string(rawLogBytes)
	if !strings.Contains(logStr, `"correlation_id":"client-trace-12345"`) {
		t.Fatalf("missing client correlation_id in log file: %s", logStr)
	}
	if !strings.Contains(logStr, `"user_id":"`+userID.String()+`"`) {
		t.Fatalf("expected upstream RequestLoggerMiddleware to record downstream user_id, log=%s", logStr)
	}
	if !strings.Contains(logStr, `"msg":"http_panic_recovered"`) || !strings.Contains(logStr, `"correlation_id":"panic-trace-99999"`) {
		t.Fatalf("expected panic stack log with panic correlation_id, log=%s", logStr)
	}

	// Verify every non-empty line in rotated log file parses as clean JSON
	for _, line := range bytes.Split(bytes.TrimSpace(rawLogBytes), []byte("\n")) {
		var obj map[string]any
		if jErr := json.Unmarshal(line, &obj); jErr != nil {
			t.Fatalf("invalid JSON log line %q: %v", string(line), jErr)
		}
	}
	slog.SetDefault(slog.New(slog.NewTextHandler(os.Stdout, nil)))
}
