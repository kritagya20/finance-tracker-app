package http

import (
	"time"

	"github.com/go-chi/chi/v5"
	authDomain "github.com/kritagyasingh/finance-tracker-backend/internal/auth/domain"
	authHttp "github.com/kritagyasingh/finance-tracker-backend/internal/auth/delivery/http"
)

// RegisterTransactionRoutes mounts all transaction, ledger, account, budget, and analytics endpoints.
func RegisterTransactionRoutes(
	r chi.Router,
	handler *TransactionHandler,
	tokenService authDomain.TokenService,
	sessionCache authDomain.SessionCache,
) {
	// Public static reference catalog endpoint (dropdowns, currencies, bank parsers, support FAQs)
	r.Group(func(public chi.Router) {
		public.Use(authHttp.SecurityHeadersMiddleware)
		public.Get("/api/v1/reference/bootstrap", handler.HandleGetReferenceBootstrap)
	})

	// Protected subrouter wrapping all endpoints with JWT auth
	r.Group(func(protected chi.Router) {
		protected.Use(authHttp.SecurityHeadersMiddleware)
		protected.Use(authHttp.AuthMiddleware(tokenService, sessionCache))

		// 1. Transactions
		protected.Route("/api/v1/transactions", func(txRouter chi.Router) {
			txRouter.Post("/", handler.HandleCreateTransaction)
			txRouter.Post("/batch", handler.HandleBatchCreateTransactions)
			txRouter.Get("/", handler.HandleListTransactions)
			txRouter.Get("/{id}", handler.HandleGetTransaction)
			txRouter.Put("/{id}", handler.HandleUpdateTransaction)
			txRouter.Delete("/{id}", handler.HandleDeleteTransaction)
		})

		// 2. Accounts
		protected.Route("/api/v1/accounts", func(accRouter chi.Router) {
			accRouter.Post("/", handler.HandleCreateAccount)
			accRouter.Get("/", handler.HandleListAccounts)
			accRouter.Get("/{id}", handler.HandleGetAccount)
			accRouter.Put("/{id}", handler.HandleUpdateAccount)
			accRouter.Delete("/{id}", handler.HandleDeleteAccount)
		})

		// 3. Categories
		protected.Route("/api/v1/categories", func(catRouter chi.Router) {
			catRouter.Post("/", handler.HandleCreateCategory)
			catRouter.Get("/", handler.HandleListCategories)
			catRouter.Get("/{id}", handler.HandleGetCategory)
			catRouter.Put("/{id}", handler.HandleUpdateCategory)
			catRouter.Delete("/{id}", handler.HandleDeleteCategory)
		})

		// 4. Budgets
		protected.Route("/api/v1/budgets", func(bRouter chi.Router) {
			bRouter.Post("/", handler.HandleUpsertBudget)
			bRouter.Get("/", handler.HandleListBudgets)
			bRouter.Delete("/{id}", handler.HandleDeleteBudget)
		})

		// 5. Analytics
		protected.Route("/api/v1/analytics", func(anaRouter chi.Router) {
			anaRouter.Get("/summary", handler.HandleGetSummary)
			anaRouter.Get("/cashflow", handler.HandleGetCashFlow)
			anaRouter.Get("/category-spend", handler.HandleGetCategorySpend)
			anaRouter.Get("/merchants", handler.HandleGetTopMerchants)
			anaRouter.Get("/daily", handler.HandleGetDailySpend)
			anaRouter.Get("/needs-wants", handler.HandleGetNeedsWants)
			anaRouter.Get("/velocity", handler.HandleGetVelocity)
		})

		// 6. Financial Profile & Backup Compliance
		protected.Route("/api/v1/profile", func(profRouter chi.Router) {
			profRouter.Get("/", handler.HandleGetProfile)
			profRouter.Put("/", handler.HandleUpdateProfile)
			profRouter.Get("/export", handler.HandleExportBackup)
			profRouter.Post("/import", handler.HandleImportBackup)
		})

		// 10. Support & Bug Reports
		protected.Route("/api/v1/support", func(supRouter chi.Router) {
			supRouter.Get("/bug-reports", handler.HandleListBugReports)
			supRouter.Post("/bug-reports", handler.HandleSubmitBugReport)
		})

		// 7. Notifications
		protected.Route("/api/v1/notifications", func(notifRouter chi.Router) {
			notifRouter.Get("/", handler.HandleListNotifications)
			notifRouter.Post("/", handler.HandleCreateNotification)
			notifRouter.Put("/{id}/read", handler.HandleMarkNotificationRead)
			notifRouter.Put("/read-all", handler.HandleMarkAllNotificationsRead)
			notifRouter.Delete("/{id}", handler.HandleDeleteNotification)
			notifRouter.Delete("/", handler.HandleClearAllNotifications)
		})

		// 8. SMS Ingestion
		protected.Route("/api/v1/sms", func(smsRouter chi.Router) {
			smsRouter.Post("/ingest", handler.HandleIngestSMS)
		})

		// 9. Peer Splits & Settlements
		protected.Route("/api/v1/splits", func(splitRouter chi.Router) {
			splitRouter.Post("/contacts", handler.HandleCreateSplitContact)
			splitRouter.Get("/contacts", handler.HandleListSplitContacts)
			splitRouter.Put("/contacts/{id}", handler.HandleUpdateSplitContact)
			splitRouter.Delete("/contacts/{id}", handler.HandleDeleteSplitContact)
			splitRouter.Get("/ledgers", handler.HandleGetContactLedgers)
			splitRouter.Post("/settle", handler.HandleSettleContact)
		})

		// 11. Bank-Grade Financial Statement Exports (.xlsx & .pdf)
		exportRateLimit := authHttp.UserRateLimitMiddleware(handler.rateLimiter, 5, time.Minute, "report_export")
		protected.Route("/api/v1/reports", func(repRouter chi.Router) {
			repRouter.Post("/preview", handler.HandlePreviewReport)
			repRouter.With(exportRateLimit).Post("/export", handler.HandleExportReport)
		})

		// 12. Recurring Series & Cumulative Groups
		protected.Route("/api/v1/recurring", func(recRouter chi.Router) {
			recRouter.Get("/", handler.HandleListRecurringSeries)
			recRouter.Post("/", handler.HandleCreateRecurringSeries)
			recRouter.Get("/{id}", handler.HandleGetRecurringSeries)
			recRouter.Put("/{id}", handler.HandleUpdateRecurringSeries)
			recRouter.Delete("/{id}", handler.HandleDeleteRecurringSeries)
			recRouter.Post("/{id}/backfill", handler.HandleBackfillRecurringSeries)
		})

		// 13. Stateless Bank Statement Upload & Parse (Excel .xlsx/.xls & CSV)
		statementRateLimit := authHttp.UserRateLimitMiddleware(handler.rateLimiter, 15, time.Minute, "statement_parse")
		protected.Route("/api/v1/statements", func(stmtRouter chi.Router) {
			stmtRouter.With(statementRateLimit).Post("/parse", handler.HandleParseStatement)
		})
	})
}
