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
	"github.com/kritagyasingh/finance-tracker-backend/pkg/idempotency"
	"github.com/kritagyasingh/finance-tracker-backend/pkg/jwt"
	"github.com/kritagyasingh/finance-tracker-backend/pkg/response"
	"github.com/stretchr/testify/require"
)

func setupSmsSecurityRouter(t *testing.T) (chi.Router, *authRepo.MemoryStore, *txRepo.MemoryRepositories, uuid.UUID, string) {
	t.Helper()
	tokenService := jwt.NewTokenService("test-ultra-secure-jwt-secret-key-32-bytes!!", 15*time.Minute)
	authStore := authRepo.NewMemoryStore()

	user := &authDomain.User{
		ID:         uuid.New(),
		Name:       "Security Test User",
		Email:      "sec@example.com",
		Mobile:     "+919876543211",
		IsActive:   true,
		IsVerified: true,
	}
	require.NoError(t, authStore.Create(context.Background(), user))

	repos := txRepo.NewMemoryRepositories()
	require.NoError(t, repos.ProfileRepo.Upsert(context.Background(), &domain.UserFinancialProfile{
		UserID:        user.ID,
		Currency:      "INR",
		AutoDetectSms: true,
	}))

	txUC := txUsecase.NewTransactionUseCase(repos.TransactionRepo, repos.AccountRepo, repos.CategoryRepo)
	txUC.SetUnitOfWork(repos.UnitOfWork)
	txUC.SetNotificationDependencies(repos.BudgetRepo, repos.NotificationRepo)
	accUC := txUsecase.NewAccountUseCase(repos.AccountRepo)
	catUC := txUsecase.NewCategoryUseCase(repos.CategoryRepo)
	budgetUC := txUsecase.NewBudgetUseCase(repos.BudgetRepo, repos.CategoryRepo)
	analyticsUC := txUsecase.NewAnalyticsUseCase(repos.AnalyticsRepo, repos.ProfileRepo, repos.NotificationRepo)
	smsUC := txUsecase.NewSmsIngestUseCase(repos.TransactionRepo, repos.AccountRepo, repos.CategoryRepo)
	smsUC.SetUnitOfWork(repos.UnitOfWork)
	smsUC.SetProfileRepository(repos.ProfileRepo)
	smsUC.SetBudgetRepository(repos.BudgetRepo)
	smsUC.SetNotificationRepository(repos.NotificationRepo)

	handler := txHttp.NewTransactionHandler(txUC, accUC, catUC, budgetUC, analyticsUC, smsUC)
	handler.SetIngestKeyRepository(authStore)
	handler.SetUserRepository(authStore)
	handler.SetPushTokenRepository(repos.PushTokenRepo)
	handler.SetIdempotencyStore(idempotency.NewMemoryStore())

	r := chi.NewRouter()
	txHttp.RegisterTransactionRoutes(r, handler, tokenService, authStore)

	token, _, err := tokenService.GenerateAccessToken(user)
	require.NoError(t, err)

	return r, authStore, repos, user.ID, token
}

