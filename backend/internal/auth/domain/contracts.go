package domain

import (
	"context"
	"time"

	"github.com/google/uuid"
)

// UserRepository defines persistence operations for User identities.
type UserRepository interface {
	Create(ctx context.Context, user *User) error
	FindByID(ctx context.Context, id uuid.UUID) (*User, error)
	FindByEmail(ctx context.Context, email string) (*User, error)
	FindByMobile(ctx context.Context, mobile string) (*User, error)
	FindByEmailAndMobile(ctx context.Context, email, mobile string) (*User, error)
	UpdateMpin(ctx context.Context, id uuid.UUID, mpinHash string, mpinSalt []byte) error
	IncrementFailedAttempts(ctx context.Context, id uuid.UUID) (int, error)
	ResetFailedAttempts(ctx context.Context, id uuid.UUID) error
	LockAccount(ctx context.Context, id uuid.UUID, lockedUntil time.Time) error
	SetVerified(ctx context.Context, id uuid.UUID, isVerified bool) error
	Delete(ctx context.Context, id uuid.UUID) error
}

// TokenRepository defines persistence operations for Refresh Tokens.
type TokenRepository interface {
	SaveToken(ctx context.Context, token *RefreshToken) error
	FindByTokenHash(ctx context.Context, tokenHash string) (*RefreshToken, error)
	RevokeToken(ctx context.Context, tokenID uuid.UUID) error
	RevokeTokenFamily(ctx context.Context, tokenFamily uuid.UUID) error
	RevokeAllUserTokens(ctx context.Context, userID uuid.UUID) error
}

// OTPRepository defines persistence operations for OTP challenges.
type OTPRepository interface {
	CreateOTP(ctx context.Context, otp *OTPVerification) error
	FindActiveOTP(ctx context.Context, identifier string, purpose OTPPurpose) (*OTPVerification, error)
	IncrementAttempts(ctx context.Context, id uuid.UUID) (int, error)
	MarkConsumed(ctx context.Context, id uuid.UUID) error
}

// BiometricRepository defines persistence operations for WebAuthn credentials.
type BiometricRepository interface {
	SaveCredential(ctx context.Context, cred *BiometricCredential) error
	FindByCredentialID(ctx context.Context, credentialID []byte) (*BiometricCredential, error)
	ListByUser(ctx context.Context, userID uuid.UUID) ([]*BiometricCredential, error)
	UpdateSignCount(ctx context.Context, credentialID []byte, newCount int) error
}

// HasherService defines password/MPIN hashing and constant-time verification.
type HasherService interface {
	GenerateSalt(length int) ([]byte, error)
	Hash(mpin string, salt []byte) (string, error)
	Verify(mpin, encodedHash string) (bool, error)
}

// TokenService defines JWT access token generation and validation.
type TokenService interface {
	GenerateAccessToken(user *User) (string, time.Time, error)
	ValidateAccessToken(tokenStr string) (*Claims, error)
	GenerateRefreshTokenSecret() (rawSecret string, tokenHash string, err error)
}

// RateLimiter defines distributed rate-limiting capability.
type RateLimiter interface {
	Allow(ctx context.Context, key string, limit int, window time.Duration) (bool, error)
}

// SessionCache defines distributed ephemeral session and token blacklist storage.
type SessionCache interface {
	BlacklistJTI(ctx context.Context, jti string, ttl time.Duration) error
	IsJTIBlacklisted(ctx context.Context, jti string) (bool, error)
	SetString(ctx context.Context, key, value string, ttl time.Duration) error
	GetString(ctx context.Context, key string) (string, error)
}

// NotificationService defines dispatching OTP SMS or email challenges.
type NotificationService interface {
	SendOTP(ctx context.Context, recipient, otp string, purpose OTPPurpose) error
}

// IngestKeyRepository defines persistence operations for scoped background/shortcut SMS ingest keys.
type IngestKeyRepository interface {
	CreateOrRotate(ctx context.Context, userID uuid.UUID, platform string) (*IngestKey, string, error)
	FindActiveByHash(ctx context.Context, keyHash string) (*IngestKey, error)
	GetStatusByUser(ctx context.Context, userID uuid.UUID) (*IngestKeyStatus, error)
	RevokeByUser(ctx context.Context, userID uuid.UUID) error
	TouchLastUsed(ctx context.Context, id uuid.UUID) error
}
