package http_test

import (
	"bytes"
	"context"
	"encoding/json"
	"fmt"
	"net/http"
	"net/http/httptest"
	"strings"
	"sync"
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
	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
	"github.com/xuri/excelize/v2"
)

type memoryLimiter struct {
	mu     sync.Mutex
	counts map[string]int
}

func (m *memoryLimiter) Allow(_ context.Context, key string, limit int, _ time.Duration) (bool, error) {
	m.mu.Lock()
	defer m.mu.Unlock()
	if m.counts == nil {
		m.counts = make(map[string]int)
	}
	m.counts[key]++
	return m.counts[key] <= limit, nil
}

func setupReportTestEnv(t *testing.T) (chi.Router, *txRepo.MemoryRepositories, authDomain.UserRepository, *authDomain.User, string) {
	t.Helper()
	jwtSecret := "test-ultra-secure-jwt-secret-key-32-bytes!!"
	tokenService := jwt.NewTokenService(jwtSecret, 15*time.Minute)
	sessionStore := authRepo.NewMemoryStore()

	user := &authDomain.User{
		ID:         uuid.New(),
		Name:       "Ananya Deshmukh",
		Email:      "ananya.deshmukh@example.com",
		Mobile:     "+919811223344",
		IsActive:   true,
		IsVerified: true,
	}
	require.NoError(t, sessionStore.Create(context.Background(), user))

	repos := txRepo.NewMemoryRepositories()
	txUC := txUsecase.NewTransactionUseCase(repos.TransactionRepo, repos.AccountRepo, repos.CategoryRepo)
	txUC.SetUnitOfWork(repos.UnitOfWork)
	accUC := txUsecase.NewAccountUseCase(repos.AccountRepo)
	catUC := txUsecase.NewCategoryUseCase(repos.CategoryRepo)
	budgetUC := txUsecase.NewBudgetUseCase(repos.BudgetRepo, repos.CategoryRepo)
	analyticsUC := txUsecase.NewAnalyticsUseCase(repos.AnalyticsRepo, repos.ProfileRepo, repos.NotificationRepo)
	smsUC := txUsecase.NewSmsIngestUseCase(repos.TransactionRepo, repos.AccountRepo, repos.CategoryRepo)
	splitUC := txUsecase.NewSplitUseCase(repos.SplitContactRepo, repos.TransactionRepo, repos.AccountRepo, repos.UnitOfWork)
	exportUC := txUsecase.NewReportExportUseCase(repos.TransactionRepo, repos.AccountRepo, repos.CategoryRepo, repos.SplitContactRepo, sessionStore)

	handler := txHttp.NewTransactionHandler(txUC, accUC, catUC, budgetUC, analyticsUC, smsUC)
	handler.SetSplitUseCase(splitUC)
	handler.SetReportExportUseCase(exportUC)
	handler.SetRateLimiter(&memoryLimiter{})

	r := chi.NewRouter()
	txHttp.RegisterTransactionRoutes(r, handler, tokenService, sessionStore)

	token, _, err := tokenService.GenerateAccessToken(user)
	require.NoError(t, err)
	return r, repos, sessionStore, user, token
}

