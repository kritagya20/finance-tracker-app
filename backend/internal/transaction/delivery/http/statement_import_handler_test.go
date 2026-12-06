package http_test

import (
	"bytes"
	"context"
	"encoding/json"
	"io"
	"mime/multipart"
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
	"github.com/kritagyasingh/finance-tracker-backend/pkg/importer"
	"github.com/kritagyasingh/finance-tracker-backend/pkg/jwt"
	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
	"github.com/xuri/excelize/v2"
)

func setupStatementUploadEnv(t *testing.T) (chi.Router, *txRepo.MemoryRepositories, *authDomain.User, string, *jwt.TokenService) {
	t.Helper()
	jwtSecret := "test-ultra-secure-jwt-secret-key-32-bytes!!"
	tokenService := jwt.NewTokenService(jwtSecret, 15*time.Minute)
	sessionStore := authRepo.NewMemoryStore()

	user := &authDomain.User{
		ID:         uuid.New(),
		Name:       "Priya Nair",
		Email:      "priya.nair@example.com",
		Mobile:     "+919822334455",
		IsActive:   true,
		IsVerified: true,
	}
	require.NoError(t, sessionStore.Create(context.Background(), user))

	repos := txRepo.NewMemoryRepositories()
	txUC := txUsecase.NewTransactionUseCase(repos.TransactionRepo, repos.AccountRepo, repos.CategoryRepo)
	txUC.SetUnitOfWork(repos.UnitOfWork)
	txUC.SetRecurringRepository(repos.RecurringRepo)
	accUC := txUsecase.NewAccountUseCase(repos.AccountRepo)
	catUC := txUsecase.NewCategoryUseCase(repos.CategoryRepo)
	budgetUC := txUsecase.NewBudgetUseCase(repos.BudgetRepo, repos.CategoryRepo)
	analyticsUC := txUsecase.NewAnalyticsUseCase(repos.AnalyticsRepo, repos.ProfileRepo, repos.NotificationRepo)
	smsUC := txUsecase.NewSmsIngestUseCase(repos.TransactionRepo, repos.AccountRepo, repos.CategoryRepo)
	stmtUC := txUsecase.NewStatementImportUseCase(repos.TransactionRepo, repos.AccountRepo, repos.RecurringRepo)

	handler := txHttp.NewTransactionHandler(txUC, accUC, catUC, budgetUC, analyticsUC, smsUC)
	handler.SetStatementImportUseCase(stmtUC)
	handler.SetRateLimiter(&memoryLimiter{})

	r := chi.NewRouter()
	txHttp.RegisterTransactionRoutes(r, handler, tokenService, sessionStore)

	token, _, err := tokenService.GenerateAccessToken(user)
	require.NoError(t, err)
	return r, repos, user, token, tokenService
}

func makeMultipartReq(t *testing.T, url, fieldName, filename string, fileBytes []byte, fields map[string]string, token string) *http.Request {
	t.Helper()
	var body bytes.Buffer
	mw := multipart.NewWriter(&body)

	for k, v := range fields {
		require.NoError(t, mw.WriteField(k, v))
	}
	if fieldName != "" {
		fw, err := mw.CreateFormFile(fieldName, filename)
		require.NoError(t, err)
		_, err = io.Copy(fw, bytes.NewReader(fileBytes))
		require.NoError(t, err)
	}
	require.NoError(t, mw.Close())

	req := httptest.NewRequest(http.MethodPost, url, &body)
	req.Header.Set("Content-Type", mw.FormDataContentType())
	if token != "" {
		req.Header.Set("Authorization", "Bearer "+token)
	}
	return req
}

