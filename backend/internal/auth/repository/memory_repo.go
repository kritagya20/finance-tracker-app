package repository

import (
	"context"
	"strings"
	"sync"
	"time"

	"github.com/google/uuid"
	"github.com/kritagyasingh/finance-tracker-backend/internal/auth/domain"
)

// MemoryStore provides a thread-safe in-memory implementation of auth repositories for development and testing.
type MemoryStore struct {
	mu              sync.RWMutex
	usersByID       map[uuid.UUID]*domain.User
	usersByEmail    map[string]*domain.User
	usersByMobile   map[string]*domain.User
	tokensByHash    map[string]*domain.RefreshToken
	revokedFamilies map[uuid.UUID]bool
	revokedUsers    map[uuid.UUID]bool
	otps            map[string]*domain.OTPVerification
	blacklistedJTIs map[string]time.Time
	stringsKV       map[string]string
}

func NewMemoryStore() *MemoryStore {
	return &MemoryStore{
		usersByID:       make(map[uuid.UUID]*domain.User),
		usersByEmail:    make(map[string]*domain.User),
		usersByMobile:   make(map[string]*domain.User),
		tokensByHash:    make(map[string]*domain.RefreshToken),
		revokedFamilies: make(map[uuid.UUID]bool),
		revokedUsers:    make(map[uuid.UUID]bool),
		otps:            make(map[string]*domain.OTPVerification),
		blacklistedJTIs: make(map[string]time.Time),
		stringsKV:       make(map[string]string),
	}
}

// ---------------------------------------------------------------------
// UserRepository Implementation
// ---------------------------------------------------------------------

func (m *MemoryStore) Create(ctx context.Context, u *domain.User) error {
	m.mu.Lock()
	defer m.mu.Unlock()

	cleanEmail := strings.ToLower(strings.TrimSpace(u.Email))
	cleanMobile := strings.TrimSpace(u.Mobile)

	if _, exists := m.usersByEmail[cleanEmail]; exists {
		return domain.ErrDuplicateEmail
	}
	if _, exists := m.usersByMobile[cleanMobile]; exists {
		return domain.ErrDuplicateMobile
	}

	u.Email = cleanEmail
	u.Mobile = cleanMobile
	m.usersByID[u.ID] = u
	m.usersByEmail[cleanEmail] = u
	m.usersByMobile[cleanMobile] = u
	return nil
}

func (m *MemoryStore) FindByID(ctx context.Context, id uuid.UUID) (*domain.User, error) {
	m.mu.RLock()
	defer m.mu.RUnlock()
	u, ok := m.usersByID[id]
	if !ok {
		return nil, domain.ErrUserNotFound
	}
	return u, nil
}

func (m *MemoryStore) FindByEmail(ctx context.Context, email string) (*domain.User, error) {
	m.mu.RLock()
	defer m.mu.RUnlock()
	clean := strings.ToLower(strings.TrimSpace(email))
	u, ok := m.usersByEmail[clean]
	if !ok {
		return nil, domain.ErrUserNotFound
	}
	return u, nil
}

func (m *MemoryStore) FindByMobile(ctx context.Context, mobile string) (*domain.User, error) {
	m.mu.RLock()
	defer m.mu.RUnlock()
	clean := strings.TrimSpace(mobile)
	u, ok := m.usersByMobile[clean]
	if !ok {
		return nil, domain.ErrUserNotFound
	}
	return u, nil
}

func (m *MemoryStore) FindByEmailAndMobile(ctx context.Context, email, mobile string) (*domain.User, error) {
	m.mu.RLock()
	defer m.mu.RUnlock()
	cleanEmail := strings.ToLower(strings.TrimSpace(email))
	cleanMobile := strings.TrimSpace(mobile)

	u, ok := m.usersByEmail[cleanEmail]
	if !ok || u.Mobile != cleanMobile {
		return nil, domain.ErrUserNotFound
	}
	return u, nil
}

func (m *MemoryStore) UpdateMpin(ctx context.Context, id uuid.UUID, mpinHash string, mpinSalt []byte) error {
	m.mu.Lock()
	defer m.mu.Unlock()
	u, ok := m.usersByID[id]
	if !ok {
		return domain.ErrUserNotFound
	}
	u.MpinHash = mpinHash
	u.MpinSalt = mpinSalt
	u.FailedLoginAttempts = 0
	u.LockedUntil = nil
	u.UpdatedAt = time.Now().UTC()
	return nil
}

func (m *MemoryStore) IncrementFailedAttempts(ctx context.Context, id uuid.UUID) (int, error) {
	m.mu.Lock()
	defer m.mu.Unlock()
	u, ok := m.usersByID[id]
	if !ok {
		return 0, domain.ErrUserNotFound
	}
	u.FailedLoginAttempts++
	u.UpdatedAt = time.Now().UTC()
	return u.FailedLoginAttempts, nil
}

func (m *MemoryStore) ResetFailedAttempts(ctx context.Context, id uuid.UUID) error {
	m.mu.Lock()
	defer m.mu.Unlock()
	u, ok := m.usersByID[id]
	if !ok {
		return domain.ErrUserNotFound
	}
	u.FailedLoginAttempts = 0
	u.LockedUntil = nil
	u.UpdatedAt = time.Now().UTC()
	return nil
}

func (m *MemoryStore) LockAccount(ctx context.Context, id uuid.UUID, lockedUntil time.Time) error {
	m.mu.Lock()
	defer m.mu.Unlock()
	u, ok := m.usersByID[id]
	if !ok {
		return domain.ErrUserNotFound
	}
	u.LockedUntil = &lockedUntil
	u.UpdatedAt = time.Now().UTC()
	return nil
}

