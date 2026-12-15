package http

import (
	"net/http"
	"time"

	"github.com/go-chi/chi/v5"
	"github.com/kritagyasingh/finance-tracker-backend/internal/auth/domain"
	"github.com/kritagyasingh/finance-tracker-backend/pkg/idempotency"
)

// RegisterAuthRoutes mounts the auth endpoints on the Chi router.
func RegisterAuthRoutes(
	r chi.Router,
	handler *AuthHandler,
	tokenService domain.TokenService,
	rateLimiter domain.RateLimiter,
	sessionCache domain.SessionCache,
) {
	// Standard rate limits:
	// Public auth endpoints: 10 requests per minute
	// MPIN sensitive endpoints: 5 requests per minute
	authRateLimit := RateLimitMiddleware(rateLimiter, 10, time.Minute, "auth_public")
	strictRateLimit := RateLimitMiddleware(rateLimiter, 5, time.Minute, "auth_strict")
	idemSignup := idempotency.Middleware(handler.idempotencyStore, func(r *http.Request) string {
		return "ip:" + ExtractClientIP(r)
	})

	r.Route("/api/v1/auth", func(authRouter chi.Router) {
		authRouter.Use(SecurityHeadersMiddleware)

		// Public Routes
		authRouter.With(authRateLimit, idemSignup).Post("/signup", handler.HandleSignup)
		authRouter.With(strictRateLimit).Post("/send-otp", handler.HandleSendOTP)
		authRouter.With(strictRateLimit).Post("/login", handler.HandleLogin)
		authRouter.With(authRateLimit).Post("/refresh", handler.HandleRefreshToken)
		authRouter.With(strictRateLimit).Post("/forgot-mpin", handler.HandleForgotMpin)
		authRouter.With(strictRateLimit).Post("/verify-otp", handler.HandleVerifyOTP)
		authRouter.With(strictRateLimit).Post("/reset-mpin", handler.HandleResetMpin)

		// Protected Routes (Require valid JWT Access Token)
		authRouter.Group(func(protected chi.Router) {
			protected.Use(AuthMiddleware(tokenService, sessionCache))

			protected.With(strictRateLimit).Post("/change-mpin", handler.HandleChangeMpin)
			protected.Post("/logout", handler.HandleLogout)
			protected.Get("/me", handler.HandleGetMe)
			protected.With(strictRateLimit).Delete("/me", handler.HandleDeleteMe)
		})
	})
}