func TestStatementParseAndBatchImport_E2EXlsxAndReplayProtection(t *testing.T) {
	r, repos, user, token, _ := setupStatementUploadEnv(t)
	ctx := context.Background()

	acc := &domain.Account{
		ID:             uuid.New(),
		UserID:         user.ID,
		Name:           "HDFC Savings",
		Type:           domain.AccountSavings,
		Currency:       "INR",
		CurrentBalance: 1000000, // Rs 10,000
		InitialBalance: 1000000,
		IsActive:       true,
	}
	require.NoError(t, repos.AccountRepo.Create(ctx, acc))

	// Build genuine .xlsx workbook
	f := excelize.NewFile()
	defer f.Close()
	_ = f.SetCellValue("Sheet1", "A1", "Date")
	_ = f.SetCellValue("Sheet1", "B1", "Narration")
	_ = f.SetCellValue("Sheet1", "C1", "Ref No")
	_ = f.SetCellValue("Sheet1", "D1", "Withdrawal")
	_ = f.SetCellValue("Sheet1", "E1", "Deposit")
	_ = f.SetCellValue("Sheet1", "A2", "05/12/2026")
	_ = f.SetCellValue("Sheet1", "B2", "ZOMATO ORDER")
	_ = f.SetCellValue("Sheet1", "C2", "UTR-XLS-1")
	_ = f.SetCellValue("Sheet1", "D2", "499.00")
	_ = f.SetCellValue("Sheet1", "A3", "06/12/2026")
	_ = f.SetCellValue("Sheet1", "B3", "SALARY CREDIT")
	_ = f.SetCellValue("Sheet1", "C3", "UTR-XLS-2")
	_ = f.SetCellValue("Sheet1", "E3", "5000.00")
	xlsxBuf, err := f.WriteToBuffer()
	require.NoError(t, err)

	// Step 1: Parse XLSX via multipart POST /api/v1/statements/parse
	req := makeMultipartReq(t, "/api/v1/statements/parse", "file", "hdfc_dec.xlsx", xlsxBuf.Bytes(), map[string]string{
		"account_id": acc.ID.String(),
		"preset":     "AUTO",
	}, token)
	rec := httptest.NewRecorder()
	r.ServeHTTP(rec, req)
	require.Equal(t, http.StatusOK, rec.Code, rec.Body.String())

	var parseEnvelope struct {
		Data importer.ParsedStatement `json:"data"`
	}
	require.NoError(t, json.Unmarshal(rec.Body.Bytes(), &parseEnvelope))
	assert.Equal(t, "XLSX", parseEnvelope.Data.FileFormat)
	require.Len(t, parseEnvelope.Data.Rows, 2)
	assert.Equal(t, 0, parseEnvelope.Data.DuplicateCount)

	// Step 2: Confirm via POST /api/v1/transactions/batch
	batchPayload := map[string]any{
		"transactions": []map[string]any{
			{
				"account_id":       acc.ID.String(),
				"category_id":      txRepo.CatDiningID.String(),
				"type":             parseEnvelope.Data.Rows[0].Type,
				"amount":           parseEnvelope.Data.Rows[0].Amount,
				"merchant_name":    parseEnvelope.Data.Rows[0].MerchantName,
				"date":             parseEnvelope.Data.Rows[0].Date,
				"source":           "CSV_IMPORT",
				"sms_reference_id": parseEnvelope.Data.Rows[0].ReferenceID,
			},
			{
				"account_id":       acc.ID.String(),
				"category_id":      txRepo.CatSalaryID.String(),
				"type":             parseEnvelope.Data.Rows[1].Type,
				"amount":           parseEnvelope.Data.Rows[1].Amount,
				"merchant_name":    parseEnvelope.Data.Rows[1].MerchantName,
				"date":             parseEnvelope.Data.Rows[1].Date,
				"source":           "CSV_IMPORT",
				"sms_reference_id": parseEnvelope.Data.Rows[1].ReferenceID,
			},
		},
	}
	batchJSON, _ := json.Marshal(batchPayload)
	bReq := httptest.NewRequest(http.MethodPost, "/api/v1/transactions/batch", bytes.NewReader(batchJSON))
	bReq.Header.Set("Content-Type", "application/json")
	bReq.Header.Set("Authorization", "Bearer "+token)
	bRec := httptest.NewRecorder()
	r.ServeHTTP(bRec, bReq)
	require.Equal(t, http.StatusCreated, bRec.Code, bRec.Body.String())

	// Balance: 1000000 - 49900 + 500000 = 1450100
	updatedAcc, err := repos.AccountRepo.GetByID(ctx, user.ID, acc.ID)
	require.NoError(t, err)
	assert.Equal(t, domain.IntegerMoney(1450100), updatedAcc.CurrentBalance)

	// Step 3: Re-uploading the exact same XLSX marks all rows as REF_ID duplicates
	req2 := makeMultipartReq(t, "/api/v1/statements/parse", "file", "hdfc_dec.xlsx", xlsxBuf.Bytes(), map[string]string{
		"account_id": acc.ID.String(),
		"preset":     "AUTO",
	}, token)
	rec2 := httptest.NewRecorder()
	r.ServeHTTP(rec2, req2)
	require.Equal(t, http.StatusOK, rec2.Code)

	var parseEnvelope2 struct {
		Data importer.ParsedStatement `json:"data"`
	}
	require.NoError(t, json.Unmarshal(rec2.Body.Bytes(), &parseEnvelope2))
	assert.Equal(t, 2, parseEnvelope2.Data.DuplicateCount)
	assert.True(t, parseEnvelope2.Data.Rows[0].IsDuplicate)
	assert.Equal(t, "REF_ID", parseEnvelope2.Data.Rows[0].DuplicateReason)
}

