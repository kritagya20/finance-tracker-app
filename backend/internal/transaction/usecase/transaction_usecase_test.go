package usecase_test

import (
	"context"
	"testing"
	"time"

	"github.com/google/uuid"
	"github.com/kritagyasingh/finance-tracker-backend/internal/transaction/domain"
	"github.com/kritagyasingh/finance-tracker-backend/internal/transaction/repository"
	"github.com/kritagyasingh/finance-tracker-backend/internal/transaction/usecase"
)

func setupTestSubsystem() (*repository.MemoryRepositories, *usecase.TransactionUseCase, *usecase.AccountUseCase, *usecase.CategoryUseCase, *usecase.BudgetUseCase, *usecase.AnalyticsUseCase, *usecase.SmsIngestUseCase) {
	repos := repository.NewMemoryRepositories()
	txUC := usecase.NewTransactionUseCase(repos.TransactionRepo, repos.AccountRepo, repos.CategoryRepo)
	accUC := usecase.NewAccountUseCase(repos.AccountRepo)
	catUC := usecase.NewCategoryUseCase(repos.CategoryRepo)
	bUC := usecase.NewBudgetUseCase(repos.BudgetRepo, repos.CategoryRepo)
	anaUC := usecase.NewAnalyticsUseCase(repos.AnalyticsRepo, repos.ProfileRepo, repos.NotificationRepo)
	smsUC := usecase.NewSmsIngestUseCase(repos.TransactionRepo, repos.AccountRepo, repos.CategoryRepo)

	return repos, txUC, accUC, catUC, bUC, anaUC, smsUC
}

