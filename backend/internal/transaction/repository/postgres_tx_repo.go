package repository

import (
	"context"
	"errors"
	"fmt"
	"strings"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgconn"
	"github.com/kritagyasingh/finance-tracker-backend/internal/transaction/domain"
)

type PostgresTransactionRepository struct {
	db DBTX
}

func NewPostgresTransactionRepository(db DBTX) *PostgresTransactionRepository {
	return &PostgresTransactionRepository{db: db}
}

func (r *PostgresTransactionRepository) Create(ctx context.Context, tx *domain.Transaction) error {
	if tx.ID == uuid.Nil {
		tx.ID = uuid.New()
	}
	now := time.Now().UTC()
	if tx.CreatedAt.IsZero() {
		tx.CreatedAt = now
	}
	tx.UpdatedAt = now
	if tx.Currency == "" {
		tx.Currency = "INR"
	}

	query := `
		INSERT INTO transactions (
			id, user_id, account_id, destination_account_id, category_id,
			type, amount, currency, merchant_name, date, source, notes,
			is_split, raw_sms_text, sms_reference_id,
			personal_share_amount, paid_by_contact_id,
			is_settlement, settlement_contact_id,
			is_refund, linked_transaction_id, refunded_amount, recurring_series_id,
			created_at, updated_at
		) VALUES (
			$1, $2, $3, $4, $5,
			$6, $7, $8, $9, $10, $11, $12,
			$13, $14, $15,
			$16, $17,
			$18, $19,
			$20, $21, $22, $23,
			$24, $25
		)
	`

	_, err := r.db.Exec(
		ctx,
		query,
		tx.ID, tx.UserID, tx.AccountID, tx.DestinationAccountID, tx.CategoryID,
		string(tx.Type), int64(tx.Amount), tx.Currency, tx.MerchantName, tx.Date.UTC(), string(tx.Source), tx.Notes,
		tx.IsSplit, tx.RawSmsText, tx.SmsReferenceID,
		tx.PersonalShareAmount, tx.PaidByContactID,
		tx.IsSettlement, tx.SettlementContactID,
		tx.IsRefund, tx.LinkedTransactionID, int64(tx.RefundedAmount), tx.RecurringSeriesID,
		tx.CreatedAt, tx.UpdatedAt,
	)
	if err != nil {
		var pgErr *pgconn.PgError
		if errors.As(err, &pgErr) && pgErr.Code == "23505" && strings.Contains(pgErr.ConstraintName, "sms_ref") {
			return domain.ErrDuplicateSms
		}
		return fmt.Errorf("insert transaction: %w", err)
	}

	if err := r.insertSplits(ctx, tx); err != nil {
		return err
	}
	if err := r.insertPeerAllocations(ctx, tx); err != nil {
		return err
	}
	return nil
}

func (r *PostgresTransactionRepository) insertSplits(ctx context.Context, tx *domain.Transaction) error {
	for i := range tx.Splits {
		if tx.Splits[i].ID == uuid.Nil {
			tx.Splits[i].ID = uuid.New()
		}
		tx.Splits[i].TransactionID = tx.ID
		if tx.Splits[i].CreatedAt.IsZero() {
			tx.Splits[i].CreatedAt = tx.CreatedAt
		}
		_, err := r.db.Exec(
			ctx,
			`INSERT INTO transaction_splits (id, transaction_id, category_id, amount, note, created_at)
			 VALUES ($1, $2, $3, $4, $5, $6)`,
			tx.Splits[i].ID, tx.ID, tx.Splits[i].CategoryID, int64(tx.Splits[i].Amount), tx.Splits[i].Note, tx.Splits[i].CreatedAt,
		)
		if err != nil {
			return fmt.Errorf("insert transaction split: %w", err)
		}
	}
	return nil
}