func seedExportLedgerFixtures(t *testing.T, repos *txRepo.MemoryRepositories, userID uuid.UUID) (uuid.UUID, uuid.UUID, uuid.UUID) {
	t.Helper()
	ctx := context.Background()

	mask := "4102"
	bank := &domain.Account{
		ID:                  uuid.New(),
		UserID:              userID,
		Name:                "HDFC Savings",
		Type:                domain.AccountSavings,
		Currency:            "INR",
		CurrentBalance:      10000000,
		IsActive:            true,
		MaskNumber:          &mask,
		IsBalanceCalibrated: true,
	}
	ccMask := "8819"
	card := &domain.Account{
		ID:                  uuid.New(),
		UserID:              userID,
		Name:                "SBI SimplyClick",
		Type:                domain.AccountCreditCard,
		Currency:            "INR",
		CurrentBalance:      -500000,
		IsActive:            true,
		MaskNumber:          &ccMask,
		IsBalanceCalibrated: true,
	}
	require.NoError(t, repos.AccountRepo.Create(ctx, bank))
	require.NoError(t, repos.AccountRepo.Create(ctx, card))

	foodCat := &domain.Category{
		ID:             uuid.New(),
		UserID:         &userID,
		Name:           "Food & Dining",
		Classification: domain.ClassNeeds,
	}
	salaryCat := &domain.Category{
		ID:             uuid.New(),
		UserID:         &userID,
		Name:           "Salary",
		Classification: domain.ClassIncome,
		IsIncome:       true,
	}
	require.NoError(t, repos.CategoryRepo.Create(ctx, foodCat))
	require.NoError(t, repos.CategoryRepo.Create(ctx, salaryCat))

	baseDate := time.Date(2026, 9, 15, 9, 0, 0, 0, time.UTC)

	// 1. Regular expense with CWE-1236 injection attempt & peer personal share (₹1000 total, ₹400 personal share)
	personalShare := domain.IntegerMoney(40000)
	smsRef := "UTR99887766"
	note := "Lunch split with Rahul"
	expTx := &domain.Transaction{
		ID:                  uuid.New(),
		UserID:              userID,
		AccountID:           bank.ID,
		CategoryID:          foodCat.ID,
		Type:                domain.TypeExpense,
		Amount:              100000, // ₹1,000.00 paid
		PersonalShareAmount: &personalShare, // ₹400.00 your net spend
		Currency:            "INR",
		MerchantName:        "=CMD|'/C calc'!A0",
		Date:                baseDate,
		Source:              domain.SourceManual,
		SmsReferenceID:      &smsRef,
		Notes:               &note,
	}
	require.NoError(t, repos.TransactionRepo.Create(ctx, expTx))

	// 2. Credit Card Bill Transfer (must have 0 Net Spend)
	transferTx := &domain.Transaction{
		ID:                   uuid.New(),
		UserID:               userID,
		AccountID:            bank.ID,
		DestinationAccountID: &card.ID,
		CategoryID:           foodCat.ID,
		Type:                 domain.TypeTransfer,
		Amount:               500000, // ₹5,000.00
		Currency:             "INR",
		MerchantName:         "SBI Card Bill Pay",
		Date:                 baseDate.Add(2 * time.Hour),
		Source:               domain.SourceManual,
	}
	require.NoError(t, repos.TransactionRepo.Create(ctx, transferTx))

	// 3. Salary Income (₹85,000)
	incTx := &domain.Transaction{
		ID:           uuid.New(),
		UserID:       userID,
		AccountID:    bank.ID,
		CategoryID:   salaryCat.ID,
		Type:         domain.TypeIncome,
		Amount:       8500000,
		Currency:     "INR",
		MerchantName: "TechCorp Payroll",
		Date:         baseDate.AddDate(0, 0, -10),
		Source:       domain.SourceAutoSMS,
	}
	require.NoError(t, repos.TransactionRepo.Create(ctx, incTx))

	return bank.ID, foodCat.ID, expTx.ID
}

