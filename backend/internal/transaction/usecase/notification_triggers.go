package usecase

import (
	"context"
	"fmt"
	"strconv"
	"strings"
	"time"

	"github.com/google/uuid"
	"github.com/kritagyasingh/finance-tracker-backend/internal/transaction/domain"
	"github.com/kritagyasingh/finance-tracker-backend/pkg/export"
)

// parseDecimalRupeesToPaise parses positive decimal strings (e.g. "1250.75", "1.005", "480")
// using integer splitting instead of floating-point multiplication so paise never drifts.
func parseDecimalRupeesToPaise(raw string) (domain.IntegerMoney, error) {
	clean := strings.TrimSpace(strings.ReplaceAll(raw, ",", ""))
	if clean == "" || strings.HasPrefix(clean, "-") {
		return 0, domain.ErrInvalidAmount
	}

	parts := strings.Split(clean, ".")
	if len(parts) > 2 {
		return 0, domain.ErrInvalidAmount
	}

	wholePart := parts[0]
	if wholePart == "" {
		wholePart = "0"
	}
	wholeVal, err := strconv.ParseInt(wholePart, 10, 64)
	if err != nil || wholeVal < 0 {
		return 0, domain.ErrInvalidAmount
	}

	var fracPaise int64
	if len(parts) == 2 {
		fracStr := parts[1]
		if fracStr == "" {
			fracPaise = 0
		} else {
			for i := 0; i < len(fracStr); i++ {
				if fracStr[i] < '0' || fracStr[i] > '9' {
					return 0, domain.ErrInvalidAmount
				}
			}
			switch len(fracStr) {
			case 1:
				val, _ := strconv.ParseInt(fracStr, 10, 64)
				fracPaise = val * 10
			case 2:
				val, _ := strconv.ParseInt(fracStr, 10, 64)
				fracPaise = val
			default:
				twoDigits, _ := strconv.ParseInt(fracStr[:2], 10, 64)
				fracPaise = twoDigits
				// Round half up cleanly without float64 precision loss
				if fracStr[2] >= '5' {
					fracPaise++
				}
			}
		}
	}

	totalPaise := wholeVal*100 + fracPaise
	if totalPaise <= 0 {
		return 0, domain.ErrInvalidAmount
	}
	return domain.IntegerMoney(totalPaise), nil
}

// emitSmsTransactionNotifications creates privacy-safe in-app notification records inside the active
// repository/transaction scope without embedding raw SMS contents.
func emitSmsTransactionNotifications(
	ctx context.Context,
	userID uuid.UUID,
	tx *domain.Transaction,
	createdAcc *domain.Account,
	isSalaryCredit bool,
	notifRepo domain.NotificationRepository,
) error {
	if notifRepo == nil || tx == nil {
		return nil
	}

	if createdAcc != nil {
		maskSuffix := "account"
		if createdAcc.MaskNumber != nil && strings.TrimSpace(*createdAcc.MaskNumber) != "" {
			maskSuffix = "ending in ••" + strings.TrimSpace(*createdAcc.MaskNumber)
		}
		title := "New Bank Account Detected"
		if createdAcc.Type == domain.AccountCreditCard {
			title = "New Card Detected"
		}
		dedupe := fmt.Sprintf("new_acc:%s", createdAcc.ID.String())
		if err := notifRepo.Create(ctx, &domain.Notification{
			ID:            uuid.New(),
			UserID:        userID,
			Type:          "SYSTEM",
			Title:         title,
			Message:       fmt.Sprintf("%s %s was detected and added to your accounts. Review its initial balance in Payment Options.", export.SanitizeExcelText(createdAcc.Name, 50), maskSuffix),
			TransactionID: &tx.ID,
			DedupeKey:     &dedupe,
			Metadata: map[string]any{
				"account_id": createdAcc.ID.String(),
				"route":      "/(tabs)/profile/accounts",
			},
			IsRead: false,
		}); err != nil {
			return err
		}
	}

	notifType := "SMS_CAPTURED"
	title := "SMS Transaction Captured"
	actionVerb := "Spent"
	if tx.Type == domain.TypeTransfer {
		actionVerb = "Transferred"
	} else if tx.Type == domain.TypeIncome {
		actionVerb = "Received"
		if isSalaryCredit {
			notifType = "SALARY_CREDITED"
			title = "Salary Credited"
		}
	}

	dedupe := fmt.Sprintf("sms_tx:%s", tx.ID.String())
	if err := notifRepo.Create(ctx, &domain.Notification{
		ID:            uuid.New(),
		UserID:        userID,
		Type:          notifType,
		Title:         title,
		Message:       fmt.Sprintf("%s %s (%s). Tap to review or adjust category.", actionVerb, export.FormatINR(int64(tx.Amount)), export.SanitizeExcelText(tx.MerchantName, 50)),
		TransactionID: &tx.ID,
		DedupeKey:     &dedupe,
		Metadata: map[string]any{
			"transaction_id": tx.ID.String(),
			"tx_type":        string(tx.Type),
			"route":          "/(tabs)/activity",
		},
		IsRead: false,
	}); err != nil {
		return err
	}
	return nil
}