func (r *PostgresTransactionRepository) insertPeerAllocations(ctx context.Context, tx *domain.Transaction) error {
	for i := range tx.PeerSplits {
		alloc := &tx.PeerSplits[i]
		if alloc.ID == uuid.Nil {
			alloc.ID = uuid.New()
		}
		alloc.TransactionID = tx.ID
		alloc.UserID = tx.UserID
		if alloc.Status == "" {
			alloc.Status = domain.PeerStatusOpen
		}
		if alloc.CreatedAt.IsZero() {
			alloc.CreatedAt = tx.CreatedAt
		}
		alloc.UpdatedAt = tx.UpdatedAt
		if alloc.SettlementTxIDs == nil {
			alloc.SettlementTxIDs = []uuid.UUID{}
		}

		_, err := r.db.Exec(
			ctx,
			`INSERT INTO peer_split_allocations (
				id, transaction_id, user_id, contact_id, contact_name,
				direction, owed_amount, settled_amount, status,
				settled_at, settlement_tx_ids, created_at, updated_at
			) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13)`,
			alloc.ID, alloc.TransactionID, alloc.UserID, alloc.ContactID, alloc.ContactName,
			string(alloc.Direction), int64(alloc.OwedAmount), int64(alloc.SettledAmount), string(alloc.Status),
			alloc.SettledAt, alloc.SettlementTxIDs, alloc.CreatedAt, alloc.UpdatedAt,
		)
		if err != nil {
			var pgErr *pgconn.PgError
			if errors.As(err, &pgErr) && pgErr.Code == "23503" {
				return domain.ErrSplitContactNotFound
			}
			return fmt.Errorf("insert peer split allocation: %w", err)
		}
	}
	return nil
}

func (r *PostgresTransactionRepository) GetByID(ctx context.Context, userID, id uuid.UUID) (*domain.Transaction, error) {
	query := `
		SELECT id, user_id, account_id, destination_account_id, category_id,
		       type, amount, currency, merchant_name, date, source, notes,
		       is_split, raw_sms_text, sms_reference_id,
		       personal_share_amount, paid_by_contact_id,
		       is_settlement, settlement_contact_id,
		       is_refund, linked_transaction_id, refunded_amount, recurring_series_id,
		       created_at, updated_at
		FROM transactions
		WHERE id = $1 AND user_id = $2
	`
	var tx domain.Transaction
	var txType, txSource string
	err := r.db.QueryRow(ctx, query, id, userID).Scan(
		&tx.ID, &tx.UserID, &tx.AccountID, &tx.DestinationAccountID, &tx.CategoryID,
		&txType, &tx.Amount, &tx.Currency, &tx.MerchantName, &tx.Date, &txSource, &tx.Notes,
		&tx.IsSplit, &tx.RawSmsText, &tx.SmsReferenceID,
		&tx.PersonalShareAmount, &tx.PaidByContactID,
		&tx.IsSettlement, &tx.SettlementContactID,
		&tx.IsRefund, &tx.LinkedTransactionID, &tx.RefundedAmount, &tx.RecurringSeriesID,
		&tx.CreatedAt, &tx.UpdatedAt,
	)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return nil, domain.ErrTransactionNotFound
		}
		return nil, fmt.Errorf("get transaction by id: %w", err)
	}
	tx.Type = domain.TransactionType(txType)
	tx.Source = domain.TransactionSource(txSource)

	if err := r.hydrateDetails(ctx, []uuid.UUID{tx.ID}, map[uuid.UUID]*domain.Transaction{tx.ID: &tx}); err != nil {
		return nil, err
	}
	return &tx, nil
}

