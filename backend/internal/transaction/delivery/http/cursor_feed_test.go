package http_test

import (
	"bytes"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"testing"
	"time"

	"github.com/google/uuid"
	txHttp "github.com/kritagyasingh/finance-tracker-backend/internal/transaction/delivery/http"
	"github.com/kritagyasingh/finance-tracker-backend/internal/transaction/domain"
	txRepo "github.com/kritagyasingh/finance-tracker-backend/internal/transaction/repository"
	"github.com/kritagyasingh/finance-tracker-backend/pkg/response"
)

func createTestAccount(t *testing.T, r http.Handler, token string, name string) string {
	t.Helper()
	body := `{"name":"` + name + `","type":"SAVINGS","starting_balance":5000000,"currency":"INR"}`
	req := httptest.NewRequest(http.MethodPost, "/api/v1/accounts", bytes.NewBufferString(body))
	req.Header.Set("Content-Type", "application/json")
	req.Header.Set("Authorization", "Bearer "+token)
	w := httptest.NewRecorder()
	r.ServeHTTP(w, req)
	if w.Code != http.StatusCreated {
		t.Fatalf("create account failed (%d): %s", w.Code, w.Body.String())
	}
	var env response.ResponseEnvelope
	_ = json.Unmarshal(w.Body.Bytes(), &env)
	b, _ := json.Marshal(env.Data)
	var acc domain.Account
	_ = json.Unmarshal(b, &acc)
	return acc.ID.String()
}

func createTestTx(t *testing.T, r http.Handler, token string, payload map[string]any) domain.Transaction {
	t.Helper()
	raw, _ := json.Marshal(payload)
	req := httptest.NewRequest(http.MethodPost, "/api/v1/transactions", bytes.NewReader(raw))
	req.Header.Set("Content-Type", "application/json")
	req.Header.Set("Authorization", "Bearer "+token)
	w := httptest.NewRecorder()
	r.ServeHTTP(w, req)
	if w.Code != http.StatusCreated {
		t.Fatalf("create tx failed (%d): %s", w.Code, w.Body.String())
	}
	var env response.ResponseEnvelope
	_ = json.Unmarshal(w.Body.Bytes(), &env)
	b, _ := json.Marshal(env.Data)
	var tx domain.Transaction
	_ = json.Unmarshal(b, &tx)
	return tx
}

func fetchCursorFeed(t *testing.T, r http.Handler, token string, url string) (int, *txHttp.TransactionListResponseDTO, *response.ResponseEnvelope) {
	t.Helper()
	req := httptest.NewRequest(http.MethodGet, url, nil)
	req.Header.Set("Authorization", "Bearer "+token)
	w := httptest.NewRecorder()
	r.ServeHTTP(w, req)
	var env response.ResponseEnvelope
	_ = json.Unmarshal(w.Body.Bytes(), &env)
	if w.Code != http.StatusOK {
		return w.Code, nil, &env
	}
	b, _ := json.Marshal(env.Data)
	var dto txHttp.TransactionListResponseDTO
	_ = json.Unmarshal(b, &dto)
	return w.Code, &dto, &env
}

func TestTransactionCursorCodecValidation(t *testing.T) {
	orig := domain.TransactionCursor{
		Date:      time.Date(2026, 12, 6, 10, 30, 15, 123456000, time.UTC),
		CreatedAt: time.Date(2026, 12, 6, 10, 30, 16, 0, time.UTC),
		ID:        uuid.New(),
	}
	tok := domain.EncodeTransactionCursor(orig)
	decoded, err := domain.DecodeTransactionCursor(tok)
	if err != nil {
		t.Fatalf("unexpected decode error: %v", err)
	}
	if !decoded.Date.Equal(orig.Date) || !decoded.CreatedAt.Equal(orig.CreatedAt) || decoded.ID != orig.ID {
		t.Fatalf("cursor mismatch: got %+v want %+v", decoded, orig)
	}

	for _, bad := range []string{"", "not-base64!!!", "e30", "eyJkIjoiMjAyNi0xMi0wNlQxMDowMDowMFoiLCJjIjoiMjAyNi0xMi0wNlQxMDowMDowMFoiLCJpIjoiMDAwMDAwMDAtMDAwMC0wMDAwLTAwMDAtMDAwMDAwMDAwMDAwIn0"} {
		if _, err := domain.DecodeTransactionCursor(bad); err == nil {
			t.Fatalf("expected invalid cursor error for %q", bad)
		}
	}
}

