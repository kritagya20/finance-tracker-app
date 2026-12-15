package http

import (
	"context"
	"crypto/sha256"
	"encoding/hex"
	"fmt"
	"net"
	"net/http"
	"strings"
	"time"

	"github.com/google/uuid"
	"github.com/kritagyasingh/finance-tracker-backend/internal/auth/domain"
	"github.com/kritagyasingh/finance-tracker-backend/pkg/logger"
	"github.com/kritagyasingh/finance-tracker-backend/pkg/response"
)

type contextKey string

const (
	UserClaimsContextKey     contextKey = "user_claims"
	UserIDContextKey         contextKey = "user_id"
	IngestAuthModeContextKey contextKey = "ingest_auth_mode"
)

const (
	IngestAuthModeJWT       = "jwt"
	IngestAuthModeIngestKey = "ingest_key"
)

// AuthMiddleware extracts and validates the Bearer JWT token from Authorization header.
func AuthMiddleware(tokenService domain.TokenService, sessionCache domain.SessionCache) func(http.Handler) http.Handler {
	return func(next http.Handler) http.Handler {
		return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
			authHeader := r.Header.Get("Authorization")
			if authHeader == "" {
				response.Unauthorized(w)
				return
			}

			parts := strings.SplitN(authHeader, " ", 2)
			if len(parts) != 2 || !strings.EqualFold(parts[0], "Bearer") {
				response.Unauthorized(w)
				return
			}

			tokenStr := strings.TrimSpace(parts[1])
			claims, err := tokenService.ValidateAccessToken(tokenStr)
			if err != nil {
				response.Error(w, http.StatusUnauthorized, response.CodeUnauthorized, response.MsgSessionExpired, nil)
				return
			}

			// Verify if token's JTI is blacklisted
			if sessionCache != nil {
				blacklisted, err := sessionCache.IsJTIBlacklisted(r.Context(), claims.JTI)
				if err == nil && blacklisted {
					response.Error(w, http.StatusUnauthorized, response.CodeTokenRevoked, response.MsgSessionSignedOut, nil)
					return
				}
			}

			// Inject claims into request context and bind user_id to logger metadata
			ctx := context.WithValue(r.Context(), UserClaimsContextKey, claims)
			ctx = context.WithValue(ctx, UserIDContextKey, claims.UserID)
			ctx = context.WithValue(ctx, IngestAuthModeContextKey, IngestAuthModeJWT)
			ctx = logger.SetContextUserID(ctx, claims.UserID)

			next.ServeHTTP(w, r.WithContext(ctx))
		})
	}
}

// SmsIngestAuthMiddleware permits Bearer JWT OR scoped X-Ingest-Key authentication
// strictly for SMS ingestion endpoints (cannot access any other ledger API route).
func SmsIngestAuthMiddleware(
	tokenService domain.TokenService,
	sessionCache domain.SessionCache,
	ingestKeyRepo domain.IngestKeyRepository,
	userRepo domain.UserRepository,
) func(http.Handler) http.Handler {
	jwtMw := AuthMiddleware(tokenService, sessionCache)
	return func(next http.Handler) http.Handler {
		jwtWrapped := jwtMw(next)
		return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
			if strings.TrimSpace(r.Header.Get("Authorization")) != "" {
				jwtWrapped.ServeHTTP(w, r)
				return
			}

			rawIngestKey := strings.TrimSpace(r.Header.Get("X-Ingest-Key"))
			if rawIngestKey == "" || ingestKeyRepo == nil || !strings.HasPrefix(rawIngestKey, "ft_ing_") || len(rawIngestKey) < 20 || len(rawIngestKey) > 128 {
				response.Unauthorized(w)
				return
			}

			sum := sha256.Sum256([]byte(rawIngestKey))
			keyHash := hex.EncodeToString(sum[:])

			rec, err := ingestKeyRepo.FindActiveByHash(r.Context(), keyHash)
			if err != nil || rec == nil {
				response.Unauthorized(w)
				return
			}

			if userRepo != nil {
				user, uErr := userRepo.FindByID(r.Context(), rec.UserID)
				if uErr != nil || user == nil || !user.IsActive {
					response.Unauthorized(w)
					return
				}
			}

			_ = ingestKeyRepo.TouchLastUsed(r.Context(), rec.ID)

			ctx := context.WithValue(r.Context(), UserIDContextKey, rec.UserID)
			ctx = context.WithValue(ctx, IngestAuthModeContextKey, IngestAuthModeIngestKey)
			ctx = logger.SetContextUserID(ctx, rec.UserID)
			next.ServeHTTP(w, r.WithContext(ctx))
		})
	}
}