func TestTransactionLifecycleAndBalanceIntegrity(t *testing.T) {
	ctx := context.Background()
	_, txUC, accUC, _, _, anaUC, _ := setupTestSubsystem()
	userID := uuid.New()

	// 1. Create Source & Destination Accounts
	srcAcc, err := accUC.CreateAccount(ctx, userID, usecase.CreateAccountRequest{
		Name:            "HDFC Salary",
		Type:            domain.AccountSavings,
		StartingBalance: 1000000, // ₹10,000.00
		Currency:        "INR",
	})
	if err != nil {
		t.Fatalf("failed to create source account: %v", err)
	}

	destAcc, err := accUC.CreateAccount(ctx, userID, usecase.CreateAccountRequest{
		Name:            "ICICI Savings",
		Type:            domain.AccountSavings,
		StartingBalance: 500000, // ₹5,000.00
		Currency:        "INR",
	})
	if err != nil {
		t.Fatalf("failed to create dest account: %v", err)
	}

	// 2. Record Expense (₹1,500.00 / 150000 paise)
	txExp, err := txUC.CreateTransaction(ctx, userID, usecase.CreateTransactionRequest{
		AccountID:    srcAcc.ID,
		CategoryID:   repository.CatDiningID,
		Type:         domain.TypeExpense,
		Amount:       150000,
		MerchantName: "Starbucks Coffee",
	})
	if err != nil {
		t.Fatalf("failed to create expense: %v", err)
	}

	// Check updated balance
	srcAccUpdated, _ := accUC.GetAccount(ctx, userID, srcAcc.ID)
	if srcAccUpdated.CurrentBalance != 850000 { // 1000000 - 150000 = 850000
		t.Errorf("expected source balance 850000, got %d", srcAccUpdated.CurrentBalance)
	}

	// 3. Record Transfer (₹2,000.00 from HDFC to ICICI)
	_, err = txUC.CreateTransaction(ctx, userID, usecase.CreateTransactionRequest{
		AccountID:            srcAcc.ID,
		DestinationAccountID: &destAcc.ID,
		CategoryID:           repository.CatOtherID,
		Type:                 domain.TypeTransfer,
		Amount:               200000,
		MerchantName:         "Self Transfer",
	})
	if err != nil {
		t.Fatalf("failed to create transfer: %v", err)
	}

	srcAccAfterTransfer, _ := accUC.GetAccount(ctx, userID, srcAcc.ID)
	destAccAfterTransfer, _ := accUC.GetAccount(ctx, userID, destAcc.ID)
	if srcAccAfterTransfer.CurrentBalance != 650000 { // 850000 - 200000
		t.Errorf("expected src balance 650000, got %d", srcAccAfterTransfer.CurrentBalance)
	}
	if destAccAfterTransfer.CurrentBalance != 700000 { // 500000 + 200000
		t.Errorf("expected dest balance 700000, got %d", destAccAfterTransfer.CurrentBalance)
	}

	// 4. Update Expense Amount (reconciliation check: ₹1,500 -> ₹2,500)
	newAmt := domain.IntegerMoney(250000)
	newMerchant := "Starbucks Reserve"
	updatedTx, err := txUC.UpdateTransaction(ctx, userID, txExp.ID, usecase.UpdateTransactionRequest{
		Amount:       &newAmt,
		MerchantName: &newMerchant,
	})
	if err != nil {
		t.Fatalf("failed to update transaction: %v", err)
	}
	if updatedTx.MerchantName != "Starbucks Reserve" {
		t.Errorf("expected merchant updated, got %s", updatedTx.MerchantName)
	}

	srcAccAfterEdit, _ := accUC.GetAccount(ctx, userID, srcAcc.ID)
	// Additional 100000 paise deducted: 650000 - 100000 = 550000
	if srcAccAfterEdit.CurrentBalance != 550000 {
		t.Errorf("expected src balance after edit 550000, got %d", srcAccAfterEdit.CurrentBalance)
	}

	// Verify revision history / edit log was captured
	fetchedTx, _ := txUC.GetTransaction(ctx, userID, txExp.ID)
	if len(fetchedTx.EditHistory) == 0 {
		t.Errorf("expected edit history log, got 0 logs")
	}

	// 5. Delete Expense Transaction (reverses ₹2,500)
	if err := txUC.DeleteTransaction(ctx, userID, txExp.ID); err != nil {
		t.Fatalf("failed to delete transaction: %v", err)
	}
	srcAccAfterDelete, _ := accUC.GetAccount(ctx, userID, srcAcc.ID)
	// 550000 + 250000 = 800000
	if srcAccAfterDelete.CurrentBalance != 800000 {
		t.Errorf("expected src balance 800000 after deletion, got %d", srcAccAfterDelete.CurrentBalance)
	}

	// 6. Verify Financial Summary
	sum, err := anaUC.GetSummary(ctx, userID)
	if err != nil {
		t.Fatalf("failed to get summary: %v", err)
	}
	// Total balance = 800000 + 700000 = 1500000 paise (₹15,000.00)
	if sum.TotalBalance != 1500000 {
		t.Errorf("expected total balance 1500000, got %d", sum.TotalBalance)
	}
}

func TestSplitTransactionValidation(t *testing.T) {
	ctx := context.Background()
	_, txUC, accUC, _, _, _, _ := setupTestSubsystem()
	userID := uuid.New()

	acc, _ := accUC.CreateAccount(ctx, userID, usecase.CreateAccountRequest{
		Name:            "Cash",
		Type:            domain.AccountCash,
		StartingBalance: 100000,
	})

	// Splits sum (300 + 100 = 400) != total 500 -> should fail
	_, err := txUC.CreateTransaction(ctx, userID, usecase.CreateTransactionRequest{
		AccountID:    acc.ID,
		CategoryID:   repository.CatDiningID,
		Type:         domain.TypeExpense,
		Amount:       50000,
		MerchantName: "Supermart",
		IsSplit:      true,
		Splits: []domain.SplitItem{
			{CategoryID: repository.CatGroceriesID, Amount: 30000},
			{CategoryID: repository.CatDiningID, Amount: 10000},
		},
	})
	if err != domain.ErrInvalidSplitTotal {
		t.Fatalf("expected ErrInvalidSplitTotal, got: %v", err)
	}

	// Correct split sum (300 + 200 = 500) -> should succeed
	tx, err := txUC.CreateTransaction(ctx, userID, usecase.CreateTransactionRequest{
		AccountID:    acc.ID,
		CategoryID:   repository.CatDiningID,
		Type:         domain.TypeExpense,
		Amount:       50000,
		MerchantName: "Supermart",
		IsSplit:      true,
		Splits: []domain.SplitItem{
			{CategoryID: repository.CatGroceriesID, Amount: 30000},
			{CategoryID: repository.CatDiningID, Amount: 20000},
		},
	})
	if err != nil {
		t.Fatalf("expected successful split creation, got %v", err)
	}
	if len(tx.Splits) != 2 {
		t.Errorf("expected 2 split items, got %d", len(tx.Splits))
	}
}

