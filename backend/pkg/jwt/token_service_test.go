package jwt

import (
	"testing"
	"time"

	"github.com/google/uuid"
	"github.com/kritagyasingh/finance-tracker-backend/internal/auth/domain"
	"github.com/stretchr/testify/assert"
)

func TestTokenService_GenerateAndValidate(t *testing.T) {
	secret := "test-secret-key-at-least-32-characters-long!"
	svc := NewTokenService(secret, 15*time.Minute)

	user := &domain.User{
		ID:     uuid.New(),
		Email:  "test@example.com",
		Mobile: "+919876543210",
	}

	tokenStr, expiresAt, err := svc.GenerateAccessToken(user)
	assert.NoError(t, err)
	assert.NotEmpty(t, tokenStr)
	assert.True(t, expiresAt.After(time.Now()))

	claims, err := svc.ValidateAccessToken(tokenStr)
	assert.NoError(t, err)
	assert.NotNil(t, claims)
	assert.Equal(t, user.ID, claims.UserID)
	assert.Equal(t, user.Email, claims.Email)
	assert.Equal(t, user.Mobile, claims.Mobile)
	assert.NotEmpty(t, claims.JTI)
}

func TestTokenService_Validate_Expired(t *testing.T) {
	secret := "test-secret-key-at-least-32-characters-long!"
	// Negative duration to create already expired token
	svc := NewTokenService(secret, -1*time.Minute)

	user := &domain.User{
		ID:     uuid.New(),
		Email:  "expired@example.com",
		Mobile: "+919876543210",
	}

	tokenStr, _, err := svc.GenerateAccessToken(user)
	assert.NoError(t, err)

	claims, err := svc.ValidateAccessToken(tokenStr)
	assert.Nil(t, claims)
	assert.Equal(t, domain.ErrTokenExpired, err)
}

func TestTokenService_Validate_Tampered(t *testing.T) {
	svc1 := NewTokenService("test-secret-key-at-least-32-characters-long!", 15*time.Minute)
	svc2 := NewTokenService("different-secret-key-at-least-32-characters-long!", 15*time.Minute)

	user := &domain.User{
		ID:     uuid.New(),
		Email:  "tamper@example.com",
		Mobile: "+919876543210",
	}

	tokenStr, _, err := svc1.GenerateAccessToken(user)
	assert.NoError(t, err)

	claims, err := svc2.ValidateAccessToken(tokenStr)
	assert.Nil(t, claims)
	assert.Equal(t, domain.ErrInvalidToken, err)
}

func TestTokenService_RefreshTokenSecret(t *testing.T) {
	svc := NewTokenService("key", 15*time.Minute)

	rawSecret1, hash1, err1 := svc.GenerateRefreshTokenSecret()
	assert.NoError(t, err1)
	assert.Len(t, rawSecret1, 64) // 32 bytes in hex = 64 chars
	assert.Len(t, hash1, 64)      // SHA-256 in hex = 64 chars

	// Verify hashing is deterministic
	recomputedHash := HashRefreshTokenSecret(rawSecret1)
	assert.Equal(t, hash1, recomputedHash)

	// Distinct calls should produce distinct secrets
	rawSecret2, hash2, _ := svc.GenerateRefreshTokenSecret()
	assert.NotEqual(t, rawSecret1, rawSecret2)
	assert.NotEqual(t, hash1, hash2)
}
