package main

import (
	"context"
	"fmt"
	"log"
	"net/http"
	"os"
	"os/signal"
	"syscall"
	"time"

	"github.com/go-chi/chi/v5"
	chiMiddleware "github.com/go-chi/chi/v5/middleware"
	"github.com/go-chi/cors"
	"github.com/kritagyasingh/finance-tracker-backend/config"
	authHttp "github.com/kritagyasingh/finance-tracker-backend/internal/auth/delivery/http"
	"github.com/kritagyasingh/finance-tracker-backend/internal/auth/domain"
	"github.com/kritagyasingh/finance-tracker-backend/internal/auth/repository"
	"github.com/kritagyasingh/finance-tracker-backend/internal/auth/usecase"
	txHttp "github.com/kritagyasingh/finance-tracker-backend/internal/transaction/delivery/http"
	txDomain "github.com/kritagyasingh/finance-tracker-backend/internal/transaction/domain"
	txRepo "github.com/kritagyasingh/finance-tracker-backend/internal/transaction/repository"
	txUsecase "github.com/kritagyasingh/finance-tracker-backend/internal/transaction/usecase"
	"github.com/kritagyasingh/finance-tracker-backend/pkg/crypto"
	"github.com/kritagyasingh/finance-tracker-backend/pkg/database"
	"github.com/kritagyasingh/finance-tracker-backend/pkg/jwt"
	"github.com/kritagyasingh/finance-tracker-backend/pkg/ratelimiter"
	"github.com/kritagyasingh/finance-tracker-backend/pkg/response"
)

// ConsoleNotificationService is a development notification provider that logs OTPs to stdout.
type ConsoleNotificationService struct{}

func (s *ConsoleNotificationService) SendOTP(ctx context.Context, recipient, otp string, purpose domain.OTPPurpose) error {
	log.Printf("[SECURITY NOTIFICATION] Dispatching OTP to [%s]: %s (Purpose: %v)", recipient, otp, purpose)
	return nil
}