func buildTransactionWhereClause(userID uuid.UUID, filter domain.TransactionFilter) (string, []any, int) {
	conditions := []string{"t.user_id = $1"}
	args := []any{userID}
	argIdx := 2

	if filter.Type != nil {
		conditions = append(conditions, fmt.Sprintf("t.type = $%d", argIdx))
		args = append(args, string(*filter.Type))
		argIdx++
	}
	if filter.CategoryID != nil {
		conditions = append(conditions, fmt.Sprintf("t.category_id = $%d", argIdx))
		args = append(args, *filter.CategoryID)
		argIdx++
	}
	if filter.AccountID != nil {
		conditions = append(conditions, fmt.Sprintf("(t.account_id = $%d OR t.destination_account_id = $%d)", argIdx, argIdx))
		args = append(args, *filter.AccountID)
		argIdx++
	}
	if filter.RecurringSeriesID != nil {
		conditions = append(conditions, fmt.Sprintf("t.recurring_series_id = $%d", argIdx))
		args = append(args, *filter.RecurringSeriesID)
		argIdx++
	}
	if filter.Source != nil {
		conditions = append(conditions, fmt.Sprintf("t.source = $%d", argIdx))
		args = append(args, string(*filter.Source))
		argIdx++
	}
	if filter.StartDate != nil {
		conditions = append(conditions, fmt.Sprintf("t.date >= $%d", argIdx))
		args = append(args, filter.StartDate.UTC())
		argIdx++
	}
	if filter.EndDate != nil {
		conditions = append(conditions, fmt.Sprintf("t.date <= $%d", argIdx))
		args = append(args, filter.EndDate.UTC())
		argIdx++
	}
	if filter.SearchQuery != nil && strings.TrimSpace(*filter.SearchQuery) != "" {
		conditions = append(conditions, fmt.Sprintf(
			"(t.merchant_name ILIKE $%d OR COALESCE(t.notes, '') ILIKE $%d OR EXISTS (SELECT 1 FROM categories c WHERE c.id = t.category_id AND c.name ILIKE $%d))",
			argIdx, argIdx, argIdx,
		))
		args = append(args, "%"+strings.TrimSpace(*filter.SearchQuery)+"%")
		argIdx++
	}
	if len(filter.AmountBuckets) > 0 {
		bucketClauses := make([]string, 0, len(filter.AmountBuckets))
		for _, b := range filter.AmountBuckets {
			parts := make([]string, 0, 2)
			if b.Min != nil {
				op := ">="
				if b.MinExclusive {
					op = ">"
				}
				parts = append(parts, fmt.Sprintf("t.amount %s $%d", op, argIdx))
				args = append(args, int64(*b.Min))
				argIdx++
			}
			if b.Max != nil {
				parts = append(parts, fmt.Sprintf("t.amount <= $%d", argIdx))
				args = append(args, int64(*b.Max))
				argIdx++
			}
			if len(parts) > 0 {
				bucketClauses = append(bucketClauses, "("+strings.Join(parts, " AND ")+")")
			}
		}
		if len(bucketClauses) > 0 {
			conditions = append(conditions, "("+strings.Join(bucketClauses, " OR ")+")")
		}
	}
	if filter.InvestmentOnly {
		conditions = append(conditions,
			`(EXISTS (SELECT 1 FROM categories c WHERE c.id = t.category_id AND c.classification = 'SAVINGS_INVESTMENT')
			  OR t.merchant_name ILIKE '%invest%'
			  OR t.merchant_name ILIKE '%sip%'
			  OR t.merchant_name ILIKE '%zerodha%'
			  OR t.merchant_name ILIKE '%groww%'
			  OR COALESCE(t.notes, '') ILIKE '%mutual fund%'
			  OR COALESCE(t.notes, '') ILIKE '%stock%')`,
		)
	}

	return strings.Join(conditions, " AND "), args, argIdx
}

func (r *PostgresTransactionRepository) scanAndHydrateTransactions(ctx context.Context, rows pgx.Rows) ([]domain.Transaction, error) {
	defer rows.Close()
	var result []domain.Transaction
	for rows.Next() {
		var tx domain.Transaction
		var txType, txSource string
		if err := rows.Scan(
			&tx.ID, &tx.UserID, &tx.AccountID, &tx.DestinationAccountID, &tx.CategoryID,
			&txType, &tx.Amount, &tx.Currency, &tx.MerchantName, &tx.Date, &txSource, &tx.Notes,
			&tx.IsSplit, &tx.RawSmsText, &tx.SmsReferenceID,
			&tx.PersonalShareAmount, &tx.PaidByContactID,
			&tx.IsSettlement, &tx.SettlementContactID,
			&tx.IsRefund, &tx.LinkedTransactionID, &tx.RefundedAmount, &tx.RecurringSeriesID,
			&tx.CreatedAt, &tx.UpdatedAt,
		); err != nil {
			return nil, fmt.Errorf("scan transaction row: %w", err)
		}
		tx.Type = domain.TransactionType(txType)
		tx.Source = domain.TransactionSource(txSource)
		result = append(result, tx)
	}
	if err := rows.Err(); err != nil {
		return nil, err
	}
	if len(result) > 0 {
		ids := make([]uuid.UUID, len(result))
		txMap := make(map[uuid.UUID]*domain.Transaction, len(result))
		for i := range result {
			ids[i] = result[i].ID
			txMap[result[i].ID] = &result[i]
		}
		if err := r.hydrateDetails(ctx, ids, txMap); err != nil {
			return nil, err
		}
	}
	return result, nil
}

