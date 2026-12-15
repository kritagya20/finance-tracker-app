package idempotency

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"io"
	"net/http"
	"net/http/httptest"
	"sync"
	"sync/atomic"
	"testing"
	"time"

	"github.com/go-chi/chi/v5"
	"github.com/kritagyasingh/finance-tracker-backend/pkg/response"
)

func setupTestRouter(store Store, scopeFn ScopeFunc, handlerFn http.HandlerFunc) *chi.Mux {
	r := chi.NewRouter()
	r.With(Middleware(store, scopeFn)).Post("/api/v1/transactions", handlerFn)
	r.With(Middleware(store, scopeFn)).Post("/api/v1/accounts", handlerFn)
	return r
}

func TestMiddleware_PassesThroughWhenHeaderMissing(t *testing.T) {
	store := NewMemoryStore()
	var calls atomic.Int32
	r := setupTestRouter(store, func(r *http.Request) string { return "user-1" }, func(w http.ResponseWriter, r *http.Request) {
		n := calls.Add(1)
		response.JSON(w, http.StatusCreated, "ok", map[string]int32{"call": n}, nil)
	})

	for i := 0; i < 2; i++ {
		req := httptest.NewRequest(http.MethodPost, "/api/v1/transactions", bytes.NewBufferString(`{"amount":100}`))
		rec := httptest.NewRecorder()
		r.ServeHTTP(rec, req)
		if rec.Code != http.StatusCreated {
			t.Fatalf("expected 201, got %d", rec.Code)
		}
		if rec.Header().Get(HeaderReplay) != "" {
			t.Fatalf("unexpected replay header on unkeyed request")
		}
	}
	if calls.Load() != 2 {
		t.Fatalf("expected 2 handler calls without header, got %d", calls.Load())
	}
}

func TestMiddleware_ReplaysCached2xxResponseWithoutReexecuting(t *testing.T) {
	store := NewMemoryStore()
	var calls atomic.Int32
	r := setupTestRouter(store, func(r *http.Request) string { return "user-1" }, func(w http.ResponseWriter, r *http.Request) {
		body, _ := io.ReadAll(r.Body)
		n := calls.Add(1)
		response.JSON(w, http.StatusCreated, "created", map[string]any{"call": n, "echo": string(body)}, nil)
	})

	body := `{"amount":500}`
	req1 := httptest.NewRequest(http.MethodPost, "/api/v1/transactions", bytes.NewBufferString(body))
	req1.Header.Set(HeaderKey, "key-abc-123")
	rec1 := httptest.NewRecorder()
	r.ServeHTTP(rec1, req1)

	if rec1.Code != http.StatusCreated {
		t.Fatalf("expected 201 on first request, got %d", rec1.Code)
	}
	if rec1.Header().Get(HeaderReplay) != "" {
		t.Fatalf("first request should not be marked as replay")
	}

	req2 := httptest.NewRequest(http.MethodPost, "/api/v1/transactions", bytes.NewBufferString(body))
	req2.Header.Set(HeaderKey, "key-abc-123")
	rec2 := httptest.NewRecorder()
	r.ServeHTTP(rec2, req2)

	if rec2.Code != http.StatusCreated {
		t.Fatalf("expected 201 on replay, got %d", rec2.Code)
	}
	if rec2.Header().Get(HeaderReplay) != "true" {
		t.Fatalf("expected %s=true on replay", HeaderReplay)
	}
	if rec1.Body.String() != rec2.Body.String() {
		t.Fatalf("replay body mismatch: %s vs %s", rec1.Body.String(), rec2.Body.String())
	}
	if calls.Load() != 1 {
		t.Fatalf("expected handler to execute once, got %d", calls.Load())
	}
}

