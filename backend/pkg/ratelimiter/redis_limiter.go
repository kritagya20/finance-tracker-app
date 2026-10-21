package ratelimiter

import (
	"context"
	"fmt"
	"time"

	"github.com/google/uuid"
	"github.com/redis/go-redis/v9"
)

// RedisSlidingWindowLimiter implements a sliding window rate limiter using Redis sorted sets.
type RedisSlidingWindowLimiter struct {
	client *redis.Client
}

func NewRedisSlidingWindowLimiter(client *redis.Client) *RedisSlidingWindowLimiter {
	return &RedisSlidingWindowLimiter{client: client}
}

const slidingWindowLuaScript = `
local key = KEYS[1]
local now = tonumber(ARGV[1])
local window = tonumber(ARGV[2])
local limit = tonumber(ARGV[3])
local member = ARGV[4]

local clearBefore = now - window
redis.call('ZREMRANGEBYSCORE', key, 0, clearBefore)
local currentRequests = redis.call('ZCARD', key)

if currentRequests < limit then
    redis.call('ZADD', key, now, member)
    redis.call('EXPIRE', key, math.ceil(window / 1000) + 1)
    return 1
else
    return 0
end
`

// Allow checks if the action under the given key should be allowed under the sliding window limit.
func (l *RedisSlidingWindowLimiter) Allow(ctx context.Context, key string, limit int, window time.Duration) (bool, error) {
	if l.client == nil {
		// If Redis is not available or nil in mock, allow by default
		return true, nil
	}

	nowMs := time.Now().UnixMilli()
	windowMs := window.Milliseconds()
	member := fmt.Sprintf("%d-%s", nowMs, uuid.New().String())

	res, err := l.client.Eval(ctx, slidingWindowLuaScript, []string{key}, nowMs, windowMs, limit, member).Result()
	if err != nil {
		return false, fmt.Errorf("redis rate limiter eval failed: %w", err)
	}

	allowed, ok := res.(int64)
	if !ok {
		return false, fmt.Errorf("unexpected lua result type: %T", res)
	}

	return allowed == 1, nil
}
