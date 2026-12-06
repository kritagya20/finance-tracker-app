package repository

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"strings"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgconn"
	"github.com/kritagyasingh/finance-tracker-backend/internal/transaction/domain"
)

// =====================================================================
// AccountRepository
// =====================================================================

type PostgresAccountRepository struct {
	db DBTX
}

func NewPostgresAccountRepository(db DBTX) *PostgresAccountRepository {
	return &PostgresAccountRepository{db: db}
}

func (r *PostgresAccountRepository) Create(ctx context.Context, acc *domain.Account) error {
	if acc.ID == uuid.Nil {
		acc.ID = uuid.New()
	}
	now := time.Now().UTC()
	if acc.CreatedAt.IsZero() {
		acc.CreatedAt = now
	}
	acc.UpdatedAt = now
	if acc.Currency == "" {
		acc.Currency = "INR"
	}

	_, err := r.db.Exec(
		ctx,
		`INSERT INTO accounts (
			id, user_id, name, type, currency, current_balance,
			credit_limit, available_credit_limit, mask_number, institution_name, color,
			is_active, initial_balance, is_balance_calibrated, last_reconciled_at, reconciliation_notes,
			created_at, updated_at
		) VALUES (
			$1, $2, $3, $4, $5, $6,
			$7, $8, $9, $10, $11,
			$12, $13, $14, $15, $16,
			$17, $18
		)`,
		acc.ID, acc.UserID, acc.Name, string(acc.Type), acc.Currency, int64(acc.CurrentBalance),
		acc.CreditLimit, acc.AvailableCreditLimit, acc.MaskNumber, acc.InstitutionName, acc.Color,
		acc.IsActive, int64(acc.InitialBalance), acc.IsBalanceCalibrated, acc.LastReconciledAt, acc.ReconciliationNotes,
		acc.CreatedAt, acc.UpdatedAt,
	)
	if err != nil {
		return fmt.Errorf("create account: %w", err)
	}
	return nil
}

func (r *PostgresAccountRepository) scanAccount(row pgx.Row) (*domain.Account, error) {
	var acc domain.Account
	var accType string
	err := row.Scan(
		&acc.ID, &acc.UserID, &acc.Name, &accType, &acc.Currency, &acc.CurrentBalance,
		&acc.CreditLimit, &acc.AvailableCreditLimit, &acc.MaskNumber, &acc.InstitutionName, &acc.Color,
		&acc.IsActive, &acc.InitialBalance, &acc.IsBalanceCalibrated, &acc.LastReconciledAt, &acc.ReconciliationNotes,
		&acc.CreatedAt, &acc.UpdatedAt,
	)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return nil, domain.ErrAccountNotFound
		}
		return nil, fmt.Errorf("scan account: %w", err)
	}
	acc.Type = domain.AccountType(accType)
	return &acc, nil
}

const accountSelectCols = `
	id, user_id, name, type, currency, current_balance,
	credit_limit, available_credit_limit, mask_number, institution_name, color,
	is_active, initial_balance, is_balance_calibrated, last_reconciled_at, reconciliation_notes,
	created_at, updated_at
`

func (r *PostgresAccountRepository) GetByID(ctx context.Context, userID, id uuid.UUID) (*domain.Account, error) {
	return r.scanAccount(r.db.QueryRow(ctx,
		`SELECT `+accountSelectCols+` FROM accounts WHERE id = $1 AND user_id = $2`,
		id, userID,
	))
}

func (r *PostgresAccountRepository) GetByMask(ctx context.Context, userID uuid.UUID, mask string) (*domain.Account, error) {
	cleanMask := strings.ToUpper(strings.TrimSpace(strings.ReplaceAll(mask, "*", "")))
	return r.scanAccount(r.db.QueryRow(ctx,
		`SELECT `+accountSelectCols+`
		 FROM accounts
		 WHERE user_id = $1 AND mask_number IS NOT NULL
		   AND upper(trim(replace(mask_number, '*', ''))) = $2
		 ORDER BY created_at ASC LIMIT 1`,
		userID, cleanMask,
	))
}

func (r *PostgresAccountRepository) List(ctx context.Context, userID uuid.UUID) ([]domain.Account, error) {
	rows, err := r.db.Query(ctx,
		`SELECT `+accountSelectCols+` FROM accounts WHERE user_id = $1 ORDER BY created_at ASC`,
		userID,
	)
	if err != nil {
		return nil, fmt.Errorf("list accounts: %w", err)
	}
	defer rows.Close()

	var result []domain.Account
	for rows.Next() {
		acc, err := r.scanAccount(rows)
		if err != nil {
			return nil, err
		}
		result = append(result, *acc)
	}
	return result, rows.Err()
}

