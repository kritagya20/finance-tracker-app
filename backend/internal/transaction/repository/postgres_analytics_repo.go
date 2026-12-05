package repository

import (
	"context"
	"fmt"
	"math"
	"time"

	"github.com/google/uuid"
	"github.com/kritagyasingh/finance-tracker-backend/internal/transaction/domain"
)

type PostgresAnalyticsRepository struct {
	db DBTX
}

func NewPostgresAnalyticsRepository(db DBTX) *PostgresAnalyticsRepository {
	return &PostgresAnalyticsRepository{db: db}
}

const effectiveExpenseSQL = `GREATEST(0, COALESCE(t.personal_share_amount, t.amount) - COALESCE(t.refunded_amount, 0))`

func (r *PostgresAnalyticsRepository) GetSummary(ctx context.Context, userID uuid.UUID) (*domain.FinanceSummary, error) {
	accounts, err := NewPostgresAccountRepository(r.db).List(ctx, userID)
	if err != nil {
		return nil, err
	}
	budgets, err := NewPostgresBudgetRepository(r.db).List(ctx, userID)
	if err != nil {
		return nil, err
	}
	allocations, err := NewPostgresSplitContactRepository(r.db).ListAllocationsByUser(ctx, userID)
	if err != nil {
		return nil, err
	}

	now := time.Now().UTC()
	startOfMonth := time.Date(now.Year(), now.Month(), 1, 0, 0, 0, 0, time.UTC)
	endOfMonth := startOfMonth.AddDate(0, 1, 0).Add(-time.Nanosecond)

	rows, err := r.db.Query(ctx, `
		SELECT type, amount, personal_share_amount, paid_by_contact_id, is_settlement, is_refund, refunded_amount
		FROM transactions
		WHERE user_id = $1 AND date >= $2 AND date <= $3
	`, userID, startOfMonth, endOfMonth)
	if err != nil {
		return nil, fmt.Errorf("load monthly transactions for summary: %w", err)
	}
	defer rows.Close()

	var monthTxs []domain.Transaction
	for rows.Next() {
		var tx domain.Transaction
		var txType string
		if err := rows.Scan(
			&txType, &tx.Amount, &tx.PersonalShareAmount, &tx.PaidByContactID,
			&tx.IsSettlement, &tx.IsRefund, &tx.RefundedAmount,
		); err != nil {
			return nil, err
		}
		tx.Type = domain.TransactionType(txType)
		monthTxs = append(monthTxs, tx)
	}
	if err := rows.Err(); err != nil {
		return nil, err
	}

	return domain.ComputeFinanceSummary(accounts, monthTxs, budgets, allocations), nil
}

func (r *PostgresAnalyticsRepository) GetCashFlow(ctx context.Context, userID uuid.UUID, start, end time.Time) ([]domain.CashFlowPoint, error) {
	rows, err := r.db.Query(ctx, fmt.Sprintf(`
		SELECT to_char(date_trunc('month', t.date AT TIME ZONE 'UTC'), 'Mon YYYY') AS period,
		       date_trunc('month', t.date AT TIME ZONE 'UTC') AS bucket,
		       COALESCE(SUM(CASE WHEN t.type = 'INCOME' AND t.is_settlement = FALSE AND t.is_refund = FALSE THEN t.amount ELSE 0 END), 0) AS income,
		       COALESCE(SUM(CASE WHEN t.type = 'EXPENSE' AND t.is_settlement = FALSE AND t.is_refund = FALSE THEN %s ELSE 0 END), 0) AS spent
		FROM transactions t
		WHERE t.user_id = $1 AND t.date >= $2 AND t.date <= $3
		GROUP BY bucket
		ORDER BY bucket ASC
	`, effectiveExpenseSQL), userID, start.UTC(), end.UTC())
	if err != nil {
		return nil, fmt.Errorf("get cashflow: %w", err)
	}
	defer rows.Close()

	var points []domain.CashFlowPoint
	for rows.Next() {
		var p domain.CashFlowPoint
		var bucket time.Time
		if err := rows.Scan(&p.Period, &bucket, &p.Income, &p.Spent); err != nil {
			return nil, err
		}
		p.Net = p.Income - p.Spent
		points = append(points, p)
	}
	return points, rows.Err()
}

