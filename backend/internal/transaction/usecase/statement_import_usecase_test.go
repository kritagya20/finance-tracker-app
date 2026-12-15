package usecase_test

import (
	"context"
	"errors"
	"strings"
	"testing"
	"time"

	"github.com/google/uuid"
	"github.com/kritagyasingh/finance-tracker-backend/internal/transaction/domain"
	"github.com/kritagyasingh/finance-tracker-backend/internal/transaction/repository"
	"github.com/kritagyasingh/finance-tracker-backend/internal/transaction/usecase"
	"github.com/kritagyasingh/finance-tracker-backend/pkg/importer"
)

func TestStatementImportUseCase_DedupeRecurringAndIDOR(t *testing.T) {
	ctx := context.Background()
	repos, txUC, accUC, _, _, _, _ := setupTestSubsystem()
	txUC.SetRecurringRepository(repos.RecurringRepo)
	recUC := usecase.NewRecurringUseCase(repos.RecurringRepo, repos.UnitOfWork)
	stmtUC := usecase.NewStatementImportUseCase(repos.TransactionRepo, repos.AccountRepo, repos.RecurringRepo)

	userA := uuid.New()
	userB := uuid.New()

	accA, err := accUC.CreateAccount(ctx, userA, usecase.CreateAccountRequest{
		Name:            "HDFC Primary",
		Type:            domain.AccountSavings,
		StartingBalance: 1000000,
		Currency:        "INR",
	})
	if err != nil {
		t.Fatalf("create accA: %v", err)
	}
	accB, err := accUC.CreateAccount(ctx, userB, usecase.CreateAccountRequest{
		Name:            "Other User Bank",
		Type:            domain.AccountSavings,
		StartingBalance: 500000,
		Currency:        "INR",
	})
	if err != nil {
		t.Fatalf("create accB: %v", err)
	}

	// Create recurring series for User A matching "NETFLIX"
	groupTrue := true
	netflixSeries, err := recUC.CreateSeries(ctx, userA, usecase.CreateRecurringSeriesRequest{
		Title:         "Netflix Plan",
		SeriesKind:    domain.SeriesKindScheduledBill,
		Type:          domain.TypeExpense,
		MatchKeywords: []string{"netflix"},
		GroupInFeed:   &groupTrue,
	})
	if err != nil {
		t.Fatalf("create recurring series: %v", err)
	}

	// Seed 1 existing keyless transaction and 1 existing REF_ID transaction for User A
	refExisting := "UTR-EXISTING-1"
	_, err = txUC.CreateTransaction(ctx, userA, usecase.CreateTransactionRequest{
		AccountID:      accA.ID,
		CategoryID:     repository.CatDiningID,
		Type:           domain.TypeExpense,
		Amount:         45000,
		MerchantName:   "UPI/ZOMATO",
		Date:           time.Date(2026, 12, 2, 0, 0, 0, 0, time.UTC),
		Source:         domain.SourceCSVImport,
		SmsReferenceID: &refExisting,
	})
	if err != nil {
		t.Fatalf("seed ref tx: %v", err)
	}
	_, err = txUC.CreateTransaction(ctx, userA, usecase.CreateTransactionRequest{
		AccountID:    accA.ID,
		CategoryID:   repository.CatDiningID,
		Type:         domain.TypeExpense,
		Amount:       15000,
		MerchantName: "STARBUCKS",
		Date:         time.Date(2026, 12, 3, 0, 0, 0, 0, time.UTC),
		Source:       domain.SourceCSVImport,
	})
	if err != nil {
		t.Fatalf("seed keyless tx: %v", err)
	}

	// IDOR: User A attempts to preview statement against User B's account
	_, err = stmtUC.ParseStatement(ctx, userA, usecase.ParseStatementRequest{
		RawBytes:  []byte("Date,Narration,Debit\n2026-12-01,Test,100.00\n"),
		AccountID: &accB.ID,
		Preset:    "AUTO",
	})
	if !errors.Is(err, domain.ErrAccountNotFound) {
		t.Fatalf("expected ErrAccountNotFound on cross-user account IDOR, got %v", err)
	}

	// CSV containing: 1 REF_ID duplicate, 1 keyless EXACT_MATCH duplicate, 1 genuine 2nd same-day coffee, 1 Netflix recurring match
	csvBody := strings.Join([]string{
		"Date,Narration,Chq./Ref.No.,Withdrawal Amt.",
		"02/12/2026,UPI/ZOMATO,UTR-EXISTING-1,450.00",
		"03/12/2026,STARBUCKS,,150.00",
		"03/12/2026,STARBUCKS,,150.00",
		"04/12/2026,NETFLIX INDIA,UTR-NEW-99,649.00",
	}, "\n")

	parsed, err := stmtUC.ParseStatement(ctx, userA, usecase.ParseStatementRequest{
		RawBytes:  []byte(csvBody),
		AccountID: &accA.ID,
		Preset:    "AUTO",
	})
	if err != nil {
		t.Fatalf("ParseStatement error: %v", err)
	}
	if len(parsed.Rows) != 4 {
		t.Fatalf("expected 4 rows, got %d", len(parsed.Rows))
	}
	if !parsed.Rows[0].IsDuplicate || parsed.Rows[0].DuplicateReason != "REF_ID" {
		t.Fatalf("expected row 0 duplicate REF_ID, got %+v", parsed.Rows[0])
	}
	if !parsed.Rows[1].IsDuplicate || parsed.Rows[1].DuplicateReason != "EXACT_MATCH" {
		t.Fatalf("expected row 1 duplicate EXACT_MATCH, got %+v", parsed.Rows[1])
	}
	// Crucial: 2nd identical coffee on 03/12 should NOT be false-positive flagged when DB only had 1!
	if parsed.Rows[2].IsDuplicate {
		t.Fatalf("expected 2nd Starbucks coffee NOT to be flagged duplicate, got %+v", parsed.Rows[2])
	}
	if parsed.Rows[3].IsDuplicate {
		t.Fatalf("expected Netflix row NOT duplicate")
	}
	if parsed.Rows[3].SuggestedSeriesID != netflixSeries.Series.ID.String() || parsed.Rows[3].SuggestedSeries != "Netflix Plan" {
		t.Fatalf("expected SuggestedSeries Netflix Plan (%s), got id=%q title=%q", netflixSeries.Series.ID, parsed.Rows[3].SuggestedSeriesID, parsed.Rows[3].SuggestedSeries)
	}
	if parsed.DuplicateCount != 2 {
		t.Fatalf("expected DuplicateCount=2, got %d", parsed.DuplicateCount)
	}
}