func (r *PostgresTransactionRepository) List(ctx context.Context, userID uuid.UUID, filter domain.TransactionFilter) ([]domain.Transaction, int64, error) {
	whereClause, args, argIdx := buildTransactionWhereClause(userID, filter)

	var total int64
	if err := r.db.QueryRow(ctx, "SELECT COUNT(*) FROM transactions t WHERE "+whereClause, args...).Scan(&total); err != nil {
		return nil, 0, fmt.Errorf("count transactions: %w", err)
	}

	limit := filter.Limit
	if limit <= 0 {
		limit = 50
	}
	offset := filter.Offset
	if offset < 0 {
		offset = 0
	}

	listQuery := fmt.Sprintf(`
		SELECT t.id, t.user_id, t.account_id, t.destination_account_id, t.category_id,
		       t.type, t.amount, t.currency, t.merchant_name, t.date, t.source, t.notes,
		       t.is_split, t.raw_sms_text, t.sms_reference_id,
		       t.personal_share_amount, t.paid_by_contact_id,
		       t.is_settlement, t.settlement_contact_id,
		       t.is_refund, t.linked_transaction_id, t.refunded_amount, t.recurring_series_id,
		       t.created_at, t.updated_at
		FROM transactions t
		WHERE %s
		ORDER BY t.date DESC, t.created_at DESC, t.id DESC
		LIMIT $%d OFFSET $%d
	`, whereClause, argIdx, argIdx+1)
	args = append(args, limit, offset)

	rows, err := r.db.Query(ctx, listQuery, args...)
	if err != nil {
		return nil, 0, fmt.Errorf("list transactions: %w", err)
	}
	result, err := r.scanAndHydrateTransactions(ctx, rows)
	if err != nil {
		return nil, 0, err
	}

	return result, total, nil
}