func TestCursorFeed_TieBreakingMidScrollStabilityAndMonthlyTotals(t *testing.T) {
	r, _, _, token := setupTestRouter()
	accID := createTestAccount(t, r, token, "HDFC Primary")
	catFood := txRepo.CatDiningID.String()
	catSalary := txRepo.CatSalaryID.String()

	// Create 4 transactions in Dec 2026 sharing identical timestamps to stress tie-breaking
	sameDate := "2026-12-05T10:00:00Z"
	t1 := createTestTx(t, r, token, map[string]any{
		"account_id": accID, "category_id": catFood, "type": "EXPENSE",
		"amount": 15000, "merchant_name": "Swiggy 1", "date": sameDate, "source": "MANUAL",
	})
	time.Sleep(2 * time.Millisecond)
	t2 := createTestTx(t, r, token, map[string]any{
		"account_id": accID, "category_id": catFood, "type": "EXPENSE",
		"amount": 35000, "merchant_name": "Zomato 2", "date": sameDate, "source": "MANUAL",
	})
	time.Sleep(2 * time.Millisecond)
	t3 := createTestTx(t, r, token, map[string]any{
		"account_id": accID, "category_id": catFood, "type": "EXPENSE",
		"amount": 120000, "merchant_name": "Groww SIP", "date": "2026-12-04T09:00:00Z", "source": "MANUAL",
	})
	t4 := createTestTx(t, r, token, map[string]any{
		"account_id": accID, "category_id": catSalary, "type": "INCOME",
		"amount": 500000, "merchant_name": "Payroll Dec", "date": "2026-12-01T08:00:00Z", "source": "MANUAL",
	})
	// One transaction in Nov 2026
	t5 := createTestTx(t, r, token, map[string]any{
		"account_id": accID, "category_id": catFood, "type": "EXPENSE",
		"amount": 650000, "merchant_name": "Rent Nov", "date": "2026-11-15T08:00:00Z", "source": "MANUAL",
	})

	// 1. Invalid cursor rejected cleanly with 400 INVALID_CURSOR
	code, _, errEnv := fetchCursorFeed(t, r, token, "/api/v1/transactions?cursor=bad_token")
	if code != http.StatusBadRequest || errEnv.Error == nil || errEnv.Error.Code != "INVALID_CURSOR" {
		t.Fatalf("expected 400 INVALID_CURSOR, got %d %+v", code, errEnv)
	}

	// 2. Page 1 (limit=2, include_totals=true)
	code, page1, _ := fetchCursorFeed(t, r, token, "/api/v1/transactions?limit=2&include_totals=true&tz_offset=330")
	if code != http.StatusOK {
		t.Fatalf("page 1 failed: %d", code)
	}
	if len(page1.Transactions) != 2 || !page1.HasMore || page1.NextCursor == nil {
		t.Fatalf("unexpected page 1 shape: count=%d hasMore=%v cursor=%v", len(page1.Transactions), page1.HasMore, page1.NextCursor)
	}

	// Verify monthly_totals already reflects ALL 4 Dec transactions (not just Page 1's 2!) and Nov total
	if len(page1.MonthlyTotals) != 2 {
		t.Fatalf("expected 2 monthly total buckets, got %d: %+v", len(page1.MonthlyTotals), page1.MonthlyTotals)
	}
	dec := page1.MonthlyTotals[0]
	if dec.Year != 2026 || dec.Month != 12 || dec.TransactionCount != 4 || dec.TotalIncome != 500000 || dec.TotalExpense != (15000+35000+120000) {
		t.Fatalf("unexpected Dec totals: %+v", dec)
	}
	nov := page1.MonthlyTotals[1]
	if nov.Year != 2026 || nov.Month != 11 || nov.TransactionCount != 1 || nov.TotalExpense != 650000 {
		t.Fatalf("unexpected Nov totals: %+v", nov)
	}

	// 3. Insert a brand-new newer transaction MID-SCROLL (simulate real-time SMS arrival between Page 1 & Page 2)
	_ = createTestTx(t, r, token, map[string]any{
		"account_id": accID, "category_id": catFood, "type": "EXPENSE",
		"amount": 9000, "merchant_name": "Realtime Chai", "date": "2026-12-06T12:00:00Z", "source": "AUTO_SMS",
	})

	// 4. Page 2 using Page 1's cursor must NOT duplicate or skip rows despite mid-scroll insert
	code, page2, _ := fetchCursorFeed(t, r, token, "/api/v1/transactions?limit=2&cursor="+*page1.NextCursor)
	if code != http.StatusOK || len(page2.Transactions) != 2 || !page2.HasMore || page2.NextCursor == nil {
		t.Fatalf("unexpected page 2: code=%d len=%d hasMore=%v", code, len(page2.Transactions), page2.HasMore)
	}
	if len(page2.MonthlyTotals) != 0 {
		t.Fatalf("expected empty monthly_totals on subsequent cursor page, got %+v", page2.MonthlyTotals)
	}

	// 5. Page 3 (final 1 row)
	code, page3, _ := fetchCursorFeed(t, r, token, "/api/v1/transactions?limit=2&cursor="+*page2.NextCursor)
	if code != http.StatusOK || len(page3.Transactions) != 1 || page3.HasMore || page3.NextCursor != nil {
		t.Fatalf("unexpected page 3: code=%d len=%d hasMore=%v cursor=%v", code, len(page3.Transactions), page3.HasMore, page3.NextCursor)
	}

	seen := map[uuid.UUID]bool{}
	for _, tx := range append(append(page1.Transactions, page2.Transactions...), page3.Transactions...) {
		if seen[tx.ID] {
			t.Fatalf("duplicate tx %s across cursor pages!", tx.ID)
		}
		seen[tx.ID] = true
	}
	for _, expected := range []domain.Transaction{t1, t2, t3, t4, t5} {
		if !seen[expected.ID] {
			t.Fatalf("missing tx %s across cursor traversal", expected.ID)
		}
	}

	// 6. Server-side amount_buckets + payment_type=INVESTMENT filter pushdown
	code, bucketRes, _ := fetchCursorFeed(t, r, token, "/api/v1/transactions?mode=cursor&amount_buckets=UP_TO_200,ABOVE_5000")
	if code != http.StatusOK || len(bucketRes.Transactions) != 3 {
		t.Fatalf("expected 3 txs for UP_TO_200+ABOVE_5000 (90,150,6500), got %d (%d)", len(bucketRes.Transactions), code)
	}

	code, invRes, _ := fetchCursorFeed(t, r, token, "/api/v1/transactions?mode=cursor&payment_type=INVESTMENT")
	if code != http.StatusOK || len(invRes.Transactions) != 1 || invRes.Transactions[0].ID != t3.ID {
		t.Fatalf("expected Groww SIP transaction for INVESTMENT filter, got %+v", invRes.Transactions)
	}
}