func TestBatchCreateTransactions_SecurityHardening(t *testing.T) {
	ctx := context.Background()
	_, txUC, accUC, _, _, _, _ := setupTestSubsystem()
	userID := uuid.New()

	acc, err := accUC.CreateAccount(ctx, userID, usecase.CreateAccountRequest{
		Name:            "Axis Bank",
		Type:            domain.AccountSavings,
		StartingBalance: 1000000,
		Currency:        "INR",
	})
	if err != nil {
		t.Fatalf("create acc: %v", err)
	}

	t.Run("Formula injection sanitized and keyless replay skipped", func(t *testing.T) {
		evilNote := "=WEBSERVICE(\"http://evil.invalid\")"
		txDate := time.Date(2026, 12, 1, 0, 0, 0, 0, time.UTC)

		res1, err := txUC.BatchCreateTransactions(ctx, userID, []usecase.CreateTransactionRequest{
			{
				AccountID:    acc.ID,
				CategoryID:   repository.CatDiningID,
				Type:         domain.TypeExpense,
				Amount:       25000,
				MerchantName: "=cmd|'/C calc'!A0",
				Date:         txDate,
				Source:       domain.SourceCSVImport,
				Notes:        &evilNote,
			},
			{
				AccountID:    acc.ID,
				CategoryID:   repository.CatDiningID,
				Type:         domain.TypeExpense,
				Amount:       25000,
				MerchantName: "=cmd|'/C calc'!A0",
				Date:         txDate,
				Source:       domain.SourceCSVImport,
			},
		})
		if err != nil {
			t.Fatalf("batch 1 error: %v", err)
		}
		if res1.ImportedCount != 2 {
			t.Fatalf("expected 2 initial imports, got %d", res1.ImportedCount)
		}
		if !strings.HasPrefix(res1.Transactions[0].MerchantName, "'=") {
			t.Fatalf("merchant formula injection not sanitized: %q", res1.Transactions[0].MerchantName)
		}
		if res1.Transactions[0].Notes == nil || !strings.HasPrefix(*res1.Transactions[0].Notes, "'=") {
			t.Fatalf("notes formula injection not sanitized: %v", res1.Transactions[0].Notes)
		}

		// Replay exact same 2 keyless rows -> both must be skipped!
		res2, err := txUC.BatchCreateTransactions(ctx, userID, []usecase.CreateTransactionRequest{
			{
				AccountID:    acc.ID,
				CategoryID:   repository.CatDiningID,
				Type:         domain.TypeExpense,
				Amount:       25000,
				MerchantName: "=cmd|'/C calc'!A0",
				Date:         txDate,
				Source:       domain.SourceCSVImport,
			},
			{
				AccountID:    acc.ID,
				CategoryID:   repository.CatDiningID,
				Type:         domain.TypeExpense,
				Amount:       25000,
				MerchantName: "=cmd|'/C calc'!A0",
				Date:         txDate,
				Source:       domain.SourceCSVImport,
			},
		})
		if err != nil {
			t.Fatalf("batch replay error: %v", err)
		}
		if res2.ImportedCount != 0 || res2.SkippedDuplicates != 2 {
			t.Fatalf("expected 0 imported and 2 skipped on replay, got imported=%d skipped=%d", res2.ImportedCount, res2.SkippedDuplicates)
		}
	})

	t.Run("Rejects excessive amount ceiling", func(t *testing.T) {
		_, err := txUC.BatchCreateTransactions(ctx, userID, []usecase.CreateTransactionRequest{
			{
				AccountID:    acc.ID,
				CategoryID:   repository.CatDiningID,
				Type:         domain.TypeExpense,
				Amount:       domain.IntegerMoney(importer.MaxAmountPaise + 1),
				MerchantName: "Huge Evil",
				Date:         time.Now().UTC(),
				Source:       domain.SourceCSVImport,
			},
		})
		if !errors.Is(err, domain.ErrInvalidAmount) {
			t.Fatalf("expected ErrInvalidAmount above ceiling, got %v", err)
		}
	})

	t.Run("Rejects out-of-range calendar dates", func(t *testing.T) {
		_, err := txUC.BatchCreateTransactions(ctx, userID, []usecase.CreateTransactionRequest{
			{
				AccountID:    acc.ID,
				CategoryID:   repository.CatDiningID,
				Type:         domain.TypeExpense,
				Amount:       1000,
				MerchantName: "Year 1800",
				Date:         time.Date(1800, 1, 1, 0, 0, 0, 0, time.UTC),
				Source:       domain.SourceCSVImport,
			},
		})
		if !errors.Is(err, domain.ErrInvalidDate) {
			t.Fatalf("expected ErrInvalidDate for year 1800, got %v", err)
		}
	})
}