func TestMiddleware_RejectsPayloadMismatchWith422(t *testing.T) {
	store := NewMemoryStore()
	r := setupTestRouter(store, func(r *http.Request) string { return "user-1" }, func(w http.ResponseWriter, r *http.Request) {
		response.JSON(w, http.StatusCreated, "created", map[string]string{"id": "tx-1"}, nil)
	})

	req1 := httptest.NewRequest(http.MethodPost, "/api/v1/transactions", bytes.NewBufferString(`{"amount":500}`))
	req1.Header.Set(HeaderKey, "key-mismatch")
	rec1 := httptest.NewRecorder()
	r.ServeHTTP(rec1, req1)
	if rec1.Code != http.StatusCreated {
		t.Fatalf("expected 201, got %d", rec1.Code)
	}

	req2 := httptest.NewRequest(http.MethodPost, "/api/v1/transactions", bytes.NewBufferString(`{"amount":600}`))
	req2.Header.Set(HeaderKey, "key-mismatch")
	rec2 := httptest.NewRecorder()
	r.ServeHTTP(rec2, req2)
	if rec2.Code != http.StatusUnprocessableEntity {
		t.Fatalf("expected 422 on payload mismatch, got %d", rec2.Code)
	}

	var env response.ResponseEnvelope
	_ = json.Unmarshal(rec2.Body.Bytes(), &env)
	if env.Error == nil || env.Error.Code != response.CodeIdempotencyPayloadMismatch {
		t.Fatalf("expected error code %s, got %+v", response.CodeIdempotencyPayloadMismatch, env.Error)
	}
}

func TestMiddleware_ConcurrentInFlightReturns409(t *testing.T) {
	store := NewMemoryStore()
	started := make(chan struct{})
	release := make(chan struct{})
	var calls atomic.Int32

	r := setupTestRouter(store, func(r *http.Request) string { return "user-1" }, func(w http.ResponseWriter, r *http.Request) {
		calls.Add(1)
		close(started)
		<-release
		response.JSON(w, http.StatusCreated, "created", map[string]string{"id": "tx-1"}, nil)
	})

	var wg sync.WaitGroup
	wg.Add(1)
	rec1 := httptest.NewRecorder()
	go func() {
		defer wg.Done()
		req1 := httptest.NewRequest(http.MethodPost, "/api/v1/transactions", bytes.NewBufferString(`{"amount":500}`))
		req1.Header.Set(HeaderKey, "key-concurrent")
		r.ServeHTTP(rec1, req1)
	}()

	<-started

	req2 := httptest.NewRequest(http.MethodPost, "/api/v1/transactions", bytes.NewBufferString(`{"amount":500}`))
	req2.Header.Set(HeaderKey, "key-concurrent")
	rec2 := httptest.NewRecorder()
	r.ServeHTTP(rec2, req2)

	if rec2.Code != http.StatusConflict {
		t.Fatalf("expected 409 for concurrent in-flight duplicate, got %d", rec2.Code)
	}

	close(release)
	wg.Wait()

	if rec1.Code != http.StatusCreated {
		t.Fatalf("expected first request 201, got %d", rec1.Code)
	}
	if calls.Load() != 1 {
		t.Fatalf("expected 1 execution, got %d", calls.Load())
	}
}

func TestMiddleware_ReleasesLockOn5xxAndAllowsRetry(t *testing.T) {
	store := NewMemoryStore()
	var calls atomic.Int32
	r := setupTestRouter(store, func(r *http.Request) string { return "user-1" }, func(w http.ResponseWriter, r *http.Request) {
		n := calls.Add(1)
		if n == 1 {
			response.InternalServerError(w)
			return
		}
		response.JSON(w, http.StatusCreated, "ok", map[string]int32{"call": n}, nil)
	})

	req1 := httptest.NewRequest(http.MethodPost, "/api/v1/transactions", bytes.NewBufferString(`{"amount":500}`))
	req1.Header.Set(HeaderKey, "key-retry")
	rec1 := httptest.NewRecorder()
	r.ServeHTTP(rec1, req1)
	if rec1.Code != http.StatusInternalServerError {
		t.Fatalf("expected 500 on first attempt, got %d", rec1.Code)
	}

	req2 := httptest.NewRequest(http.MethodPost, "/api/v1/transactions", bytes.NewBufferString(`{"amount":500}`))
	req2.Header.Set(HeaderKey, "key-retry")
	rec2 := httptest.NewRecorder()
	r.ServeHTTP(rec2, req2)
	if rec2.Code != http.StatusCreated {
		t.Fatalf("expected 201 on retry after 5xx, got %d", rec2.Code)
	}
	if calls.Load() != 2 {
		t.Fatalf("expected 2 executions, got %d", calls.Load())
	}
}