func (r *PostgresAccountRepository) Update(ctx context.Context, acc *domain.Account) error {
	acc.UpdatedAt = time.Now().UTC()
	tag, err := r.db.Exec(ctx,
		`UPDATE accounts SET
			name = $3,
			type = $4,
			current_balance = $5,
			credit_limit = $6,
			available_credit_limit = $7,
			mask_number = $8,
			institution_name = $9,
			color = $10,
			is_active = $11,
			initial_balance = $12,
			is_balance_calibrated = $13,
			last_reconciled_at = $14,
			reconciliation_notes = $15,
			updated_at = $16
		 WHERE id = $1 AND user_id = $2`,
		acc.ID, acc.UserID, acc.Name, string(acc.Type), int64(acc.CurrentBalance),
		acc.CreditLimit, acc.AvailableCreditLimit, acc.MaskNumber, acc.InstitutionName, acc.Color,
		acc.IsActive, int64(acc.InitialBalance), acc.IsBalanceCalibrated, acc.LastReconciledAt, acc.ReconciliationNotes,
		acc.UpdatedAt,
	)
	if err != nil {
		return fmt.Errorf("update account: %w", err)
	}
	if tag.RowsAffected() == 0 {
		return domain.ErrAccountNotFound
	}
	return nil
}

func (r *PostgresAccountRepository) UpdateBalance(ctx context.Context, accountID uuid.UUID, delta domain.IntegerMoney) error {
	tag, err := r.db.Exec(ctx,
		`UPDATE accounts SET current_balance = current_balance + $2, updated_at = $3 WHERE id = $1`,
		accountID, int64(delta), time.Now().UTC(),
	)
	if err != nil {
		return fmt.Errorf("update account balance: %w", err)
	}
	if tag.RowsAffected() == 0 {
		return domain.ErrAccountNotFound
	}
	return nil
}

func (r *PostgresAccountRepository) Delete(ctx context.Context, userID, id uuid.UUID) error {
	tag, err := r.db.Exec(ctx, `DELETE FROM accounts WHERE id = $1 AND user_id = $2`, id, userID)
	if err != nil {
		var pgErr *pgconn.PgError
		if errors.As(err, &pgErr) && pgErr.Code == "23503" {
			return domain.ErrAccountInUse
		}
		return fmt.Errorf("delete account: %w", err)
	}
	if tag.RowsAffected() == 0 {
		return domain.ErrAccountNotFound
	}
	return nil
}

// =====================================================================
// CategoryRepository
// =====================================================================

type PostgresCategoryRepository struct {
	db DBTX
}

func NewPostgresCategoryRepository(db DBTX) *PostgresCategoryRepository {
	return &PostgresCategoryRepository{db: db}
}

func (r *PostgresCategoryRepository) Create(ctx context.Context, cat *domain.Category) error {
	if cat.ID == uuid.Nil {
		cat.ID = uuid.New()
	}
	now := time.Now().UTC()
	cat.CreatedAt = now
	cat.UpdatedAt = now
	_, err := r.db.Exec(ctx,
		`INSERT INTO categories (
			id, user_id, name, icon_name, color_hex, bg_class, text_class,
			classification, is_income, is_default, created_at, updated_at
		) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)`,
		cat.ID, cat.UserID, cat.Name, cat.IconName, cat.ColorHex, cat.BgClass, cat.TextClass,
		string(cat.Classification), cat.IsIncome, cat.IsDefault, cat.CreatedAt, cat.UpdatedAt,
	)
	if err != nil {
		return fmt.Errorf("create category: %w", err)
	}
	return nil
}

func (r *PostgresCategoryRepository) GetByID(ctx context.Context, id uuid.UUID) (*domain.Category, error) {
	var cat domain.Category
	var cls string
	err := r.db.QueryRow(ctx,
		`SELECT id, user_id, name, icon_name, color_hex, bg_class, text_class,
		        classification, is_income, is_default, created_at, updated_at
		 FROM categories WHERE id = $1`, id,
	).Scan(
		&cat.ID, &cat.UserID, &cat.Name, &cat.IconName, &cat.ColorHex, &cat.BgClass, &cat.TextClass,
		&cls, &cat.IsIncome, &cat.IsDefault, &cat.CreatedAt, &cat.UpdatedAt,
	)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return nil, domain.ErrCategoryNotFound
		}
		return nil, fmt.Errorf("get category: %w", err)
	}
	cat.Classification = domain.CategoryClassification(cls)
	return &cat, nil
}

func (r *PostgresCategoryRepository) List(ctx context.Context, userID uuid.UUID) ([]domain.Category, error) {
	rows, err := r.db.Query(ctx,
		`SELECT id, user_id, name, icon_name, color_hex, bg_class, text_class,
		        classification, is_income, is_default, created_at, updated_at
		 FROM categories
		 WHERE is_default = TRUE OR user_id = $1
		 ORDER BY is_default DESC, name ASC`,
		userID,
	)
	if err != nil {
		return nil, fmt.Errorf("list categories: %w", err)
	}
	defer rows.Close()

	var result []domain.Category
	for rows.Next() {
		var cat domain.Category
		var cls string
		if err := rows.Scan(
			&cat.ID, &cat.UserID, &cat.Name, &cat.IconName, &cat.ColorHex, &cat.BgClass, &cat.TextClass,
			&cls, &cat.IsIncome, &cat.IsDefault, &cat.CreatedAt, &cat.UpdatedAt,
		); err != nil {
			return nil, err
		}
		cat.Classification = domain.CategoryClassification(cls)
		result = append(result, cat)
	}
	return result, rows.Err()
}

