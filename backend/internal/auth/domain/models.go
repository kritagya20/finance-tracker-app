package domain

import (
	"time"

	"github.com/google/uuid"
)

// User represents the core identity entity with dual mandatory credentials (Email + Mobile).
type User struct {
	ID                  uuid.UUID  `json:"id"`
	Name                string     `json:"name"`
	Email               string     `json:"email"`
	Mobile              string     `json:"mobile"` // Canonical E.164: +919876543210
	MpinHash            string     `json:"-"`      // Argon2id hash, never serialized to JSON
	MpinSalt            []byte     `json:"-"`      // 16-byte cryptographically secure salt
	IsActive            bool       `json:"is_active"`
	IsVerified          bool       `json:"is_verified"`
	FailedLoginAttempts int        `json:"failed_login_attempts"`
	LockedUntil         *time.Time `json:"locked_until,omitempty"`
	CreatedAt           time.Time  `json:"created_at"`
	UpdatedAt           time.Time  `json:"updated_at"`
}

// RefreshToken represents a revocable refresh token belonging to a Token Family.
type RefreshToken struct {
	ID          uuid.UUID  `json:"id"`
	UserID      uuid.UUID  `json:"user_id"`
	TokenFamily uuid.UUID  `json:"token_family"`
	TokenHash   string     `json:"-"` // SHA-256 hash of the 32-byte secret
	IsRevoked   bool       `json:"is_revoked"`
	ExpiresAt   time.Time  `json:"expires_at"`
	UserAgent   *string    `json:"user_agent,omitempty"`
	IPAddress   *string    `json:"ip_address,omitempty"`
	CreatedAt   time.Time  `json:"created_at"`
}

// OTPPurpose defines the intended workflow for an ephemeral OTP.
type OTPPurpose string

const (
	OTPPurposeSignup       OTPPurpose = "SIGNUP"
	OTPPurposeResetMpin    OTPPurpose = "RESET_MPIN"
	OTPPurposeStepUpVerify OTPPurpose = "STEP_UP_VERIFY"
)

// OTPVerification represents an active 6-digit numeric verification challenge.
type OTPVerification struct {
	ID          uuid.UUID  `json:"id"`
	Identifier  string     `json:"identifier"` // Email or normalized phone
	OtpHash     string     `json:"-"`          // SHA-256 hash of the OTP
	Purpose     OTPPurpose `json:"purpose"`
	Attempts    int        `json:"attempts"`
	MaxAttempts int        `json:"max_attempts"`
	IsConsumed  bool       `json:"is_consumed"`
	ExpiresAt   time.Time  `json:"expires_at"`
	CreatedAt   time.Time  `json:"created_at"`
}

// BiometricCredential represents a registered WebAuthn / Passkey public key.
type BiometricCredential struct {
	ID              uuid.UUID  `json:"id"`
	UserID          uuid.UUID  `json:"user_id"`
	CredentialID    []byte     `json:"credential_id"`
	PublicKey       []byte     `json:"-"`
	AttestationType string     `json:"attestation_type"`
	AAGUID          *uuid.UUID `json:"aaguid,omitempty"`
	SignCount       int        `json:"sign_count"`
	Transports      []string   `json:"transports,omitempty"`
	DeviceLabel     string     `json:"device_label"`
	CreatedAt       time.Time  `json:"created_at"`
	LastUsedAt      *time.Time `json:"last_used_at,omitempty"`
}

// TokenPair represents the output of a successful authentication or rotation event.
type TokenPair struct {
	AccessToken  string    `json:"access_token"`
	RefreshToken string    `json:"refresh_token"` // Raw random secret emitted only once
	ExpiresAt    time.Time `json:"expires_at"`
	TokenType    string    `json:"token_type"`
}

// Claims represents the decoded JWT payload.
type Claims struct {
	UserID uuid.UUID `json:"user_id"`
	Email  string    `json:"email"`
	Mobile string    `json:"mobile"`
	Role   string    `json:"role"`
	JTI    string    `json:"jti"`
}

// IngestKey represents a revocable, least-privilege token scoped exclusively to POST /api/v1/sms/ingest.
type IngestKey struct {
	ID         uuid.UUID  `json:"id"`
	UserID     uuid.UUID  `json:"user_id"`
	KeyHash    string     `json:"-"`
	KeyPrefix  string     `json:"key_prefix"`
	Platform   string     `json:"platform"` // ANDROID_BG | IOS_SHORTCUT
	LastUsedAt *time.Time `json:"last_used_at,omitempty"`
	RevokedAt  *time.Time `json:"revoked_at,omitempty"`
	CreatedAt  time.Time  `json:"created_at"`
}

// IngestKeyStatus summarizes whether the user currently has an active scoped ingest key.
type IngestKeyStatus struct {
	Active     bool       `json:"active"`
	KeyPrefix  string     `json:"key_prefix,omitempty"`
	Platform   string     `json:"platform,omitempty"`
	LastUsedAt *time.Time `json:"last_used_at,omitempty"`
	CreatedAt  *time.Time `json:"created_at,omitempty"`
}