func TestSmsIngestAndDeduplication(t *testing.T) {
	ctx := context.Background()
	_, _, accUC, _, _, _, smsUC := setupTestSubsystem()
	userID := uuid.New()

	mask := "4102"
	acc, err := accUC.CreateAccount(ctx, userID, usecase.CreateAccountRequest{
		Name:            "HDFC Bank",
		Type:            domain.AccountSavings,
		MaskNumber:      &mask,
		StartingBalance: 5000000, // ₹50,000
	})
	if err != nil {
		t.Fatalf("failed to create account: %v", err)
	}

	smsText := "Sent Rs.450.00 from HDFC Bank A/C **4102 to SWIGGY on 21-OCT-26 Ref 42958281923"
	tx, err := smsUC.IngestSMS(ctx, userID, usecase.IngestSmsRequest{
		Sender:    "VM-HDFCBK",
		Body:      smsText,
		Timestamp: time.Now().UTC(),
	})
	if err != nil {
		t.Fatalf("failed to ingest SMS: %v", err)
	}

	if tx.Amount != 45000 { // ₹450 = 45000 paise
		t.Errorf("expected parsed amount 45000, got %d", tx.Amount)
	}
	if tx.AccountID != acc.ID {
		t.Errorf("expected account ID %s, got %s", acc.ID, tx.AccountID)
	}
	if tx.CategoryID != repository.CatDiningID {
		t.Errorf("expected CatDiningID, got %s", tx.CategoryID)
	}

	// Deduplication: sending identical SMS with same Ref should return ErrDuplicateSms
	_, dupErr := smsUC.IngestSMS(ctx, userID, usecase.IngestSmsRequest{
		Sender:    "VM-HDFCBK",
		Body:      smsText,
		Timestamp: time.Now().UTC(),
	})
	if dupErr != domain.ErrDuplicateSms {
		t.Fatalf("expected ErrDuplicateSms on duplicate ingest, got: %v", dupErr)
	}
}