func (r *PostgresCategoryRepository) Update(ctx context.Context, cat *domain.Category) error {
	if cat.IsDefault || cat.UserID == nil {
		return domain.ErrCannotModifyDefaultCategory
	}
	cat.UpdatedAt = time.Now().UTC()
	tag, err := r.db.Exec(ctx,
		`UPDATE categories SET
			name = $3, icon_name = $4, color_hex = $5, bg_class = $6, text_class = $7,
			classification = $8, is_income = $9, updated_at = $10
		 WHERE id = $1 AND user_id = $2 AND is_default = FALSE`,
		cat.ID, *cat.UserID, cat.Name, cat.IconName, cat.ColorHex, cat.BgClass, cat.TextClass,
		string(cat.Classification), cat.IsIncome, cat.UpdatedAt,
	)
	if err != nil {
		return fmt.Errorf("update category: %w", err)
	}
	if tag.RowsAffected() == 0 {
		return domain.ErrCategoryNotFound
	}
	return nil
}

func (r *PostgresCategoryRepository) Delete(ctx context.Context, userID, id uuid.UUID) error {
	tag, err := r.db.Exec(ctx,
		`DELETE FROM categories WHERE id = $1 AND user_id = $2 AND is_default = FALSE`,
		id, userID,
	)
	if err != nil {
		var pgErr *pgconn.PgError
		if errors.As(err, &pgErr) && pgErr.Code == "23503" {
			return domain.ErrCategoryInUse
		}
		return fmt.Errorf("delete category: %w", err)
	}
	if tag.RowsAffected() == 0 {
		return domain.ErrCategoryNotFound
	}
	return nil
}

// =====================================================================
// BudgetRepository
// =====================================================================

type PostgresBudgetRepository struct {
	db DBTX
}

func NewPostgresBudgetRepository(db DBTX) *PostgresBudgetRepository {
	return &PostgresBudgetRepository{db: db}
}

func (r *PostgresBudgetRepository) Upsert(ctx context.Context, b *domain.Budget) error {
	if b.ID == uuid.Nil {
		b.ID = uuid.New()
	}
	now := time.Now().UTC()
	b.UpdatedAt = now
	if b.CreatedAt.IsZero() {
		b.CreatedAt = now
	}
	err := r.db.QueryRow(ctx,
		`INSERT INTO budgets (
			id, user_id, category_id, limit_amount, period, alert_threshold_percent, created_at, updated_at
		) VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
		ON CONFLICT (user_id, category_id, period) DO UPDATE SET
			limit_amount = EXCLUDED.limit_amount,
			alert_threshold_percent = EXCLUDED.alert_threshold_percent,
			updated_at = EXCLUDED.updated_at
		RETURNING id, created_at, updated_at`,
		b.ID, b.UserID, b.CategoryID, int64(b.LimitAmount), b.Period, b.AlertThresholdPercent, b.CreatedAt, b.UpdatedAt,
	).Scan(&b.ID, &b.CreatedAt, &b.UpdatedAt)
	if err != nil {
		return fmt.Errorf("upsert budget: %w", err)
	}
	return nil
}

func (r *PostgresBudgetRepository) GetByCategory(ctx context.Context, userID, categoryID uuid.UUID) (*domain.Budget, error) {
	var b domain.Budget
	err := r.db.QueryRow(ctx,
		`SELECT id, user_id, category_id, limit_amount, period, alert_threshold_percent, created_at, updated_at
		 FROM budgets WHERE user_id = $1 AND category_id = $2 AND period = 'MONTHLY'`,
		userID, categoryID,
	).Scan(&b.ID, &b.UserID, &b.CategoryID, &b.LimitAmount, &b.Period, &b.AlertThresholdPercent, &b.CreatedAt, &b.UpdatedAt)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return nil, domain.ErrBudgetNotFound
		}
		return nil, fmt.Errorf("get budget by category: %w", err)
	}
	return &b, nil
}

func (r *PostgresBudgetRepository) List(ctx context.Context, userID uuid.UUID) ([]domain.Budget, error) {
	rows, err := r.db.Query(ctx,
		`SELECT id, user_id, category_id, limit_amount, period, alert_threshold_percent, created_at, updated_at
		 FROM budgets WHERE user_id = $1 ORDER BY created_at ASC`,
		userID,
	)
	if err != nil {
		return nil, fmt.Errorf("list budgets: %w", err)
	}
	defer rows.Close()

	var result []domain.Budget
	for rows.Next() {
		var b domain.Budget
		if err := rows.Scan(&b.ID, &b.UserID, &b.CategoryID, &b.LimitAmount, &b.Period, &b.AlertThresholdPercent, &b.CreatedAt, &b.UpdatedAt); err != nil {
			return nil, err
		}
		result = append(result, b)
	}
	return result, rows.Err()
}