func main() {
	cfg, err := config.LoadConfig()
	if err != nil {
		log.Fatalf("CRITICAL: Failed to load configuration: %v", err)
	}

	ctx, cancel := context.WithCancel(context.Background())
	defer cancel()

	// 1. Initialize PostgreSQL Connection Pool
	pgPool, err := database.NewPostgresPool(ctx, cfg.DatabaseURL)
	if err != nil {
		log.Printf("⚠️  PostgreSQL connection failed (%v).", err)
	} else {
		defer pgPool.Close()
		log.Printf("✅ Connected to PostgreSQL pool at %s", cfg.DatabaseURL)
	}

	// 2. Initialize Redis Client
	redisClient, err := database.NewRedisClient(ctx, cfg.RedisURL, cfg.RedisPassword)
	if err != nil {
		log.Printf("⚠️  Redis connection failed (%v). Rate limiting will be no-op/fail-open.", err)
		redisClient = nil
	} else {
		defer redisClient.Close()
		log.Printf("✅ Connected to Redis at %s", cfg.RedisURL)
	}

	// 3. Initialize Core Primitives
	argonParams := &crypto.Argon2idParams{
		Memory:      cfg.Argon2Memory,
		Iterations:  cfg.Argon2Iterations,
		Parallelism: cfg.Argon2Parallelism,
		KeyLength:   32,
		SaltLength:  16,
	}
	hasher := crypto.NewArgon2idHasher(argonParams)

	tokenService := jwt.NewTokenService(
		cfg.JWTSecret,
		cfg.AccessTokenTTL,
	)

	memStore := repository.NewMemoryStore()
	var sessionCache domain.SessionCache
	if redisClient != nil {
		sessionCache = repository.NewRedisSessionRepository(redisClient)
	} else {
		sessionCache = memStore
	}

	limiter := ratelimiter.NewRedisSlidingWindowLimiter(redisClient)
	notifyService := &ConsoleNotificationService{}

	// 4. Initialize Repositories (Postgres with In-Memory fallback for instant local dev)
	var userRepo domain.UserRepository
	var tokenRepo domain.TokenRepository
	var otpRepo domain.OTPRepository

	if pgPool != nil {
		userRepo = repository.NewPostgresUserRepository(pgPool)
		tokenRepo = repository.NewPostgresTokenRepository(pgPool)
		otpRepo = repository.NewPostgresOTPRepository(pgPool)
		log.Println("✅ Storage: Backed by PostgreSQL Database")
	} else {
		userRepo = memStore
		tokenRepo = memStore
		otpRepo = memStore
		log.Println("🚀 Storage: Using High-Speed In-Memory Store (Instant testing mode without DB setup)")
	}

	// 5. Initialize Use Cases
	signupUC := usecase.NewSignupUseCase(userRepo, tokenRepo, hasher, tokenService)
	loginUC := usecase.NewLoginUseCase(userRepo, tokenRepo, hasher, tokenService)
	tokenUC := usecase.NewTokenUseCase(tokenRepo, userRepo, tokenService)
	otpUC := usecase.NewOTPUseCase(otpRepo, notifyService)
	mpinUC := usecase.NewMpinUseCase(userRepo, tokenRepo, otpRepo, hasher)

	// 6. Initialize HTTP Handlers
	authHandler := authHttp.NewAuthHandler(
		signupUC,
		loginUC,
		tokenUC,
		otpUC,
		mpinUC,
		userRepo,
		sessionCache,
	)

	// 7. Configure Chi Router
	r := chi.NewRouter()

	// Essential Middlewares
	r.Use(chiMiddleware.Logger)
	r.Use(chiMiddleware.Recoverer)

	// CORS Configuration
	r.Use(cors.Handler(cors.Options{
		AllowedOrigins:   []string{"http://localhost:5173", "http://localhost:3000", "http://127.0.0.1:5173", "http://127.0.0.1:3000"},
		AllowedMethods:   []string{"GET", "POST", "PUT", "DELETE", "OPTIONS", "PATCH"},
		AllowedHeaders:   []string{"Accept", "Authorization", "Content-Type", "X-CSRF-Token"},
		ExposedHeaders:   []string{"Link", "Set-Cookie"},
		AllowCredentials: true,
		MaxAge:           300,
	}))

	// Health check
	r.Get("/health", func(w http.ResponseWriter, r *http.Request) {
		response.JSON(w, http.StatusOK, "Service is healthy", map[string]string{
			"status":    "UP",
			"timestamp": time.Now().UTC().Format(time.RFC3339),
			"version":   "1.0.0",
		}, nil)
	})

	// Mount Auth Endpoints
	authHttp.RegisterAuthRoutes(r, authHandler, tokenService, limiter, sessionCache)

	// Mount Transaction & Ledger Endpoints (PostgreSQL when available, in-memory fallback otherwise)
	var (
		txRepoIF   txDomain.TransactionRepository
		accRepoIF  txDomain.AccountRepository
		catRepoIF  txDomain.CategoryRepository
		budRepoIF  txDomain.BudgetRepository
		anaRepoIF  txDomain.AnalyticsRepository
		profRepoIF txDomain.ProfileRepository
		notRepoIF  txDomain.NotificationRepository
		splitRepIF txDomain.SplitContactRepository
		uowIF      txDomain.UnitOfWork
	)
	if pgPool != nil {
		pgRepos := txRepo.NewPostgresRepositories(pgPool)
		txRepoIF = pgRepos.TransactionRepo
		accRepoIF = pgRepos.AccountRepo
		catRepoIF = pgRepos.CategoryRepo
		budRepoIF = pgRepos.BudgetRepo
		anaRepoIF = pgRepos.AnalyticsRepo
		profRepoIF = pgRepos.ProfileRepo
		notRepoIF = pgRepos.NotificationRepo
		splitRepIF = pgRepos.SplitContactRepo
		uowIF = pgRepos.UnitOfWork
		log.Println("✅ Ledger Storage: Backed by PostgreSQL Database (ACID + Splits)")
	} else {
		memRepos := txRepo.NewMemoryRepositories()
		txRepoIF = memRepos.TransactionRepo
		accRepoIF = memRepos.AccountRepo
		catRepoIF = memRepos.CategoryRepo
		budRepoIF = memRepos.BudgetRepo
		anaRepoIF = memRepos.AnalyticsRepo
		profRepoIF = memRepos.ProfileRepo
		notRepoIF = memRepos.NotificationRepo
		splitRepIF = memRepos.SplitContactRepo
		uowIF = memRepos.UnitOfWork
		log.Println("🚀 Ledger Storage: Using High-Speed In-Memory Store")
	}

	txUC := txUsecase.NewTransactionUseCase(txRepoIF, accRepoIF, catRepoIF)
	txUC.SetUnitOfWork(uowIF)
	accountUC := txUsecase.NewAccountUseCase(accRepoIF)
	categoryUC := txUsecase.NewCategoryUseCase(catRepoIF)
	budgetUC := txUsecase.NewBudgetUseCase(budRepoIF, catRepoIF)
	analyticsUC := txUsecase.NewAnalyticsUseCase(anaRepoIF, profRepoIF, notRepoIF)
	smsUC := txUsecase.NewSmsIngestUseCase(txRepoIF, accRepoIF, catRepoIF)
	splitUC := txUsecase.NewSplitUseCase(splitRepIF, txRepoIF, accRepoIF, uowIF)

	txHandler := txHttp.NewTransactionHandler(txUC, accountUC, categoryUC, budgetUC, analyticsUC, smsUC)
	txHandler.SetSplitUseCase(splitUC)
	txHttp.RegisterTransactionRoutes(r, txHandler, tokenService, sessionCache)

	// 8. Start HTTP Server with Dual-Stack (IPv4 + IPv6) Listening
	addr := fmt.Sprintf(":%s", cfg.Port)
	server := &http.Server{
		Addr:         addr,
		Handler:      r,
		ReadTimeout:  15 * time.Second,
		WriteTimeout: 15 * time.Second,
	}

	stopChan := make(chan os.Signal, 1)
	signal.Notify(stopChan, os.Interrupt, syscall.SIGTERM)

	go func() {
		log.Printf("🚀 Finance Tracker API Server listening on http://localhost:%s (IPv4 & IPv6)", cfg.Port)
		if err := server.ListenAndServe(); err != nil && err != http.ErrServerClosed {
			log.Fatalf("Server startup failed: %v", err)
		}
	}()

	<-stopChan
	log.Println("Initiating graceful server shutdown...")

	shutdownCtx, shutdownCancel := context.WithTimeout(context.Background(), 10*time.Second)
	defer shutdownCancel()

	if err := server.Shutdown(shutdownCtx); err != nil {
		log.Fatalf("Server forced to shutdown: %v", err)
	}

	log.Println("Server gracefully stopped. Exiting.")
}
