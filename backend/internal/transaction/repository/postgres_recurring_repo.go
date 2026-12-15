package repository

import (
	"context"
	"errors"
	"fmt"
	"strings"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgtype"

	"github.com/kritagyasingh/finance-tracker-backend/internal/transaction/domain"
)

type PostgresRecurringRepository struct {
	db DBTX
}

func NewPostgresRecurringRepository(db DBTX) *PostgresRecurringRepository {
	return &PostgresRecurringRepository{db: db}
}

func normalizeKeywords(keywords []string) []string {
	seen := make(map[string]struct{}, len(keywords))
	out := make([]string, 0, len(keywords))
	for _, k := range keywords {
		trimmed := strings.TrimSpace(k)
		if trimmed == "" {
			continue
		}
		lower := strings.ToLower(trimmed)
		if _, exists := seen[lower]; exists {
			continue
		}
		seen[lower] = struct{}{}
		out = append(out, trimmed)
	}
	return out
}

func buildLikePatterns(keywords []string) []string {
	patterns := make([]string, 0, len(keywords))
	for _, k := range keywords {
		lower := strings.ToLower(strings.TrimSpace(k))
		if lower == "" {
			continue
		}
		escaped := strings.NewReplacer(`\`, `\\`, `%`, `\%`, `_`, `\_`).Replace(lower)
		patterns = append(patterns, "%"+escaped+"%")
	}
	return patterns
}

func (r *PostgresRecurringRepository) CreateSeries(ctx context.Context, series *domain.RecurringSeries) error {
	if series.ID == uuid.Nil {
		series.ID = uuid.New()
	}
	now := time.Now().UTC()
	series.CreatedAt = now
	series.UpdatedAt = now
	series.MatchKeywords = normalizeKeywords(series.MatchKeywords)
	if series.Status == "" {
		series.Status = domain.RecurringStatusActive
	}
	if series.Type == "" {
		series.Type = domain.TypeExpense
	}

	var refAmount *int64
	if series.ReferenceAmount != nil {
		v := int64(*series.ReferenceAmount)
		refAmount = &v
	}
	var freq *string
	if series.Frequency != nil {
		f := string(*series.Frequency)
		freq = &f
	}

	_, err := r.db.Exec(ctx, `
		INSERT INTO recurring_series (
			id, user_id, title, series_kind, type,
			default_category_id, default_account_id, reference_amount,
			match_keywords, group_in_feed, frequency, day_of_month,
			next_due_date, remind_when_due, status, created_at, updated_at
		) VALUES (
			$1, $2, $3, $4, $5,
			$6, $7, $8,
			$9, $10, $11, $12,
			$13, $14, $15, $16, $17
		)
	`,
		series.ID, series.UserID, strings.TrimSpace(series.Title), string(series.SeriesKind), string(series.Type),
		series.DefaultCategoryID, series.DefaultAccountID, refAmount,
		series.MatchKeywords, series.GroupInFeed, freq, series.DayOfMonth,
		series.NextDueDate, series.RemindWhenDue, string(series.Status), series.CreatedAt, series.UpdatedAt,
	)
	if err != nil {
		return fmt.Errorf("create recurring series: %w", err)
	}
	return nil
}

func (r *PostgresRecurringRepository) GetSeriesByID(ctx context.Context, userID, id uuid.UUID) (*domain.RecurringSeries, error) {
	row := r.db.QueryRow(ctx, `
		SELECT
			id, user_id, title, series_kind, type,
			default_category_id, default_account_id, reference_amount,
			match_keywords, group_in_feed, frequency, day_of_month,
			next_due_date, remind_when_due, status, created_at, updated_at
		FROM recurring_series
		WHERE id = $1 AND user_id = $2
	`, id, userID)

	series, err := scanRecurringSeries(row)
	if errors.Is(err, pgx.ErrNoRows) {
		return nil, domain.ErrRecurringSeriesNotFound
	}
	if err != nil {
		return nil, fmt.Errorf("get recurring series: %w", err)
	}
	return series, nil
}

func (r *PostgresRecurringRepository) ListSeriesWithStats(ctx context.Context, userID uuid.UUID, tzOffsetMinutes int, includeArchived bool) ([]domain.RecurringSeriesWithStats, error) {
	return r.querySeriesWithStats(ctx, userID, nil, tzOffsetMinutes, includeArchived)
}

func (r *PostgresRecurringRepository) GetSeriesWithStats(ctx context.Context, userID, id uuid.UUID, tzOffsetMinutes int) (*domain.RecurringSeriesWithStats, error) {
	items, err := r.querySeriesWithStats(ctx, userID, &id, tzOffsetMinutes, true)
	if err != nil {
		return nil, err
	}
	if len(items) == 0 {
		return nil, domain.ErrRecurringSeriesNotFound
	}
	return &items[0], nil
}

func (r *PostgresRecurringRepository) querySeriesWithStats(
	ctx context.Context,
	userID uuid.UUID,
	seriesID *uuid.UUID,
	tzOffsetMinutes int,
	includeArchived bool,
) ([]domain.RecurringSeriesWithStats, error) {
	tzMins := tzOffsetMinutes
	if tzMins < -720 || tzMins > 840 {
		tzMins = 330
	}

	whereClause := "rs.user_id = $1"
	args := []any{userID, tzMins}
	if !includeArchived {
		whereClause += " AND rs.status <> 'ARCHIVED'"
	}
	if seriesID != nil {
		args = append(args, *seriesID)
		whereClause += fmt.Sprintf(" AND rs.id = $%d", len(args))
	}

	query := fmt.Sprintf(`
		WITH bounds AS (
			SELECT
				date_trunc('month', NOW() + make_interval(mins => $2)) AS this_month_start,
				date_trunc('month', NOW() + make_interval(mins => $2)) - interval '1 month' AS prev_month_start,
				date_trunc('month', NOW() + make_interval(mins => $2)) + interval '1 month' AS next_month_start
		),
		tx_agg AS (
			SELECT
				t.recurring_series_id AS series_id,
				COALESCE(SUM(CASE
					WHEN (t.date + make_interval(mins => $2)) >= b.this_month_start
					 AND (t.date + make_interval(mins => $2)) < b.next_month_start
					THEN CASE
						WHEN t.type = 'INCOME' THEN t.amount
						WHEN t.type = 'EXPENSE' THEN GREATEST(0, COALESCE(t.personal_share_amount, t.amount) - GREATEST(0, t.refunded_amount))
						ELSE t.amount
					END
					ELSE 0
				END), 0)::bigint AS this_month_amount,
				COUNT(*) FILTER (
					WHERE (t.date + make_interval(mins => $2)) >= b.this_month_start
					  AND (t.date + make_interval(mins => $2)) < b.next_month_start
				)::bigint AS this_month_count,
				COALESCE(SUM(CASE
					WHEN (t.date + make_interval(mins => $2)) >= b.prev_month_start
					 AND (t.date + make_interval(mins => $2)) < b.this_month_start
					THEN CASE
						WHEN t.type = 'INCOME' THEN t.amount
						WHEN t.type = 'EXPENSE' THEN GREATEST(0, COALESCE(t.personal_share_amount, t.amount) - GREATEST(0, t.refunded_amount))
						ELSE t.amount
					END
					ELSE 0
				END), 0)::bigint AS prev_month_amount,
				COUNT(*) FILTER (
					WHERE (t.date + make_interval(mins => $2)) >= b.prev_month_start
					  AND (t.date + make_interval(mins => $2)) < b.this_month_start
				)::bigint AS prev_month_count,
				COALESCE(SUM(CASE
					WHEN t.type = 'INCOME' THEN t.amount
					WHEN t.type = 'EXPENSE' THEN GREATEST(0, COALESCE(t.personal_share_amount, t.amount) - GREATEST(0, t.refunded_amount))
					ELSE t.amount
				END), 0)::bigint AS all_time_amount,
				COUNT(*)::bigint AS all_time_count,
				MAX(t.date) AS last_entry_date
			FROM transactions t
			CROSS JOIN bounds b
			WHERE t.user_id = $1
			  AND t.recurring_series_id IS NOT NULL
			  AND NOT t.is_settlement
			  AND NOT t.is_refund
			GROUP BY t.recurring_series_id
		)
		SELECT
			rs.id, rs.user_id, rs.title, rs.series_kind, rs.type,
			rs.default_category_id, rs.default_account_id, rs.reference_amount,
			rs.match_keywords, rs.group_in_feed, rs.frequency, rs.day_of_month,
			rs.next_due_date, rs.remind_when_due, rs.status, rs.created_at, rs.updated_at,
			COALESCE(a.this_month_amount, 0)::bigint,
			COALESCE(a.this_month_count, 0)::bigint,
			COALESCE(a.prev_month_amount, 0)::bigint,
			COALESCE(a.prev_month_count, 0)::bigint,
			COALESCE(a.all_time_amount, 0)::bigint,
			COALESCE(a.all_time_count, 0)::bigint,
			a.last_entry_date
		FROM recurring_series rs
		LEFT JOIN tx_agg a ON a.series_id = rs.id
		WHERE %s
		ORDER BY COALESCE(a.last_entry_date, rs.created_at) DESC, rs.title ASC
	`, whereClause)

	rows, err := r.db.Query(ctx, query, args...)
	if err != nil {
		return nil, fmt.Errorf("list recurring series with stats: %w", err)
	}
	defer rows.Close()

	results := make([]domain.RecurringSeriesWithStats, 0)
	for rows.Next() {
		item, err := scanRecurringSeriesWithStats(rows)
		if err != nil {
			return nil, err
		}
		results = append(results, item)
	}
	if err := rows.Err(); err != nil {
		return nil, err
	}
	return results, nil
}

func (r *PostgresRecurringRepository) ListSeriesTransactions(ctx context.Context, userID, seriesID uuid.UUID, limit int) ([]domain.Transaction, error) {
	if limit <= 0 || limit > 500 {
		limit = 200
	}
	txRepo := NewPostgresTransactionRepository(r.db)
	items, _, err := txRepo.List(ctx, userID, domain.TransactionFilter{
		RecurringSeriesID: &seriesID,
		Limit:             limit,
	})
	return items, err
}

func (r *PostgresRecurringRepository) UpdateSeries(ctx context.Context, series *domain.RecurringSeries) error {
	series.UpdatedAt = time.Now().UTC()
	series.MatchKeywords = normalizeKeywords(series.MatchKeywords)

	var refAmount *int64
	if series.ReferenceAmount != nil {
		v := int64(*series.ReferenceAmount)
		refAmount = &v
	}
	var freq *string
	if series.Frequency != nil {
		f := string(*series.Frequency)
		freq = &f
	}

	tag, err := r.db.Exec(ctx, `
		UPDATE recurring_series SET
			title = $1,
			series_kind = $2,
			type = $3,
			default_category_id = $4,
			default_account_id = $5,
			reference_amount = $6,
			match_keywords = $7,
			group_in_feed = $8,
			frequency = $9,
			day_of_month = $10,
			next_due_date = $11,
			remind_when_due = $12,
			status = $13,
			updated_at = $14
		WHERE id = $15 AND user_id = $16
	`,
		strings.TrimSpace(series.Title), string(series.SeriesKind), string(series.Type),
		series.DefaultCategoryID, series.DefaultAccountID, refAmount,
		series.MatchKeywords, series.GroupInFeed, freq, series.DayOfMonth,
		series.NextDueDate, series.RemindWhenDue, string(series.Status), series.UpdatedAt,
		series.ID, series.UserID,
	)
	if err != nil {
		return fmt.Errorf("update recurring series: %w", err)
	}
	if tag.RowsAffected() == 0 {
		return domain.ErrRecurringSeriesNotFound
	}
	return nil
}

func (r *PostgresRecurringRepository) ArchiveOrDeleteSeries(ctx context.Context, userID, id uuid.UUID, hardDelete bool) error {
	var query string
	if hardDelete {
		query = `DELETE FROM recurring_series WHERE id = $1 AND user_id = $2`
	} else {
		query = `UPDATE recurring_series SET status = 'ARCHIVED', group_in_feed = FALSE, updated_at = NOW() WHERE id = $1 AND user_id = $2`
	}
	tag, err := r.db.Exec(ctx, query, id, userID)
	if err != nil {
		return fmt.Errorf("delete recurring series: %w", err)
	}
	if tag.RowsAffected() == 0 {
		return domain.ErrRecurringSeriesNotFound
	}
	return nil
}

func (r *PostgresRecurringRepository) CountUnlinkedKeywordMatches(ctx context.Context, userID uuid.UUID, series *domain.RecurringSeries) (int64, domain.IntegerMoney, error) {
	patterns := buildLikePatterns(series.MatchKeywords)
	if len(patterns) == 0 {
		return 0, 0, nil
	}

	var count int64
	var total int64
	err := r.db.QueryRow(ctx, `
		SELECT
			COUNT(*)::bigint,
			COALESCE(SUM(CASE
				WHEN t.type = 'INCOME' THEN t.amount
				WHEN t.type = 'EXPENSE' THEN GREATEST(0, COALESCE(t.personal_share_amount, t.amount) - GREATEST(0, t.refunded_amount))
				ELSE t.amount
			END), 0)::bigint
		FROM transactions t
		WHERE t.user_id = $1
		  AND t.recurring_series_id IS NULL
		  AND t.type = $2
		  AND NOT t.is_settlement
		  AND NOT t.is_refund
		  AND EXISTS (
			SELECT 1 FROM unnest($3::text[]) AS pat
			WHERE LOWER(t.merchant_name) LIKE pat ESCAPE '\'
			   OR LOWER(COALESCE(t.notes, '')) LIKE pat ESCAPE '\'
		  )
	`, userID, string(series.Type), patterns).Scan(&count, &total)
	if err != nil {
		return 0, 0, fmt.Errorf("count unlinked recurring matches: %w", err)
	}
	return count, domain.IntegerMoney(total), nil
}

func (r *PostgresRecurringRepository) LinkMatchingTransactions(ctx context.Context, userID uuid.UUID, series *domain.RecurringSeries) (int64, error) {
	patterns := buildLikePatterns(series.MatchKeywords)
	if len(patterns) == 0 {
		return 0, nil
	}

	tag, err := r.db.Exec(ctx, `
		UPDATE transactions t
		SET recurring_series_id = $4,
		    updated_at = NOW()
		WHERE t.user_id = $1
		  AND t.recurring_series_id IS NULL
		  AND t.type = $2
		  AND NOT t.is_settlement
		  AND NOT t.is_refund
		  AND EXISTS (
			SELECT 1 FROM unnest($3::text[]) AS pat
			WHERE LOWER(t.merchant_name) LIKE pat ESCAPE '\'
			   OR LOWER(COALESCE(t.notes, '')) LIKE pat ESCAPE '\'
		  )
	`, userID, string(series.Type), patterns, series.ID)
	if err != nil {
		return 0, fmt.Errorf("link matching recurring transactions: %w", err)
	}
	return tag.RowsAffected(), nil
}

func (r *PostgresRecurringRepository) FindAutoMatchSeriesID(
	ctx context.Context,
	userID uuid.UUID,
	txType domain.TransactionType,
	merchant, note string,
	categoryID *uuid.UUID,
) (*uuid.UUID, error) {
	rows, err := r.db.Query(ctx, `
		SELECT id, default_category_id, match_keywords
		FROM recurring_series
		WHERE user_id = $1
		  AND status = 'ACTIVE'
		  AND type = $2
		ORDER BY updated_at DESC, created_at ASC
	`, userID, string(txType))
	if err != nil {
		return nil, fmt.Errorf("find recurring auto-match series: %w", err)
	}
	defer rows.Close()

	haystack := strings.ToLower(strings.TrimSpace(merchant + " " + note))
	if haystack == "" {
		return nil, nil
	}

	var bestID *uuid.UUID
	bestScore := 0
	for rows.Next() {
		var id uuid.UUID
		var defaultCatID *uuid.UUID
		var keywords []string
		if err := rows.Scan(&id, &defaultCatID, &keywords); err != nil {
			return nil, err
		}
		for _, kw := range keywords {
			trimmed := strings.ToLower(strings.TrimSpace(kw))
			if trimmed == "" {
				continue
			}
			if strings.Contains(haystack, trimmed) {
				score := len(trimmed) * 10
				if categoryID != nil && defaultCatID != nil && *categoryID == *defaultCatID {
					score += 5
				}
				if score > bestScore {
					idCopy := id
					bestID = &idCopy
					bestScore = score
				}
			}
		}
	}
	if err := rows.Err(); err != nil {
		return nil, err
	}
	return bestID, nil
}

type rowScanner interface {
	Scan(dest ...any) error
}

func scanRecurringSeries(s rowScanner) (*domain.RecurringSeries, error) {
	var out domain.RecurringSeries
	var kindStr, typeStr, statusStr string
	var refAmt *int64
	var freqStr *string
	var nextDue pgtype.Date

	err := s.Scan(
		&out.ID, &out.UserID, &out.Title, &kindStr, &typeStr,
		&out.DefaultCategoryID, &out.DefaultAccountID, &refAmt,
		&out.MatchKeywords, &out.GroupInFeed, &freqStr, &out.DayOfMonth,
		&nextDue, &out.RemindWhenDue, &statusStr, &out.CreatedAt, &out.UpdatedAt,
	)
	if err != nil {
		return nil, err
	}
	out.SeriesKind = domain.RecurringSeriesKind(kindStr)
	out.Type = domain.TransactionType(typeStr)
	out.Status = domain.RecurringStatus(statusStr)
	if refAmt != nil {
		v := domain.IntegerMoney(*refAmt)
		out.ReferenceAmount = &v
	}
	if freqStr != nil {
		f := domain.RecurringFrequency(*freqStr)
		out.Frequency = &f
	}
	if nextDue.Valid {
		t := nextDue.Time
		out.NextDueDate = &t
	}
	if out.MatchKeywords == nil {
		out.MatchKeywords = []string{}
	}
	return &out, nil
}

func scanRecurringSeriesWithStats(s rowScanner) (domain.RecurringSeriesWithStats, error) {
	var out domain.RecurringSeriesWithStats
	var kindStr, typeStr, statusStr string
	var refAmt *int64
	var freqStr *string
	var nextDue pgtype.Date
	var thisAmt, prevAmt, allAmt int64

	err := s.Scan(
		&out.ID, &out.UserID, &out.Title, &kindStr, &typeStr,
		&out.DefaultCategoryID, &out.DefaultAccountID, &refAmt,
		&out.MatchKeywords, &out.GroupInFeed, &freqStr, &out.DayOfMonth,
		&nextDue, &out.RemindWhenDue, &statusStr, &out.CreatedAt, &out.UpdatedAt,
		&thisAmt, &out.ThisMonthCount,
		&prevAmt, &out.PrevMonthCount,
		&allAmt, &out.AllTimeCount,
		&out.LastEntryDate,
	)
	if err != nil {
		return out, err
	}
	out.SeriesKind = domain.RecurringSeriesKind(kindStr)
	out.Type = domain.TransactionType(typeStr)
	out.Status = domain.RecurringStatus(statusStr)
	if refAmt != nil {
		v := domain.IntegerMoney(*refAmt)
		out.ReferenceAmount = &v
	}
	if freqStr != nil {
		f := domain.RecurringFrequency(*freqStr)
		out.Frequency = &f
	}
	if nextDue.Valid {
		t := nextDue.Time
		out.NextDueDate = &t
	}
	if out.MatchKeywords == nil {
		out.MatchKeywords = []string{}
	}
	out.ThisMonthAmount = domain.IntegerMoney(thisAmt)
	out.PrevMonthAmount = domain.IntegerMoney(prevAmt)
	out.AllTimeAmount = domain.IntegerMoney(allAmt)
	if out.AllTimeCount > 0 {
		out.AverageAmount = domain.IntegerMoney(allAmt / out.AllTimeCount)
	}
	return out, nil
}