func (r *PostgresBudgetRepository) Delete(ctx context.Context, userID, id uuid.UUID) error {
	tag, err := r.db.Exec(ctx, `DELETE FROM budgets WHERE id = $1 AND user_id = $2`, id, userID)
	if err != nil {
		return fmt.Errorf("delete budget: %w", err)
	}
	if tag.RowsAffected() == 0 {
		return domain.ErrBudgetNotFound
	}
	return nil
}

// =====================================================================
// ProfileRepository
// =====================================================================

type PostgresProfileRepository struct {
	db DBTX
}

func NewPostgresProfileRepository(db DBTX) *PostgresProfileRepository {
	return &PostgresProfileRepository{db: db}
}

func (r *PostgresProfileRepository) GetByUserID(ctx context.Context, userID uuid.UUID) (*domain.UserFinancialProfile, error) {
	var p domain.UserFinancialProfile
	err := r.db.QueryRow(ctx,
		`SELECT p.user_id, COALESCE(u.name, ''), COALESCE(u.email, ''), COALESCE(u.mobile, ''),
		        p.currency, p.currency_symbol, p.monthly_income, p.primary_goal,
		        p.employment_type, p.savings_target_percent, p.budget_start_day, p.onboarding_completed,
		        p.theme_preference, p.privacy_hide_balances, p.numbering_system, p.decimal_mode,
		        p.target_needs_percent, p.target_wants_percent, p.auto_detect_sms, p.auto_backup_enabled,
		        p.activity_group_recurring,
		        p.last_backup_at, p.last_backup_checksum, p.last_backup_size_bytes,
		        p.created_at, p.updated_at
		 FROM user_financial_profiles p
		 LEFT JOIN users u ON u.id = p.user_id
		 WHERE p.user_id = $1`,
		userID,
	).Scan(
		&p.UserID, &p.Name, &p.Email, &p.Mobile,
		&p.Currency, &p.CurrencySymbol, &p.MonthlyIncome, &p.PrimaryGoal,
		&p.EmploymentType, &p.SavingsTargetPercent, &p.BudgetStartDay, &p.OnboardingCompleted,
		&p.ThemePreference, &p.PrivacyHideBalances, &p.NumberingSystem, &p.DecimalMode,
		&p.TargetNeedsPercent, &p.TargetWantsPercent, &p.AutoDetectSms, &p.AutoBackupEnabled,
		&p.ActivityGroupRecurring,
		&p.LastBackupAt, &p.LastBackupChecksum, &p.LastBackupSizeBytes,
		&p.CreatedAt, &p.UpdatedAt,
	)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			now := time.Now().UTC()
			var uName, uEmail, uMobile string
			_ = r.db.QueryRow(ctx,
				`SELECT COALESCE(name, ''), COALESCE(email, ''), COALESCE(mobile, '') FROM users WHERE id = $1`,
				userID,
			).Scan(&uName, &uEmail, &uMobile)
			return &domain.UserFinancialProfile{
				UserID:               userID,
				Name:                 uName,
				Email:                uEmail,
				Mobile:               uMobile,
				Currency:             "INR",
				CurrencySymbol:       "₹",
				MonthlyIncome:        0,
				PrimaryGoal:          "SAVINGS_INVESTING",
				EmploymentType:       "SALARIED",
				SavingsTargetPercent: 20,
				BudgetStartDay:       1,
				OnboardingCompleted:  false,
				ThemePreference:      "system",
				PrivacyHideBalances:  false,
				NumberingSystem:      "indian",
				DecimalMode:          "auto",
				TargetNeedsPercent:   50,
				TargetWantsPercent:   30,
				AutoDetectSms:          true,
				AutoBackupEnabled:      true,
				ActivityGroupRecurring: true,
				CreatedAt:              now,
				UpdatedAt:              now,
			}, nil
		}
		return nil, fmt.Errorf("get user financial profile: %w", err)
	}
	return &p, nil
}