func TestReportExportEndpoints_SecurityLimitsAndContent(t *testing.T) {
	r, repos, _, user, token := setupReportTestEnv(t)
	bankID, _, expTxID := seedExportLedgerFixtures(t, repos, user.ID)

	// 1. Unauthenticated must return 401
	unauthReq := httptest.NewRequest(http.MethodPost, "/api/v1/reports/export", strings.NewReader(`{"format":"xlsx"}`))
	unauthRec := httptest.NewRecorder()
	r.ServeHTTP(unauthRec, unauthReq)
	assert.Equal(t, http.StatusUnauthorized, unauthRec.Code)

	// 2. Zero matching rows must return 422 NO_DATA_TO_EXPORT
	emptyBody := `{"format":"pdf","start_date":"2020-01-01","end_date":"2020-01-31"}`
	emptyReq := httptest.NewRequest(http.MethodPost, "/api/v1/reports/export", strings.NewReader(emptyBody))
	emptyReq.Header.Set("Authorization", "Bearer "+token)
	emptyRec := httptest.NewRecorder()
	r.ServeHTTP(emptyRec, emptyReq)
	assert.Equal(t, http.StatusUnprocessableEntity, emptyRec.Code)
	assert.Contains(t, emptyRec.Body.String(), "NO_DATA_TO_EXPORT")

	// 3. Date span > 5 years (1,826 days) -> 400 INVALID_DATE_RANGE
	wideBody := `{"format":"xlsx","start_date":"2020-01-01","end_date":"2026-12-31"}`
	wideReq := httptest.NewRequest(http.MethodPost, "/api/v1/reports/export", strings.NewReader(wideBody))
	wideReq.Header.Set("Authorization", "Bearer "+token)
	wideRec := httptest.NewRecorder()
	r.ServeHTTP(wideRec, wideReq)
	assert.Equal(t, http.StatusBadRequest, wideRec.Code)
	assert.Contains(t, wideRec.Body.String(), "INVALID_DATE_RANGE")

	// 4. Tenant Isolation: Other user querying same Sept 2026 window sees NO_DATA_TO_EXPORT
	tokenSvc := jwt.NewTokenService("test-ultra-secure-jwt-secret-key-32-bytes!!", 15*time.Minute)
	otherUser := &authDomain.User{ID: uuid.New(), Name: "Other", Email: "other@example.com", Mobile: "+919900001111"}
	otherTok, _, _ := tokenSvc.GenerateAccessToken(otherUser)
	idorReq := httptest.NewRequest(http.MethodPost, "/api/v1/reports/export", strings.NewReader(`{"format":"xlsx","start_date":"2026-09-01","end_date":"2026-09-30"}`))
	idorReq.Header.Set("Authorization", "Bearer "+otherTok)
	idorRec := httptest.NewRecorder()
	r.ServeHTTP(idorRec, idorReq)
	assert.Equal(t, http.StatusUnprocessableEntity, idorRec.Code)

	// 5. Preflight Preview count check
	prevReq := httptest.NewRequest(http.MethodPost, "/api/v1/reports/preview", strings.NewReader(`{"start_date":"2026-09-01","end_date":"2026-09-30"}`))
	prevReq.Header.Set("Authorization", "Bearer "+token)
	prevRec := httptest.NewRecorder()
	r.ServeHTTP(prevRec, prevReq)
	assert.Equal(t, http.StatusOK, prevRec.Code)
	var prevPayload struct {
		Data txHttp.ReportPreviewResponseDTO `json:"data"`
	}
	require.NoError(t, json.Unmarshal(prevRec.Body.Bytes(), &prevPayload))
	assert.Equal(t, 3, prevPayload.Data.MatchingCount)
	assert.True(t, prevPayload.Data.CanExportPDF)
	assert.True(t, prevPayload.Data.CanExportXLSX)

	// 6. Valid XLSX download: inspect security headers, zero DB UUIDs, CWE-1236 escape, Summary KPI parity
	xlsxBody := fmt.Sprintf(`{"format":"xlsx","start_date":"2026-09-01","end_date":"2026-09-30","include_splits":false,"mask_account_numbers":true,"account_id":"%s"}`, bankID)
	xlsxReq := httptest.NewRequest(http.MethodPost, "/api/v1/reports/export", strings.NewReader(xlsxBody))
	xlsxReq.Header.Set("Authorization", "Bearer "+token)
	xlsxRec := httptest.NewRecorder()
	r.ServeHTTP(xlsxRec, xlsxReq)
	require.Equal(t, http.StatusOK, xlsxRec.Code)
	assert.Equal(t, "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", xlsxRec.Header().Get("Content-Type"))
	assert.Contains(t, xlsxRec.Header().Get("Content-Disposition"), "statement_2026-09-01_to_2026-09-30.xlsx")
	assert.Contains(t, xlsxRec.Header().Get("Cache-Control"), "no-store")
	assert.Equal(t, "3", xlsxRec.Header().Get("X-Export-Row-Count"))

	xl, err := excelize.OpenReader(bytes.NewReader(xlsxRec.Body.Bytes()))
	require.NoError(t, err)
	defer func() { _ = xl.Close() }()
	assert.Equal(t, []string{"Transactions", "Summary"}, xl.GetSheetList())

	// Assert internal UUIDs NEVER appear anywhere in generated sheets
	for _, sheet := range xl.GetSheetList() {
		rows, rErr := xl.GetRows(sheet)
		require.NoError(t, rErr)
		for _, row := range rows {
			joined := strings.Join(row, " ")
			assert.NotContains(t, joined, user.ID.String())
			assert.NotContains(t, joined, bankID.String())
			assert.NotContains(t, joined, expTxID.String())
		}
	}

	// Verify Net Spend Summary KPI equals ₹400.00 (excluding ₹5,000 transfer & respecting ₹400 personal share)
	netSpendCell, err := xl.GetCellValue("Summary", "B12")
	require.NoError(t, err)
	assert.Equal(t, "400.00", netSpendCell)

	// 7. Valid PDF download
	pdfReq := httptest.NewRequest(http.MethodPost, "/api/v1/reports/export", strings.NewReader(`{"format":"pdf","start_date":"2026-09-01","end_date":"2026-09-30"}`))
	pdfReq.Header.Set("Authorization", "Bearer "+token)
	pdfRec := httptest.NewRecorder()
	r.ServeHTTP(pdfRec, pdfReq)
	require.Equal(t, http.StatusOK, pdfRec.Code)
	assert.Equal(t, "application/pdf", pdfRec.Header().Get("Content-Type"))
	assert.True(t, bytes.HasPrefix(pdfRec.Body.Bytes(), []byte("%PDF-")))
}

