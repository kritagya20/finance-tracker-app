package repository

import (
	"context"
	"errors"
	"fmt"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"
	"github.com/kritagyasingh/finance-tracker-backend/internal/auth/domain"
)

// PostgresTokenRepository implements domain.TokenRepository backed by PostgreSQL.
type PostgresTokenRepository struct {
	pool *pgxpool.Pool
}

// NewPostgresTokenRepository creates a new PostgresTokenRepository.
func NewPostgresTokenRepository(pool *pgxpool.Pool) *PostgresTokenRepository {
	return &PostgresTokenRepository{pool: pool}
}

// SaveToken records a new refresh token into the database.
func (r *PostgresTokenRepository) SaveToken(ctx context.Context, token *domain.RefreshToken) error {
	if token.ID == uuid.Nil {
		token.ID = uuid.New()
	}
	if token.CreatedAt.IsZero() {
		token.CreatedAt = time.Now().UTC()
	}

	query := `
		INSERT INTO refresh_tokens (
			id, user_id, token_family, token_hash,
			is_revoked, expires_at, user_agent, ip_address, created_at
		) VALUES (
			$1, $2, $3, $4,
			$5, $6, $7, $8::INET, $9
		)
	`

	_, err := r.pool.Exec(
		ctx,
		query,
		token.ID,
		token.UserID,
		token.TokenFamily,
		token.TokenHash,
		token.IsRevoked,
		token.ExpiresAt,
		token.UserAgent,
		token.IPAddress,
		token.CreatedAt,
	)
	if err != nil {
		return fmt.Errorf("failed to save refresh token: %w", err)
	}

	return nil
}

// FindByTokenHash looks up a refresh token by its SHA-256 hash.
func (r *PostgresTokenRepository) FindByTokenHash(ctx context.Context, tokenHash string) (*domain.RefreshToken, error) {
	query := `
		SELECT id, user_id, token_family, token_hash,
		       is_revoked, expires_at, user_agent, ip_address::TEXT, created_at
		FROM refresh_tokens
		WHERE token_hash = $1
	`

	var t domain.RefreshToken
	err := r.pool.QueryRow(ctx, query, tokenHash).Scan(
		&t.ID,
		&t.UserID,
		&t.TokenFamily,
		&t.TokenHash,
		&t.IsRevoked,
		&t.ExpiresAt,
		&t.UserAgent,
		&t.IPAddress,
		&t.CreatedAt,
	)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return nil, domain.ErrInvalidToken
		}
		return nil, fmt.Errorf("failed to find token by hash: %w", err)
	}

	return &t, nil
}

// RevokeToken marks a single refresh token as revoked.
func (r *PostgresTokenRepository) RevokeToken(ctx context.Context, tokenID uuid.UUID) error {
	query := `
		UPDATE refresh_tokens
		SET is_revoked = TRUE
		WHERE id = $1
	`
	_, err := r.pool.Exec(ctx, query, tokenID)
	if err != nil {
		return fmt.Errorf("failed to revoke token: %w", err)
	}
	return nil
}

// RevokeTokenFamily marks all refresh tokens belonging to the token family as revoked (reuse detection).
func (r *PostgresTokenRepository) RevokeTokenFamily(ctx context.Context, tokenFamily uuid.UUID) error {
	query := `
		UPDATE refresh_tokens
		SET is_revoked = TRUE
		WHERE token_family = $1
	`
	_, err := r.pool.Exec(ctx, query, tokenFamily)
	if err != nil {
		return fmt.Errorf("failed to revoke token family: %w", err)
	}
	return nil
}

// RevokeAllUserTokens marks all refresh tokens of a user as revoked (logout all devices / security event).
func (r *PostgresTokenRepository) RevokeAllUserTokens(ctx context.Context, userID uuid.UUID) error {
	query := `
		UPDATE refresh_tokens
		SET is_revoked = TRUE
		WHERE user_id = $1
	`
	_, err := r.pool.Exec(ctx, query, userID)
	if err != nil {
		return fmt.Errorf("failed to revoke all user tokens: %w", err)
	}
	return nil
}