func (r *PostgresProfileRepository) Upsert(ctx context.Context, p *domain.UserFinancialProfile) error {
	now := time.Now().UTC()
	p.UpdatedAt = now
	if p.CreatedAt.IsZero() {
		p.CreatedAt = now
	}
	if p.Currency == "" {
		p.Currency = "INR"
	}
	if p.CurrencySymbol == "" {
		p.CurrencySymbol = "₹"
	}
	if p.PrimaryGoal == "" {
		p.PrimaryGoal = "SAVINGS_INVESTING"
	}
	if p.EmploymentType == "" {
		p.EmploymentType = "SALARIED"
	}
	if p.BudgetStartDay <= 0 || p.BudgetStartDay > 28 {
		p.BudgetStartDay = 1
	}
	if p.ThemePreference == "" {
		p.ThemePreference = "system"
	}
	if p.NumberingSystem == "" {
		p.NumberingSystem = "indian"
	}
	if p.DecimalMode == "" {
		p.DecimalMode = "auto"
	}

	if strings.TrimSpace(p.Name) != "" {
		_, _ = r.db.Exec(ctx, `UPDATE users SET name = $2, updated_at = $3 WHERE id = $1`, p.UserID, strings.TrimSpace(p.Name), now)
	}

	err := r.db.QueryRow(ctx,
		`INSERT INTO user_financial_profiles (
			user_id, currency, currency_symbol, monthly_income, primary_goal,
			employment_type, savings_target_percent, budget_start_day, onboarding_completed,
			theme_preference, privacy_hide_balances, numbering_system, decimal_mode,
			target_needs_percent, target_wants_percent, auto_detect_sms, auto_backup_enabled,
			activity_group_recurring, last_backup_at, last_backup_checksum, last_backup_size_bytes,
			created_at, updated_at
		) VALUES (
			$1, $2, $3, $4, $5,
			$6, $7, $8, $9,
			$10, $11, $12, $13,
			$14, $15, $16, $17,
			$18, $19, $20, $21,
			$22, $23
		)
		ON CONFLICT (user_id) DO UPDATE SET
			currency = EXCLUDED.currency,
			currency_symbol = EXCLUDED.currency_symbol,
			monthly_income = EXCLUDED.monthly_income,
			primary_goal = EXCLUDED.primary_goal,
			employment_type = EXCLUDED.employment_type,
			savings_target_percent = EXCLUDED.savings_target_percent,
			budget_start_day = EXCLUDED.budget_start_day,
			onboarding_completed = EXCLUDED.onboarding_completed,
			theme_preference = EXCLUDED.theme_preference,
			privacy_hide_balances = EXCLUDED.privacy_hide_balances,
			numbering_system = EXCLUDED.numbering_system,
			decimal_mode = EXCLUDED.decimal_mode,
			target_needs_percent = EXCLUDED.target_needs_percent,
			target_wants_percent = EXCLUDED.target_wants_percent,
			auto_detect_sms = EXCLUDED.auto_detect_sms,
			auto_backup_enabled = EXCLUDED.auto_backup_enabled,
			activity_group_recurring = EXCLUDED.activity_group_recurring,
			last_backup_at = COALESCE(EXCLUDED.last_backup_at, user_financial_profiles.last_backup_at),
			last_backup_checksum = COALESCE(EXCLUDED.last_backup_checksum, user_financial_profiles.last_backup_checksum),
			last_backup_size_bytes = COALESCE(EXCLUDED.last_backup_size_bytes, user_financial_profiles.last_backup_size_bytes),
			updated_at = EXCLUDED.updated_at
		RETURNING created_at, updated_at`,
		p.UserID, p.Currency, p.CurrencySymbol, int64(p.MonthlyIncome), p.PrimaryGoal,
		p.EmploymentType, p.SavingsTargetPercent, p.BudgetStartDay, p.OnboardingCompleted,
		p.ThemePreference, p.PrivacyHideBalances, p.NumberingSystem, p.DecimalMode,
		p.TargetNeedsPercent, p.TargetWantsPercent, p.AutoDetectSms, p.AutoBackupEnabled,
		p.ActivityGroupRecurring, p.LastBackupAt, p.LastBackupChecksum, p.LastBackupSizeBytes,
		p.CreatedAt, p.UpdatedAt,
	).Scan(&p.CreatedAt, &p.UpdatedAt)
	if err != nil {
		return fmt.Errorf("upsert user financial profile: %w", err)
	}
	_ = r.db.QueryRow(ctx,
		`SELECT COALESCE(name, ''), COALESCE(email, ''), COALESCE(mobile, '') FROM users WHERE id = $1`,
		p.UserID,
	).Scan(&p.Name, &p.Email, &p.Mobile)
	return nil
}

// =====================================================================
// NotificationRepository
// =====================================================================

type PostgresNotificationRepository struct {
	db DBTX
}

func NewPostgresNotificationRepository(db DBTX) *PostgresNotificationRepository {
	return &PostgresNotificationRepository{db: db}
}

func (r *PostgresNotificationRepository) Create(ctx context.Context, n *domain.Notification) error {
	if n.ID == uuid.Nil {
		n.ID = uuid.New()
	}
	n.CreatedAt = time.Now().UTC()
	var metaJSON []byte
	if n.Metadata != nil {
		b, err := json.Marshal(n.Metadata)
		if err != nil {
			return fmt.Errorf("marshal notification metadata: %w", err)
		}
		metaJSON = b
	}
	_, err := r.db.Exec(ctx,
		`INSERT INTO notifications (id, user_id, type, title, message, transaction_id, metadata, dedupe_key, is_read, created_at)
		 VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
		 ON CONFLICT (user_id, dedupe_key) WHERE dedupe_key IS NOT NULL DO NOTHING`,
		n.ID, n.UserID, n.Type, n.Title, n.Message, n.TransactionID, metaJSON, n.DedupeKey, n.IsRead, n.CreatedAt,
	)
	if err != nil {
		return fmt.Errorf("create notification: %w", err)
	}
	return nil
}