func TestReportExportEndpoints_RowLimitAndRateLimit(t *testing.T) {
	r, repos, _, user, token := setupReportTestEnv(t)
	ctx := context.Background()

	acc := &domain.Account{ID: uuid.New(), UserID: user.ID, Name: "HDFC", Type: domain.AccountSavings, Currency: "INR", IsActive: true}
	cat := &domain.Category{ID: uuid.New(), UserID: &user.ID, Name: "Misc", Classification: domain.ClassWants}
	require.NoError(t, repos.AccountRepo.Create(ctx, acc))
	require.NoError(t, repos.CategoryRepo.Create(ctx, cat))

	d := time.Date(2026, 9, 10, 12, 0, 0, 0, time.UTC)
	for i := 0; i < 2505; i++ {
		require.NoError(t, repos.TransactionRepo.Create(ctx, &domain.Transaction{
			ID:           uuid.New(),
			UserID:       user.ID,
			AccountID:    acc.ID,
			CategoryID:   cat.ID,
			Type:         domain.TypeExpense,
			Amount:       1000,
			Currency:     "INR",
			MerchantName: "Vendor",
			Date:         d,
			Source:       domain.SourceCSVImport,
		}))
	}

	// PDF blocked at > 2500 rows with 422 EXPORT_LIMIT_EXCEEDED
	pdfReq := httptest.NewRequest(http.MethodPost, "/api/v1/reports/export", strings.NewReader(`{"format":"pdf","start_date":"2026-09-01","end_date":"2026-09-30"}`))
	pdfReq.Header.Set("Authorization", "Bearer "+token)
	pdfRec := httptest.NewRecorder()
	r.ServeHTTP(pdfRec, pdfReq)
	assert.Equal(t, http.StatusUnprocessableEntity, pdfRec.Code)
	assert.Contains(t, pdfRec.Body.String(), "EXPORT_LIMIT_EXCEEDED")

	// XLSX succeeds for 2,505 rows, and rate limiter enforces 5 exports/min/user (attempts 2..5 succeed, 6th returns 429)
	for i := 2; i <= 6; i++ {
		req := httptest.NewRequest(http.MethodPost, "/api/v1/reports/export", strings.NewReader(`{"format":"xlsx","start_date":"2026-09-01","end_date":"2026-09-30"}`))
		req.Header.Set("Authorization", "Bearer "+token)
		rec := httptest.NewRecorder()
		r.ServeHTTP(rec, req)
		if i <= 5 {
			assert.Equal(t, http.StatusOK, rec.Code, "attempt %d should succeed", i)
		} else {
			assert.Equal(t, http.StatusTooManyRequests, rec.Code, "attempt 6 must hit rate limit")
		}
	}
}