func (r *PostgresTransactionRepository) ListFeed(ctx context.Context, userID uuid.UUID, filter domain.TransactionFilter) (*domain.TransactionFeedResult, error) {
	baseWhere, baseArgs, argIdx := buildTransactionWhereClause(userID, filter)

	limit := filter.Limit
	if limit <= 0 {
		limit = 30
	}
	if limit > 200 {
		limit = 200
	}

	feedWhere := baseWhere
	feedArgs := make([]any, len(baseArgs))
	copy(feedArgs, baseArgs)

	if filter.GroupRecurring {
		feedWhere += ` AND NOT (
			t.recurring_series_id IS NOT NULL
			AND NOT t.is_settlement
			AND NOT t.is_refund
			AND EXISTS (
				SELECT 1 FROM recurring_series rs
				WHERE rs.id = t.recurring_series_id
				  AND rs.user_id = t.user_id
				  AND rs.group_in_feed = TRUE
				  AND rs.status <> 'ARCHIVED'
			)
		)`
	}

	if filter.Cursor != nil {
		feedWhere += fmt.Sprintf(" AND (t.date, t.created_at, t.id) < ($%d, $%d, $%d)", argIdx, argIdx+1, argIdx+2)
		feedArgs = append(feedArgs, filter.Cursor.Date.UTC(), filter.Cursor.CreatedAt.UTC(), filter.Cursor.ID)
		argIdx += 3
	}

	// Fetch limit + 1 to detect has_more without running COUNT(*).
	feedQuery := fmt.Sprintf(`
		SELECT t.id, t.user_id, t.account_id, t.destination_account_id, t.category_id,
		       t.type, t.amount, t.currency, t.merchant_name, t.date, t.source, t.notes,
		       t.is_split, t.raw_sms_text, t.sms_reference_id,
		       t.personal_share_amount, t.paid_by_contact_id,
		       t.is_settlement, t.settlement_contact_id,
		       t.is_refund, t.linked_transaction_id, t.refunded_amount, t.recurring_series_id,
		       t.created_at, t.updated_at
		FROM transactions t
		WHERE %s
		ORDER BY t.date DESC, t.created_at DESC, t.id DESC
		LIMIT $%d
	`, feedWhere, argIdx)
	feedArgs = append(feedArgs, limit+1)

	rows, err := r.db.Query(ctx, feedQuery, feedArgs...)
	if err != nil {
		return nil, fmt.Errorf("list transaction feed: %w", err)
	}

	var fetched []domain.Transaction
	for rows.Next() {
		var tx domain.Transaction
		var txType, txSource string
		if err := rows.Scan(
			&tx.ID, &tx.UserID, &tx.AccountID, &tx.DestinationAccountID, &tx.CategoryID,
			&txType, &tx.Amount, &tx.Currency, &tx.MerchantName, &tx.Date, &txSource, &tx.Notes,
			&tx.IsSplit, &tx.RawSmsText, &tx.SmsReferenceID,
			&tx.PersonalShareAmount, &tx.PaidByContactID,
			&tx.IsSettlement, &tx.SettlementContactID,
			&tx.IsRefund, &tx.LinkedTransactionID, &tx.RefundedAmount, &tx.RecurringSeriesID,
			&tx.CreatedAt, &tx.UpdatedAt,
		); err != nil {
			rows.Close()
			return nil, fmt.Errorf("scan feed transaction row: %w", err)
		}
		tx.Type = domain.TransactionType(txType)
		tx.Source = domain.TransactionSource(txSource)
		fetched = append(fetched, tx)
	}
	if err := rows.Err(); err != nil {
		rows.Close()
		return nil, err
	}
	rows.Close()

	hasMore := len(fetched) > limit
	if hasMore {
		fetched = fetched[:limit]
	}

	if len(fetched) > 0 {
		ids := make([]uuid.UUID, len(fetched))
		txMap := make(map[uuid.UUID]*domain.Transaction, len(fetched))
		for i := range fetched {
			ids[i] = fetched[i].ID
			txMap[fetched[i].ID] = &fetched[i]
		}
		if err := r.hydrateDetails(ctx, ids, txMap); err != nil {
			return nil, err
		}
	}

	var nextCursor *string
	if hasMore && len(fetched) > 0 {
		last := fetched[len(fetched)-1]
		tok := domain.EncodeTransactionCursor(domain.TransactionCursor{
			Date:      last.Date,
			CreatedAt: last.CreatedAt,
			ID:        last.ID,
		})
		nextCursor = &tok
	}

	out := &domain.TransactionFeedResult{
		Transactions: fetched,
		NextCursor:   nextCursor,
		HasMore:      hasMore,
	}

	tzMins := filter.TZOffsetMinutes
	if tzMins < -720 || tzMins > 840 {
		tzMins = 330
	}

	// Compute accurate per-month header totals cleanly on the first page (no cursor) or on explicit request.
	if filter.IncludeMonthlyTotals && filter.Cursor == nil {
		totalsArgs := make([]any, len(baseArgs)+1)
		copy(totalsArgs, baseArgs)
		totalsArgs[len(baseArgs)] = tzMins
		tzParamIdx := len(baseArgs) + 1

		totalsQuery := fmt.Sprintf(`
			SELECT
				EXTRACT(YEAR FROM (t.date + make_interval(mins => $%d)))::int AS yr,
				EXTRACT(MONTH FROM (t.date + make_interval(mins => $%d)))::int AS mo,
				COALESCE(SUM(CASE WHEN t.type = 'INCOME' AND NOT t.is_settlement AND NOT t.is_refund AND t.amount > 0 THEN t.amount ELSE 0 END), 0)::bigint AS total_income,
				COALESCE(SUM(CASE WHEN t.type = 'EXPENSE' AND NOT t.is_settlement AND NOT t.is_refund THEN GREATEST(0, COALESCE(t.personal_share_amount, t.amount) - GREATEST(0, t.refunded_amount)) ELSE 0 END), 0)::bigint AS total_expense,
				COUNT(*)::int AS tx_count
			FROM transactions t
			WHERE %s
			GROUP BY yr, mo
			ORDER BY yr DESC, mo DESC
		`, tzParamIdx, tzParamIdx, baseWhere)

		tRows, err := r.db.Query(ctx, totalsQuery, totalsArgs...)
		if err != nil {
			return nil, fmt.Errorf("aggregate monthly totals: %w", err)
		}
		defer tRows.Close()

		totals := make([]domain.MonthlyTransactionTotal, 0)
		for tRows.Next() {
			var mt domain.MonthlyTransactionTotal
			if err := tRows.Scan(&mt.Year, &mt.Month, &mt.TotalIncome, &mt.TotalExpense, &mt.TransactionCount); err != nil {
				return nil, fmt.Errorf("scan monthly total: %w", err)
			}
			totals = append(totals, mt)
		}
		if err := tRows.Err(); err != nil {
			return nil, err
		}
		out.MonthlyTotals = totals
	}

	// Compute monthly rollups for grouped recurring series on the first page so the feed renders compact summary cards.
	if filter.GroupRecurring && filter.Cursor == nil {
		rollupArgs := make([]any, len(baseArgs)+1)
		copy(rollupArgs, baseArgs)
		rollupArgs[len(baseArgs)] = tzMins
		tzParamIdx := len(baseArgs) + 1

		rollupQuery := fmt.Sprintf(`
			SELECT
				rs.id,
				rs.title,
				rs.series_kind,
				rs.type,
				COALESCE(rs.default_category_id, (ARRAY_AGG(t.category_id ORDER BY t.date DESC))[1]) AS category_id,
				rs.reference_amount,
				EXTRACT(YEAR FROM (t.date + make_interval(mins => $%d)))::int AS yr,
				EXTRACT(MONTH FROM (t.date + make_interval(mins => $%d)))::int AS mo,
				COALESCE(SUM(CASE
					WHEN t.type = 'INCOME' THEN t.amount
					WHEN t.type = 'EXPENSE' THEN GREATEST(0, COALESCE(t.personal_share_amount, t.amount) - GREATEST(0, t.refunded_amount))
					ELSE t.amount
				END), 0)::bigint AS total_amount,
				COUNT(*)::bigint AS entry_count,
				MAX(t.date) AS latest_date
			FROM transactions t
			JOIN recurring_series rs
			  ON rs.id = t.recurring_series_id
			 AND rs.user_id = t.user_id
			WHERE %s
			  AND rs.group_in_feed = TRUE
			  AND rs.status <> 'ARCHIVED'
			  AND NOT t.is_settlement
			  AND NOT t.is_refund
			GROUP BY rs.id, rs.title, rs.series_kind, rs.type, rs.default_category_id, rs.reference_amount, yr, mo
			ORDER BY latest_date DESC, rs.title ASC
		`, tzParamIdx, tzParamIdx, baseWhere)

		rRows, err := r.db.Query(ctx, rollupQuery, rollupArgs...)
		if err != nil {
			return nil, fmt.Errorf("aggregate recurring series rollups: %w", err)
		}
		defer rRows.Close()

		rollups := make([]domain.RecurringSeriesRollup, 0)
		for rRows.Next() {
			var ru domain.RecurringSeriesRollup
			var kindStr, typeStr string
			var refAmt *int64
			var totalAmt int64
			if err := rRows.Scan(
				&ru.SeriesID, &ru.Title, &kindStr, &typeStr, &ru.CategoryID, &refAmt,
				&ru.Year, &ru.Month, &totalAmt, &ru.EntryCount, &ru.LatestDate,
			); err != nil {
				return nil, fmt.Errorf("scan recurring rollup: %w", err)
			}
			ru.SeriesKind = domain.RecurringSeriesKind(kindStr)
			ru.Type = domain.TransactionType(typeStr)
			if refAmt != nil {
				v := domain.IntegerMoney(*refAmt)
				ru.ReferenceAmount = &v
			}
			ru.TotalAmount = domain.IntegerMoney(totalAmt)
			if ru.EntryCount > 0 {
				ru.AverageAmount = domain.IntegerMoney(totalAmt / ru.EntryCount)
			}
			rollups = append(rollups, ru)
		}
		if err := rRows.Err(); err != nil {
			return nil, err
		}
		out.SeriesRollups = rollups
	}

	return out, nil
}