func (r *PostgresNotificationRepository) List(ctx context.Context, userID uuid.UUID, unreadOnly bool, limit int) ([]domain.Notification, error) {
	if limit <= 0 {
		limit = 50
	} else if limit > 200 {
		limit = 200
	}
	query := `
		SELECT id, user_id, type, title, message, transaction_id, metadata, is_read, created_at
		FROM notifications
		WHERE user_id = $1
	`
	if unreadOnly {
		query += ` AND is_read = FALSE`
	}
	query += ` ORDER BY created_at DESC LIMIT $2`

	rows, err := r.db.Query(ctx, query, userID, limit)
	if err != nil {
		return nil, fmt.Errorf("list notifications: %w", err)
	}
	defer rows.Close()

	var result []domain.Notification
	for rows.Next() {
		var n domain.Notification
		var metaBytes []byte
		if err := rows.Scan(&n.ID, &n.UserID, &n.Type, &n.Title, &n.Message, &n.TransactionID, &metaBytes, &n.IsRead, &n.CreatedAt); err != nil {
			return nil, err
		}
		if len(metaBytes) > 0 {
			var m any
			if err := json.Unmarshal(metaBytes, &m); err == nil {
				n.Metadata = m
			}
		}
		result = append(result, n)
	}
	return result, rows.Err()
}

func (r *PostgresNotificationRepository) MarkAsRead(ctx context.Context, userID, id uuid.UUID) error {
	_, err := r.db.Exec(ctx, `UPDATE notifications SET is_read = TRUE WHERE id = $1 AND user_id = $2`, id, userID)
	return err
}

func (r *PostgresNotificationRepository) MarkAllAsRead(ctx context.Context, userID uuid.UUID) error {
	_, err := r.db.Exec(ctx, `UPDATE notifications SET is_read = TRUE WHERE user_id = $1 AND is_read = FALSE`, userID)
	return err
}

func (r *PostgresNotificationRepository) Delete(ctx context.Context, userID, id uuid.UUID) error {
	_, err := r.db.Exec(ctx, `DELETE FROM notifications WHERE id = $1 AND user_id = $2`, id, userID)
	return err
}

func (r *PostgresNotificationRepository) ClearAll(ctx context.Context, userID uuid.UUID) error {
	_, err := r.db.Exec(ctx, `DELETE FROM notifications WHERE user_id = $1`, userID)
	return err
}

// =====================================================================
// SplitContactRepository
// =====================================================================

type PostgresSplitContactRepository struct {
	db DBTX
}

func NewPostgresSplitContactRepository(db DBTX) *PostgresSplitContactRepository {
	return &PostgresSplitContactRepository{db: db}
}

func (r *PostgresSplitContactRepository) CreateContact(ctx context.Context, c *domain.SplitContact) error {
	if c.ID == uuid.Nil {
		c.ID = uuid.New()
	}
	now := time.Now().UTC()
	c.CreatedAt = now
	c.UpdatedAt = now
	_, err := r.db.Exec(ctx,
		`INSERT INTO split_contacts (id, user_id, name, phone, is_default_flatmate, created_at, updated_at)
		 VALUES ($1, $2, $3, $4, $5, $6, $7)`,
		c.ID, c.UserID, c.Name, c.Phone, c.IsDefaultFlatmate, c.CreatedAt, c.UpdatedAt,
	)
	if err != nil {
		return fmt.Errorf("create split contact: %w", err)
	}
	return nil
}

func (r *PostgresSplitContactRepository) GetContactByID(ctx context.Context, userID, id uuid.UUID) (*domain.SplitContact, error) {
	var c domain.SplitContact
	err := r.db.QueryRow(ctx,
		`SELECT id, user_id, name, phone, is_default_flatmate, created_at, updated_at
		 FROM split_contacts WHERE id = $1 AND user_id = $2`,
		id, userID,
	).Scan(&c.ID, &c.UserID, &c.Name, &c.Phone, &c.IsDefaultFlatmate, &c.CreatedAt, &c.UpdatedAt)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return nil, domain.ErrSplitContactNotFound
		}
		return nil, fmt.Errorf("get split contact: %w", err)
	}
	return &c, nil
}

func (r *PostgresSplitContactRepository) ListContacts(ctx context.Context, userID uuid.UUID) ([]domain.SplitContact, error) {
	rows, err := r.db.Query(ctx,
		`SELECT id, user_id, name, phone, is_default_flatmate, created_at, updated_at
		 FROM split_contacts WHERE user_id = $1
		 ORDER BY is_default_flatmate DESC, created_at ASC`,
		userID,
	)
	if err != nil {
		return nil, fmt.Errorf("list split contacts: %w", err)
	}
	defer rows.Close()

	var result []domain.SplitContact
	for rows.Next() {
		var c domain.SplitContact
		if err := rows.Scan(&c.ID, &c.UserID, &c.Name, &c.Phone, &c.IsDefaultFlatmate, &c.CreatedAt, &c.UpdatedAt); err != nil {
			return nil, err
		}
		result = append(result, c)
	}
	return result, rows.Err()
}