func (r *PostgresAnalyticsRepository) GetCategorySpend(ctx context.Context, userID uuid.UUID, start, end time.Time) ([]domain.CategorySpendPoint, error) {
	rows, err := r.db.Query(ctx, fmt.Sprintf(`
		SELECT t.category_id,
		       COALESCE(c.name, 'Other'),
		       COALESCE(c.icon_name, 'CircleDollarSign'),
		       COALESCE(c.color_hex, '#94a3b8'),
		       COALESCE(SUM(%s), 0) AS total_amount,
		       COUNT(*)::INT AS tx_count
		FROM transactions t
		LEFT JOIN categories c ON c.id = t.category_id
		WHERE t.user_id = $1
		  AND t.type = 'EXPENSE'
		  AND t.is_settlement = FALSE
		  AND t.is_refund = FALSE
		  AND t.date >= $2
		  AND t.date <= $3
		GROUP BY t.category_id, c.name, c.icon_name, c.color_hex
		ORDER BY total_amount DESC
	`, effectiveExpenseSQL), userID, start.UTC(), end.UTC())
	if err != nil {
		return nil, fmt.Errorf("get category spend: %w", err)
	}
	defer rows.Close()

	var points []domain.CategorySpendPoint
	var totalSpend domain.IntegerMoney
	for rows.Next() {
		var p domain.CategorySpendPoint
		if err := rows.Scan(&p.CategoryID, &p.CategoryName, &p.IconName, &p.ColorHex, &p.TotalAmount, &p.Count); err != nil {
			return nil, err
		}
		totalSpend += p.TotalAmount
		points = append(points, p)
	}
	if err := rows.Err(); err != nil {
		return nil, err
	}
	if totalSpend > 0 {
		for i := range points {
			points[i].Percentage = (float64(points[i].TotalAmount) / float64(totalSpend)) * 100.0
		}
	}
	return points, nil
}

func (r *PostgresAnalyticsRepository) GetTopMerchants(ctx context.Context, userID uuid.UUID, start, end time.Time, limit int) ([]domain.MerchantSpendPoint, error) {
	if limit <= 0 {
		limit = 5
	}
	rows, err := r.db.Query(ctx, fmt.Sprintf(`
		SELECT trim(t.merchant_name) AS merchant,
		       COALESCE(SUM(%s), 0) AS total_amount,
		       COUNT(*)::INT AS tx_count
		FROM transactions t
		WHERE t.user_id = $1
		  AND t.type = 'EXPENSE'
		  AND t.is_settlement = FALSE
		  AND t.is_refund = FALSE
		  AND t.date >= $2
		  AND t.date <= $3
		GROUP BY trim(t.merchant_name)
		ORDER BY total_amount DESC
		LIMIT $4
	`, effectiveExpenseSQL), userID, start.UTC(), end.UTC(), limit)
	if err != nil {
		return nil, fmt.Errorf("get top merchants: %w", err)
	}
	defer rows.Close()

	var points []domain.MerchantSpendPoint
	for rows.Next() {
		var p domain.MerchantSpendPoint
		if err := rows.Scan(&p.MerchantName, &p.TotalAmount, &p.Count); err != nil {
			return nil, err
		}
		points = append(points, p)
	}
	return points, rows.Err()
}

func (r *PostgresAnalyticsRepository) GetDailySpend(ctx context.Context, userID uuid.UUID, start, end time.Time) ([]domain.DailySpendPoint, error) {
	rows, err := r.db.Query(ctx, fmt.Sprintf(`
		SELECT to_char(t.date AT TIME ZONE 'UTC', 'YYYY-MM-DD') AS day_str,
		       COALESCE(SUM(%s), 0) AS total_amount,
		       COUNT(*)::INT AS tx_count
		FROM transactions t
		WHERE t.user_id = $1
		  AND t.type = 'EXPENSE'
		  AND t.is_settlement = FALSE
		  AND t.is_refund = FALSE
		  AND t.date >= $2
		  AND t.date <= $3
		GROUP BY day_str
		ORDER BY day_str ASC
	`, effectiveExpenseSQL), userID, start.UTC(), end.UTC())
	if err != nil {
		return nil, fmt.Errorf("get daily spend: %w", err)
	}
	defer rows.Close()

	var points []domain.DailySpendPoint
	for rows.Next() {
		var p domain.DailySpendPoint
		if err := rows.Scan(&p.Date, &p.Amount, &p.Count); err != nil {
			return nil, err
		}
		points = append(points, p)
	}
	return points, rows.Err()
}

