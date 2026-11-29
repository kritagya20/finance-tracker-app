package repository

import (
	"context"
	"errors"
	"fmt"
	"time"

	"github.com/redis/go-redis/v9"
)

// RedisSessionRepository implements domain.SessionCache backed by Redis.
type RedisSessionRepository struct {
	client *redis.Client
}

// NewRedisSessionRepository creates a new RedisSessionRepository.
func NewRedisSessionRepository(client *redis.Client) *RedisSessionRepository {
	return &RedisSessionRepository{client: client}
}

// BlacklistJTI marks a JWT ID as blacklisted until its natural expiry.
func (r *RedisSessionRepository) BlacklistJTI(ctx context.Context, jti string, ttl time.Duration) error {
	if r.client == nil {
		return nil
	}
	key := "blacklist:jti:" + jti
	err := r.client.Set(ctx, key, "revoked", ttl).Err()
	if err != nil {
		return fmt.Errorf("failed to blacklist JTI in redis: %w", err)
	}
	return nil
}

// IsJTIBlacklisted checks if the given JTI has been revoked.
func (r *RedisSessionRepository) IsJTIBlacklisted(ctx context.Context, jti string) (bool, error) {
	if r.client == nil {
		return false, nil
	}
	key := "blacklist:jti:" + jti
	exists, err := r.client.Exists(ctx, key).Result()
	if err != nil {
		return false, fmt.Errorf("failed to check JTI in redis: %w", err)
	}
	return exists > 0, nil
}

// SetString stores a key-value pair with TTL in Redis.
func (r *RedisSessionRepository) SetString(ctx context.Context, key, value string, ttl time.Duration) error {
	if r.client == nil {
		return nil
	}
	err := r.client.Set(ctx, key, value, ttl).Err()
	if err != nil {
		return fmt.Errorf("failed to set redis string: %w", err)
	}
	return nil
}

// GetString retrieves a key from Redis.
func (r *RedisSessionRepository) GetString(ctx context.Context, key string) (string, error) {
	if r.client == nil {
		return "", nil
	}
	val, err := r.client.Get(ctx, key).Result()
	if err != nil {
		if errors.Is(err, redis.Nil) {
			return "", nil
		}
		return "", fmt.Errorf("failed to get redis string: %w", err)
	}
	return val, nil
}
