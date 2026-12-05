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
	txUC.SetUnitOfWork(repos.UnitOfWork)
	accUC := txUsecase.NewAccountUseCase(repos.AccountRepo)
	catUC := txUsecase.NewCategoryUseCase(repos.CategoryRepo)
	budgetUC := txUsecase.NewBudgetUseCase(repos.BudgetRepo, repos.CategoryRepo)
	analyticsUC := txUsecase.NewAnalyticsUseCase(repos.AnalyticsRepo, repos.ProfileRepo, repos.NotificationRepo)
	smsUC := txUsecase.NewSmsIngestUseCase(repos.TransactionRepo, repos.AccountRepo, repos.CategoryRepo)
	splitUC := txUsecase.NewSplitUseCase(repos.SplitContactRepo, repos.TransactionRepo, repos.AccountRepo, repos.UnitOfWork)
	complianceUC := txUsecase.NewComplianceUseCase(
		repos.TransactionRepo, repos.AccountRepo, repos.CategoryRepo, repos.BudgetRepo,
		repos.ProfileRepo, repos.SplitContactRepo, repos.BugReportRepo, repos.UnitOfWork,
	)

	handler := txHttp.NewTransactionHandler(txUC, accUC, catUC, budgetUC, analyticsUC, smsUC)
	handler.SetSplitUseCase(splitUC)
	handler.SetComplianceUseCase(complianceUC)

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
	r, tokenService, _, token := setupTestRouter()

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

	// 8. Peer Splits CRUD + Settle Up + IDOR Isolation (Milestone 2)
	contactPayload, _ := json.Marshal(txHttp.CreateSplitContactRequestDTO{
		Name:              "Rohan",
		IsDefaultFlatmate: true,
	})
	cReq := httptest.NewRequest(http.MethodPost, "/api/v1/splits/contacts", bytes.NewReader(contactPayload))
	cReq.Header.Set("Authorization", "Bearer "+token)
	cReq.Header.Set("Content-Type", "application/json")
	cRec := httptest.NewRecorder()
	r.ServeHTTP(cRec, cReq)
	if cRec.Code != http.StatusCreated {
		t.Fatalf("expected status 201 for split contact creation, got %d: %s", cRec.Code, cRec.Body.String())
	}
	var cResp response.ResponseEnvelope
	_ = json.Unmarshal(cRec.Body.Bytes(), &cResp)
	contactID := uuid.MustParse(cResp.Data.(map[string]interface{})["id"].(string))

	personalShare := domain.IntegerMoney(50000)
	splitTxPayload, _ := json.Marshal(txHttp.CreateTransactionRequestDTO{
		AccountID:           accID,
		CategoryID:          txRepo.CatDiningID,
		Type:                domain.TypeExpense,
		Amount:              100000,
		MerchantName:        "Flatmate Dinner",
		PersonalShareAmount: &personalShare,
		PeerSplits: []domain.PeerSplitAllocation{
			{
				ContactID:   contactID,
				ContactName: "Rohan",
				Direction:   domain.PeerDirOwedToYou,
				OwedAmount:  50000,
			},
		},
	})
	stxReq := httptest.NewRequest(http.MethodPost, "/api/v1/transactions", bytes.NewReader(splitTxPayload))
	stxReq.Header.Set("Authorization", "Bearer "+token)
	stxReq.Header.Set("Content-Type", "application/json")
	stxRec := httptest.NewRecorder()
	r.ServeHTTP(stxRec, stxReq)
	if stxRec.Code != http.StatusCreated {
		t.Fatalf("expected status 201 for split transaction creation, got %d: %s", stxRec.Code, stxRec.Body.String())
	}
	var stxResp response.ResponseEnvelope
	_ = json.Unmarshal(stxRec.Body.Bytes(), &stxResp)
	splitTxID := stxResp.Data.(map[string]interface{})["id"].(string)

	// Settle partial ₹200
	settleBody, _ := json.Marshal(txHttp.SettleContactRequestDTO{
		ContactID:   contactID,
		AccountID:   accID,
		AmountPaise: 20000,
	})
	settleReq := httptest.NewRequest(http.MethodPost, "/api/v1/splits/settle", bytes.NewReader(settleBody))
	settleReq.Header.Set("Authorization", "Bearer "+token)
	settleReq.Header.Set("Content-Type", "application/json")
	settleRec := httptest.NewRecorder()
	r.ServeHTTP(settleRec, settleReq)
	if settleRec.Code != http.StatusOK {
		t.Fatalf("expected status 200 for settle, got %d: %s", settleRec.Code, settleRec.Body.String())
	}

	// Attempt to delete settled transaction -> 409 Conflict (SETTLED_TRANSACTION_LOCKED)
	delReq := httptest.NewRequest(http.MethodDelete, "/api/v1/transactions/"+splitTxID, nil)
	delReq.Header.Set("Authorization", "Bearer "+token)
	delRec := httptest.NewRecorder()
	r.ServeHTTP(delRec, delReq)
	if delRec.Code != http.StatusConflict {
		t.Fatalf("expected 409 Conflict deleting settled transaction, got %d: %s", delRec.Code, delRec.Body.String())
	}

	// IDOR: different user cannot read first user's accounts
	otherUser := &authDomain.User{ID: uuid.New(), Name: "Other", Email: "other@example.com", Mobile: "+919999999999", IsActive: true, IsVerified: true}
	otherToken, _, _ := tokenService.GenerateAccessToken(otherUser)
	idorReq := httptest.NewRequest(http.MethodGet, "/api/v1/accounts/"+accIDStr, nil)
	idorReq.Header.Set("Authorization", "Bearer "+otherToken)
	idorRec := httptest.NewRecorder()
	r.ServeHTTP(idorRec, idorReq)
	if idorRec.Code != http.StatusNotFound {
		t.Fatalf("expected 404 NotFound for cross-tenant account access, got %d", idorRec.Code)
	}

	// 9. Support Bug Report with Automatic PII Redaction
	bugBody, _ := json.Marshal(txHttp.SubmitBugReportRequestDTO{
		Title:       "Sync issue for user@example.com",
		Description: "Call +919876543210 failed with UTR 839201938291 and token eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxIn0.sig",
	})
	bugReq := httptest.NewRequest(http.MethodPost, "/api/v1/support/bug-reports", bytes.NewReader(bugBody))
	bugReq.Header.Set("Authorization", "Bearer "+token)
	bugReq.Header.Set("Content-Type", "application/json")
	bugRec := httptest.NewRecorder()
	r.ServeHTTP(bugRec, bugReq)
	if bugRec.Code != http.StatusCreated {
		t.Fatalf("expected status 201 for bug report, got %d: %s", bugRec.Code, bugRec.Body.String())
	}
	var bugResp response.ResponseEnvelope
	_ = json.Unmarshal(bugRec.Body.Bytes(), &bugResp)
	bugData := bugResp.Data.(map[string]interface{})
	titleStr := bugData["title"].(string)
	descStr := bugData["description"].(string)
	if bytes.Contains([]byte(titleStr), []byte("user@example.com")) || bytes.Contains([]byte(descStr), []byte("9876543210")) || bytes.Contains([]byte(descStr), []byte("eyJ")) {
		t.Fatalf("expected PII to be redacted from bug report, got title=%q desc=%q", titleStr, descStr)
	}

	// 10. Backup Export & Idempotent Import
	expReq := httptest.NewRequest(http.MethodGet, "/api/v1/profile/export", nil)
	expReq.Header.Set("Authorization", "Bearer "+token)
	expRec := httptest.NewRecorder()
	r.ServeHTTP(expRec, expReq)
	if expRec.Code != http.StatusOK {
		t.Fatalf("expected status 200 for backup export, got %d", expRec.Code)
	}
	var expResp struct {
		Data domain.ProfileExportBundle `json:"data"`
	}
	_ = json.Unmarshal(expRec.Body.Bytes(), &expResp)
	expBytes, _ := json.Marshal(expResp.Data)

	// Re-importing same bundle into same account should skip duplicates cleanly
	impReq := httptest.NewRequest(http.MethodPost, "/api/v1/profile/import", bytes.NewReader(expBytes))
	impReq.Header.Set("Authorization", "Bearer "+token)
	impReq.Header.Set("Content-Type", "application/json")
	impRec := httptest.NewRecorder()
	r.ServeHTTP(impRec, impReq)
	if impRec.Code != http.StatusOK {
		t.Fatalf("expected status 200 for backup import, got %d: %s", impRec.Code, impRec.Body.String())
	}
	var impResp response.ResponseEnvelope
	_ = json.Unmarshal(impRec.Body.Bytes(), &impResp)
	impData := impResp.Data.(map[string]interface{})
	if impData["skipped_duplicates"].(float64) < 1 {
		t.Fatalf("expected duplicate transactions/accounts to be skipped, got %v", impData)
	}
}
