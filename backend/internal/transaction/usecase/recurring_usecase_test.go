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

func TestRecurringSeriesAutoMatchBackfillAndFeedGrouping(t *testing.T) {
	ctx := context.Background()
	repos := repository.NewMemoryRepositories()
	userID := uuid.New()

	accUC := usecase.NewAccountUseCase(repos.AccountRepo)
	txUC := usecase.NewTransactionUseCase(repos.TransactionRepo, repos.AccountRepo, repos.CategoryRepo)
	txUC.SetUnitOfWork(repos.UnitOfWork)
	txUC.SetRecurringRepository(repos.RecurringRepo)

	smsUC := usecase.NewSmsIngestUseCase(repos.TransactionRepo, repos.AccountRepo, repos.CategoryRepo)
	smsUC.SetRecurringRepository(repos.RecurringRepo)

	recUC := usecase.NewRecurringUseCase(repos.RecurringRepo, repos.UnitOfWork)

	mask := "1234"
	acc, err := accUC.CreateAccount(ctx, userID, usecase.CreateAccountRequest{
		Name:            "HDFC Bank",
		Type:            domain.AccountSavings,
		MaskNumber:      &mask,
		StartingBalance: 1000000,
	})
	if err != nil {
		t.Fatalf("failed creating account: %v", err)
	}

	now := time.Now().UTC()
	prevMonth := now.AddDate(0, -1, 0)

	// Past unlinked transactions before series exists
	past1, err := txUC.CreateTransaction(ctx, userID, usecase.CreateTransactionRequest{
		AccountID:    acc.ID,
		CategoryID:   repository.CatFuelID,
		Type:         domain.TypeExpense,
		Amount:       14000,
		MerchantName: "Uber Ride",
		Date:         prevMonth,
		Source:       domain.SourceManual,
	})
	if err != nil {
		t.Fatalf("create past1: %v", err)
	}
	_, err = txUC.CreateTransaction(ctx, userID, usecase.CreateTransactionRequest{
		AccountID:    acc.ID,
		CategoryID:   repository.CatFuelID,
		Type:         domain.TypeExpense,
		Amount:       16000,
		MerchantName: "Rapido Auto",
		Date:         now.Add(-2 * time.Hour),
		Source:       domain.SourceManual,
	})
	if err != nil {
		t.Fatalf("create past2: %v", err)
	}

	// Create tracked group without auto_backfill first so we test pending match detection
	refAmt := domain.IntegerMoney(15000)
	catFuel := repository.CatFuelID
	created, err := recUC.CreateSeries(ctx, userID, usecase.CreateRecurringSeriesRequest{
		Title:             "Cab Commute",
		SeriesKind:        domain.SeriesKindTrackedGroup,
		Type:              domain.TypeExpense,
		DefaultCategoryID: &catFuel,
		ReferenceAmount:   &refAmt,
		MatchKeywords:     []string{"uber", "rapido"},
		TZOffsetMinutes:   330,
	})
	if err != nil {
		t.Fatalf("create series: %v", err)
	}
	if created.UnlinkedMatchCount != 2 || created.UnlinkedMatchTotal != 30000 {
		t.Fatalf("expected 2 unlinked matches totaling 30000, got %d (%d)", created.UnlinkedMatchCount, created.UnlinkedMatchTotal)
	}

	// Execute backfill
	backfillRes, err := recUC.BackfillSeries(ctx, userID, created.Series.ID, 330)
	if err != nil {
		t.Fatalf("backfill series: %v", err)
	}
	if backfillRes.LinkedCount != 2 {
		t.Fatalf("expected 2 backfilled entries, got %d", backfillRes.LinkedCount)
	}
	if backfillRes.Detail.UnlinkedMatchCount != 0 {
		t.Fatalf("expected 0 unlinked matches after backfill, got %d", backfillRes.Detail.UnlinkedMatchCount)
	}

	// New manual transaction auto-matches "Uber"
	newManual, err := txUC.CreateTransaction(ctx, userID, usecase.CreateTransactionRequest{
		AccountID:    acc.ID,
		CategoryID:   repository.CatFuelID,
		Type:         domain.TypeExpense,
		Amount:       15500,
		MerchantName: "Uber Premier",
		Date:         now.Add(-1 * time.Hour),
		Source:       domain.SourceManual,
	})
	if err != nil {
		t.Fatalf("create manual ride: %v", err)
	}
	if newManual.RecurringSeriesID == nil || *newManual.RecurringSeriesID != created.Series.ID {
		t.Fatalf("expected manual Uber ride to auto-link to Cab Commute series")
	}

	// SMS ingest auto-matches "Rapido"
	smsTx, err := smsUC.IngestSMS(ctx, userID, usecase.IngestSmsRequest{
		Sender:    "VK-HDFCBK",
		Body:      "Rs. 145.00 debited from A/c XX1234 towards Rapido on 06-12-26 Ref 99887766",
		Timestamp: now,
	})
	if err != nil {
		t.Fatalf("ingest sms: %v", err)
	}
	if smsTx.RecurringSeriesID == nil || *smsTx.RecurringSeriesID != created.Series.ID {
		t.Fatalf("expected SMS Rapido ride to auto-link to Cab Commute series")
	}

	// Scheduled Bill with group_in_feed=false stays ungrouped in feed
	billCat := repository.CatBillsID
	billAmt := domain.IntegerMoney(108000)
	billSeries, err := recUC.CreateSeries(ctx, userID, usecase.CreateRecurringSeriesRequest{
		Title:             "Health Insurance",
		SeriesKind:        domain.SeriesKindScheduledBill,
		Type:              domain.TypeExpense,
		DefaultCategoryID: &billCat,
		ReferenceAmount:   &billAmt,
		MatchKeywords:     []string{"care health"},
		TZOffsetMinutes:   330,
	})
	if err != nil {
		t.Fatalf("create bill series: %v", err)
	}
	if billSeries.Series.GroupInFeed {
		t.Fatalf("expected SCHEDULED_BILL to default group_in_feed=false")
	}
	_, err = txUC.CreateTransaction(ctx, userID, usecase.CreateTransactionRequest{
		AccountID:    acc.ID,
		CategoryID:   repository.CatBillsID,
		Type:         domain.TypeExpense,
		Amount:       108000,
		MerchantName: "Care Health Insurance",
		Date:         now.Add(-30 * time.Minute),
		Source:       domain.SourceManual,
	})
	if err != nil {
		t.Fatalf("create insurance bill tx: %v", err)
	}

	// Check Grouped Feed vs Ungrouped Feed parity
	groupedFeed, err := txUC.ListTransactionFeed(ctx, userID, domain.TransactionFilter{
		GroupRecurring:       true,
		IncludeMonthlyTotals: true,
		TZOffsetMinutes:      330,
		Limit:                50,
	})
	if err != nil {
		t.Fatalf("grouped feed: %v", err)
	}
	ungroupedFeed, err := txUC.ListTransactionFeed(ctx, userID, domain.TransactionFilter{
		GroupRecurring:       false,
		IncludeMonthlyTotals: true,
		TZOffsetMinutes:      330,
		Limit:                50,
	})
	if err != nil {
		t.Fatalf("ungrouped feed: %v", err)
	}

	// In grouped feed, only Health Insurance should remain in individual Transactions (4 Cab rides collapsed)
	if len(groupedFeed.Transactions) != 1 || groupedFeed.Transactions[0].MerchantName != "Care Health Insurance" {
		t.Fatalf("expected only Care Health Insurance in grouped individual feed, got %+v", groupedFeed.Transactions)
	}
	if len(ungroupedFeed.Transactions) != 5 {
		t.Fatalf("expected 5 individual rows in ungrouped feed, got %d", len(ungroupedFeed.Transactions))
	}
	if len(groupedFeed.SeriesRollups) == 0 {
		t.Fatalf("expected monthly series rollups in grouped feed")
	}

	// Monthly totals must be mathematically identical across Grouped and All views
	if len(groupedFeed.MonthlyTotals) != len(ungroupedFeed.MonthlyTotals) {
		t.Fatalf("monthly totals slice mismatch between grouped (%d) and ungrouped (%d)", len(groupedFeed.MonthlyTotals), len(ungroupedFeed.MonthlyTotals))
	}
	for i := range groupedFeed.MonthlyTotals {
		if groupedFeed.MonthlyTotals[i] != ungroupedFeed.MonthlyTotals[i] {
			t.Fatalf("month %d total mismatch: grouped=%+v ungrouped=%+v", i, groupedFeed.MonthlyTotals[i], ungroupedFeed.MonthlyTotals[i])
		}
	}

	// Unlinking a single transaction emits audit history log & updates series total
	unlinked, err := txUC.UpdateTransaction(ctx, userID, past1.ID, usecase.UpdateTransactionRequest{
		ClearRecurringSeries: true,
	})
	if err != nil {
		t.Fatalf("unlink past1: %v", err)
	}
	if unlinked.RecurringSeriesID != nil {
		t.Fatalf("expected recurring_series_id cleared")
	}
	if len(unlinked.EditHistory) == 0 {
		t.Fatalf("expected audit log entry when unlinking transaction from series")
	}

	// Hard deleting series unlinks remaining entries without removing transactions
	if err := recUC.DeleteSeries(ctx, userID, created.Series.ID, true); err != nil {
		t.Fatalf("delete series: %v", err)
	}
	postDeleteFeed, err := txUC.ListTransactionFeed(ctx, userID, domain.TransactionFilter{Limit: 50})
	if err != nil {
		t.Fatalf("post delete feed: %v", err)
	}
	if len(postDeleteFeed.Transactions) != 5 {
		t.Fatalf("expected all 5 transactions preserved after series deletion, got %d", len(postDeleteFeed.Transactions))
	}
}