func TestStatementParse_SecurityAdversarialHTTPChecks(t *testing.T) {
	r, repos, _, token, tokenService := setupStatementUploadEnv(t)
	ctx := context.Background()

	// Create a second user account for IDOR test
	victimAcc := &domain.Account{
		ID:       uuid.New(),
		UserID:   uuid.New(),
		Name:     "Victim Bank",
		Type:     domain.AccountSavings,
		Currency: "INR",
		IsActive: true,
	}
	require.NoError(t, repos.AccountRepo.Create(ctx, victimAcc))

	t.Run("Unauthenticated request blocked 401", func(t *testing.T) {
		req := makeMultipartReq(t, "/api/v1/statements/parse", "file", "s.csv", []byte("Date,Narration,Debit\n"), nil, "")
		rec := httptest.NewRecorder()
		r.ServeHTTP(rec, req)
		assert.Equal(t, http.StatusUnauthorized, rec.Code)
	})

	t.Run("PDF spoofed with .xlsx filename rejected 422", func(t *testing.T) {
		req := makeMultipartReq(t, "/api/v1/statements/parse", "file", "bank.xlsx", []byte("%PDF-1.7\nevil"), nil, token)
		rec := httptest.NewRecorder()
		r.ServeHTTP(rec, req)
		assert.Equal(t, http.StatusUnprocessableEntity, rec.Code)
		assert.Contains(t, rec.Body.String(), "PDF_NOT_SUPPORTED")
	})

	t.Run("Executable binary ELF rejected 422", func(t *testing.T) {
		req := makeMultipartReq(t, "/api/v1/statements/parse", "file", "malware.csv", []byte{0x7F, 'E', 'L', 'F', 1, 2}, nil, token)
		rec := httptest.NewRecorder()
		r.ServeHTTP(rec, req)
		assert.Equal(t, http.StatusUnprocessableEntity, rec.Code)
		assert.Contains(t, rec.Body.String(), "UNSUPPORTED_STATEMENT_FORMAT")
	})

	t.Run("Payload over 5 MB rejected 413", func(t *testing.T) {
		oversized := bytes.Repeat([]byte("X"), importer.MaxUploadBytes+512)
		req := makeMultipartReq(t, "/api/v1/statements/parse", "file", "huge.csv", oversized, nil, token)
		rec := httptest.NewRecorder()
		r.ServeHTTP(rec, req)
		assert.Equal(t, http.StatusRequestEntityTooLarge, rec.Code)
		assert.Contains(t, rec.Body.String(), "STATEMENT_TOO_LARGE")
	})

	t.Run("Cross-user IDOR account_id rejected 404", func(t *testing.T) {
		csvData := []byte("Date,Narration,Debit\n2026-12-01,COFFEE,100.00\n")
		req := makeMultipartReq(t, "/api/v1/statements/parse", "file", "s.csv", csvData, map[string]string{
			"account_id": victimAcc.ID.String(),
		}, token)
		rec := httptest.NewRecorder()
		r.ServeHTTP(rec, req)
		assert.Equal(t, http.StatusNotFound, rec.Code)
	})

	t.Run("Malformed custom_mapping JSON rejected 400", func(t *testing.T) {
		csvData := []byte("Date,Narration,Debit\n2026-12-01,COFFEE,100.00\n")
		req := makeMultipartReq(t, "/api/v1/statements/parse", "file", "s.csv", csvData, map[string]string{
			"custom_mapping": "{bad json",
		}, token)
		rec := httptest.NewRecorder()
		r.ServeHTTP(rec, req)
		assert.Equal(t, http.StatusBadRequest, rec.Code)
		assert.Contains(t, rec.Body.String(), "INVALID_CUSTOM_MAPPING")
	})

	_ = tokenService
}