// RateLimitMiddleware applies a sliding window rate limit per client IP on the wrapped route.
func RateLimitMiddleware(limiter domain.RateLimiter, limit int, window time.Duration, keyPrefix string) func(http.Handler) http.Handler {
	return func(next http.Handler) http.Handler {
		return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
			if limiter == nil {
				next.ServeHTTP(w, r)
				return
			}

			clientIP := extractClientIP(r)
			key := fmt.Sprintf("ratelimit:%s:%s", keyPrefix, clientIP)

			allowed, err := limiter.Allow(r.Context(), key, limit, window)
			if err == nil && !allowed {
				response.Error(w, http.StatusTooManyRequests, response.CodeRateLimitExceeded, response.MsgRateLimitExceeded, nil)
				return
			}

			next.ServeHTTP(w, r)
		})
	}
}

// UserRateLimitMiddleware applies a sliding window rate limit scoped to the authenticated user ID
// (falling back to client IP when unauthenticated).
func UserRateLimitMiddleware(limiter domain.RateLimiter, limit int, window time.Duration, keyPrefix string) func(http.Handler) http.Handler {
	return func(next http.Handler) http.Handler {
		return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
			if limiter == nil {
				next.ServeHTTP(w, r)
				return
			}

			subject := extractClientIP(r)
			if userID, ok := GetUserIDFromContext(r.Context()); ok {
				subject = userID.String()
			}
			key := fmt.Sprintf("ratelimit:%s:%s", keyPrefix, subject)

			allowed, err := limiter.Allow(r.Context(), key, limit, window)
			if err == nil && !allowed {
				response.Error(w, http.StatusTooManyRequests, response.CodeRateLimitExceeded, response.MsgExportRateLimitExceeded, nil)
				return
			}

			next.ServeHTTP(w, r)
		})
	}
}

// SecurityHeadersMiddleware attaches standard hardening HTTP security headers.
func SecurityHeadersMiddleware(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("X-Content-Type-Options", "nosniff")
		w.Header().Set("X-Frame-Options", "DENY")
		w.Header().Set("X-XSS-Protection", "1; mode=block")
		w.Header().Set("Referrer-Policy", "strict-origin-when-cross-origin")
		w.Header().Set("Strict-Transport-Security", "max-age=31536000; includeSubDomains")

		next.ServeHTTP(w, r)
	})
}

// GetUserClaimsFromContext retrieves the decoded JWT claims from request context.
func GetUserClaimsFromContext(ctx context.Context) (*domain.Claims, bool) {
	claims, ok := ctx.Value(UserClaimsContextKey).(*domain.Claims)
	return claims, ok
}

// GetUserIDFromContext retrieves the authenticated UserID from request context.
func GetUserIDFromContext(ctx context.Context) (uuid.UUID, bool) {
	id, ok := ctx.Value(UserIDContextKey).(uuid.UUID)
	return id, ok
}

// GetIngestAuthModeFromContext returns "jwt" or "ingest_key" when set by middleware.
func GetIngestAuthModeFromContext(ctx context.Context) string {
	mode, _ := ctx.Value(IngestAuthModeContextKey).(string)
	return mode
}

// ExtractClientIP extracts real client IP from forward headers or remote address.
func ExtractClientIP(r *http.Request) string {
	return extractClientIP(r)
}

// extractClientIP extracts real client IP from forward headers or remote address.
func extractClientIP(r *http.Request) string {
	xff := r.Header.Get("X-Forwarded-For")
	if xff != "" {
		parts := strings.Split(xff, ",")
		return strings.TrimSpace(parts[0])
	}

	xri := r.Header.Get("X-Real-IP")
	if xri != "" {
		return strings.TrimSpace(xri)
	}

	ip, _, err := net.SplitHostPort(r.RemoteAddr)
	if err == nil {
		return ip
	}

	return r.RemoteAddr
}