func (r *PostgresSplitContactRepository) UpdateContact(ctx context.Context, c *domain.SplitContact) error {
	c.UpdatedAt = time.Now().UTC()
	tag, err := r.db.Exec(ctx,
		`UPDATE split_contacts SET name = $3, phone = $4, is_default_flatmate = $5, updated_at = $6
		 WHERE id = $1 AND user_id = $2`,
		c.ID, c.UserID, c.Name, c.Phone, c.IsDefaultFlatmate, c.UpdatedAt,
	)
	if err != nil {
		return fmt.Errorf("update split contact: %w", err)
	}
	if tag.RowsAffected() == 0 {
		return domain.ErrSplitContactNotFound
	}
	return nil
}

func (r *PostgresSplitContactRepository) DeleteContact(ctx context.Context, userID, id uuid.UUID) error {
	tag, err := r.db.Exec(ctx, `DELETE FROM split_contacts WHERE id = $1 AND user_id = $2`, id, userID)
	if err != nil {
		var pgErr *pgconn.PgError
		if errors.As(err, &pgErr) && pgErr.Code == "23503" {
			return domain.ErrSplitContactInUse
		}
		return fmt.Errorf("delete split contact: %w", err)
	}
	if tag.RowsAffected() == 0 {
		return domain.ErrSplitContactNotFound
	}
	return nil
}

func (r *PostgresSplitContactRepository) ListAllocationsByUser(ctx context.Context, userID uuid.UUID) ([]domain.PeerSplitAllocation, error) {
	rows, err := r.db.Query(ctx,
		`SELECT id, transaction_id, user_id, contact_id, contact_name,
		        direction, owed_amount, settled_amount, status,
		        settled_at, settlement_tx_ids, created_at, updated_at
		 FROM peer_split_allocations
		 WHERE user_id = $1
		 ORDER BY created_at ASC`,
		userID,
	)
	if err != nil {
		return nil, fmt.Errorf("list peer allocations: %w", err)
	}
	defer rows.Close()

	var result []domain.PeerSplitAllocation
	for rows.Next() {
		var a domain.PeerSplitAllocation
		var dir, status string
		if err := rows.Scan(
			&a.ID, &a.TransactionID, &a.UserID, &a.ContactID, &a.ContactName,
			&dir, &a.OwedAmount, &a.SettledAmount, &status,
			&a.SettledAt, &a.SettlementTxIDs, &a.CreatedAt, &a.UpdatedAt,
		); err != nil {
			return nil, err
		}
		a.Direction = domain.PeerSplitDirection(dir)
		a.Status = domain.PeerSplitStatus(status)
		result = append(result, a)
	}
	return result, rows.Err()
}

func (r *PostgresSplitContactRepository) ListOpenAllocationsForContact(ctx context.Context, userID, contactID uuid.UUID) ([]domain.PeerSplitAllocation, error) {
	rows, err := r.db.Query(ctx,
		`SELECT a.id, a.transaction_id, a.user_id, a.contact_id, a.contact_name,
		        a.direction, a.owed_amount, a.settled_amount, a.status,
		        a.settled_at, a.settlement_tx_ids, a.created_at, a.updated_at
		 FROM peer_split_allocations a
		 JOIN transactions t ON t.id = a.transaction_id
		 WHERE a.user_id = $1 AND a.contact_id = $2 AND a.status IN ('OPEN', 'PARTIAL')
		 ORDER BY t.date ASC, a.created_at ASC
		 FOR UPDATE OF a`,
		userID, contactID,
	)
	if err != nil {
		return nil, fmt.Errorf("list open peer allocations: %w", err)
	}
	defer rows.Close()

	var result []domain.PeerSplitAllocation
	for rows.Next() {
		var a domain.PeerSplitAllocation
		var dir, status string
		if err := rows.Scan(
			&a.ID, &a.TransactionID, &a.UserID, &a.ContactID, &a.ContactName,
			&dir, &a.OwedAmount, &a.SettledAmount, &status,
			&a.SettledAt, &a.SettlementTxIDs, &a.CreatedAt, &a.UpdatedAt,
		); err != nil {
			return nil, err
		}
		a.Direction = domain.PeerSplitDirection(dir)
		a.Status = domain.PeerSplitStatus(status)
		result = append(result, a)
	}
	return result, rows.Err()
}

func (r *PostgresSplitContactRepository) UpdateAllocation(ctx context.Context, a *domain.PeerSplitAllocation) error {
	a.UpdatedAt = time.Now().UTC()
	if a.SettlementTxIDs == nil {
		a.SettlementTxIDs = []uuid.UUID{}
	}
	tag, err := r.db.Exec(ctx,
		`UPDATE peer_split_allocations SET
			settled_amount = $3,
			status = $4,
			settled_at = $5,
			settlement_tx_ids = $6,
			updated_at = $7
		 WHERE id = $1 AND user_id = $2`,
		a.ID, a.UserID, int64(a.SettledAmount), string(a.Status), a.SettledAt, a.SettlementTxIDs, a.UpdatedAt,
	)
	if err != nil {
		return fmt.Errorf("update peer allocation: %w", err)
	}
	if tag.RowsAffected() == 0 {
		return domain.ErrTransactionNotFound
	}
	return nil
}

// =====================================================================
// BugReportRepository
// =====================================================================

type PostgresBugReportRepository struct {
	db DBTX
}

