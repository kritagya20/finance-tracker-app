package repository

import (
	"context"
	"crypto/rand"
	"crypto/sha256"
	"encoding/base64"
	"encoding/hex"
	"errors"
	"fmt"
	"strings"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"
	"github.com/kritagyasingh/finance-tracker-backend/internal/auth/domain"
)

// PostgresIngestKeyRepository persists scoped, revocable SMS ingestion credentials in PostgreSQL.
type PostgresIngestKeyRepository struct {
	pool *pgxpool.Pool
}

func NewPostgresIngestKeyRepository(pool *pgxpool.Pool) *PostgresIngestKeyRepository {
	return &PostgresIngestKeyRepository{pool: pool}
}

func HashIngestKey(rawKey string) string {
	sum := sha256.Sum256([]byte(strings.TrimSpace(rawKey)))
	return hex.EncodeToString(sum[:])
}

func (r *PostgresIngestKeyRepository) CreateOrRotate(ctx context.Context, userID uuid.UUID, platform string) (*domain.IngestKey, string, error) {
	normPlatform := strings.ToUpper(strings.TrimSpace(platform))
	if normPlatform != "IOS_SHORTCUT" {
		normPlatform = "ANDROID_BG"
	}

	rawBytes := make([]byte, 32)
	if _, err := rand.Read(rawBytes); err != nil {
		return nil, "", fmt.Errorf("generate ingest key entropy: %w", err)
	}
	rawKey := "ft_ing_" + base64.RawURLEncoding.EncodeToString(rawBytes)
	keyHash := HashIngestKey(rawKey)
	keyPrefix := rawKey[:14]
	now := time.Now().UTC()

	tx, err := r.pool.Begin(ctx)
	if err != nil {
		return nil, "", fmt.Errorf("begin ingest key rotation tx: %w", err)
	}
	defer func() { _ = tx.Rollback(ctx) }()

	if _, err := tx.Exec(ctx,
		`UPDATE user_ingest_keys SET revoked_at = $1 WHERE user_id = $2 AND revoked_at IS NULL`,
		now, userID,
	); err != nil {
		return nil, "", fmt.Errorf("revoke existing ingest keys: %w", err)
	}

	rec := &domain.IngestKey{
		ID:        uuid.New(),
		UserID:    userID,
		KeyHash:   keyHash,
		KeyPrefix: keyPrefix,
		Platform:  normPlatform,
		CreatedAt: now,
	}
	if _, err := tx.Exec(ctx,
		`INSERT INTO user_ingest_keys (id, user_id, key_hash, key_prefix, platform, created_at)
		 VALUES ($1, $2, $3, $4, $5, $6)`,
		rec.ID, rec.UserID, rec.KeyHash, rec.KeyPrefix, rec.Platform, rec.CreatedAt,
	); err != nil {
		return nil, "", fmt.Errorf("insert ingest key: %w", err)
	}

	if err := tx.Commit(ctx); err != nil {
		return nil, "", fmt.Errorf("commit ingest key tx: %w", err)
	}

	return rec, rawKey, nil
}

func (r *PostgresIngestKeyRepository) FindActiveByHash(ctx context.Context, keyHash string) (*domain.IngestKey, error) {
	var rec domain.IngestKey
	err := r.pool.QueryRow(ctx, `
		SELECT id, user_id, key_hash, key_prefix, platform, last_used_at, revoked_at, created_at
		FROM user_ingest_keys
		WHERE key_hash = $1 AND revoked_at IS NULL
		LIMIT 1
	`, keyHash).Scan(
		&rec.ID, &rec.UserID, &rec.KeyHash, &rec.KeyPrefix, &rec.Platform,
		&rec.LastUsedAt, &rec.RevokedAt, &rec.CreatedAt,
	)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return nil, domain.ErrInvalidToken
		}
		return nil, fmt.Errorf("find active ingest key: %w", err)
	}
	return &rec, nil
}

func (r *PostgresIngestKeyRepository) GetStatusByUser(ctx context.Context, userID uuid.UUID) (*domain.IngestKeyStatus, error) {
	var (
		prefix     string
		platform   string
		lastUsedAt *time.Time
		createdAt  time.Time
	)
	err := r.pool.QueryRow(ctx, `
		SELECT key_prefix, platform, last_used_at, created_at
		FROM user_ingest_keys
		WHERE user_id = $1 AND revoked_at IS NULL
		ORDER BY created_at DESC
		LIMIT 1
	`, userID).Scan(&prefix, &platform, &lastUsedAt, &createdAt)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return &domain.IngestKeyStatus{Active: false}, nil
		}
		return nil, fmt.Errorf("get ingest key status: %w", err)
	}
	return &domain.IngestKeyStatus{
		Active:     true,
		KeyPrefix:  prefix,
		Platform:   platform,
		LastUsedAt: lastUsedAt,
		CreatedAt:  &createdAt,
	}, nil
}

func (r *PostgresIngestKeyRepository) RevokeByUser(ctx context.Context, userID uuid.UUID) error {
	now := time.Now().UTC()
	if _, err := r.pool.Exec(ctx,
		`UPDATE user_ingest_keys SET revoked_at = $1 WHERE user_id = $2 AND revoked_at IS NULL`,
		now, userID,
	); err != nil {
		return fmt.Errorf("revoke ingest keys: %w", err)
	}
	return nil
}

func (r *PostgresIngestKeyRepository) TouchLastUsed(ctx context.Context, id uuid.UUID) error {
	now := time.Now().UTC()
	if _, err := r.pool.Exec(ctx,
		`UPDATE user_ingest_keys SET last_used_at = $1 WHERE id = $2`,
		now, id,
	); err != nil {
		return fmt.Errorf("touch ingest key usage: %w", err)
	}
	return nil
}
