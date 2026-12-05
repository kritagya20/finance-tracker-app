package domain

import (
	"math"
	"sort"
	"time"

	"github.com/google/uuid"
)

// EffectiveExpenseAmount mirrors TypeScript getEffectiveExpenseAmount:
// excludes TRANSFER, INCOME, settlements, and refund credits; uses personalShareAmount when present;
// subtracts applied refundedAmount; clamps at >= 0.
func EffectiveExpenseAmount(tx Transaction) IntegerMoney {
	if tx.Type != TypeExpense || tx.IsSettlement || tx.IsRefund {
		return 0
	}
	netShare := tx.Amount
	if tx.PersonalShareAmount != nil {
		if *tx.PersonalShareAmount > 0 {
			netShare = *tx.PersonalShareAmount
		} else {
			netShare = 0
		}
	}
	refunded := tx.RefundedAmount
	if refunded < 0 {
		refunded = 0
	}
	eff := netShare - refunded
	if eff < 0 {
		return 0
	}
	return eff
}

// EffectiveIncomeAmount mirrors TypeScript getEffectiveIncomeAmount:
// excludes EXPENSE, TRANSFER, settlements, and refund credits.
func EffectiveIncomeAmount(tx Transaction) IntegerMoney {
	if tx.Type != TypeIncome || tx.IsSettlement || tx.IsRefund {
		return 0
	}
	if tx.Amount < 0 {
		return 0
	}
	return tx.Amount
}

// ComputeAccountDeltas calculates the source and optional destination balance changes caused by a transaction.
// External payments covered by a flatmate (PaidByContactID != nil) do not debit user's own accounts.
func ComputeAccountDeltas(tx Transaction) (sourceDelta IntegerMoney, destDelta IntegerMoney) {
	if tx.PaidByContactID != nil && *tx.PaidByContactID != uuid.Nil {
		return 0, 0
	}
	switch tx.Type {
	case TypeExpense:
		return -tx.Amount, 0
	case TypeIncome:
		return tx.Amount, 0
	case TypeTransfer:
		if tx.DestinationAccountID != nil && *tx.DestinationAccountID != uuid.Nil {
			return -tx.Amount, tx.Amount
		}
		return -tx.Amount, 0
	default:
		return 0, 0
	}
}

// HasSettledPeerAllocations returns true if any peer split allocation already has partial/full settlements recorded.
func HasSettledPeerAllocations(tx Transaction) bool {
	for _, alloc := range tx.PeerSplits {
		if alloc.SettledAmount > 0 || alloc.Status == PeerStatusPartial || alloc.Status == PeerStatusSettled {
			return true
		}
	}
	return false
}

// PlanFifoSettlementResult holds the exact mutations required to settle open peer split allocations in FIFO order.
type PlanFifoSettlementResult struct {
	UpdatedAllocations  []PeerSplitAllocation
	SettledTotalApplied IntegerMoney
	TotalOwedToYouOpen  IntegerMoney
	TotalYouOweOpen     IntegerMoney
	NetBalanceBefore    IntegerMoney
}