func TestMiddleware_RejectsInvalidKeyAndIsolatesScope(t *testing.T) {
	store := NewMemoryStore()
	var calls atomic.Int32
	r := setupTestRouter(store, func(r *http.Request) string {
		return r.Header.Get("X-Test-User")
	}, func(w http.ResponseWriter, r *http.Request) {
		n := calls.Add(1)
		response.JSON(w, http.StatusCreated, "ok", map[string]int32{"call": n}, nil)
	})

	// Invalid key containing spaces / >128 chars
	badReq := httptest.NewRequest(http.MethodPost, "/api/v1/transactions", bytes.NewBufferString(`{}`))
	badReq.Header.Set(HeaderKey, "bad key with spaces")
	badRec := httptest.NewRecorder()
	r.ServeHTTP(badRec, badReq)
	if badRec.Code != http.StatusBadRequest {
		t.Fatalf("expected 400 for invalid key, got %d", badRec.Code)
	}

	// Same key across two different users must not collide
	for _, user := range []string{"user-a", "user-b"} {
		req := httptest.NewRequest(http.MethodPost, "/api/v1/transactions", bytes.NewBufferString(`{"amount":100}`))
		req.Header.Set("X-Test-User", user)
		req.Header.Set(HeaderKey, "shared-uuid")
		rec := httptest.NewRecorder()
		r.ServeHTTP(rec, req)
		if rec.Code != http.StatusCreated || rec.Header().Get(HeaderReplay) != "" {
			t.Fatalf("user %s should execute independently, got status=%d replay=%q", user, rec.Code, rec.Header().Get(HeaderReplay))
		}
	}

	// Same user + same key across different routes must not collide
	accReq := httptest.NewRequest(http.MethodPost, "/api/v1/accounts", bytes.NewBufferString(`{"amount":100}`))
	accReq.Header.Set("X-Test-User", "user-a")
	accReq.Header.Set(HeaderKey, "shared-uuid")
	accRec := httptest.NewRecorder()
	r.ServeHTTP(accRec, accReq)
	if accRec.Code != http.StatusCreated || accRec.Header().Get(HeaderReplay) != "" {
		t.Fatalf("different route should execute independently")
	}

	if calls.Load() != 3 {
		t.Fatalf("expected 3 isolated executions, got %d", calls.Load())
	}
}

type failingStore struct{}

func (failingStore) Acquire(context.Context, string, string, time.Duration) (RecordState, *CachedResponse, error) {
	return StateMiss, nil, errors.New("redis down")
}
func (failingStore) Complete(context.Context, string, CachedResponse, time.Duration) error {
	return errors.New("redis down")
}
func (failingStore) Release(context.Context, string) error {
	return errors.New("redis down")
}

func TestMiddleware_FailsOpenWhenStoreErrors(t *testing.T) {
	var calls atomic.Int32
	r := setupTestRouter(failingStore{}, func(r *http.Request) string { return "user-1" }, func(w http.ResponseWriter, r *http.Request) {
		calls.Add(1)
		response.JSON(w, http.StatusCreated, "ok", nil, nil)
	})

	req := httptest.NewRequest(http.MethodPost, "/api/v1/transactions", bytes.NewBufferString(`{}`))
	req.Header.Set(HeaderKey, "key-fail-open")
	rec := httptest.NewRecorder()
	r.ServeHTTP(rec, req)
	if rec.Code != http.StatusCreated || calls.Load() != 1 {
		t.Fatalf("expected fail-open execution (201, 1 call), got %d (%d calls)", rec.Code, calls.Load())
	}
}