func TestBudgetsAndAnalyticsReports(t *testing.T) {
	ctx := context.Background()
	_, txUC, accUC, _, bUC, anaUC, _ := setupTestSubsystem()
	userID := uuid.New()

	acc, _ := accUC.CreateAccount(ctx, userID, usecase.CreateAccountRequest{
		Name:            "Wallet",
		Type:            domain.AccountCash,
		StartingBalance: 10000000,
	})

	// Set monthly budget of ₹10,000 for Dining
	budget, err := bUC.UpsertBudget(ctx, userID, usecase.UpsertBudgetRequest{
		CategoryID:     repository.CatDiningID,
		LimitAmount:    1000000, // ₹10,000
		Period:         "MONTHLY",
		AlertThreshold: 80,
	})
	if err != nil {
		t.Fatalf("failed to upsert budget: %v", err)
	}
	if budget.LimitAmount != 1000000 {
		t.Errorf("expected limit amount 1000000, got %d", budget.LimitAmount)
	}

	// Spend ₹3,000 on Dining (Needs/Wants: Dining is WANTS)
	_, _ = txUC.CreateTransaction(ctx, userID, usecase.CreateTransactionRequest{
		AccountID:    acc.ID,
		CategoryID:   repository.CatDiningID,
		Type:         domain.TypeExpense,
		Amount:       300000,
		MerchantName: "Barbeque Nation",
	})

	// Spend ₹2,000 on Groceries (Needs/Wants: Groceries is NEEDS)
	_, _ = txUC.CreateTransaction(ctx, userID, usecase.CreateTransactionRequest{
		AccountID:    acc.ID,
		CategoryID:   repository.CatGroceriesID,
		Type:         domain.TypeExpense,
		Amount:       200000,
		MerchantName: "Blinkit",
	})

	// Verify Needs vs Wants report
	now := time.Now().UTC()
	startOfMonth := time.Date(now.Year(), now.Month(), 1, 0, 0, 0, 0, time.UTC)
	endOfMonth := startOfMonth.AddDate(0, 1, 0)
	rep, err := anaUC.GetNeedsWants(ctx, userID, startOfMonth, endOfMonth)
	if err != nil {
		t.Fatalf("failed to get needs/wants: %v", err)
	}
	if rep.NeedsAmount != 200000 {
		t.Errorf("expected needs 200000, got %d", rep.NeedsAmount)
	}
	if rep.WantsAmount != 300000 {
		t.Errorf("expected wants 300000, got %d", rep.WantsAmount)
	}

	// Verify Velocity report
	vel, err := anaUC.GetVelocity(ctx, userID, startOfMonth, endOfMonth)
	if err != nil {
		t.Fatalf("failed to get velocity: %v", err)
	}
	if vel.DailyAverage <= 0 {
		t.Errorf("expected daily average > 0, got %d", vel.DailyAverage)
	}
}

func TestSmsIngestHardening(t *testing.T) {
	ctx := context.Background()
	_, _, accUC, _, _, _, smsUC := setupTestSubsystem()
	userID := uuid.New()

	hdfc, _ := accUC.CreateAccount(ctx, userID, usecase.CreateAccountRequest{
		Name:            "HDFC Bank",
		Type:            domain.AccountSavings,
		StartingBalance: 5000000, // ₹50,000
		Currency:        "INR",
		MaskNumber:      strPtr("4102"),
	})
	card, _ := accUC.CreateAccount(ctx, userID, usecase.CreateAccountRequest{
		Name:            "ICICI Card",
		Type:            domain.AccountCreditCard,
		StartingBalance: -500000, // -₹5,000 owed
		Currency:        "INR",
		MaskNumber:      strPtr("8819"),
	})

	// 1. Reject OTP, due reminder, and failed SMS alerts
	ignoredPayloads := []string{
		"Your OTP is 482910 for Rs.5,000 purchase at Amazon. Do not share.",
		"Reminder: Your ICICI Credit Card bill of Rs.5,000 is due on 10-Oct-26.",
		"Transaction of Rs.1,200 from HDFC Bank A/C **4102 failed due to insufficient balance.",
	}
	for _, body := range ignoredPayloads {
		_, err := smsUC.IngestSMS(ctx, userID, usecase.IngestSmsRequest{Sender: "VM-HDFCBK", Body: body})
		if err != domain.ErrInvalidSmsPayload {
			t.Fatalf("expected ErrInvalidSmsPayload for non-tx SMS %q, got %v", body, err)
		}
	}

	// 2. Credit Card bill payment debit -> TRANSFER (HDFC -> ICICI Card)
	billTx, err := smsUC.IngestSMS(ctx, userID, usecase.IngestSmsRequest{
		Sender: "VM-HDFCBK",
		Body:   "Debited Rs.5,000.00 from HDFC Bank A/C **4102 towards CRED ICICI Card. UPI Ref: CRED778811",
	})
	if err != nil {
		t.Fatalf("unexpected error ingesting CC bill payment: %v", err)
	}
	if billTx.Type != domain.TypeTransfer {
		t.Errorf("expected TRANSFER for CRED CC bill pay, got %s", billTx.Type)
	}
	if billTx.DestinationAccountID == nil || *billTx.DestinationAccountID != card.ID {
		t.Errorf("expected DestinationAccountID to target card %s", card.ID)
	}

	updatedHdfc, _ := accUC.GetAccount(ctx, userID, hdfc.ID)
	updatedCard, _ := accUC.GetAccount(ctx, userID, card.ID)
	if updatedHdfc.CurrentBalance != 4500000 {
		t.Errorf("expected HDFC balance 4500000, got %d", updatedHdfc.CurrentBalance)
	}
	if updatedCard.CurrentBalance != 0 {
		t.Errorf("expected Card dues cleared to 0, got %d", updatedCard.CurrentBalance)
	}
}

