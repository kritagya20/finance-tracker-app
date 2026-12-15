package main

import (
	"context"
	"fmt"
	"log"
	"net/http"
	"os"
	"os/signal"
	"strings"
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
	"github.com/kritagyasingh/finance-tracker-backend/pkg/idempotency"
	"github.com/kritagyasingh/finance-tracker-backend/pkg/jwt"
	"github.com/kritagyasingh/finance-tracker-backend/pkg/logger"
	"github.com/kritagyasingh/finance-tracker-backend/pkg/notify"
	"github.com/kritagyasingh/finance-tracker-backend/pkg/ratelimiter"
	"github.com/kritagyasingh/finance-tracker-backend/pkg/response"
)

func main() {
	cfg, err := config.LoadConfig()
	if err != nil {
		log.Fatalf("CRITICAL: Failed to load configuration: %v", err)
	}

	appLogger, logCloser := logger.Init(logger.Options{
		Environment: cfg.Environment,
		LogFilePath: cfg.LogFilePath,
		Level:       cfg.LogLevel,
		MaxSizeMB:   cfg.LogMaxSizeMB,
		MaxBackups:  cfg.LogMaxBackups,
		MaxAgeDays:  cfg.LogMaxAgeDays,
		Compress:    true,
	})
	defer func() { _ = logCloser.Close() }()

	ctx, cancel := context.WithCancel(context.Background())
	defer cancel()

	// 1. Initialize PostgreSQL Connection Pool
	pgPool, err := database.NewPostgresPool(ctx, cfg.DatabaseURL)
	if err != nil {
		if strings.EqualFold(cfg.Environment, "production") {
			log.Fatalf("CRITICAL: PostgreSQL connection required in production: %v", err)
		}
		log.Printf("⚠️  PostgreSQL connection failed (%v). Running in local memory fallback.", err)
	} else {
		defer pgPool.Close()
		log.Printf("✅ Connected to PostgreSQL pool")
	}

	// 2. Initialize Redis Client
	redisClient, err := database.NewRedisClient(ctx, cfg.RedisURL, cfg.RedisPassword)
	if err != nil {
		log.Printf("⚠️  Redis connection failed (%v). Rate limiting will use fail-open/in-memory cache.", err)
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
	idemStore := idempotency.NewStore(redisClient)

	notifyService, err := notify.NewOTPNotifier(notify.Options{
		Provider:     cfg.OTPProvider,
		EmailFrom:    cfg.EmailFrom,
		ResendAPIKey: cfg.ResendAPIKey,
		SMTPHost:     cfg.SMTPHost,
		SMTPPort:     cfg.SMTPPort,
		SMTPUser:     cfg.SMTPUser,
		SMTPPass:     cfg.SMTPPass,
	})
	if err != nil {
		log.Fatalf("CRITICAL: Failed to initialize OTP notification provider (%s): %v", cfg.OTPProvider, err)
	}
	log.Printf("✅ OTP Provider configured: %s", cfg.OTPProvider)

	// 4. Initialize Repositories (Postgres with In-Memory fallback for instant local dev)
	var userRepo domain.UserRepository
	var tokenRepo domain.TokenRepository
	var otpRepo domain.OTPRepository
	var ingestKeyRepo domain.IngestKeyRepository

	if pgPool != nil {
		userRepo = repository.NewPostgresUserRepository(pgPool)
		tokenRepo = repository.NewPostgresTokenRepository(pgPool)
		otpRepo = repository.NewPostgresOTPRepository(pgPool)
		ingestKeyRepo = repository.NewPostgresIngestKeyRepository(pgPool)
		log.Println("✅ Storage: Backed by PostgreSQL Database")
	} else {
		userRepo = memStore
		tokenRepo = memStore
		otpRepo = memStore
		ingestKeyRepo = memStore
		log.Println("🚀 Storage: Using High-Speed In-Memory Store (Instant testing mode without DB setup)")
	}

	// 5. Initialize Auth Use Cases & Handler
	signupUC := usecase.NewSignupUseCase(userRepo, tokenRepo, hasher, tokenService)
	loginUC := usecase.NewLoginUseCase(userRepo, tokenRepo, hasher, tokenService)
	tokenUC := usecase.NewTokenUseCase(tokenRepo, userRepo, tokenService)
	otpUC := usecase.NewOTPUseCase(otpRepo, notifyService)
	mpinUC := usecase.NewMpinUseCase(userRepo, tokenRepo, otpRepo, hasher)

	authHandler := authHttp.NewAuthHandler(
		signupUC,
		loginUC,
		tokenUC,
		otpUC,
		mpinUC,
		userRepo,
		sessionCache,
	)
	authHandler.SetIdempotencyStore(idemStore)

	// 6. Configure Chi Router
	r := chi.NewRouter()
	r.Use(logger.CorrelationIDMiddleware)
	r.Use(logger.RequestLoggerMiddleware(appLogger))
	r.Use(logger.RecovererMiddleware(appLogger))
	r.Use(chiMiddleware.Compress(5))

	r.Use(cors.Handler(cors.Options{
		AllowedOrigins:   cfg.CORSAllowedOrigins,
		AllowedMethods:   []string{"GET", "POST", "PUT", "DELETE", "OPTIONS", "PATCH"},
		AllowedHeaders:   []string{"Accept", "Authorization", "Content-Type", "X-CSRF-Token", "X-Ingest-Key", idempotency.HeaderKey, logger.HeaderCorrelationID, logger.HeaderRequestID},
		ExposedHeaders:   []string{"Link", "Set-Cookie", "Content-Disposition", "X-Export-Row-Count", idempotency.HeaderReplay, logger.HeaderCorrelationID},
		AllowCredentials: true,
		MaxAge:           300,
	}))

	// Liveness probe (/health)
	r.Get("/health", func(w http.ResponseWriter, r *http.Request) {
		response.JSON(w, http.StatusOK, "Service is healthy", map[string]string{
			"status":      "UP",
			"environment": cfg.Environment,
			"timestamp":   time.Now().UTC().Format(time.RFC3339),
			"version":     "1.0.0",
		}, nil)
	})

	// Readiness probe (/ready) verifies database & Redis connectivity
	r.Get("/ready", func(w http.ResponseWriter, r *http.Request) {
		probeCtx, probeCancel := context.WithTimeout(r.Context(), 2*time.Second)
		defer probeCancel()

		deps := map[string]string{}
		ready := true

		if pgPool != nil {
			if err := pgPool.Ping(probeCtx); err != nil {
				deps["postgres"] = "DOWN"
				ready = false
			} else {
				deps["postgres"] = "UP"
			}
		} else if strings.EqualFold(cfg.Environment, "production") {
			deps["postgres"] = "DOWN"
			ready = false
		} else {
			deps["postgres"] = "IN_MEMORY_FALLBACK"
		}

		if redisClient != nil {
			if err := redisClient.Ping(probeCtx).Err(); err != nil {
				deps["redis"] = "DEGRADED"
			} else {
				deps["redis"] = "UP"
			}
		} else {
			deps["redis"] = "IN_MEMORY_FALLBACK"
		}

		payload := map[string]any{
			"status":       "READY",
			"dependencies": deps,
			"timestamp":    time.Now().UTC().Format(time.RFC3339),
		}
		if !ready {
			payload["status"] = response.CodeNotReady
			response.Error(w, http.StatusServiceUnavailable, response.CodeNotReady, response.MsgServiceNotReady, payload)
			return
		}
		response.JSON(w, http.StatusOK, "Service is ready", payload, nil)
	})

	// 7. Mount Auth Endpoints
	authHttp.RegisterAuthRoutes(r, authHandler, tokenService, limiter, sessionCache)

	// 8. Mount Transaction & Ledger Endpoints
	var (
		txRepoIF   txDomain.TransactionRepository
		accRepoIF  txDomain.AccountRepository
		catRepoIF  txDomain.CategoryRepository
		budRepoIF  txDomain.BudgetRepository
		anaRepoIF  txDomain.AnalyticsRepository
		profRepoIF txDomain.ProfileRepository
		notRepoIF  txDomain.NotificationRepository
		pushRepoIF txDomain.PushTokenRepository
		splitRepIF txDomain.SplitContactRepository
		bugRepIF   txDomain.BugReportRepository
		refRepIF   txDomain.ReferenceRepository
		recRepIF   txDomain.RecurringRepository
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
		pushRepoIF = pgRepos.PushTokenRepo
		splitRepIF = pgRepos.SplitContactRepo
		bugRepIF = pgRepos.BugReportRepo
		refRepIF = pgRepos.ReferenceRepo
		recRepIF = pgRepos.RecurringRepo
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
		pushRepoIF = memRepos.PushTokenRepo
		splitRepIF = memRepos.SplitContactRepo
		bugRepIF = memRepos.BugReportRepo
		refRepIF = memRepos.ReferenceRepo
		recRepIF = memRepos.RecurringRepo
		uowIF = memRepos.UnitOfWork
		log.Println("🚀 Ledger Storage: Using High-Speed In-Memory Store")
	}

	txUC := txUsecase.NewTransactionUseCase(txRepoIF, accRepoIF, catRepoIF)
	txUC.SetUnitOfWork(uowIF)
	txUC.SetRecurringRepository(recRepIF)
	txUC.SetNotificationDependencies(budRepoIF, notRepoIF)
	accountUC := txUsecase.NewAccountUseCase(accRepoIF)
	categoryUC := txUsecase.NewCategoryUseCase(catRepoIF)
	budgetUC := txUsecase.NewBudgetUseCase(budRepoIF, catRepoIF)
	analyticsUC := txUsecase.NewAnalyticsUseCase(anaRepoIF, profRepoIF, notRepoIF)
	analyticsUC.SetReferenceRepository(refRepIF)
	smsUC := txUsecase.NewSmsIngestUseCase(txRepoIF, accRepoIF, catRepoIF)
	smsUC.SetRecurringRepository(recRepIF)
	smsUC.SetUnitOfWork(uowIF)
	smsUC.SetProfileRepository(profRepoIF)
	smsUC.SetBudgetRepository(budRepoIF)
	smsUC.SetNotificationRepository(notRepoIF)
	splitUC := txUsecase.NewSplitUseCase(splitRepIF, txRepoIF, accRepoIF, uowIF)
	complianceUC := txUsecase.NewComplianceUseCase(txRepoIF, accRepoIF, catRepoIF, budRepoIF, profRepoIF, splitRepIF, bugRepIF, uowIF)
	reportExportUC := txUsecase.NewReportExportUseCase(txRepoIF, accRepoIF, catRepoIF, splitRepIF, userRepo)
	recurringUC := txUsecase.NewRecurringUseCase(recRepIF, uowIF)
	statementImportUC := txUsecase.NewStatementImportUseCase(txRepoIF, accRepoIF, recRepIF)

	txHandler := txHttp.NewTransactionHandler(txUC, accountUC, categoryUC, budgetUC, analyticsUC, smsUC)
	txHandler.SetSplitUseCase(splitUC)
	txHandler.SetComplianceUseCase(complianceUC)
	txHandler.SetReportExportUseCase(reportExportUC)
	txHandler.SetRecurringUseCase(recurringUC)
	txHandler.SetStatementImportUseCase(statementImportUC)
	txHandler.SetRateLimiter(limiter)
	txHandler.SetIdempotencyStore(idemStore)
	txHandler.SetIngestKeyRepository(ingestKeyRepo)
	txHandler.SetUserRepository(userRepo)
	txHandler.SetPushTokenRepository(pushRepoIF)
	txHttp.RegisterTransactionRoutes(r, txHandler, tokenService, sessionCache)

	// 9. Start HTTP Server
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
		log.Printf("🚀 Finance Tracker API Server listening on http://localhost:%s", cfg.Port)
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
