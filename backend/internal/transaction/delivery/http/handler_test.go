package http_test

import (
	"bytes"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"testing"
	"time"

	"github.com/go-chi/chi/v5"
	"github.com/google/uuid"
	authDomain "github.com/kritagyasingh/finance-tracker-backend/internal/auth/domain"
	authRepo "github.com/kritagyasingh/finance-tracker-backend/internal/auth/repository"
	txHttp "github.com/kritagyasingh/finance-tracker-backend/internal/transaction/delivery/http"
	"github.com/kritagyasingh/finance-tracker-backend/internal/transaction/domain"
	txRepo "github.com/kritagyasingh/finance-tracker-backend/internal/transaction/repository"
	txUsecase "github.com/kritagyasingh/finance-tracker-backend/internal/transaction/usecase"
	"github.com/kritagyasingh/finance-tracker-backend/pkg/jwt"
	"github.com/kritagyasingh/finance-tracker-backend/pkg/response"
)

func setupTestRouter() (chi.Router, authDomain.TokenService, uuid.UUID, string) {
	jwtSecret := "test-ultra-secure-jwt-secret-key-32-bytes!!"
	tokenService := jwt.NewTokenService(jwtSecret, 15*time.Minute)
	sessionStore := authRepo.NewMemoryStore()

	repos := txRepo.NewMemoryRepositories()
	txUC := txUsecase.NewTransactionUseCase(repos.TransactionRepo, repos.AccountRepo, repos.CategoryRepo)
	accUC := txUsecase.NewAccountUseCase(repos.AccountRepo)
	catUC := txUsecase.NewCategoryUseCase(repos.CategoryRepo)
	budgetUC := txUsecase.NewBudgetUseCase(repos.BudgetRepo, repos.CategoryRepo)
	analyticsUC := txUsecase.NewAnalyticsUseCase(repos.AnalyticsRepo, repos.ProfileRepo, repos.NotificationRepo)
	smsUC := txUsecase.NewSmsIngestUseCase(repos.TransactionRepo, repos.AccountRepo, repos.CategoryRepo)

	handler := txHttp.NewTransactionHandler(txUC, accUC, catUC, budgetUC, analyticsUC, smsUC)

	r := chi.NewRouter()
	txHttp.RegisterTransactionRoutes(r, handler, tokenService, sessionStore)

	user := &authDomain.User{
		ID:         uuid.New(),
		Name:       "Test User",
		Email:      "test@example.com",
		Mobile:     "+919876543210",
		IsActive:   true,
		IsVerified: true,
	}
	token, _, _ := tokenService.GenerateAccessToken(user)

	return r, tokenService, user.ID, token
}

func TestHttpAccountAndTransactionEndpoints(t *testing.T) {
	r, _, _, token := setupTestRouter()

	// 1. Unauthorized request should return 401
	unauthReq := httptest.NewRequest(http.MethodGet, "/api/v1/accounts", nil)
	unauthRec := httptest.NewRecorder()
	r.ServeHTTP(unauthRec, unauthReq)
	if unauthRec.Code != http.StatusUnauthorized {
		t.Errorf("expected status 401 for unauthenticated request, got %d", unauthRec.Code)
	}

	// 2. Create Account (POST /api/v1/accounts)
	accPayload := txHttp.CreateAccountRequestDTO{
		Name:            "Salary Account",
		Type:            domain.AccountSavings,
		StartingBalance: 5000000, // ₹50,000
		Currency:        "INR",
	}
	accBody, _ := json.Marshal(accPayload)

	accReq := httptest.NewRequest(http.MethodPost, "/api/v1/accounts", bytes.NewReader(accBody))
	accReq.Header.Set("Authorization", "Bearer "+token)
	accReq.Header.Set("Content-Type", "application/json")
	accRec := httptest.NewRecorder()
	r.ServeHTTP(accRec, accReq)

	if accRec.Code != http.StatusCreated {
		t.Fatalf("expected status 201 for account creation, got %d: %s", accRec.Code, accRec.Body.String())
	}

	var accResp response.ResponseEnvelope
	_ = json.Unmarshal(accRec.Body.Bytes(), &accResp)
	accData := accResp.Data.(map[string]interface{})
	accIDStr := accData["id"].(string)
	accID := uuid.MustParse(accIDStr)

	// 3. List Accounts (GET /api/v1/accounts)
	listAccReq := httptest.NewRequest(http.MethodGet, "/api/v1/accounts", nil)
	listAccReq.Header.Set("Authorization", "Bearer "+token)
	listAccRec := httptest.NewRecorder()
	r.ServeHTTP(listAccRec, listAccReq)

	if listAccRec.Code != http.StatusOK {
		t.Fatalf("expected status 200 for account listing, got %d", listAccRec.Code)
	}

	// 4. Create Transaction (POST /api/v1/transactions)
	txPayload := txHttp.CreateTransactionRequestDTO{
		AccountID:    accID,
		CategoryID:   txRepo.CatDiningID,
		Type:         domain.TypeExpense,
		Amount:       49900, // ₹499.00
		MerchantName: "Zomato",
	}
	txBody, _ := json.Marshal(txPayload)

	txReq := httptest.NewRequest(http.MethodPost, "/api/v1/transactions", bytes.NewReader(txBody))
	txReq.Header.Set("Authorization", "Bearer "+token)
	txReq.Header.Set("Content-Type", "application/json")
	txRec := httptest.NewRecorder()
	r.ServeHTTP(txRec, txReq)

	if txRec.Code != http.StatusCreated {
		t.Fatalf("expected status 201 for transaction creation, got %d: %s", txRec.Code, txRec.Body.String())
	}

	// 5. List Transactions (GET /api/v1/transactions)
	listTxReq := httptest.NewRequest(http.MethodGet, "/api/v1/transactions?limit=10", nil)
	listTxReq.Header.Set("Authorization", "Bearer "+token)
	listTxRec := httptest.NewRecorder()
	r.ServeHTTP(listTxRec, listTxReq)

	if listTxRec.Code != http.StatusOK {
		t.Fatalf("expected status 200 for transaction listing, got %d", listTxRec.Code)
	}

	// 6. Ingest SMS (POST /api/v1/sms/ingest)
	smsPayload := txHttp.IngestSmsRequestDTO{
		Sender: "VK-HDFCBK",
		Body:   "Dear UPI user, Rs. 150.00 debited from A/C Ending 9999 towards TEA STALL on 21-OCT-26 Ref 8392019382",
	}
	smsBody, _ := json.Marshal(smsPayload)

	smsReq := httptest.NewRequest(http.MethodPost, "/api/v1/sms/ingest", bytes.NewReader(smsBody))
	smsReq.Header.Set("Authorization", "Bearer "+token)
	smsReq.Header.Set("Content-Type", "application/json")
	smsRec := httptest.NewRecorder()
	r.ServeHTTP(smsRec, smsReq)

	if smsRec.Code != http.StatusCreated {
		t.Fatalf("expected status 201 for SMS ingestion, got %d: %s", smsRec.Code, smsRec.Body.String())
	}

	// 7. Get Analytics Summary (GET /api/v1/analytics/summary)
	sumReq := httptest.NewRequest(http.MethodGet, "/api/v1/analytics/summary", nil)
	sumReq.Header.Set("Authorization", "Bearer "+token)
	sumRec := httptest.NewRecorder()
	r.ServeHTTP(sumRec, sumReq)

	if sumRec.Code != http.StatusOK {
		t.Fatalf("expected status 200 for summary, got %d", sumRec.Code)
	}
}