// PlanFifoSettlement computes chronological FIFO settlement updates for a single contact,
// supporting partial payments, multi-person splits, and ₹0 cross-offsets identically to the mobile engine.
func PlanFifoSettlement(
	allocations []PeerSplitAllocation,
	txDates map[uuid.UUID]time.Time,
	contactID uuid.UUID,
	settlementAmountPaise IntegerMoney,
	settlementTxID *uuid.UUID,
	now time.Time,
) PlanFifoSettlementResult {
	var openOwed []PeerSplitAllocation
	var openOwe []PeerSplitAllocation
	var totalOwedToYou IntegerMoney
	var totalYouOwe IntegerMoney

	for _, a := range allocations {
		if a.ContactID != contactID {
			continue
		}
		rem := a.OwedAmount - a.SettledAmount
		if rem <= 0 || a.Status == PeerStatusSettled {
			continue
		}
		if a.Direction == PeerDirOwedToYou {
			totalOwedToYou += rem
			openOwed = append(openOwed, a)
		} else {
			totalYouOwe += rem
			openOwe = append(openOwe, a)
		}
	}

	sortChrono := func(items []PeerSplitAllocation) {
		sort.SliceStable(items, func(i, j int) bool {
			di := txDates[items[i].TransactionID]
			dj := txDates[items[j].TransactionID]
			if !di.Equal(dj) {
				return di.Before(dj)
			}
			return items[i].CreatedAt.Before(items[j].CreatedAt)
		})
	}
	sortChrono(openOwed)
	sortChrono(openOwe)

	var updated []PeerSplitAllocation
	cash := settlementAmountPaise
	if cash < 0 {
		cash = 0
	}

	applyBucket := func(items []PeerSplitAllocation, budget IntegerMoney) IntegerMoney {
		remBudget := budget
		for _, a := range items {
			if remBudget <= 0 {
				break
			}
			openAmt := a.OwedAmount - a.SettledAmount
			if openAmt <= 0 {
				continue
			}
			take := openAmt
			if remBudget < take {
				take = remBudget
			}
			nextSettled := a.SettledAmount + take
			nextStatus := PeerStatusPartial
			var settledAt *time.Time
			if nextSettled >= a.OwedAmount {
				nextStatus = PeerStatusSettled
				t := now
				settledAt = &t
			} else {
				settledAt = a.SettledAt
			}

			ids := make([]uuid.UUID, len(a.SettlementTxIDs))
			copy(ids, a.SettlementTxIDs)
			if settlementTxID != nil && *settlementTxID != uuid.Nil {
				found := false
				for _, id := range ids {
					if id == *settlementTxID {
						found = true
						break
					}
				}
				if !found {
					ids = append(ids, *settlementTxID)
				}
			}

			a.SettledAmount = nextSettled
			a.Status = nextStatus
			a.SettledAt = settledAt
			a.SettlementTxIDs = ids
			a.UpdatedAt = now
			updated = append(updated, a)
			remBudget -= take
		}
		return budget - remBudget
	}

	netBefore := totalOwedToYou - totalYouOwe
	var settledApplied IntegerMoney

	if netBefore == 0 {
		crossOffset := totalOwedToYou
		if totalYouOwe < crossOffset {
			crossOffset = totalYouOwe
		}
		settledApplied += applyBucket(openOwed, crossOffset)
		applyBucket(openOwe, crossOffset)
	} else if netBefore > 0 {
		offsetBudget := totalYouOwe
		if totalOwedToYou < offsetBudget {
			offsetBudget = totalOwedToYou
		}
		applyBucket(openOwe, offsetBudget)
		settledApplied = applyBucket(openOwed, cash+offsetBudget)
	} else {
		offsetBudget := totalOwedToYou
		if totalYouOwe < offsetBudget {
			offsetBudget = totalYouOwe
		}
		applyBucket(openOwed, offsetBudget)
		settledApplied = applyBucket(openOwe, cash+offsetBudget)
	}

	return PlanFifoSettlementResult{
		UpdatedAllocations:  updated,
		SettledTotalApplied: settledApplied,
		TotalOwedToYouOpen:  totalOwedToYou,
		TotalYouOweOpen:     totalYouOwe,
		NetBalanceBefore:    netBefore,
	}
}

// ComputeFinanceSummary computes exact cash, credit-card dues, receivables/payables, monthly income/spent,
// and budget utilization using milestone-1/2 domain rules.
func ComputeFinanceSummary(
	accounts []Account,
	monthTxs []Transaction,
	budgets []Budget,
	allocations []PeerSplitAllocation,
) *FinanceSummary {
	var liquidBalance IntegerMoney
	var totalCCDue IntegerMoney
	calibratedCount := 0
	uncalibratedCount := 0

	for _, acc := range accounts {
		if !acc.IsActive {
			continue
		}
		if acc.IsBalanceCalibrated {
			calibratedCount++
		} else {
			uncalibratedCount++
			continue
		}
		if acc.Type == AccountCreditCard {
			if acc.CurrentBalance < 0 {
				totalCCDue += -acc.CurrentBalance
			}
		} else {
			liquidBalance += acc.CurrentBalance
		}
	}

	var monthlyIncome, monthlySpent IntegerMoney
	for _, tx := range monthTxs {
		if tx.Type == TypeIncome {
			monthlyIncome += EffectiveIncomeAmount(tx)
		} else if tx.Type == TypeExpense {
			monthlySpent += EffectiveExpenseAmount(tx)
		}
	}

	var monthlyBudgetLimit IntegerMoney
	for _, b := range budgets {
		if b.Period == "MONTHLY" {
			monthlyBudgetLimit += b.LimitAmount
		}
	}

	var totalOwedToYou, totalYouOwe IntegerMoney
	for _, alloc := range allocations {
		rem := alloc.OwedAmount - alloc.SettledAmount
		if rem <= 0 || alloc.Status == PeerStatusSettled {
			continue
		}
		if alloc.Direction == PeerDirOwedToYou {
			totalOwedToYou += rem
		} else {
			totalYouOwe += rem
		}
	}

	budgetRemaining := monthlyBudgetLimit - monthlySpent
	var usedPercent float64
	if monthlyBudgetLimit > 0 {
		usedPercent = math.Min(100.0, (float64(monthlySpent)/float64(monthlyBudgetLimit))*100.0)
	}

	return &FinanceSummary{
		TotalBalance:              liquidBalance,
		MonthlyIncome:             monthlyIncome,
		MonthlySpent:              monthlySpent,
		MonthlyBudgetLimit:        monthlyBudgetLimit,
		MonthlyBudgetSpent:        monthlySpent,
		BudgetUsedPercent:         usedPercent,
		BudgetRemaining:           budgetRemaining,
		IsBalanceCalibrated:       uncalibratedCount == 0,
		HasUncalibratedAccounts:   uncalibratedCount > 0,
		CalibratedAccountsCount:   calibratedCount,
		UncalibratedAccountsCount: uncalibratedCount,
		TotalOwedToYou:            totalOwedToYou,
		TotalYouOwe:               totalYouOwe,
		TotalCreditCardDues:       totalCCDue,
	}
}