func (r *PostgresAnalyticsRepository) GetNeedsWants(ctx context.Context, userID uuid.UUID, start, end time.Time) (*domain.NeedsWantsReport, error) {
	rows, err := r.db.Query(ctx, fmt.Sprintf(`
		SELECT COALESCE(c.classification, 'UNCATEGORIZED') AS cls,
		       COALESCE(SUM(%s), 0) AS total_amount
		FROM transactions t
		LEFT JOIN categories c ON c.id = t.category_id
		WHERE t.user_id = $1
		  AND t.type = 'EXPENSE'
		  AND t.is_settlement = FALSE
		  AND t.is_refund = FALSE
		  AND t.date >= $2
		  AND t.date <= $3
		GROUP BY cls
	`, effectiveExpenseSQL), userID, start.UTC(), end.UTC())
	if err != nil {
		return nil, fmt.Errorf("get needs wants: %w", err)
	}
	defer rows.Close()

	var needs, wants, savings, unallocated domain.IntegerMoney
	for rows.Next() {
		var cls string
		var amt domain.IntegerMoney
		if err := rows.Scan(&cls, &amt); err != nil {
			return nil, err
		}
		switch domain.CategoryClassification(cls) {
		case domain.ClassNeeds:
			needs += amt
		case domain.ClassWants:
			wants += amt
		case domain.ClassSavings:
			savings += amt
		default:
			unallocated += amt
		}
	}
	if err := rows.Err(); err != nil {
		return nil, err
	}

	total := needs + wants + savings + unallocated
	var nPct, wPct, sPct float64
	if total > 0 {
		nPct = (float64(needs) / float64(total)) * 100.0
		wPct = (float64(wants) / float64(total)) * 100.0
		sPct = (float64(savings) / float64(total)) * 100.0
	}

	return &domain.NeedsWantsReport{
		NeedsAmount:       needs,
		NeedsPercent:      nPct,
		WantsAmount:       wants,
		WantsPercent:      wPct,
		SavingsAmount:     savings,
		SavingsPercent:    sPct,
		UnallocatedAmount: unallocated,
	}, nil
}

func (r *PostgresAnalyticsRepository) GetVelocity(ctx context.Context, userID uuid.UUID, start, end time.Time) (*domain.VelocityReport, error) {
	var totalSpent domain.IntegerMoney
	err := r.db.QueryRow(ctx, fmt.Sprintf(`
		SELECT COALESCE(SUM(%s), 0)
		FROM transactions t
		WHERE t.user_id = $1
		  AND t.type = 'EXPENSE'
		  AND t.is_settlement = FALSE
		  AND t.is_refund = FALSE
		  AND t.date >= $2
		  AND t.date <= $3
	`, effectiveExpenseSQL), userID, start.UTC(), end.UTC()).Scan(&totalSpent)
	if err != nil {
		return nil, fmt.Errorf("get velocity: %w", err)
	}

	now := time.Now().UTC()
	daysInMonth := time.Date(now.Year(), now.Month()+1, 0, 0, 0, 0, 0, time.UTC).Day()
	daysElapsed := int(math.Max(1, float64(now.Day())))
	dailyAvg := domain.IntegerMoney(float64(totalSpent) / float64(daysElapsed))
	projected := domain.IntegerMoney(float64(dailyAvg) * float64(daysInMonth))

	return &domain.VelocityReport{
		DailyAverage:      dailyAvg,
		ProjectedMonth:    projected,
		DaysInMonth:       daysInMonth,
		DaysElapsed:       daysElapsed,
		VelocityVsPrevPct: 0.0,
	}, nil
}