func TestBatchCreateTransactions_DedupAndBalance(t *testing.T) {
	ctx := context.Background()
	_, txUC, accUC, _, _, _, _ := setupTestSubsystem()
	userID := uuid.New()

	acc, err := accUC.CreateAccount(ctx, userID, usecase.CreateAccountRequest{
		Name:            "HDFC Savings",
		Type:            domain.AccountSavings,
		StartingBalance: 1000000, // ₹10,000
		Currency:        "INR",
	})
	if err != nil {
		t.Fatalf("create account: %v", err)
	}

	catID := uuid.MustParse("00000000-0000-0000-0001-000000000001")
	ref1 := "CSV-UTR-1"
	ref2 := "CSV-UTR-2"

	res1, err := txUC.BatchCreateTransactions(ctx, userID, []usecase.CreateTransactionRequest{
		{AccountID: acc.ID, CategoryID: catID, Type: domain.TypeExpense, Amount: 120000, MerchantName: "Zomato", Source: domain.SourceCSVImport, SmsReferenceID: &ref1},
		{AccountID: acc.ID, CategoryID: catID, Type: domain.TypeIncome, Amount: 50000, MerchantName: "Refund", Source: domain.SourceCSVImport, SmsReferenceID: &ref2, IsRefund: true},
		{AccountID: acc.ID, CategoryID: catID, Type: domain.TypeExpense, Amount: 120000, MerchantName: "Zomato Dup", Source: domain.SourceCSVImport, SmsReferenceID: &ref1},
	})
	if err != nil {
		t.Fatalf("batch import 1 failed: %v", err)
	}
	if res1.ImportedCount != 2 || res1.SkippedDuplicates != 1 {
		t.Fatalf("expected 2 imported & 1 duplicate skipped, got imported=%d skipped=%d", res1.ImportedCount, res1.SkippedDuplicates)
	}

	gotAcc, _ := accUC.GetAccount(ctx, userID, acc.ID)
	// ₹10,000 - ₹1,200 + ₹500 = ₹9,300
	if gotAcc.CurrentBalance != 930000 {
		t.Fatalf("expected balance 930000, got %d", gotAcc.CurrentBalance)
	}

	// Re-importing same batch must skip all existing references
	res2, err := txUC.BatchCreateTransactions(ctx, userID, []usecase.CreateTransactionRequest{
		{AccountID: acc.ID, CategoryID: catID, Type: domain.TypeExpense, Amount: 120000, MerchantName: "Zomato", Source: domain.SourceCSVImport, SmsReferenceID: &ref1},
		{AccountID: acc.ID, CategoryID: catID, Type: domain.TypeIncome, Amount: 50000, MerchantName: "Refund", Source: domain.SourceCSVImport, SmsReferenceID: &ref2},
	})
	if err != nil {
		t.Fatalf("batch import 2 failed: %v", err)
	}
	if res2.ImportedCount != 0 || res2.SkippedDuplicates != 2 {
		t.Fatalf("expected 0 imported & 2 skipped on re-import, got imported=%d skipped=%d", res2.ImportedCount, res2.SkippedDuplicates)
	}
}

