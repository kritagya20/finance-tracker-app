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
	"github.com/jackc/pgx/v5/pgxpool"
	"github.com/kritagyasingh/finance-tracker-backend/internal/auth/domain"
)

// PostgresUserRepository implements domain.UserRepository backed by PostgreSQL.
type PostgresUserRepository struct {
	pool *pgxpool.Pool
}

// NewPostgresUserRepository creates a new PostgresUserRepository.
func NewPostgresUserRepository(pool *pgxpool.Pool) *PostgresUserRepository {
	return &PostgresUserRepository{pool: pool}
}

// Create inserts a new user into the database.
func (r *PostgresUserRepository) Create(ctx context.Context, user *domain.User) error {
	if user.ID == uuid.Nil {
		user.ID = uuid.New()
	}
	now := time.Now().UTC()
	if user.CreatedAt.IsZero() {
		user.CreatedAt = now
	}
	user.UpdatedAt = now

	query := `
		INSERT INTO users (
			id, name, email, mobile, mpin_hash, mpin_salt,
			is_active, is_verified, failed_login_attempts, locked_until,
			created_at, updated_at
		) VALUES (
			$1, $2, $3, $4, $5, $6,
			$7, $8, $9, $10,
			$11, $12
		)
	`

	_, err := r.pool.Exec(
		ctx,
		query,
		user.ID,
		user.Name,
		strings.ToLower(strings.TrimSpace(user.Email)),
		strings.TrimSpace(user.Mobile),
		user.MpinHash,
		user.MpinSalt,
		user.IsActive,
		user.IsVerified,
		user.FailedLoginAttempts,
		user.LockedUntil,
		user.CreatedAt,
		user.UpdatedAt,
	)

	if err != nil {
		var pgErr *pgconn.PgError
		if errors.As(err, &pgErr) && pgErr.Code == "23505" {
			if strings.Contains(pgErr.ConstraintName, "email") {
				return domain.ErrDuplicateEmail
			}
			if strings.Contains(pgErr.ConstraintName, "mobile") {
				return domain.ErrDuplicateMobile
			}
		}
		return fmt.Errorf("failed to insert user: %w", err)
	}

	return nil
}

// FindByID retrieves a user by their UUID.
func (r *PostgresUserRepository) FindByID(ctx context.Context, id uuid.UUID) (*domain.User, error) {
	query := `
		SELECT id, name, email, mobile, mpin_hash, mpin_salt,
		       is_active, is_verified, failed_login_attempts, locked_until,
		       created_at, updated_at
		FROM users
		WHERE id = $1
	`
	return r.queryRow(ctx, query, id)
}

// FindByEmail retrieves a user by email (case-insensitive).
func (r *PostgresUserRepository) FindByEmail(ctx context.Context, email string) (*domain.User, error) {
	query := `
		SELECT id, name, email, mobile, mpin_hash, mpin_salt,
		       is_active, is_verified, failed_login_attempts, locked_until,
		       created_at, updated_at
		FROM users
		WHERE lower(email) = lower($1)
	`
	return r.queryRow(ctx, query, strings.TrimSpace(email))
}

// FindByMobile retrieves a user by canonical E.164 mobile.
func (r *PostgresUserRepository) FindByMobile(ctx context.Context, mobile string) (*domain.User, error) {
	query := `
		SELECT id, name, email, mobile, mpin_hash, mpin_salt,
		       is_active, is_verified, failed_login_attempts, locked_until,
		       created_at, updated_at
		FROM users
		WHERE mobile = $1
	`
	return r.queryRow(ctx, query, strings.TrimSpace(mobile))
}

// FindByEmailAndMobile retrieves a user matching both email AND mobile.
func (r *PostgresUserRepository) FindByEmailAndMobile(ctx context.Context, email, mobile string) (*domain.User, error) {
	query := `
		SELECT id, name, email, mobile, mpin_hash, mpin_salt,
		       is_active, is_verified, failed_login_attempts, locked_until,
		       created_at, updated_at
		FROM users
		WHERE lower(email) = lower($1) AND mobile = $2
	`
	return r.queryRow(ctx, query, strings.TrimSpace(email), strings.TrimSpace(mobile))
}

