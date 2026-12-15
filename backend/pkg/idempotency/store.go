package idempotency

import (
	"context"
	"encoding/json"
	"fmt"
	"sync"
	"time"

	"github.com/redis/go-redis/v9"
)

const (
	HeaderKey      = "Idempotency-Key"
	HeaderReplay   = "X-Idempotent-Replay"
	DefaultTTL     = 24 * time.Hour
	DefaultLockTTL = 30 * time.Second

	maxMemoryEntries = 10000
	stateInFlight    = "IN_FLIGHT"
	stateCompleted   = "COMPLETED"
)

type RecordState int

const (
	StateMiss RecordState = iota
	StateInFlight
	StateCompleted
)

// CachedResponse holds a finalized HTTP response persisted for idempotent replay.
type CachedResponse struct {
	StatusCode  int    `json:"status_code"`
	ContentType string `json:"content_type"`
	Body        []byte `json:"body"`
	RequestHash string `json:"request_hash"`
}

// Store coordinates single-flight locking and response caching for idempotent HTTP requests.
type Store interface {
	Acquire(ctx context.Context, key, reqHash string, lockTTL time.Duration) (RecordState, *CachedResponse, error)
	Complete(ctx context.Context, key string, resp CachedResponse, ttl time.Duration) error
	Release(ctx context.Context, key string) error
}

// NewStore creates a Redis-backed idempotency store, falling back to a bounded in-memory store when Redis is nil.
func NewStore(redisClient *redis.Client) Store {
	if redisClient != nil {
		return NewRedisStore(redisClient)
	}
	return NewMemoryStore()
}

type storedRecord struct {
	State       string          `json:"state"`
	RequestHash string          `json:"request_hash"`
	Response    *CachedResponse `json:"response,omitempty"`
}

// MemoryStore is a bounded, concurrency-safe in-memory idempotency store for local dev and unit tests.
type MemoryStore struct {
	mu      sync.Mutex
	entries map[string]memEntry
	order   []string
}

type memEntry struct {
	record    storedRecord
	expiresAt time.Time
}

func NewMemoryStore() *MemoryStore {
	return &MemoryStore{
		entries: make(map[string]memEntry),
		order:   make([]string, 0, 128),
	}
}

func (m *MemoryStore) evictExpiredLocked(now time.Time) {
	kept := m.order[:0]
	for _, k := range m.order {
		ent, ok := m.entries[k]
		if !ok {
			continue
		}
		if now.After(ent.expiresAt) {
			delete(m.entries, k)
			continue
		}
		kept = append(kept, k)
	}
	m.order = kept

	for len(m.entries) >= maxMemoryEntries && len(m.order) > 0 {
		oldest := m.order[0]
		m.order = m.order[1:]
		delete(m.entries, oldest)
	}
}

func (m *MemoryStore) Acquire(_ context.Context, key, reqHash string, lockTTL time.Duration) (RecordState, *CachedResponse, error) {
	m.mu.Lock()
	defer m.mu.Unlock()

	now := time.Now()
	if ent, ok := m.entries[key]; ok {
		if now.Before(ent.expiresAt) {
			if ent.record.State == stateInFlight {
				return StateInFlight, nil, nil
			}
			if ent.record.State == stateCompleted && ent.record.Response != nil {
				copied := *ent.record.Response
				copied.Body = append([]byte(nil), ent.record.Response.Body...)
				return StateCompleted, &copied, nil
			}
		}
		delete(m.entries, key)
	}

	m.evictExpiredLocked(now)
	if lockTTL <= 0 {
		lockTTL = DefaultLockTTL
	}
	m.entries[key] = memEntry{
		record: storedRecord{
			State:       stateInFlight,
			RequestHash: reqHash,
		},
		expiresAt: now.Add(lockTTL),
	}
	m.order = append(m.order, key)
	return StateMiss, nil, nil
}

func (m *MemoryStore) Complete(_ context.Context, key string, resp CachedResponse, ttl time.Duration) error {
	m.mu.Lock()
	defer m.mu.Unlock()

	if ttl <= 0 {
		ttl = DefaultTTL
	}
	now := time.Now()
	if _, exists := m.entries[key]; !exists {
		m.evictExpiredLocked(now)
		m.order = append(m.order, key)
	}
	copied := resp
	copied.Body = append([]byte(nil), resp.Body...)
	m.entries[key] = memEntry{
		record: storedRecord{
			State:       stateCompleted,
			RequestHash: resp.RequestHash,
			Response:    &copied,
		},
		expiresAt: now.Add(ttl),
	}
	return nil
}

func (m *MemoryStore) Release(_ context.Context, key string) error {
	m.mu.Lock()
	defer m.mu.Unlock()
	delete(m.entries, key)
	return nil
}

// RedisStore uses atomic Lua scripts to coordinate in-flight locks and 24h response replay across instances.
type RedisStore struct {
	client *redis.Client
}

func NewRedisStore(client *redis.Client) *RedisStore {
	return &RedisStore{client: client}
}

const acquireLuaScript = `
local existing = redis.call('GET', KEYS[1])
if existing then
	return existing
end
redis.call('SET', KEYS[1], ARGV[1], 'EX', tonumber(ARGV[2]))
return '__ACQUIRED__'
`

func (r *RedisStore) Acquire(ctx context.Context, key, reqHash string, lockTTL time.Duration) (RecordState, *CachedResponse, error) {
	if r.client == nil {
		return StateMiss, nil, nil
	}
	if lockTTL <= 0 {
		lockTTL = DefaultLockTTL
	}
	ttlSecs := int(lockTTL.Seconds())
	if ttlSecs < 1 {
		ttlSecs = 1
	}

	inFlightPayload, err := json.Marshal(storedRecord{
		State:       stateInFlight,
		RequestHash: reqHash,
	})
	if err != nil {
		return StateMiss, nil, err
	}

	res, err := r.client.Eval(ctx, acquireLuaScript, []string{key}, string(inFlightPayload), ttlSecs).Result()
	if err != nil {
		return StateMiss, nil, fmt.Errorf("redis idempotency acquire failed: %w", err)
	}

	raw, ok := res.(string)
	if !ok {
		return StateMiss, nil, fmt.Errorf("unexpected idempotency lua result type: %T", res)
	}
	if raw == "__ACQUIRED__" {
		return StateMiss, nil, nil
	}

	var rec storedRecord
	if err := json.Unmarshal([]byte(raw), &rec); err != nil {
		return StateMiss, nil, fmt.Errorf("corrupt idempotency record: %w", err)
	}

	switch rec.State {
	case stateInFlight:
		return StateInFlight, nil, nil
	case stateCompleted:
		if rec.Response != nil {
			return StateCompleted, rec.Response, nil
		}
	}
	return StateMiss, nil, nil
}

func (r *RedisStore) Complete(ctx context.Context, key string, resp CachedResponse, ttl time.Duration) error {
	if r.client == nil {
		return nil
	}
	if ttl <= 0 {
		ttl = DefaultTTL
	}
	payload, err := json.Marshal(storedRecord{
		State:       stateCompleted,
		RequestHash: resp.RequestHash,
		Response:    &resp,
	})
	if err != nil {
		return err
	}
	return r.client.Set(ctx, key, payload, ttl).Err()
}

func (r *RedisStore) Release(ctx context.Context, key string) error {
	if r.client == nil {
		return nil
	}
	return r.client.Del(ctx, key).Err()
}
