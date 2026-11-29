package repository

import (
	"context"
	"errors"
	"fmt"
	"strings"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"
	"github.com/kritagyasingh/finance-tracker-backend/internal/auth/domain"
)

// PostgresOTPRepository implements domain.OTPRepository backed by PostgreSQL.
type PostgresOTPRepository struct {
	pool *pgxpool.Pool
}

// NewPostgresOTPRepository creates a new PostgresOTPRepository.
func NewPostgresOTPRepository(pool *pgxpool.Pool) *PostgresOTPRepository {
	return &PostgresOTPRepository{pool: pool}
}

// CreateOTP invalidates previous unconsumed challenges for this identifier/purpose and saves the new OTP.
func (r *PostgresOTPRepository) CreateOTP(ctx context.Context, otp *domain.OTPVerification) error {
	if otp.ID == uuid.Nil {
		otp.ID = uuid.New()
	}
	now := time.Now().UTC()
	if otp.CreatedAt.IsZero() {
		otp.CreatedAt = now
	}
	cleanIdentifier := strings.ToLower(strings.TrimSpace(otp.Identifier))

	// Invalidate any previous active OTPs for this identifier and purpose
	_, _ = r.pool.Exec(
		ctx,
		`UPDATE otp_verifications SET is_consumed = TRUE WHERE lower(identifier) = lower($1) AND purpose = $2 AND is_consumed = FALSE`,
		cleanIdentifier,
		otp.Purpose,
	)

	query := `
		INSERT INTO otp_verifications (
			id, identifier, otp_hash, purpose,
			attempts, max_attempts, is_consumed, expires_at, created_at
		) VALUES (
			$1, $2, $3, $4,
			$5, $6, $7, $8, $9
		)
	`

	_, err := r.pool.Exec(
		ctx,
		query,
		otp.ID,
		cleanIdentifier,
		otp.OtpHash,
		otp.Purpose,
		otp.Attempts,
		otp.MaxAttempts,
		otp.IsConsumed,
		otp.ExpiresAt,
		otp.CreatedAt,
	)
	if err != nil {
		return fmt.Errorf("failed to create OTP challenge: %w", err)
	}

	return nil
}

// FindActiveOTP retrieves the most recent unconsumed and unexpired OTP for the identifier and purpose.
func (r *PostgresOTPRepository) FindActiveOTP(ctx context.Context, identifier string, purpose domain.OTPPurpose) (*domain.OTPVerification, error) {
	cleanIdentifier := strings.ToLower(strings.TrimSpace(identifier))
	query := `
		SELECT id, identifier, otp_hash, purpose,
		       attempts, max_attempts, is_consumed, expires_at, created_at
		FROM otp_verifications
		WHERE lower(identifier) = lower($1)
		  AND purpose = $2
		  AND is_consumed = FALSE
		  AND expires_at > NOW()
		ORDER BY created_at DESC
		LIMIT 1
	`

	var o domain.OTPVerification
	err := r.pool.QueryRow(ctx, query, cleanIdentifier, purpose).Scan(
		&o.ID,
		&o.Identifier,
		&o.OtpHash,
		&o.Purpose,
		&o.Attempts,
		&o.MaxAttempts,
		&o.IsConsumed,
		&o.ExpiresAt,
		&o.CreatedAt,
	)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return nil, domain.ErrOTPExpired
		}
		return nil, fmt.Errorf("failed to find active OTP: %w", err)
	}

	return &o, nil
}

// IncrementAttempts increments attempts for an OTP challenge and returns the new count.
func (r *PostgresOTPRepository) IncrementAttempts(ctx context.Context, id uuid.UUID) (int, error) {
	query := `
		UPDATE otp_verifications
		SET attempts = attempts + 1
		WHERE id = $1
		RETURNING attempts
	`

	var attempts int
	err := r.pool.QueryRow(ctx, query, id).Scan(&attempts)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return 0, domain.ErrOTPExpired
		}
		return 0, fmt.Errorf("failed to increment OTP attempts: %w", err)
	}

	return attempts, nil
}

// MarkConsumed marks an OTP verification as consumed so it cannot be used again.
func (r *PostgresOTPRepository) MarkConsumed(ctx context.Context, id uuid.UUID) error {
	query := `
		UPDATE otp_verifications
		SET is_consumed = TRUE
		WHERE id = $1
	`
	_, err := r.pool.Exec(ctx, query, id)
	if err != nil {
		return fmt.Errorf("failed to mark OTP consumed: %w", err)
	}
	return nil
}
