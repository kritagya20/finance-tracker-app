package repository

import (
	"context"
	"fmt"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgconn"
	"github.com/jackc/pgx/v5/pgxpool"
	"github.com/kritagyasingh/finance-tracker-backend/internal/transaction/domain"
)

// DBTX abstracts *pgxpool.Pool and pgx.Tx so repositories work identically outside and inside transactions.
type DBTX interface {
	Exec(ctx context.Context, sql string, arguments ...any) (pgconn.CommandTag, error)
	Query(ctx context.Context, sql string, args ...any) (pgx.Rows, error)
	QueryRow(ctx context.Context, sql string, args ...any) pgx.Row
}

// PostgresRepositories bundles all PostgreSQL ledger repositories and transactional UnitOfWork.
type PostgresRepositories struct {
	Pool             *pgxpool.Pool
	TransactionRepo  domain.TransactionRepository
	AccountRepo      domain.AccountRepository
	CategoryRepo     domain.CategoryRepository
	BudgetRepo       domain.BudgetRepository
	AnalyticsRepo    domain.AnalyticsRepository
	ProfileRepo      domain.ProfileRepository
	NotificationRepo domain.NotificationRepository
	PushTokenRepo    domain.PushTokenRepository
	SplitContactRepo domain.SplitContactRepository
	BugReportRepo    domain.BugReportRepository
	ReferenceRepo    domain.ReferenceRepository
	RecurringRepo    domain.RecurringRepository
	UnitOfWork       domain.UnitOfWork
}

// NewPostgresRepositories initializes PostgreSQL-backed ledger repositories sharing the connection pool.
func NewPostgresRepositories(pool *pgxpool.Pool) *PostgresRepositories {
	return &PostgresRepositories{
		Pool:             pool,
		TransactionRepo:  NewPostgresTransactionRepository(pool),
		AccountRepo:      NewPostgresAccountRepository(pool),
		CategoryRepo:     NewPostgresCategoryRepository(pool),
		BudgetRepo:       NewPostgresBudgetRepository(pool),
		AnalyticsRepo:    NewPostgresAnalyticsRepository(pool),
		ProfileRepo:      NewPostgresProfileRepository(pool),
		NotificationRepo: NewPostgresNotificationRepository(pool),
		PushTokenRepo:    NewPostgresPushTokenRepository(pool),
		SplitContactRepo: NewPostgresSplitContactRepository(pool),
		BugReportRepo:    NewPostgresBugReportRepository(pool),
		ReferenceRepo:    NewPostgresReferenceRepository(pool),
		RecurringRepo:    NewPostgresRecurringRepository(pool),
		UnitOfWork:       &PostgresUnitOfWork{pool: pool},
	}
}

// PostgresUnitOfWork runs a function inside an ACID PostgreSQL transaction.
type PostgresUnitOfWork struct {
	pool *pgxpool.Pool
}

func (u *PostgresUnitOfWork) WithinTransaction(ctx context.Context, fn func(scope domain.TxScope) error) error {
	tx, err := u.pool.BeginTx(ctx, pgx.TxOptions{})
	if err != nil {
		return fmt.Errorf("begin postgres transaction: %w", err)
	}
	defer func() {
		_ = tx.Rollback(ctx)
	}()

	scope := domain.TxScope{
		TransactionRepo:  NewPostgresTransactionRepository(tx),
		AccountRepo:      NewPostgresAccountRepository(tx),
		CategoryRepo:     NewPostgresCategoryRepository(tx),
		BudgetRepo:       NewPostgresBudgetRepository(tx),
		ProfileRepo:      NewPostgresProfileRepository(tx),
		NotificationRepo: NewPostgresNotificationRepository(tx),
		SplitContactRepo: NewPostgresSplitContactRepository(tx),
		RecurringRepo:    NewPostgresRecurringRepository(tx),
	}

	if err := fn(scope); err != nil {
		return err
	}

	if err := tx.Commit(ctx); err != nil {
		return fmt.Errorf("commit postgres transaction: %w", err)
	}
	return nil
}