func (m *MemoryStore) SetVerified(ctx context.Context, id uuid.UUID, isVerified bool) error {
	m.mu.Lock()
	defer m.mu.Unlock()
	u, ok := m.usersByID[id]
	if !ok {
		return domain.ErrUserNotFound
	}
	u.IsVerified = isVerified
	u.UpdatedAt = time.Now().UTC()
	return nil
}

func (m *MemoryStore) Delete(ctx context.Context, id uuid.UUID) error {
	m.mu.Lock()
	defer m.mu.Unlock()
	u, ok := m.usersByID[id]
	if !ok {
		return domain.ErrUserNotFound
	}
	delete(m.usersByID, id)
	delete(m.usersByEmail, strings.ToLower(strings.TrimSpace(u.Email)))
	delete(m.usersByMobile, strings.TrimSpace(u.Mobile))
	return nil
}

// ---------------------------------------------------------------------
// TokenRepository Implementation
// ---------------------------------------------------------------------

func (m *MemoryStore) SaveToken(ctx context.Context, t *domain.RefreshToken) error {
	m.mu.Lock()
	defer m.mu.Unlock()
	m.tokensByHash[t.TokenHash] = t
	return nil
}

func (m *MemoryStore) FindByTokenHash(ctx context.Context, tokenHash string) (*domain.RefreshToken, error) {
	m.mu.RLock()
	defer m.mu.RUnlock()
	t, ok := m.tokensByHash[tokenHash]
	if !ok {
		return nil, domain.ErrInvalidToken
	}
	if m.revokedFamilies[t.TokenFamily] || m.revokedUsers[t.UserID] {
		t.IsRevoked = true
	}
	return t, nil
}

func (m *MemoryStore) RevokeToken(ctx context.Context, tokenID uuid.UUID) error {
	m.mu.Lock()
	defer m.mu.Unlock()
	for _, t := range m.tokensByHash {
		if t.ID == tokenID {
			t.IsRevoked = true
			return nil
		}
	}
	return nil
}

func (m *MemoryStore) RevokeTokenFamily(ctx context.Context, tokenFamily uuid.UUID) error {
	m.mu.Lock()
	defer m.mu.Unlock()
	m.revokedFamilies[tokenFamily] = true
	for _, t := range m.tokensByHash {
		if t.TokenFamily == tokenFamily {
			t.IsRevoked = true
		}
	}
	return nil
}

func (m *MemoryStore) RevokeAllUserTokens(ctx context.Context, userID uuid.UUID) error {
	m.mu.Lock()
	defer m.mu.Unlock()
	m.revokedUsers[userID] = true
	for _, t := range m.tokensByHash {
		if t.UserID == userID {
			t.IsRevoked = true
		}
	}
	return nil
}

// ---------------------------------------------------------------------
// OTPRepository Implementation
// ---------------------------------------------------------------------

func (m *MemoryStore) CreateOTP(ctx context.Context, o *domain.OTPVerification) error {
	m.mu.Lock()
	defer m.mu.Unlock()
	cleanIdentifier := strings.ToLower(strings.TrimSpace(o.Identifier))
	key := cleanIdentifier + ":" + string(o.Purpose)
	m.otps[key] = o
	return nil
}

func (m *MemoryStore) FindActiveOTP(ctx context.Context, identifier string, purpose domain.OTPPurpose) (*domain.OTPVerification, error) {
	m.mu.RLock()
	defer m.mu.RUnlock()
	cleanIdentifier := strings.ToLower(strings.TrimSpace(identifier))
	key := cleanIdentifier + ":" + string(purpose)
	o, ok := m.otps[key]
	if !ok || o.IsConsumed || o.ExpiresAt.Before(time.Now().UTC()) {
		return nil, domain.ErrOTPExpired
	}
	return o, nil
}

func (m *MemoryStore) IncrementAttempts(ctx context.Context, id uuid.UUID) (int, error) {
	m.mu.Lock()
	defer m.mu.Unlock()
	for _, o := range m.otps {
		if o.ID == id {
			o.Attempts++
			return o.Attempts, nil
		}
	}
	return 0, domain.ErrOTPExpired
}

func (m *MemoryStore) MarkConsumed(ctx context.Context, id uuid.UUID) error {
	m.mu.Lock()
	defer m.mu.Unlock()
	for _, o := range m.otps {
		if o.ID == id {
			o.IsConsumed = true
			return nil
		}
	}
	return nil
}

// ---------------------------------------------------------------------
// SessionCache Implementation
// ---------------------------------------------------------------------

func (m *MemoryStore) BlacklistJTI(ctx context.Context, jti string, ttl time.Duration) error {
	m.mu.Lock()
	defer m.mu.Unlock()
	m.blacklistedJTIs[jti] = time.Now().Add(ttl)
	return nil
}

func (m *MemoryStore) IsJTIBlacklisted(ctx context.Context, jti string) (bool, error) {
	m.mu.RLock()
	defer m.mu.RUnlock()
	expiry, exists := m.blacklistedJTIs[jti]
	if !exists {
		return false, nil
	}
	if time.Now().After(expiry) {
		return false, nil
	}
	return true, nil
}

func (m *MemoryStore) SetString(ctx context.Context, key, value string, ttl time.Duration) error {
	m.mu.Lock()
	defer m.mu.Unlock()
	m.stringsKV[key] = value
	return nil
}

func (m *MemoryStore) GetString(ctx context.Context, key string) (string, error) {
	m.mu.RLock()
	defer m.mu.RUnlock()
	val, ok := m.stringsKV[key]
	if !ok {
		return "", nil
	}
	return val, nil
}