func (r *PostgresTransactionRepository) hydrateDetails(ctx context.Context, ids []uuid.UUID, txMap map[uuid.UUID]*domain.Transaction) error {
	// 1. Category splits
	splitRows, err := r.db.Query(ctx, `
		SELECT id, transaction_id, category_id, amount, note, created_at
		FROM transaction_splits
		WHERE transaction_id = ANY($1)
		ORDER BY created_at ASC
	`, ids)
	if err != nil {
		return fmt.Errorf("load transaction splits: %w", err)
	}
	for splitRows.Next() {
		var s domain.SplitItem
		if err := splitRows.Scan(&s.ID, &s.TransactionID, &s.CategoryID, &s.Amount, &s.Note, &s.CreatedAt); err != nil {
			splitRows.Close()
			return err
		}
		if tx, ok := txMap[s.TransactionID]; ok {
			tx.Splits = append(tx.Splits, s)
		}
	}
	splitRows.Close()

	// 2. Peer split allocations
	allocRows, err := r.db.Query(ctx, `
		SELECT id, transaction_id, user_id, contact_id, contact_name,
		       direction, owed_amount, settled_amount, status,
		       settled_at, settlement_tx_ids, created_at, updated_at
		FROM peer_split_allocations
		WHERE transaction_id = ANY($1)
		ORDER BY created_at ASC
	`, ids)
	if err != nil {
		return fmt.Errorf("load peer split allocations: %w", err)
	}
	for allocRows.Next() {
		var a domain.PeerSplitAllocation
		var dir, status string
		if err := allocRows.Scan(
			&a.ID, &a.TransactionID, &a.UserID, &a.ContactID, &a.ContactName,
			&dir, &a.OwedAmount, &a.SettledAmount, &status,
			&a.SettledAt, &a.SettlementTxIDs, &a.CreatedAt, &a.UpdatedAt,
		); err != nil {
			allocRows.Close()
			return err
		}
		a.Direction = domain.PeerSplitDirection(dir)
		a.Status = domain.PeerSplitStatus(status)
		if tx, ok := txMap[a.TransactionID]; ok {
			tx.PeerSplits = append(tx.PeerSplits, a)
		}
	}
	allocRows.Close()

	// 3. Edit logs
	logRows, err := r.db.Query(ctx, `
		SELECT id, transaction_id, user_id, revision_number, field_changed, previous_value, new_value, summary, created_at
		FROM transaction_edit_logs
		WHERE transaction_id = ANY($1)
		ORDER BY revision_number ASC
	`, ids)
	if err != nil {
		return fmt.Errorf("load edit logs: %w", err)
	}
	for logRows.Next() {
		var l domain.TransactionEditLog
		if err := logRows.Scan(&l.ID, &l.TransactionID, &l.UserID, &l.RevisionNumber, &l.FieldChanged, &l.PreviousValue, &l.NewValue, &l.Summary, &l.CreatedAt); err != nil {
			logRows.Close()
			return err
		}
		if tx, ok := txMap[l.TransactionID]; ok {
			tx.EditHistory = append(tx.EditHistory, l)
		}
	}
	logRows.Close()
	return nil
}