// UpdateMpin updates the user's MPIN hash, salt, resets failed attempts, and updates updated_at.
func (r *PostgresUserRepository) UpdateMpin(ctx context.Context, id uuid.UUID, mpinHash string, mpinSalt []byte) error {
	query := `
		UPDATE users
		SET mpin_hash = $1, mpin_salt = $2, failed_login_attempts = 0, locked_until = NULL, updated_at = NOW()
		WHERE id = $3
	`
	tag, err := r.pool.Exec(ctx, query, mpinHash, mpinSalt, id)
	if err != nil {
		return fmt.Errorf("failed to update MPIN: %w", err)
	}
	if tag.RowsAffected() == 0 {
		return domain.ErrUserNotFound
	}
	return nil
}

// IncrementFailedAttempts increments failed_login_attempts by 1 and returns the new count.
func (r *PostgresUserRepository) IncrementFailedAttempts(ctx context.Context, id uuid.UUID) (int, error) {
	query := `
		UPDATE users
		SET failed_login_attempts = failed_login_attempts + 1, updated_at = NOW()
		WHERE id = $1
		RETURNING failed_login_attempts
	`
	var newCount int
	err := r.pool.QueryRow(ctx, query, id).Scan(&newCount)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return 0, domain.ErrUserNotFound
		}
		return 0, fmt.Errorf("failed to increment failed attempts: %w", err)
	}
	return newCount, nil
}

// ResetFailedAttempts clears failed_login_attempts and locked_until.
func (r *PostgresUserRepository) ResetFailedAttempts(ctx context.Context, id uuid.UUID) error {
	query := `
		UPDATE users
		SET failed_login_attempts = 0, locked_until = NULL, updated_at = NOW()
		WHERE id = $1
	`
	tag, err := r.pool.Exec(ctx, query, id)
	if err != nil {
		return fmt.Errorf("failed to reset failed attempts: %w", err)
	}
	if tag.RowsAffected() == 0 {
		return domain.ErrUserNotFound
	}
	return nil
}

// LockAccount sets locked_until to the specified timestamp.
func (r *PostgresUserRepository) LockAccount(ctx context.Context, id uuid.UUID, lockedUntil time.Time) error {
	query := `
		UPDATE users
		SET locked_until = $1, updated_at = NOW()
		WHERE id = $2
	`
	tag, err := r.pool.Exec(ctx, query, lockedUntil, id)
	if err != nil {
		return fmt.Errorf("failed to lock account: %w", err)
	}
	if tag.RowsAffected() == 0 {
		return domain.ErrUserNotFound
	}
	return nil
}

// SetVerified marks the user as verified.
func (r *PostgresUserRepository) SetVerified(ctx context.Context, id uuid.UUID, isVerified bool) error {
	query := `
		UPDATE users
		SET is_verified = $1, updated_at = NOW()
		WHERE id = $2
	`
	tag, err := r.pool.Exec(ctx, query, isVerified, id)
	if err != nil {
		return fmt.Errorf("failed to set verified status: %w", err)
	}
	if tag.RowsAffected() == 0 {
		return domain.ErrUserNotFound
	}
	return nil
}

// Delete removes the user record cleanly (CASCADE clears tokens, accounts, transactions, splits).
func (r *PostgresUserRepository) Delete(ctx context.Context, id uuid.UUID) error {
	tag, err := r.pool.Exec(ctx, `DELETE FROM users WHERE id = $1`, id)
	if err != nil {
		return fmt.Errorf("failed to delete user: %w", err)
	}
	if tag.RowsAffected() == 0 {
		return domain.ErrUserNotFound
	}
	return nil
}

// queryRow is a helper to scan a single user row.
func (r *PostgresUserRepository) queryRow(ctx context.Context, query string, args ...any) (*domain.User, error) {
	var u domain.User
	err := r.pool.QueryRow(ctx, query, args...).Scan(
		&u.ID,
		&u.Name,
		&u.Email,
		&u.Mobile,
		&u.MpinHash,
		&u.MpinSalt,
		&u.IsActive,
		&u.IsVerified,
		&u.FailedLoginAttempts,
		&u.LockedUntil,
		&u.CreatedAt,
		&u.UpdatedAt,
	)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return nil, domain.ErrUserNotFound
		}
		return nil, fmt.Errorf("failed to query user: %w", err)
	}
	return &u, nil
}