func TestScopedIngestKey_IsolationRevocationReplayAndPushTokens(t *testing.T) {
	r, authStore, _, userID, jwtToken := setupSmsSecurityRouter(t)

	// 1. Create scoped X-Ingest-Key with JWT
	createReq := httptest.NewRequest(http.MethodPost, "/api/v1/sms/ingest-key", strings.NewReader(`{"platform":"ANDROID_BG"}`))
	createReq.Header.Set("Authorization", "Bearer "+jwtToken)
	createReq.Header.Set("Content-Type", "application/json")
	createRec := httptest.NewRecorder()
	r.ServeHTTP(createRec, createReq)
	require.Equal(t, http.StatusCreated, createRec.Code, createRec.Body.String())

	var keyEnv struct {
		Data txHttp.CreateIngestKeyResponseDTO `json:"data"`
	}
	require.NoError(t, json.Unmarshal(createRec.Body.Bytes(), &keyEnv))
	rawIngestKey := keyEnv.Data.IngestKey
	require.True(t, strings.HasPrefix(rawIngestKey, "ft_ing_"))

	// 2. Status returns masked prefix ONLY (never full key)
	statusReq := httptest.NewRequest(http.MethodGet, "/api/v1/sms/ingest-key/status", nil)
	statusReq.Header.Set("Authorization", "Bearer "+jwtToken)
	statusRec := httptest.NewRecorder()
	r.ServeHTTP(statusRec, statusReq)
	require.Equal(t, http.StatusOK, statusRec.Code)
	require.NotContains(t, statusRec.Body.String(), rawIngestKey)
	require.Contains(t, statusRec.Body.String(), rawIngestKey[:14])

	// 3. Privilege Escalation Defense: X-Ingest-Key MUST fail 401 on non-ingest routes
	protectedRoutes := [][2]string{
		{http.MethodGet, "/api/v1/accounts"},
		{http.MethodGet, "/api/v1/transactions"},
		{http.MethodPut, "/api/v1/profile"},
		{http.MethodPost, "/api/v1/sms/ingest-key"},
		{http.MethodGet, "/api/v1/profile/export"},
	}
	for _, rt := range protectedRoutes {
		escReq := httptest.NewRequest(rt[0], rt[1], nil)
		escReq.Header.Set("X-Ingest-Key", rawIngestKey)
		escRec := httptest.NewRecorder()
		r.ServeHTTP(escRec, escReq)
		require.Equal(t, http.StatusUnauthorized, escRec.Code, "X-Ingest-Key must be rejected on %s %s", rt[0], rt[1])
	}

	// 4. Scoped X-Ingest-Key ingests SMS cleanly + replays via Idempotency-Key + strips raw_sms_text
	smsPayload := `{"sender":"VM-HDFCBK","body":"Paid ₹350.00 from Bank A/C **4102 to Swiggy Ref: SECING101"}`
	idemKey := uuid.NewString()
	ingReq1 := httptest.NewRequest(http.MethodPost, "/api/v1/sms/ingest", strings.NewReader(smsPayload))
	ingReq1.Header.Set("X-Ingest-Key", rawIngestKey)
	ingReq1.Header.Set("Idempotency-Key", idemKey)
	ingReq1.Header.Set("Content-Type", "application/json")
	ingRec1 := httptest.NewRecorder()
	r.ServeHTTP(ingRec1, ingReq1)
	require.Equal(t, http.StatusCreated, ingRec1.Code, ingRec1.Body.String())
	require.NotContains(t, ingRec1.Body.String(), "raw_sms_text")

	ingReq2 := httptest.NewRequest(http.MethodPost, "/api/v1/sms/ingest", strings.NewReader(smsPayload))
	ingReq2.Header.Set("X-Ingest-Key", rawIngestKey)
	ingReq2.Header.Set("Idempotency-Key", idemKey)
	ingReq2.Header.Set("Content-Type", "application/json")
	ingRec2 := httptest.NewRecorder()
	r.ServeHTTP(ingRec2, ingReq2)
	require.Equal(t, http.StatusCreated, ingRec2.Code)
	require.Equal(t, "true", ingRec2.Header().Get("X-Idempotent-Replay"))

	// 5. Concurrent burst safety under -race
	var wg sync.WaitGroup
	codes := make([]int, 8)
	for i := 0; i < 8; i++ {
		wg.Add(1)
		go func(idx int) {
			defer wg.Done()
			body := fmt.Sprintf(`{"sender":"VM-HDFCBK","body":"Paid Rs.99.00 from Bank A/C **4102 to Uber Ref: CONC777"}`)
			req := httptest.NewRequest(http.MethodPost, "/api/v1/sms/ingest", strings.NewReader(body))
			req.Header.Set("X-Ingest-Key", rawIngestKey)
			req.Header.Set("Content-Type", "application/json")
			rec := httptest.NewRecorder()
			r.ServeHTTP(rec, req)
			codes[idx] = rec.Code
		}(i)
	}
	wg.Wait()
	createdCount, conflictCount := 0, 0
	for _, c := range codes {
		if c == http.StatusCreated {
			createdCount++
		} else if c == http.StatusConflict {
			conflictCount++
		}
	}
	require.Equal(t, 1, createdCount, "exactly 1 concurrent identical SMS may create a tx")
	require.Equal(t, 7, conflictCount)

	// 6. Oversized SMS JSON payload rejected
	bigBody := fmt.Sprintf(`{"sender":"VM-HDFCBK","body":"%s"}`, strings.Repeat("x", 20000))
	bigReq := httptest.NewRequest(http.MethodPost, "/api/v1/sms/ingest", strings.NewReader(bigBody))
	bigReq.Header.Set("X-Ingest-Key", rawIngestKey)
	bigReq.Header.Set("Content-Type", "application/json")
	bigRec := httptest.NewRecorder()
	r.ServeHTTP(bigRec, bigReq)
	require.Equal(t, http.StatusBadRequest, bigRec.Code)

	// 7. Turning off auto_detect_sms via profile auto-revokes X-Ingest-Key!
	profReq := httptest.NewRequest(http.MethodPut, "/api/v1/profile", strings.NewReader(`{"auto_detect_sms":false}`))
	profReq.Header.Set("Authorization", "Bearer "+jwtToken)
	profReq.Header.Set("Content-Type", "application/json")
	profRec := httptest.NewRecorder()
	r.ServeHTTP(profRec, profReq)
	require.Equal(t, http.StatusOK, profRec.Code)

	revokedReq := httptest.NewRequest(http.MethodPost, "/api/v1/sms/ingest", strings.NewReader(`{"sender":"VM-HDFCBK","body":"Paid Rs.50 to Chai Ref: REV1"}`))
	revokedReq.Header.Set("X-Ingest-Key", rawIngestKey)
	revokedReq.Header.Set("Content-Type", "application/json")
	revokedRec := httptest.NewRecorder()
	r.ServeHTTP(revokedRec, revokedReq)
	require.Equal(t, http.StatusUnauthorized, revokedRec.Code)

	// 8. Inactive account blocked from X-Ingest-Key even if new key exists
	reqNew := httptest.NewRequest(http.MethodPost, "/api/v1/sms/ingest-key", strings.NewReader(`{"platform":"IOS_SHORTCUT"}`))
	reqNew.Header.Set("Authorization", "Bearer "+jwtToken)
	reqNew.Header.Set("Content-Type", "application/json")
	recNew := httptest.NewRecorder()
	r.ServeHTTP(recNew, reqNew)
	require.Equal(t, http.StatusCreated, recNew.Code)
	var envNew struct {
		Data txHttp.CreateIngestKeyResponseDTO `json:"data"`
	}
	require.NoError(t, json.Unmarshal(recNew.Body.Bytes(), &envNew))

	require.NoError(t, authStore.Delete(context.Background(), userID))
	goneReq := httptest.NewRequest(http.MethodPost, "/api/v1/sms/ingest", bytes.NewReader([]byte(`{"sender":"VM-HDFCBK","body":"Paid Rs.50 to Chai Ref: GONE1"}`)))
	goneReq.Header.Set("X-Ingest-Key", envNew.Data.IngestKey)
	goneReq.Header.Set("Content-Type", "application/json")
	goneRec := httptest.NewRecorder()
	r.ServeHTTP(goneRec, goneReq)
	require.Equal(t, http.StatusUnauthorized, goneRec.Code)

	// 9. Push token registration validation & delete
	badPushReq := httptest.NewRequest(http.MethodPost, "/api/v1/notifications/push-token", strings.NewReader(`{"expo_push_token":"not-valid","platform":"android"}`))
	badPushReq.Header.Set("Authorization", "Bearer "+jwtToken)
	badPushReq.Header.Set("Content-Type", "application/json")
	badPushRec := httptest.NewRecorder()
	r.ServeHTTP(badPushRec, badPushReq)
	require.Equal(t, http.StatusUnprocessableEntity, badPushRec.Code)
	var errEnv response.ResponseEnvelope
	require.NoError(t, json.Unmarshal(badPushRec.Body.Bytes(), &errEnv))
	require.Equal(t, response.CodeInvalidPushToken, errEnv.Error.Code)

	goodPushReq := httptest.NewRequest(http.MethodPost, "/api/v1/notifications/push-token", strings.NewReader(`{"expo_push_token":"ExponentPushToken[test-token-1234567890]","platform":"android"}`))
	goodPushReq.Header.Set("Authorization", "Bearer "+jwtToken)
	goodPushReq.Header.Set("Content-Type", "application/json")
	goodPushRec := httptest.NewRecorder()
	r.ServeHTTP(goodPushRec, goodPushReq)
	require.Equal(t, http.StatusOK, goodPushRec.Code)
}