func (r *PostgresTransactionRepository) Update(ctx context.Context, tx *domain.Transaction, editLogs ...*domain.TransactionEditLog) error {
	tx.UpdatedAt = time.Now().UTC()
	tag, err := r.db.Exec(
		ctx,
		`UPDATE transactions SET
			account_id = $3,
			destination_account_id = $4,
			category_id = $5,
			type = $6,
			amount = $7,
			merchant_name = $8,
			date = $9,
			notes = $10,
			is_split = $11,
			personal_share_amount = $12,
			paid_by_contact_id = $13,
			is_refund = $14,
			linked_transaction_id = $15,
			refunded_amount = $16,
			recurring_series_id = $17,
			updated_at = $18
		 WHERE id = $1 AND user_id = $2`,
		tx.ID, tx.UserID, tx.AccountID, tx.DestinationAccountID, tx.CategoryID,
		string(tx.Type), int64(tx.Amount), tx.MerchantName, tx.Date.UTC(), tx.Notes,
		tx.IsSplit, tx.PersonalShareAmount, tx.PaidByContactID,
		tx.IsRefund, tx.LinkedTransactionID, int64(tx.RefundedAmount), tx.RecurringSeriesID,
		tx.UpdatedAt,
	)
	if err != nil {
		return fmt.Errorf("update transaction: %w", err)
	}
	if tag.RowsAffected() == 0 {
		return domain.ErrTransactionNotFound
	}

	if tx.IsSplit {
		if _, err := r.db.Exec(ctx, `DELETE FROM transaction_splits WHERE transaction_id = $1`, tx.ID); err != nil {
			return fmt.Errorf("clear transaction splits: %w", err)
		}
		if err := r.insertSplits(ctx, tx); err != nil {
			return err
		}
	} else {
		_, _ = r.db.Exec(ctx, `DELETE FROM transaction_splits WHERE transaction_id = $1`, tx.ID)
	}

	if tx.PeerSplits != nil && !domain.HasSettledPeerAllocations(*tx) {
		if _, err := r.db.Exec(ctx, `DELETE FROM peer_split_allocations WHERE transaction_id = $1 AND settled_amount = 0`, tx.ID); err != nil {
			return fmt.Errorf("clear unsettled peer allocations: %w", err)
		}
		if err := r.insertPeerAllocations(ctx, tx); err != nil {
			return err
		}
	}

	for _, editLog := range editLogs {
		if editLog == nil {
			continue
		}
		err := r.db.QueryRow(
			ctx,
			`INSERT INTO transaction_edit_logs (
				transaction_id, user_id, revision_number, field_changed, previous_value, new_value, summary, created_at
			) VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
			RETURNING id`,
			editLog.TransactionID, editLog.UserID, editLog.RevisionNumber,
			editLog.FieldChanged, editLog.PreviousValue, editLog.NewValue, editLog.Summary, editLog.CreatedAt,
		).Scan(&editLog.ID)
		if err != nil {
			return fmt.Errorf("insert edit log: %w", err)
		}
	}
	return nil
}

func (r *PostgresTransactionRepository) Delete(ctx context.Context, userID, id uuid.UUID) error {
	tag, err := r.db.Exec(ctx, `DELETE FROM transactions WHERE id = $1 AND user_id = $2`, id, userID)
	if err != nil {
		return fmt.Errorf("delete transaction: %w", err)
	}
	if tag.RowsAffected() == 0 {
		return domain.ErrTransactionNotFound
	}
	return nil
}

func (r *PostgresTransactionRepository) ExistsBySmsRef(ctx context.Context, userID uuid.UUID, smsRef string) (bool, error) {
	var exists bool
	err := r.db.QueryRow(
		ctx,
		`SELECT EXISTS(SELECT 1 FROM transactions WHERE user_id = $1 AND sms_reference_id = $2)`,
		userID, smsRef,
	).Scan(&exists)
	if err != nil {
		return false, fmt.Errorf("check sms ref existence: %w", err)
	}
	return exists, nil
}