func TestUpdateTransaction_AuditTrailTracksNotesAndMultiFieldEdits(t *testing.T) {
	ctx := context.Background()
	_, txUC, accUC, catUC, _, _, _ := setupTestSubsystem()
	userID := uuid.New()

	acc1, err := accUC.CreateAccount(ctx, userID, usecase.CreateAccountRequest{
		Name:            "Axis Bank",
		Type:            domain.AccountSavings,
		StartingBalance: 1000000,
		Currency:        "INR",
	})
	if err != nil {
		t.Fatalf("create account: %v", err)
	}
	catFood, err := catUC.CreateCategory(ctx, userID, usecase.CreateCategoryRequest{
		Name:           "Dining",
		Classification: domain.ClassWants,
	})
	if err != nil {
		t.Fatalf("create cat1: %v", err)
	}
	catTravel, err := catUC.CreateCategory(ctx, userID, usecase.CreateCategoryRequest{
		Name:           "Travel",
		Classification: domain.ClassNeeds,
	})
	if err != nil {
		t.Fatalf("create cat2: %v", err)
	}

	tx, err := txUC.CreateTransaction(ctx, userID, usecase.CreateTransactionRequest{
		AccountID:    acc1.ID,
		CategoryID:   catFood.ID,
		Type:         domain.TypeExpense,
		Amount:       50000,
		MerchantName: "Cafe Coffee Day",
		Notes:        strPtr("Excel Dec26 (Axis Bank)"),
		Date:         time.Now().UTC(),
	})
	if err != nil {
		t.Fatalf("create tx: %v", err)
	}

	// 1. Editing only notes records a notes revision and returns it on both Update & Get
	updatedNote := "Excel Dec26 (Axis Bank) updated"
	res1, err := txUC.UpdateTransaction(ctx, userID, tx.ID, usecase.UpdateTransactionRequest{
		Notes: &updatedNote,
	})
	if err != nil {
		t.Fatalf("update notes failed: %v", err)
	}
	if len(res1.EditHistory) != 1 {
		t.Fatalf("expected 1 edit history entry after notes update, got %d", len(res1.EditHistory))
	}
	if res1.EditHistory[0].FieldChanged == nil || *res1.EditHistory[0].FieldChanged != "notes" {
		t.Fatalf("expected field_changed=notes, got %v", res1.EditHistory[0].FieldChanged)
	}

	// 2. Multi-field edit (merchant + category + clearing notes) records 3 separate ordered entries
	newMerchant := "Airport Lounge"
	emptyNote := ""
	res2, err := txUC.UpdateTransaction(ctx, userID, tx.ID, usecase.UpdateTransactionRequest{
		MerchantName: &newMerchant,
		CategoryID:   &catTravel.ID,
		Notes:        &emptyNote,
	})
	if err != nil {
		t.Fatalf("multi-field update failed: %v", err)
	}
	if res2.Notes != nil {
		t.Fatalf("expected cleared notes to become nil, got %q", *res2.Notes)
	}
	if len(res2.EditHistory) != 4 {
		t.Fatalf("expected 4 cumulative edit history entries, got %d", len(res2.EditHistory))
	}
	for i, entry := range res2.EditHistory {
		if entry.RevisionNumber != i+1 {
			t.Fatalf("expected revision_number %d at index %d, got %d", i+1, i, entry.RevisionNumber)
		}
	}

	fetched, err := txUC.GetTransaction(ctx, userID, tx.ID)
	if err != nil {
		t.Fatalf("get tx failed: %v", err)
	}
	if len(fetched.EditHistory) != 4 {
		t.Fatalf("expected 4 persisted edit logs on GetTransaction, got %d", len(fetched.EditHistory))
	}
}

func strPtr(s string) *string { return &s }
