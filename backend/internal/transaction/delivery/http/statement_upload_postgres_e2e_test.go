package http_test

import (
	"bytes"
	"context"
	"encoding/json"
	"fmt"
	"net/http"
	"net/http/httptest"
	"os"
	"strings"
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
	"github.com/kritagyasingh/finance-tracker-backend/pkg/database"
	"github.com/kritagyasingh/finance-tracker-backend/pkg/importer"
	"github.com/kritagyasingh/finance-tracker-backend/pkg/jwt"
	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
	"github.com/xuri/excelize/v2"
)

// TestStatementUpload_LivePostgresAndSecurityE2E spins up the full HTTP router backed by real
// PostgreSQL using isolated synthetic credentials (leaving all seeded user data untouched).
func TestStatementUpload_LivePostgresAndSecurityE2E(t *testing.T) {
	dsn := os.Getenv("TEST_DATABASE_URL")
	if dsn == "" {
		t.Skip("TEST_DATABASE_URL is not set; skipping live Postgres statement upload E2E test")
	}

	ctx := context.Background()
	pool, err := database.NewPostgresPool(ctx, dsn)
	require.NoError(t, err)
	defer pool.Close()

	// Create two completely isolated fake QA accounts (never touching seeded user rows)
	suffix := uuid.NewString()[:6]
	digitsA := fmt.Sprintf("%04d", time.Now().UnixNano()%10000)
	digitsB := fmt.Sprintf("%04d", (time.Now().UnixNano()+777)%10000)

	userRepo := authRepo.NewPostgresUserRepository(pool)
	userA := &authDomain.User{
		ID:         uuid.New(),
		Name:       "QA Statement Tester",
		Email:      "qa.stmt." + suffix + "@example.com",
		Mobile:     "+91991100" + digitsA,
		MpinHash:   "$argon2id$v=19$m=65536,t=3,p=4$c2FsdA$aGFzaA",
		MpinSalt:   []byte("0123456789abcdef"),
		IsActive:   true,
		IsVerified: true,
	}
	userB := &authDomain.User{
		ID:         uuid.New(),
		Name:       "QA Cross-User Target",
		Email:      "qa.other." + suffix + "@example.com",
		Mobile:     "+91992200" + digitsB,
		MpinHash:   "$argon2id$v=19$m=65536,t=3,p=4$c2FsdA$aGFzaA",
		MpinSalt:   []byte("0123456789abcdef"),
		IsActive:   true,
		IsVerified: true,
	}
	require.NoError(t, userRepo.Create(ctx, userA))
	require.NoError(t, userRepo.Create(ctx, userB))
	defer func() {
		_, _ = pool.Exec(ctx, `DELETE FROM users WHERE id IN ($1, $2)`, userA.ID, userB.ID)
	}()

	jwtSecret := "e2e-pg-statement-upload-jwt-secret-32-bytes!!"
	tokenService := jwt.NewTokenService(jwtSecret, 15*time.Minute)
	sessionStore := authRepo.NewMemoryStore()
	require.NoError(t, sessionStore.Create(ctx, userA))
	require.NoError(t, sessionStore.Create(ctx, userB))

	repos := txRepo.NewPostgresRepositories(pool)
	txUC := txUsecase.NewTransactionUseCase(repos.TransactionRepo, repos.AccountRepo, repos.CategoryRepo)
	txUC.SetUnitOfWork(repos.UnitOfWork)
	txUC.SetRecurringRepository(repos.RecurringRepo)
	accUC := txUsecase.NewAccountUseCase(repos.AccountRepo)
	catUC := txUsecase.NewCategoryUseCase(repos.CategoryRepo)
	budgetUC := txUsecase.NewBudgetUseCase(repos.BudgetRepo, repos.CategoryRepo)
	analyticsUC := txUsecase.NewAnalyticsUseCase(repos.AnalyticsRepo, repos.ProfileRepo, repos.NotificationRepo)
	smsUC := txUsecase.NewSmsIngestUseCase(repos.TransactionRepo, repos.AccountRepo, repos.CategoryRepo)
	recUC := txUsecase.NewRecurringUseCase(repos.RecurringRepo, repos.UnitOfWork)
	stmtUC := txUsecase.NewStatementImportUseCase(repos.TransactionRepo, repos.AccountRepo, repos.RecurringRepo)

	handler := txHttp.NewTransactionHandler(txUC, accUC, catUC, budgetUC, analyticsUC, smsUC)
	handler.SetRecurringUseCase(recUC)
	handler.SetStatementImportUseCase(stmtUC)
	handler.SetRateLimiter(&memoryLimiter{})

	router := chi.NewRouter()
	txHttp.RegisterTransactionRoutes(router, handler, tokenService, sessionStore)

	tokenA, _, err := tokenService.GenerateAccessToken(userA)
	require.NoError(t, err)

	// Provision User A savings + credit card accounts, and User B victim account in Postgres
	hdfcAcc, err := accUC.CreateAccount(ctx, userA.ID, usecaseCreateAccReq("HDFC Test", domain.AccountSavings, 10000000)) // ₹1,00,000
	require.NoError(t, err)
	ccAcc, err := accUC.CreateAccount(ctx, userA.ID, usecaseCreateAccReq("HDFC Credit Card", domain.AccountCreditCard, 0))
	require.NoError(t, err)
	victimAcc, err := accUC.CreateAccount(ctx, userB.ID, usecaseCreateAccReq("Victim Savings", domain.AccountSavings, 500000))
	require.NoError(t, err)

	// Seed a RecurringSeries for User A ("Swiggy")
	groupFeed := true
	swiggySeries, err := recUC.CreateSeries(ctx, userA.ID, txUsecase.CreateRecurringSeriesRequest{
		Title:         "Food Orders",
		SeriesKind:    domain.SeriesKindTrackedGroup,
		Type:          domain.TypeExpense,
		MatchKeywords: []string{"swiggy"},
		GroupInFeed:   &groupFeed,
	})
	require.NoError(t, err)

	// Fetch system default categories from Postgres
	cats, err := catUC.ListCategories(ctx, userA.ID)
	require.NoError(t, err)
	require.NotEmpty(t, cats)
	var expCatID, incCatID uuid.UUID
	for _, c := range cats {
		if c.IsIncome && incCatID == uuid.Nil {
			incCatID = c.ID
		} else if !c.IsIncome && expCatID == uuid.Nil {
			expCatID = c.ID
		}
	}
	require.NotEqual(t, uuid.Nil, expCatID)
	if incCatID == uuid.Nil {
		incCatID = expCatID
	}

	// 1. Multi-sheet Excel (Yearly Analysis trap + Previous Balance + Dec26 + Nov26 + SQLi + Formula + Recurring Match + CC Bill)
	f := excelize.NewFile()
	defer f.Close()
	_ = f.SetSheetName("Sheet1", "Yearly Analysis")
	_ = f.SetCellValue("Yearly Analysis", "A1", "Month")
	_ = f.SetCellValue("Yearly Analysis", "B1", "Total Credit")
	_ = f.SetCellValue("Yearly Analysis", "A2", "DEC")
	_ = f.SetCellValue("Yearly Analysis", "B2", "500000")

	_, _ = f.NewSheet("Dec26")
	_ = f.SetCellValue("Dec26", "A1", "S.NO")
	_ = f.SetCellValue("Dec26", "B1", "Date")
	_ = f.SetCellValue("Dec26", "C1", "Transactions")
	_ = f.SetCellValue("Dec26", "D1", "")
	_ = f.SetCellValue("Dec26", "E1", "Amount")
	_ = f.SetCellValue("Dec26", "A2", "0")
	_ = f.SetCellValue("Dec26", "B2", "11/30/2026")
	_ = f.SetCellValue("Dec26", "C2", "Previous Balance")
	_ = f.SetCellValue("Dec26", "D2", "Credit")
	_ = f.SetCellValue("Dec26", "E2", "38000")
	_ = f.SetCellValue("Dec26", "A3", "1")
	_ = f.SetCellValue("Dec26", "B3", "12/01/2026")
	_ = f.SetCellValue("Dec26", "C3", "Salary")
	_ = f.SetCellValue("Dec26", "D3", "Credit")
	_ = f.SetCellValue("Dec26", "E3", "60000")
	_ = f.SetCellValue("Dec26", "A4", "2")
	_ = f.SetCellValue("Dec26", "B4", "12/02/2026")
	_ = f.SetCellValue("Dec26", "C4", "Swiggy'; DROP TABLE transactions;--")
	_ = f.SetCellValue("Dec26", "D4", "Debit")
	_ = f.SetCellValue("Dec26", "E4", "450.50")

	_, _ = f.NewSheet("Nov26")
	_ = f.SetCellValue("Nov26", "A1", "Date")
	_ = f.SetCellValue("Nov26", "B1", "Particulars")
	_ = f.SetCellValue("Nov26", "C1", "Amount")
	_ = f.SetCellValue("Nov26", "D1", "Dr / Cr")
	_ = f.SetCellValue("Nov26", "A2", "2026-11-28")
	_ = f.SetCellValue("Nov26", "B2", "=cmd|'/C calc'!A0")
	_ = f.SetCellValue("Nov26", "C2", "1500.00")
	_ = f.SetCellValue("Nov26", "D2", "DR")
	_ = f.SetCellValue("Nov26", "A3", "2026-11-29")
	_ = f.SetCellValue("Nov26", "B3", "CRED PAY CREDIT CARD BILL")
	_ = f.SetCellValue("Nov26", "C3", "5000.00")
	_ = f.SetCellValue("Nov26", "D3", "DR")

	xlsxBuf, err := f.WriteToBuffer()
	require.NoError(t, err)

	// Upload with SQL injection attempts in filename and form parameters
	req := makeMultipartReq(t, "/api/v1/statements/parse", "file", "fin'; DROP TABLE users;--.xlsx", xlsxBuf.Bytes(), map[string]string{
		"account_id": hdfcAcc.ID.String(),
		"preset":     "AUTO' OR '1'='1",
		"sheet_name": "ALL",
	}, tokenA)
	rec := httptest.NewRecorder()
	router.ServeHTTP(rec, req)
	require.Equal(t, http.StatusOK, rec.Code, rec.Body.String())

	var parseResp struct {
		Data importer.ParsedStatement `json:"data"`
	}
	require.NoError(t, json.Unmarshal(rec.Body.Bytes(), &parseResp))
	// Must extract 4 real rows (Salary +60000, Swiggy -450.50, Formula -1500, CRED CC -5000), ignoring Yearly Analysis & Previous Balance
	require.Equal(t, 4, parseResp.Data.ValidCount)
	require.Equal(t, int64(6000000), parseResp.Data.TotalCreditPaise)
	require.Equal(t, int64(695050), parseResp.Data.TotalDebitedPaise)
	assert.Equal(t, []string{"Dec26", "Nov26"}, parseResp.Data.AvailableSheets)
	assert.Equal(t, swiggySeries.Series.ID.String(), parseResp.Data.Rows[1].SuggestedSeriesID)
	assert.True(t, strings.HasPrefix(parseResp.Data.Rows[2].MerchantName, "'="))
	assert.True(t, parseResp.Data.Rows[3].IsCreditCardBill)

	// Commit rows via /api/v1/transactions/batch to real PostgreSQL
	batchItems := make([]map[string]any, 0, len(parseResp.Data.Rows))
	for _, r := range parseResp.Data.Rows {
		catID := expCatID
		txType := r.Type
		var destID any = nil
		if txType == "INCOME" {
			catID = incCatID
		} else if r.IsCreditCardBill {
			destID = ccAcc.ID.String()
		} else if txType == "TRANSFER" {
			txType = "EXPENSE"
		}
		item := map[string]any{
			"account_id":    hdfcAcc.ID.String(),
			"category_id":   catID.String(),
			"type":          txType,
			"amount":        r.Amount,
			"merchant_name": r.MerchantName,
			"date":          r.Date,
			"source":        "CSV_IMPORT",
		}
		if destID != nil {
			item["destination_account_id"] = destID
		}
		if r.SuggestedSeriesID != "" {
			item["recurring_series_id"] = r.SuggestedSeriesID
		}
		batchItems = append(batchItems, item)
	}
	bJSON, _ := json.Marshal(map[string]any{"transactions": batchItems})
	bReq := httptest.NewRequest(http.MethodPost, "/api/v1/transactions/batch", bytes.NewReader(bJSON))
	bReq.Header.Set("Content-Type", "application/json")
	bReq.Header.Set("Authorization", "Bearer "+tokenA)
	bRec := httptest.NewRecorder()
	router.ServeHTTP(bRec, bReq)
	require.Equal(t, http.StatusCreated, bRec.Code, bRec.Body.String())

	// Verify exact PostgreSQL balance arithmetic:
	// HDFC: 10000000 (initial) + 6000000 (salary) - 45050 (swiggy) - 150000 (formula) - 500000 (CC transfer) = 15304950
	// CreditCard: 0 + 500000 = 500000 (settled ₹5,000 payment toward CC dues)
	gotHdfc, err := accUC.GetAccount(ctx, userA.ID, hdfcAcc.ID)
	require.NoError(t, err)
	assert.Equal(t, domain.IntegerMoney(15304950), gotHdfc.CurrentBalance)
	gotCC, err := accUC.GetAccount(ctx, userA.ID, ccAcc.ID)
	require.NoError(t, err)
	assert.Equal(t, domain.IntegerMoney(500000), gotCC.CurrentBalance)

	// Re-upload EXACT same workbook -> must flag all 4 rows as EXACT_MATCH duplicates & skip cleanly
	req2 := makeMultipartReq(t, "/api/v1/statements/parse", "file", "fin_replay.xlsx", xlsxBuf.Bytes(), map[string]string{
		"account_id": hdfcAcc.ID.String(),
		"preset":     "AUTO",
	}, tokenA)
	rec2 := httptest.NewRecorder()
	router.ServeHTTP(rec2, req2)
	require.Equal(t, http.StatusOK, rec2.Code)
	var parseResp2 struct {
		Data importer.ParsedStatement `json:"data"`
	}
	require.NoError(t, json.Unmarshal(rec2.Body.Bytes(), &parseResp2))
	assert.Equal(t, 4, parseResp2.Data.DuplicateCount)
	assert.Equal(t, 0, parseResp2.Data.ValidCount)

	// Replay force-submit to /batch must skip all 4 & leave DB balance unchanged
	bReq2 := httptest.NewRequest(http.MethodPost, "/api/v1/transactions/batch", bytes.NewReader(bJSON))
	bReq2.Header.Set("Content-Type", "application/json")
	bReq2.Header.Set("Authorization", "Bearer "+tokenA)
	bRec2 := httptest.NewRecorder()
	router.ServeHTTP(bRec2, bReq2)
	require.Equal(t, http.StatusCreated, bRec2.Code)
	var batchResp2 struct {
		Data txUsecase.BatchImportResult `json:"data"`
	}
	require.NoError(t, json.Unmarshal(bRec2.Body.Bytes(), &batchResp2))
	assert.Equal(t, 0, batchResp2.Data.ImportedCount)
	assert.Equal(t, 4, batchResp2.Data.SkippedDuplicates)

	gotHdfcAfterReplay, _ := accUC.GetAccount(ctx, userA.ID, hdfcAcc.ID)
	assert.Equal(t, domain.IntegerMoney(15304950), gotHdfcAfterReplay.CurrentBalance)

	// SQL injection query against cursor feed containing imported SQLi merchant string must succeed safely
	qReq := httptest.NewRequest(http.MethodGet, "/api/v1/transactions?mode=cursor&search=%27%3B%20DROP%20TABLE", nil)
	qReq.Header.Set("Authorization", "Bearer "+tokenA)
	qRec := httptest.NewRecorder()
	router.ServeHTTP(qRec, qReq)
	assert.Equal(t, http.StatusOK, qRec.Code)

	// Cross-user IDOR probe against real Postgres must fail 404
	idorReq := makeMultipartReq(t, "/api/v1/statements/parse", "file", "idor.xlsx", xlsxBuf.Bytes(), map[string]string{
		"account_id": victimAcc.ID.String(),
	}, tokenA)
	idorRec := httptest.NewRecorder()
	router.ServeHTTP(idorRec, idorReq)
	assert.Equal(t, http.StatusNotFound, idorRec.Code)

	// SQLi inside account_id parameter must reject cleanly 400 INVALID_UUID
	sqliIDReq := makeMultipartReq(t, "/api/v1/statements/parse", "file", "sqli.csv", []byte("Date,Narration,Debit\n2026-12-01,Test,100\n"), map[string]string{
		"account_id": "' OR 1=1;--",
	}, tokenA)
	sqliIDRec := httptest.NewRecorder()
	router.ServeHTTP(sqliIDRec, sqliIDReq)
	assert.Equal(t, http.StatusBadRequest, sqliIDRec.Code)

	// Truncated/corrupted ZIP header disguised as .xlsx must return 422 cleanly (never panic)
	corruptBytes := xlsxBuf.Bytes()[:len(xlsxBuf.Bytes())/2]
	corruptReq := makeMultipartReq(t, "/api/v1/statements/parse", "file", "corrupt.xlsx", corruptBytes, map[string]string{
		"account_id": hdfcAcc.ID.String(),
	}, tokenA)
	corruptRec := httptest.NewRecorder()
	router.ServeHTTP(corruptRec, corruptReq)
	assert.Equal(t, http.StatusUnprocessableEntity, corruptRec.Code)

	// Per-user rate limit burst guard (15 req/min on /statements/parse -> remaining hits return 429)
	gotRateLimited := false
	for k := 0; k < 15; k++ {
		rlReq := makeMultipartReq(t, "/api/v1/statements/parse", "file", "rl.csv", []byte("Date,Narration,Debit\n2026-12-01,Test,10\n"), nil, tokenA)
		rlRec := httptest.NewRecorder()
		router.ServeHTTP(rlRec, rlReq)
		if rlRec.Code == http.StatusTooManyRequests {
			gotRateLimited = true
			break
		}
	}
	assert.True(t, gotRateLimited, "expected 429 Too Many Requests after burst exceeding 15 req/min")
}

func usecaseCreateAccReq(name string, accType domain.AccountType, bal domain.IntegerMoney) txUsecase.CreateAccountRequest {
	return txUsecase.CreateAccountRequest{
		Name:            name,
		Type:            accType,
		StartingBalance: bal,
		Currency:        "INR",
	}
}
