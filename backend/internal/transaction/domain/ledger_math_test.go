package domain_test

import (
	"testing"
	"time"

	"github.com/google/uuid"
	"github.com/kritagyasingh/finance-tracker-backend/internal/transaction/domain"
	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
)

func TestEffectiveAmountsAndSummary(t *testing.T) {
	share := domain.IntegerMoney(50000) // ₹500
	accBank := domain.Account{
		ID:                  uuid.New(),
		Type:                domain.AccountSavings,
		CurrentBalance:      1000000, // ₹10,000
		IsActive:            true,
		IsBalanceCalibrated: true,
	}
	ccLimit := domain.IntegerMoney(10000000)
	ccAvl := domain.IntegerMoney(8500000)
	accCC := domain.Account{
		ID:                   uuid.New(),
		Type:                 domain.AccountCreditCard,
		CurrentBalance:       -150000, // -₹1,500 dues
		CreditLimit:          &ccLimit,
		AvailableCreditLimit: &ccAvl,
		IsActive:             true,
		IsBalanceCalibrated:  true,
	}
	accUncal := domain.Account{
		ID:                  uuid.New(),
		Type:                domain.AccountCash,
		CurrentBalance:      500000,
		IsActive:            true,
		IsBalanceCalibrated: false,
	}

	txs := []domain.Transaction{
		{Type: domain.TypeIncome, Amount: 5000000},                        // ₹50,000 salary
		{Type: domain.TypeIncome, Amount: 20000, IsRefund: true},          // ₹200 refund inflow -> excluded
		{Type: domain.TypeIncome, Amount: 50000, IsSettlement: true},      // ₹500 settlement -> excluded
		{Type: domain.TypeExpense, Amount: 100000, PersonalShareAmount: &share, RefundedAmount: 20000}, // ₹500 - ₹200 = ₹300
		{Type: domain.TypeExpense, Amount: 30000, RefundedAmount: 50000},  // Over-refunded -> clamped 0
		{Type: domain.TypeExpense, Amount: 25000, IsSettlement: true},     // Settlement -> excluded
		{Type: domain.TypeTransfer, Amount: 100000},                       // Transfer -> excluded
	}

	assert.Equal(t, domain.IntegerMoney(30000), domain.EffectiveExpenseAmount(txs[3]))
	assert.Equal(t, domain.IntegerMoney(0), domain.EffectiveExpenseAmount(txs[4]))
	assert.Equal(t, domain.IntegerMoney(0), domain.EffectiveIncomeAmount(txs[1]))
	assert.Equal(t, domain.IntegerMoney(5000000), domain.EffectiveIncomeAmount(txs[0]))

	allocs := []domain.PeerSplitAllocation{
		{Direction: domain.PeerDirOwedToYou, OwedAmount: 50000, SettledAmount: 20000, Status: domain.PeerStatusPartial},
		{Direction: domain.PeerDirYouOwe, OwedAmount: 30000, SettledAmount: 0, Status: domain.PeerStatusOpen},
	}

	summary := domain.ComputeFinanceSummary([]domain.Account{accBank, accCC, accUncal}, txs, nil, allocs)
	assert.Equal(t, domain.IntegerMoney(1000000), summary.TotalBalance)
	assert.Equal(t, domain.IntegerMoney(150000), summary.TotalCreditCardDues)
	assert.Equal(t, domain.IntegerMoney(5000000), summary.MonthlyIncome)
	assert.Equal(t, domain.IntegerMoney(30000), summary.MonthlySpent)
	assert.Equal(t, domain.IntegerMoney(30000), summary.TotalOwedToYou)
	assert.Equal(t, domain.IntegerMoney(30000), summary.TotalYouOwe)
	assert.True(t, summary.HasUncalibratedAccounts)
	assert.False(t, summary.IsBalanceCalibrated)
	assert.Equal(t, 2, summary.CalibratedAccountsCount)
	assert.Equal(t, 1, summary.UncalibratedAccountsCount)
}

func TestPlanFifoSettlement_PartialAndCrossOffset(t *testing.T) {
	contactID := uuid.New()
	tx1 := uuid.New()
	tx2 := uuid.New()
	tx3 := uuid.New()
	now := time.Now().UTC()

	dates := map[uuid.UUID]time.Time{
		tx1: now.Add(-72 * time.Hour),
		tx2: now.Add(-48 * time.Hour),
		tx3: now.Add(-24 * time.Hour),
	}

	allocs := []domain.PeerSplitAllocation{
		{ID: uuid.New(), TransactionID: tx1, ContactID: contactID, Direction: domain.PeerDirOwedToYou, OwedAmount: 40000, Status: domain.PeerStatusOpen},
		{ID: uuid.New(), TransactionID: tx2, ContactID: contactID, Direction: domain.PeerDirOwedToYou, OwedAmount: 60000, Status: domain.PeerStatusOpen},
		{ID: uuid.New(), TransactionID: tx3, ContactID: contactID, Direction: domain.PeerDirYouOwe, OwedAmount: 100000, Status: domain.PeerStatusOpen},
	}

	// Exact ₹0 cross-offset: owed=₹1000, youOwe=₹1000
	planZero := domain.PlanFifoSettlement(allocs, dates, contactID, 0, nil, now)
	require.Len(t, planZero.UpdatedAllocations, 3)
	for _, a := range planZero.UpdatedAllocations {
		assert.Equal(t, domain.PeerStatusSettled, a.Status)
		assert.Equal(t, a.OwedAmount, a.SettledAmount)
	}

	// Net positive partial: drop tx3, keep tx1 (₹400) + tx2 (₹600) and pay ₹500
	settleTxID := uuid.New()
	planPartial := domain.PlanFifoSettlement(allocs[:2], dates, contactID, 50000, &settleTxID, now)
	require.Len(t, planPartial.UpdatedAllocations, 2)
	assert.Equal(t, domain.IntegerMoney(50000), planPartial.SettledTotalApplied)
	assert.Equal(t, domain.PeerStatusSettled, planPartial.UpdatedAllocations[0].Status)
	assert.Equal(t, domain.PeerStatusPartial, planPartial.UpdatedAllocations[1].Status)
	assert.Equal(t, domain.IntegerMoney(10000), planPartial.UpdatedAllocations[1].SettledAmount)
	assert.Contains(t, planPartial.UpdatedAllocations[1].SettlementTxIDs, settleTxID)
}
