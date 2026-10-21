package ratelimiter

import (
	"context"
	"testing"
	"time"

	"github.com/alicebob/miniredis/v2"
	"github.com/redis/go-redis/v9"
	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
)

func TestRedisSlidingWindowLimiter_Allow(t *testing.T) {
	s, err := miniredis.Run()
	require.NoError(t, err)
	defer s.Close()

	rdb := redis.NewClient(&redis.Options{
		Addr: s.Addr(),
	})
	defer rdb.Close()

	limiter := NewRedisSlidingWindowLimiter(rdb)
	ctx := context.Background()
	key := "test_ip_192.168.1.1"
	limit := 3
	window := 1 * time.Second

	// 1st request - allowed
	allowed, err := limiter.Allow(ctx, key, limit, window)
	assert.NoError(t, err)
	assert.True(t, allowed)

	// 2nd request - allowed
	allowed, err = limiter.Allow(ctx, key, limit, window)
	assert.NoError(t, err)
	assert.True(t, allowed)

	// 3rd request - allowed
	allowed, err = limiter.Allow(ctx, key, limit, window)
	assert.NoError(t, err)
	assert.True(t, allowed)

	// 4th request - rejected (limit exceeded)
	allowed, err = limiter.Allow(ctx, key, limit, window)
	assert.NoError(t, err)
	assert.False(t, allowed)

	// Fast-forward time past the window
	s.FastForward(2 * time.Second)

	// Should be allowed again
	allowed, err = limiter.Allow(ctx, key, limit, window)
	assert.NoError(t, err)
	assert.True(t, allowed)
}

func TestRedisSlidingWindowLimiter_NilClient(t *testing.T) {
	limiter := NewRedisSlidingWindowLimiter(nil)
	allowed, err := limiter.Allow(context.Background(), "any_key", 5, time.Minute)
	assert.NoError(t, err)
	assert.True(t, allowed)
}