func NewPostgresBugReportRepository(db DBTX) *PostgresBugReportRepository {
	return &PostgresBugReportRepository{db: db}
}

func (r *PostgresBugReportRepository) Create(ctx context.Context, report *domain.BugReport) error {
	if report.ID == uuid.Nil {
		report.ID = uuid.New()
	}
	report.CreatedAt = time.Now().UTC()
	if report.Status == "" {
		report.Status = "OPEN"
	}
	var metaBytes []byte
	if report.Metadata != nil {
		b, err := json.Marshal(report.Metadata)
		if err != nil {
			return fmt.Errorf("marshal bug report metadata: %w", err)
		}
		metaBytes = b
	}

	_, err := r.db.Exec(ctx,
		`INSERT INTO bug_reports (id, user_id, title, description, screen, app_version, platform, metadata, status, created_at)
		 VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)`,
		report.ID, report.UserID, report.Title, report.Description, report.Screen,
		report.AppVersion, report.Platform, metaBytes, report.Status, report.CreatedAt,
	)
	if err != nil {
		return fmt.Errorf("create bug report: %w", err)
	}
	return nil
}

func (r *PostgresBugReportRepository) ListByUser(ctx context.Context, userID uuid.UUID) ([]domain.BugReport, error) {
	rows, err := r.db.Query(ctx,
		`SELECT id, user_id, title, description, screen, app_version, platform, metadata, status, created_at
		 FROM bug_reports WHERE user_id = $1 ORDER BY created_at DESC LIMIT 50`,
		userID,
	)
	if err != nil {
		return nil, fmt.Errorf("list bug reports: %w", err)
	}
	defer rows.Close()

	var result []domain.BugReport
	for rows.Next() {
		var rep domain.BugReport
		var metaBytes []byte
		if err := rows.Scan(&rep.ID, &rep.UserID, &rep.Title, &rep.Description, &rep.Screen, &rep.AppVersion, &rep.Platform, &metaBytes, &rep.Status, &rep.CreatedAt); err != nil {
			return nil, err
		}
		if len(metaBytes) > 0 {
			var m map[string]any
			if err := json.Unmarshal(metaBytes, &m); err == nil {
				rep.Metadata = m
			}
		}
		result = append(result, rep)
	}
	return result, rows.Err()
}

// =====================================================================
// PushTokenRepository
// =====================================================================

type PostgresPushTokenRepository struct {
	db DBTX
}

func NewPostgresPushTokenRepository(db DBTX) *PostgresPushTokenRepository {
	return &PostgresPushTokenRepository{db: db}
}

func (r *PostgresPushTokenRepository) Upsert(ctx context.Context, tok *domain.DevicePushToken) error {
	if tok.ID == uuid.Nil {
		tok.ID = uuid.New()
	}
	now := time.Now().UTC()
	tok.UpdatedAt = now
	if tok.CreatedAt.IsZero() {
		tok.CreatedAt = now
	}
	_, err := r.db.Exec(ctx, `
		INSERT INTO device_push_tokens (id, user_id, expo_push_token, platform, is_active, created_at, updated_at)
		VALUES ($1, $2, $3, $4, TRUE, $5, $6)
		ON CONFLICT (expo_push_token) DO UPDATE SET
			user_id = EXCLUDED.user_id,
			platform = EXCLUDED.platform,
			is_active = TRUE,
			updated_at = EXCLUDED.updated_at
	`, tok.ID, tok.UserID, tok.ExpoPushToken, tok.Platform, tok.CreatedAt, tok.UpdatedAt)
	if err != nil {
		return fmt.Errorf("upsert push token: %w", err)
	}
	return nil
}

func (r *PostgresPushTokenRepository) DeleteByToken(ctx context.Context, userID uuid.UUID, expoToken string) error {
	_, err := r.db.Exec(ctx,
		`DELETE FROM device_push_tokens WHERE user_id = $1 AND expo_push_token = $2`,
		userID, expoToken,
	)
	if err != nil {
		return fmt.Errorf("delete push token: %w", err)
	}
	return nil
}

func (r *PostgresPushTokenRepository) ListActiveByUser(ctx context.Context, userID uuid.UUID) ([]domain.DevicePushToken, error) {
	rows, err := r.db.Query(ctx, `
		SELECT id, user_id, expo_push_token, platform, is_active, created_at, updated_at
		FROM device_push_tokens
		WHERE user_id = $1 AND is_active = TRUE
		ORDER BY updated_at DESC
		LIMIT 10
	`, userID)
	if err != nil {
		return nil, fmt.Errorf("list push tokens: %w", err)
	}
	defer rows.Close()

	var tokens []domain.DevicePushToken
	for rows.Next() {
		var t domain.DevicePushToken
		if err := rows.Scan(&t.ID, &t.UserID, &t.ExpoPushToken, &t.Platform, &t.IsActive, &t.CreatedAt, &t.UpdatedAt); err != nil {
			return nil, fmt.Errorf("scan push token: %w", err)
		}
		tokens = append(tokens, t)
	}
	return tokens, rows.Err()
}