// checkAndEmitBudgetAlerts evaluates the user's budget for the expense category and emits
// threshold (alert_threshold_percent) and limit (100%) alerts at most once per billing period.
func checkAndEmitBudgetAlerts(
	ctx context.Context,
	userID uuid.UUID,
	categoryID uuid.UUID,
	txDate time.Time,
	txID *uuid.UUID,
	txRepo domain.TransactionRepository,
	budgetRepo domain.BudgetRepository,
	catRepo domain.CategoryRepository,
	notifRepo domain.NotificationRepository,
) error {
	if budgetRepo == nil || notifRepo == nil || txRepo == nil {
		return nil
	}

	budget, err := budgetRepo.GetByCategory(ctx, userID, categoryID)
	if err != nil || budget == nil || budget.LimitAmount <= 0 {
		return nil
	}

	refDate := txDate.UTC()
	if refDate.IsZero() {
		refDate = time.Now().UTC()
	}

	var startDate, endDate time.Time
	var periodKey string
	if strings.EqualFold(budget.Period, "WEEKLY") {
		year, week := refDate.ISOWeek()
		periodKey = fmt.Sprintf("%04d-W%02d", year, week)
		offset := (int(refDate.Weekday()) + 6) % 7 // Monday start
		startDate = time.Date(refDate.Year(), refDate.Month(), refDate.Day()-offset, 0, 0, 0, 0, time.UTC)
		endDate = startDate.AddDate(0, 0, 7).Add(-time.Nanosecond)
	} else {
		periodKey = refDate.Format("2006-01")
		startDate = time.Date(refDate.Year(), refDate.Month(), 1, 0, 0, 0, 0, time.UTC)
		endDate = startDate.AddDate(0, 1, 0).Add(-time.Nanosecond)
	}

	catFilter := categoryID
	txs, _, err := txRepo.List(ctx, userID, domain.TransactionFilter{
		CategoryID: &catFilter,
		StartDate:  &startDate,
		EndDate:    &endDate,
		Limit:      500,
	})
	if err != nil {
		return nil
	}

	var spent domain.IntegerMoney
	for _, t := range txs {
		spent += domain.EffectiveExpenseAmount(t)
	}

	usedPercent := int((int64(spent) * 100) / int64(budget.LimitAmount))
	threshold := budget.AlertThresholdPercent
	if threshold <= 0 || threshold > 100 {
		threshold = 80
	}

	var milestone int
	switch {
	case usedPercent >= 100:
		milestone = 100
	case usedPercent >= threshold:
		milestone = threshold
	default:
		return nil
	}

	catName := "Category"
	if catRepo != nil {
		if cat, cErr := catRepo.GetByID(ctx, categoryID); cErr == nil && cat != nil && strings.TrimSpace(cat.Name) != "" {
			catName = export.SanitizeExcelText(cat.Name, 40)
		}
	}

	title := fmt.Sprintf("%s Budget Alert (%d%%)", catName, milestone)
	msg := fmt.Sprintf("Your %s spending reached %d%% of your %s budget (%s of %s).",
		catName, usedPercent, strings.ToLower(budget.Period),
		export.FormatINR(int64(spent)), export.FormatINR(int64(budget.LimitAmount)),
	)
	if milestone >= 100 {
		title = fmt.Sprintf("%s Budget Exceeded", catName)
	}

	dedupe := fmt.Sprintf("budget:%s:%s:%d", budget.ID.String(), periodKey, milestone)
	return notifRepo.Create(ctx, &domain.Notification{
		ID:            uuid.New(),
		UserID:        userID,
		Type:          "BUDGET_ALERT",
		Title:         title,
		Message:       msg,
		TransactionID: txID,
		DedupeKey:     &dedupe,
		Metadata: map[string]any{
			"budget_id":    budget.ID.String(),
			"category_id":  categoryID.String(),
			"used_percent": usedPercent,
			"milestone":    milestone,
			"period":       periodKey,
			"route":        "/(tabs)/analytics",
		},
		IsRead: false,
	})
}
