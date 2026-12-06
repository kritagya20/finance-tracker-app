package repository_test

import (
	"context"
	"os"
	"sync"
	"testing"
	"time"

	"github.com/google/uuid"
	authDomain "github.com/kritagyasingh/finance-tracker-backend/internal/auth/domain"
	authRepo "github.com/kritagyasingh/finance-tracker-backend/internal/auth/repository"
	"github.com/kritagyasingh/finance-tracker-backend/internal/transaction/domain"
	txRepo "github.com/kritagyasingh/finance-tracker-backend/internal/transaction/repository"
	txUsecase "github.com/kritagyasingh/finance-tracker-backend/internal/transaction/usecase"
	"github.com/kritagyasingh/finance-tracker-backend/pkg/database"
	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
)

func TestPostgresLedgerIntegration(t *testing.T) {
	dsn := os.Getenv("TEST_DATABASE_URL")
	if dsn == "" {
		t.Skip("TEST_DATABASE_URL is not set; skipping live Postgres integration tests")
	}

	ctx := context.Background()
	pool, err := database.NewPostgresPool(ctx, dsn)
	require.NoError(t, err)
	defer pool.Close()

	// Seed test users A and B in Postgres
	userRepo := authRepo.NewPostgresUserRepository(pool)
	userA := &authDomain.User{
		ID:         uuid.New(),
		Name:       "User Alpha",
		Email:      "alpha_" + uuid.NewString()[:8] + "@example.com",
		Mobile:     "+9191" + uuid.NewString()[:8],
		MpinHash:   "$argon2id$v=19$m=65536,t=3,p=4$c2FsdA$aGFzaA",
		MpinSalt:   []byte("0123456789abcdef"),
		IsActive:   true,
		IsVerified: true,
	}
	// Postgres mobile regex allows only digits after +
	userA.Mobile = "+91987654" + randomDigits(4)
	userB := &authDomain.User{
		ID:         uuid.New(),
		Name:       "User Beta",
		Email:      "beta_" + uuid.NewString()[:8] + "@example.com",
		Mobile:     "+91987655" + randomDigits(4),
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

	repos := txRepo.NewPostgresRepositories(pool)
	txUC := txUsecase.NewTransactionUseCase(repos.TransactionRepo, repos.AccountRepo, repos.CategoryRepo)
	txUC.SetUnitOfWork(repos.UnitOfWork)
	accUC := txUsecase.NewAccountUseCase(repos.AccountRepo)
	splitUC := txUsecase.NewSplitUseCase(repos.SplitContactRepo, repos.TransactionRepo, repos.AccountRepo, repos.UnitOfWork)
	analyticsUC := txUsecase.NewAnalyticsUseCase(repos.AnalyticsRepo, repos.ProfileRepo, repos.NotificationRepo)

	// 1. Accounts CRUD (Checking + Credit Card with CreditLimit & AvailableCreditLimit)
	hdfcMask := "4412"
	bankAcc, err := accUC.CreateAccount(ctx, userA.ID, txUsecase.CreateAccountRequest{
		Name:            "HDFC Savings",
		Type:            domain.AccountSavings,
		MaskNumber:      &hdfcMask,
		StartingBalance: 1000000, // ₹10,000
		Currency:        "INR",
	})
	require.NoError(t, err)

	ccMask := "7733"
	ccLimit := domain.IntegerMoney(10000000)
	ccAvl := domain.IntegerMoney(9850000)
	ccAcc, err := accUC.CreateAccount(ctx, userA.ID, txUsecase.CreateAccountRequest{
		Name:                 "Axis Credit Card",
		Type:                 domain.AccountCreditCard,
		MaskNumber:           &ccMask,
		StartingBalance:      0,
		CreditLimit:          &ccLimit,
		AvailableCreditLimit: &ccAvl,
		Currency:             "INR",
	})
	require.NoError(t, err)

	cashMask := "CASH"
	cashAcc, err := accUC.CreateAccount(ctx, userA.ID, txUsecase.CreateAccountRequest{
		Name:            "Cash Wallet",
		Type:            domain.AccountCash,
		MaskNumber:      &cashMask,
		StartingBalance: 50000, // ₹500
		Currency:        "INR",
	})
	require.NoError(t, err)

	// 2. IDOR Protection: User B cannot read/update/delete User A's account
	_, err = accUC.GetAccount(ctx, userB.ID, bankAcc.ID)
	assert.ErrorIs(t, err, domain.ErrAccountNotFound)
	err = accUC.DeleteAccount(ctx, userB.ID, bankAcc.ID)
	assert.ErrorIs(t, err, domain.ErrAccountNotFound)

	// 3. SMS Idempotency check
	smsRef := "UTR99887766"
	_, err = txUC.CreateTransaction(ctx, userA.ID, txUsecase.CreateTransactionRequest{
		AccountID:      ccAcc.ID,
		CategoryID:     txRepo.CatDiningID,
		Type:           domain.TypeExpense,
		Amount:         150000, // ₹1,500
		MerchantName:   "Swiggy Instamart",
		Date:           time.Now().UTC(),
		Source:         domain.SourceAutoSMS,
		SmsReferenceID: &smsRef,
	})
	require.NoError(t, err)

	_, err = txUC.CreateTransaction(ctx, userA.ID, txUsecase.CreateTransactionRequest{
		AccountID:      ccAcc.ID,
		CategoryID:     txRepo.CatDiningID,
		Type:           domain.TypeExpense,
		Amount:         150000,
		MerchantName:   "Swiggy Instamart",
		Date:           time.Now().UTC(),
		Source:         domain.SourceAutoSMS,
		SmsReferenceID: &smsRef,
	})
	assert.ErrorIs(t, err, domain.ErrDuplicateSms)

	// Verify CC dues & bank balance isolation
	summary, err := analyticsUC.GetSummary(ctx, userA.ID)
	require.NoError(t, err)
	assert.Equal(t, domain.IntegerMoney(1050000), summary.TotalBalance)        // ₹10,000 + ₹500 (CC excluded)
	assert.Equal(t, domain.IntegerMoney(150000), summary.TotalCreditCardDues)  // ₹1,500 due
	assert.Equal(t, domain.IntegerMoney(150000), summary.MonthlySpent)

	// 4. Transfer dual-account delta & transfer destination update reversal
	transferTx, err := txUC.CreateTransaction(ctx, userA.ID, txUsecase.CreateTransactionRequest{
		AccountID:            bankAcc.ID,
		DestinationAccountID: &ccAcc.ID,
		CategoryID:           txRepo.CatBillsID,
		Type:                 domain.TypeTransfer,
		Amount:               150000, // Pay off ₹1,500 CC bill
		MerchantName:         "CRED CC Bill",
		Date:                 time.Now().UTC(),
	})
	require.NoError(t, err)

	gotBank, _ := accUC.GetAccount(ctx, userA.ID, bankAcc.ID)
	gotCC, _ := accUC.GetAccount(ctx, userA.ID, ccAcc.ID)
	assert.Equal(t, domain.IntegerMoney(850000), gotBank.CurrentBalance) // ₹8,500
	assert.Equal(t, domain.IntegerMoney(0), gotCC.CurrentBalance)        // ₹0 due

	// Update transfer destination from CC to Cash Wallet & amount to ₹1,000 -> reverses CC back to -1500 and adjusts Cash +1000
	newTransferAmt := domain.IntegerMoney(100000)
	_, err = txUC.UpdateTransaction(ctx, userA.ID, transferTx.ID, txUsecase.UpdateTransactionRequest{
		DestinationAccountID: &cashAcc.ID,
		Amount:               &newTransferAmt,
	})
	require.NoError(t, err)
	gotBank, _ = accUC.GetAccount(ctx, userA.ID, bankAcc.ID)
	gotCC, _ = accUC.GetAccount(ctx, userA.ID, ccAcc.ID)
	gotCash, _ := accUC.GetAccount(ctx, userA.ID, cashAcc.ID)
	assert.Equal(t, domain.IntegerMoney(900000), gotBank.CurrentBalance)  // ₹9,000
	assert.Equal(t, domain.IntegerMoney(-150000), gotCC.CurrentBalance)   // -₹1,500 restored
	assert.Equal(t, domain.IntegerMoney(150000), gotCash.CurrentBalance)  // ₹500 + ₹1,000 = ₹1,500

	// 5. Peer splits + FIFO settlement + Concurrency + Settled transaction lock
	contact, err := splitUC.CreateContact(ctx, userA.ID, txUsecase.CreateContactRequest{
		Name:              "Priya",
		IsDefaultFlatmate: true,
	})
	require.NoError(t, err)

	share1 := domain.IntegerMoney(50000)
	splitTx1, err := txUC.CreateTransaction(ctx, userA.ID, txUsecase.CreateTransactionRequest{
		AccountID:           bankAcc.ID,
		CategoryID:          txRepo.CatGroceriesID,
		Type:                domain.TypeExpense,
		Amount:              100000, // ₹1,000
		MerchantName:        "BigBasket",
		Date:                time.Now().UTC().Add(-2 * time.Hour),
		PersonalShareAmount: &share1,
		PeerSplits: []domain.PeerSplitAllocation{
			{ContactID: contact.ID, ContactName: contact.Name, Direction: domain.PeerDirOwedToYou, OwedAmount: 50000},
		},
	})
	require.NoError(t, err)

	// External-payer expense (Priya paid ₹400, your share ₹200) -> does NOT touch bank balance
	share2 := domain.IntegerMoney(20000)
	_, err = txUC.CreateTransaction(ctx, userA.ID, txUsecase.CreateTransactionRequest{
		AccountID:           bankAcc.ID,
		CategoryID:          txRepo.CatDiningID,
		Type:                domain.TypeExpense,
		Amount:              40000,
		MerchantName:        "Cafe",
		Date:                time.Now().UTC().Add(-1 * time.Hour),
		PersonalShareAmount: &share2,
		PaidByContactID:     &contact.ID,
		PeerSplits: []domain.PeerSplitAllocation{
			{ContactID: contact.ID, ContactName: contact.Name, Direction: domain.PeerDirYouOwe, OwedAmount: 20000},
		},
	})
	require.NoError(t, err)

	// Net balance = ₹500 owed to you - ₹200 you owe = ₹300 owed to you
	// Fire 2 concurrent ₹300 settles (double-tap test): ONLY ONE should succeed!
	var wg sync.WaitGroup
	var mu sync.Mutex
	successCount := 0
	errCount := 0
	for i := 0; i < 2; i++ {
		wg.Add(1)
		go func() {
			defer wg.Done()
			_, sErr := splitUC.SettleContact(ctx, userA.ID, domain.SettleContactRequest{
				ContactID:   contact.ID,
				AccountID:   bankAcc.ID,
				AmountPaise: 30000,
			})
			mu.Lock()
			if sErr == nil {
				successCount++
			} else {
				errCount++
			}
			mu.Unlock()
		}()
	}
	wg.Wait()
	assert.Equal(t, 1, successCount, "exactly one concurrent SettleContact should win")
	assert.Equal(t, 1, errCount, "second concurrent double-tap SettleContact must fail after first settles")

	// Bank balance: ₹9,000 - ₹1,000 (BigBasket) + ₹300 (Settlement) = ₹8,300
	gotBank, _ = accUC.GetAccount(ctx, userA.ID, bankAcc.ID)
	assert.Equal(t, domain.IntegerMoney(830000), gotBank.CurrentBalance)

	// Deleting settled transaction is locked
	err = txUC.DeleteTransaction(ctx, userA.ID, splitTx1.ID)
	assert.ErrorIs(t, err, domain.ErrSettledTransactionLocked)

	// 6. Immutable Refund linking + Analytics parity check
	origTx, err := txUC.CreateTransaction(ctx, userA.ID, txUsecase.CreateTransactionRequest{
		AccountID:    bankAcc.ID,
		CategoryID:   txRepo.CatShoppingID,
		Type:         domain.TypeExpense,
		Amount:       200000, // ₹2,000
		MerchantName: "Amazon India",
		Date:         time.Now().UTC(),
	})
	require.NoError(t, err)

	_, err = txUC.CreateTransaction(ctx, userA.ID, txUsecase.CreateTransactionRequest{
		AccountID:           bankAcc.ID,
		CategoryID:          txRepo.CatShoppingID,
		Type:                domain.TypeIncome,
		Amount:              80000, // ₹800 partial refund
		MerchantName:        "Amazon Refund",
		Date:                time.Now().UTC(),
		IsRefund:            true,
		LinkedTransactionID: &origTx.ID,
	})
	require.NoError(t, err)

	summaryAfterRefund, err := analyticsUC.GetSummary(ctx, userA.ID)
	require.NoError(t, err)
	// MonthlySpent: ₹1,500 (Swiggy CC) + ₹500 (BigBasket share) + ₹200 (Cafe share) + (₹2,000 - ₹800 Amazon net) = ₹3,400
	assert.Equal(t, domain.IntegerMoney(340000), summaryAfterRefund.MonthlySpent)
	assert.Equal(t, domain.IntegerMoney(0), summaryAfterRefund.MonthlyIncome) // Refund & settlement excluded from Income!

	// Verify editHistory audit log on origTx (refund + notes edit)
	loadedOrig, err := txUC.GetTransaction(ctx, userA.ID, origTx.ID)
	require.NoError(t, err)
	assert.Equal(t, domain.IntegerMoney(80000), loadedOrig.RefundedAmount)
	require.NotEmpty(t, loadedOrig.EditHistory)
	assert.Contains(t, loadedOrig.EditHistory[len(loadedOrig.EditHistory)-1].Summary, "Refund")

	updatedNotes := "Warranty receipt verified"
	afterNoteEdit, err := txUC.UpdateTransaction(ctx, userA.ID, origTx.ID, txUsecase.UpdateTransactionRequest{
		Notes: &updatedNotes,
	})
	require.NoError(t, err)
	require.Len(t, afterNoteEdit.EditHistory, 2)
	reloadedAfterNoteEdit, err := txUC.GetTransaction(ctx, userA.ID, origTx.ID)
	require.NoError(t, err)
	require.Len(t, reloadedAfterNoteEdit.EditHistory, 2)
	assert.Contains(t, reloadedAfterNoteEdit.EditHistory[1].Summary, "Added notes")

	// 7. Keyset Cursor Pagination & Monthly Totals in Postgres
	feedPage1, err := txUC.ListTransactionFeed(ctx, userA.ID, domain.TransactionFilter{
		Limit:                2,
		IncludeMonthlyTotals: true,
		TZOffsetMinutes:      330,
	})
	require.NoError(t, err)
	assert.Len(t, feedPage1.Transactions, 2)
	assert.True(t, feedPage1.HasMore)
	require.NotNil(t, feedPage1.NextCursor)
	require.NotEmpty(t, feedPage1.MonthlyTotals)

	cur, err := domain.DecodeTransactionCursor(*feedPage1.NextCursor)
	require.NoError(t, err)
	feedPage2, err := txUC.ListTransactionFeed(ctx, userA.ID, domain.TransactionFilter{
		Limit:  2,
		Cursor: cur,
	})
	require.NoError(t, err)
	assert.NotEmpty(t, feedPage2.Transactions)
	for _, p2 := range feedPage2.Transactions {
		for _, p1 := range feedPage1.Transactions {
			assert.NotEqual(t, p1.ID, p2.ID, "Postgres keyset cursor should never overlap rows")
		}
	}

	// 8. Recurring Series: Profile Pref, Keyword Backfill, Auto-Match & Feed Grouping in Postgres
	txUC.SetRecurringRepository(repos.RecurringRepo)
	recUC := txUsecase.NewRecurringUseCase(repos.RecurringRepo, repos.UnitOfWork)

	groupPrefFalse := false
	profUpdated, err := analyticsUC.UpsertProfile(ctx, userA.ID, txUsecase.UpdateProfileRequest{
		ActivityGroupRecurring: &groupPrefFalse,
	})
	require.NoError(t, err)
	assert.False(t, profUpdated.ActivityGroupRecurring)

	// Record unlinked cab rides first
	ride1, err := txUC.CreateTransaction(ctx, userA.ID, txUsecase.CreateTransactionRequest{
		AccountID:    bankAcc.ID,
		CategoryID:   txRepo.CatFuelID,
		Type:         domain.TypeExpense,
		Amount:       15000,
		MerchantName: "Uber Ride Morning",
		Date:         time.Now().UTC().Add(-2 * time.Hour),
	})
	require.NoError(t, err)
	require.Nil(t, ride1.RecurringSeriesID)

	refAmt := domain.IntegerMoney(15000)
	catFuel := txRepo.CatFuelID
	recDetail, err := recUC.CreateSeries(ctx, userA.ID, txUsecase.CreateRecurringSeriesRequest{
		Title:             "Cab Commute",
		SeriesKind:        domain.SeriesKindTrackedGroup,
		Type:              domain.TypeExpense,
		DefaultCategoryID: &catFuel,
		ReferenceAmount:   &refAmt,
		MatchKeywords:     []string{"uber", "rapido"},
		TZOffsetMinutes:   330,
	})
	require.NoError(t, err)
	assert.Equal(t, int64(1), recDetail.UnlinkedMatchCount)

	bfRes, err := recUC.BackfillSeries(ctx, userA.ID, recDetail.Series.ID, 330)
	require.NoError(t, err)
	assert.Equal(t, int64(1), bfRes.LinkedCount)

	// New transaction auto-links via SQL-backed FindAutoMatchSeriesID
	ride2, err := txUC.CreateTransaction(ctx, userA.ID, txUsecase.CreateTransactionRequest{
		AccountID:    bankAcc.ID,
		CategoryID:   txRepo.CatFuelID,
		Type:         domain.TypeExpense,
		Amount:       16500,
		MerchantName: "Rapido Auto Evening",
		Date:         time.Now().UTC().Add(-1 * time.Hour),
	})
	require.NoError(t, err)
	require.NotNil(t, ride2.RecurringSeriesID)
	assert.Equal(t, recDetail.Series.ID, *ride2.RecurringSeriesID)

	groupedPGFeed, err := txUC.ListTransactionFeed(ctx, userA.ID, domain.TransactionFilter{
		GroupRecurring:       true,
		IncludeMonthlyTotals: true,
		TZOffsetMinutes:      330,
		Limit:                50,
	})
	require.NoError(t, err)
	ungroupedPGFeed, err := txUC.ListTransactionFeed(ctx, userA.ID, domain.TransactionFilter{
		GroupRecurring:       false,
		IncludeMonthlyTotals: true,
		TZOffsetMinutes:      330,
		Limit:                50,
	})
	require.NoError(t, err)

	require.Len(t, groupedPGFeed.SeriesRollups, 1)
	assert.Equal(t, recDetail.Series.ID, groupedPGFeed.SeriesRollups[0].SeriesID)
	assert.Equal(t, int64(2), groupedPGFeed.SeriesRollups[0].EntryCount)
	assert.Equal(t, domain.IntegerMoney(31500), groupedPGFeed.SeriesRollups[0].TotalAmount)
	assert.Equal(t, domain.IntegerMoney(15750), groupedPGFeed.SeriesRollups[0].AverageAmount)
	assert.Equal(t, ungroupedPGFeed.MonthlyTotals, groupedPGFeed.MonthlyTotals)
}

func randomDigits(n int) string {
	const digits = "0123456789"
	u := uuid.New()
	out := make([]byte, n)
	for i := 0; i < n; i++ {
		out[i] = digits[int(u[i])%len(digits)]
	}
	return string(out)
}
