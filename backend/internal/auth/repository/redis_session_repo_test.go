package repository

import (
	"context"
	"testing"
	"time"

	"github.com/alicebob/miniredis/v2"
	"github.com/redis/go-redis/v9"
	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
)

func TestRedisSessionRepository_JTIBlacklist(t *testing.T) {
	s, err := miniredis.Run()
	require.NoError(t, err)
	defer s.Close()

	rdb := redis.NewClient(&redis.Options{
		Addr: s.Addr(),
	})
	defer rdb.Close()

	repo := NewRedisSessionRepository(rdb)
	ctx := context.Background()
	jti := "sample-jti-12345"

	// Initially not blacklisted
	blacklisted, err := repo.IsJTIBlacklisted(ctx, jti)
	assert.NoError(t, err)
	assert.False(t, blacklisted)

	// Blacklist for 10 seconds
	err = repo.BlacklistJTI(ctx, jti, 10*time.Second)
	assert.NoError(t, err)

	// Now blacklisted
	blacklisted, err = repo.IsJTIBlacklisted(ctx, jti)
	assert.NoError(t, err)
	assert.True(t, blacklisted)

	// Advance time past TTL
	s.FastForward(11 * time.Second)

	// Expired, should no longer be blacklisted
	blacklisted, err = repo.IsJTIBlacklisted(ctx, jti)
	assert.NoError(t, err)
	assert.False(t, blacklisted)
}

func TestRedisSessionRepository_StringOperations(t *testing.T) {
	s, err := miniredis.Run()
	require.NoError(t, err)
	defer s.Close()

	rdb := redis.NewClient(&redis.Options{
		Addr: s.Addr(),
	})
	defer rdb.Close()

	repo := NewRedisSessionRepository(rdb)
	ctx := context.Background()

	err = repo.SetString(ctx, "otp:key", "984210", 5*time.Minute)
	assert.NoError(t, err)

	val, err := repo.GetString(ctx, "otp:key")
	assert.NoError(t, err)
	assert.Equal(t, "984210", val)

	nonExistent, err := repo.GetString(ctx, "non_existent")
	assert.NoError(t, err)
	assert.Equal(t, "", nonExistent)
}
