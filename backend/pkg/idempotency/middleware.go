package idempotency

import (
	"bytes"
	"context"
	"crypto/sha256"
	"encoding/hex"
	"io"
	"log/slog"
	"net/http"
	"strings"
	"time"

	"github.com/go-chi/chi/v5"
	"github.com/kritagyasingh/finance-tracker-backend/pkg/response"
)

const (
	maxKeyLength       = 128
	maxBufferedBytes   = 2 << 20 // 2 MiB safety cap for body hashing & response caching
	storeOpTimeout     = 2 * time.Second
)

// ScopeFunc derives an isolation scope (typically userID for authenticated routes or clientIP for public routes).
type ScopeFunc func(r *http.Request) string

// Middleware enforces idempotency when an Idempotency-Key header is provided on mutating routes.
// Requests without an Idempotency-Key pass through unchanged for backward compatibility.
func Middleware(store Store, scopeFn ScopeFunc) func(http.Handler) http.Handler {
	return func(next http.Handler) http.Handler {
		return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
			if store == nil {
				next.ServeHTTP(w, r)
				return
			}

			rawKey := r.Header.Get(HeaderKey)
			if rawKey == "" {
				next.ServeHTTP(w, r)
				return
			}

			key := strings.TrimSpace(rawKey)
			if !isValidIdempotencyKey(key) {
				response.Error(w, http.StatusBadRequest, response.CodeInvalidIdempotencyKey, response.MsgInvalidIdempotencyKey, nil)
				return
			}

			// Skip idempotency buffering on multipart uploads to avoid caching multi-megabyte binary streams.
			if strings.HasPrefix(strings.ToLower(r.Header.Get("Content-Type")), "multipart/") {
				next.ServeHTTP(w, r)
				return
			}

			bodyBytes, oversized, err := readAndRestoreBody(r, maxBufferedBytes)
			if err != nil {
				response.InvalidJSON(w, response.CodeInvalidRequestBody)
				return
			}
			if oversized {
				next.ServeHTTP(w, r)
				return
			}

			hashSum := sha256.Sum256(bodyBytes)
			reqHash := hex.EncodeToString(hashSum[:])

			scope := "anon"
			if scopeFn != nil {
				if s := strings.TrimSpace(scopeFn(r)); s != "" {
					scope = s
				}
			}
			routePattern := resolveRoutePattern(r)
			scopedKey := "idem:" + scope + ":" + r.Method + ":" + routePattern + ":" + key

			state, cached, err := store.Acquire(r.Context(), scopedKey, reqHash, DefaultLockTTL)
			if err != nil {
				slog.WarnContext(r.Context(), "idempotency store acquire failed; failing open", slog.String("error", err.Error()))
				next.ServeHTTP(w, r)
				return
			}

			switch state {
			case StateInFlight:
				response.Error(w, http.StatusConflict, response.CodeRequestInProgress, response.MsgRequestInProgress, nil)
				return
			case StateCompleted:
				if cached != nil {
					if cached.RequestHash != reqHash {
						response.Error(
							w,
							http.StatusUnprocessableEntity,
							response.CodeIdempotencyPayloadMismatch,
							response.MsgIdempotencyPayloadMismatch,
							nil,
						)
						return
					}
					contentType := cached.ContentType
					if contentType == "" {
						contentType = "application/json"
					}
					w.Header().Set("Content-Type", contentType)
					w.Header().Set(HeaderReplay, "true")
					w.WriteHeader(cached.StatusCode)
					_, _ = w.Write(cached.Body)
					return
				}
			}

			rec := &responseRecorder{
				ResponseWriter: w,
				statusCode:     http.StatusOK,
				maxBytes:       maxBufferedBytes,
			}

			completed := false
			defer func() {
				if p := recover(); p != nil {
					relCtx, cancel := context.WithTimeout(context.Background(), storeOpTimeout)
					_ = store.Release(relCtx, scopedKey)
					cancel()
					panic(p)
				}
				if !completed {
					relCtx, cancel := context.WithTimeout(context.Background(), storeOpTimeout)
					_ = store.Release(relCtx, scopedKey)
					cancel()
				}
			}()

			next.ServeHTTP(rec, r)

			// Cache only 2xx responses within the buffer cap; release lock on 4xx/5xx so legitimate retries work.
			if rec.statusCode >= 200 && rec.statusCode < 300 && !rec.overflowed {
				compCtx, cancel := context.WithTimeout(context.Background(), storeOpTimeout)
				err := store.Complete(compCtx, scopedKey, CachedResponse{
					StatusCode:  rec.statusCode,
					ContentType: rec.Header().Get("Content-Type"),
					Body:        rec.body.Bytes(),
					RequestHash: reqHash,
				}, DefaultTTL)
				cancel()
				if err == nil {
					completed = true
				} else {
					slog.WarnContext(r.Context(), "idempotency store complete failed", slog.String("error", err.Error()))
				}
			}
		})
	}
}

func isValidIdempotencyKey(key string) bool {
	if len(key) == 0 || len(key) > maxKeyLength {
		return false
	}
	for i := 0; i < len(key); i++ {
		c := key[i]
		if c < 0x21 || c > 0x7E {
			return false
		}
	}
	return true
}

func resolveRoutePattern(r *http.Request) string {
	if rctx := chi.RouteContext(r.Context()); rctx != nil {
		if pattern := rctx.RoutePattern(); pattern != "" {
			return pattern
		}
	}
	return r.URL.Path
}

func readAndRestoreBody(r *http.Request, limit int64) ([]byte, bool, error) {
	if r.Body == nil {
		return nil, false, nil
	}
	origBody := r.Body
	defer origBody.Close()

	limitedReader := io.LimitReader(origBody, limit+1)
	buf, err := io.ReadAll(limitedReader)
	if err != nil {
		return nil, false, err
	}
	if int64(len(buf)) > limit {
		// Restore full stream without caching so downstream handlers still receive the entire body.
		r.Body = struct {
			io.Reader
			io.Closer
		}{
			Reader: io.MultiReader(bytes.NewReader(buf), origBody),
			Closer: origBody,
		}
		return nil, true, nil
	}

	r.Body = io.NopCloser(bytes.NewReader(buf))
	return buf, false, nil
}

type responseRecorder struct {
	http.ResponseWriter
	statusCode  int
	wroteHeader bool
	body        bytes.Buffer
	maxBytes    int
	overflowed  bool
}

func (r *responseRecorder) WriteHeader(code int) {
	if !r.wroteHeader {
		r.statusCode = code
		r.wroteHeader = true
	}
	r.ResponseWriter.WriteHeader(code)
}

func (r *responseRecorder) Write(p []byte) (int, error) {
	if !r.wroteHeader {
		r.wroteHeader = true
	}
	if !r.overflowed {
		if r.body.Len()+len(p) <= r.maxBytes {
			_, _ = r.body.Write(p)
		} else {
			r.overflowed = true
			r.body.Reset()
		}
	}
	return r.ResponseWriter.Write(p)
}
