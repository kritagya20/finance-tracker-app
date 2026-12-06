package logger

import (
	"log/slog"
	"net/http"
	"runtime/debug"
	"time"

	chiMiddleware "github.com/go-chi/chi/v5/middleware"
	"github.com/kritagyasingh/finance-tracker-backend/pkg/response"
)

const (
	HeaderCorrelationID = "X-Correlation-ID"
	HeaderRequestID     = "X-Request-ID"
)

// CorrelationIDMiddleware extracts/validates an incoming correlation header or generates a UUIDv7,
// stamps X-Correlation-ID on the HTTP response header, and binds RequestMeta to the request context.
func CorrelationIDMiddleware(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		raw := r.Header.Get(HeaderCorrelationID)
		if raw == "" {
			raw = r.Header.Get(HeaderRequestID)
		}
		corrID, ok := SanitizeCorrelationID(raw)
		if !ok {
			corrID = GenerateCorrelationID()
		}

		// Stamp header before downstream handlers run so response.JSON / response.Error embed request_id automatically.
		w.Header().Set(HeaderCorrelationID, corrID)

		meta := &RequestMeta{CorrelationID: corrID}
		ctx := WithRequestMeta(r.Context(), meta)
		next.ServeHTTP(w, r.WithContext(ctx))
	})
}

// RequestLoggerMiddleware records structured JSON/text access logs bound to correlation_id and user_id.
func RequestLoggerMiddleware(log *slog.Logger) func(http.Handler) http.Handler {
	if log == nil {
		log = slog.Default()
	}
	return func(next http.Handler) http.Handler {
		return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
			start := time.Now()
			ww := chiMiddleware.NewWrapResponseWriter(w, r.ProtoMajor)

			next.ServeHTTP(ww, r)

			status := ww.Status()
			if status == 0 {
				status = http.StatusOK
			}

			meta := GetRequestMeta(r.Context())
			var corrID, userID string
			if meta != nil {
				corrID = meta.CorrelationID
				userID = meta.GetUserID()
			}

			attrs := []any{
				slog.String("correlation_id", corrID),
				slog.String("method", r.Method),
				slog.String("path", r.URL.Path),
				slog.Int("status", status),
				slog.Int64("duration_ms", time.Since(start).Milliseconds()),
				slog.Int("bytes", ww.BytesWritten()),
			}
			if userID != "" {
				attrs = append(attrs, slog.String("user_id", userID))
			}

			switch {
			case status >= http.StatusInternalServerError:
				log.Error("http_request_failed", attrs...)
			case status >= http.StatusBadRequest:
				log.Warn("http_request_rejected", attrs...)
			case r.URL.Path == "/health":
				log.Debug("http_health_probe", attrs...)
			default:
				log.Info("http_request", attrs...)
			}
		})
	}
}

// RecovererMiddleware recovers panics cleanly, logs stack traces with correlation_id,
// and writes a structured 500 JSON error without leaking internals to the caller.
func RecovererMiddleware(log *slog.Logger) func(http.Handler) http.Handler {
	if log == nil {
		log = slog.Default()
	}
	return func(next http.Handler) http.Handler {
		return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
			defer func() {
				if rec := recover(); rec != nil {
					if rec == http.ErrAbortHandler {
						panic(rec)
					}
					meta := GetRequestMeta(r.Context())
					var corrID, userID string
					if meta != nil {
						corrID = meta.CorrelationID
						userID = meta.GetUserID()
					}
					log.Error("http_panic_recovered",
						slog.String("correlation_id", corrID),
						slog.String("user_id", userID),
						slog.String("method", r.Method),
						slog.String("path", r.URL.Path),
						slog.Any("panic", rec),
						slog.String("stack", string(debug.Stack())),
					)
					response.Error(w, http.StatusInternalServerError, "INTERNAL_SERVER_ERROR", "Something went wrong on the server", nil)
				}
			}()
			next.ServeHTTP(w, r)
		})
	}
}
