-- Enable cryptographic and UUID extensions
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";
CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- ---------------------------------------------------------------------
-- 1. USERS TABLE
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS users (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name VARCHAR(100) NOT NULL CHECK (char_length(trim(name)) >= 2),
    email VARCHAR(255) NOT NULL UNIQUE CHECK (email ~* '^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$'),
    mobile VARCHAR(15) NOT NULL UNIQUE CHECK (mobile ~ '^\+[1-9]\d{1,14}$'), -- E.164 format (+919876543210)
    mpin_hash VARCHAR(255) NOT NULL, -- Argon2id encoded string: $argon2id$v=19$m=65536,t=3,p=4$...
    mpin_salt BYTEA NOT NULL,        -- 16 bytes random cryptographically secure salt for client KDF
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    is_verified BOOLEAN NOT NULL DEFAULT FALSE,
    failed_login_attempts INT NOT NULL DEFAULT 0,
    locked_until TIMESTAMPTZ NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_users_email ON users(lower(email));
CREATE INDEX IF NOT EXISTS idx_users_mobile ON users(mobile);
CREATE INDEX IF NOT EXISTS idx_users_locked_until ON users(locked_until) WHERE locked_until IS NOT NULL;

-- ---------------------------------------------------------------------
-- 2. REFRESH TOKENS TABLE (Token Family Pattern for Rotation)
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS refresh_tokens (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    token_family UUID NOT NULL,             -- Group ID for detection of compromised/reused tokens
    token_hash VARCHAR(64) NOT NULL UNIQUE, -- SHA-256 hash of random 32-byte secret (never store cleartext)
    is_revoked BOOLEAN NOT NULL DEFAULT FALSE,
    expires_at TIMESTAMPTZ NOT NULL,
    user_agent TEXT NULL,
    ip_address INET NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_refresh_tokens_family ON refresh_tokens(token_family);
CREATE INDEX IF NOT EXISTS idx_refresh_tokens_user ON refresh_tokens(user_id);
CREATE INDEX IF NOT EXISTS idx_refresh_tokens_hash ON refresh_tokens(token_hash);

-- ---------------------------------------------------------------------
-- 3. OTP VERIFICATIONS TABLE
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS otp_verifications (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    identifier VARCHAR(255) NOT NULL, -- Email address or E.164 phone
    otp_hash VARCHAR(64) NOT NULL,    -- SHA-256 hash of the 6-digit numeric OTP
    purpose VARCHAR(30) NOT NULL CHECK (purpose IN ('SIGNUP', 'RESET_MPIN', 'STEP_UP_VERIFY')),
    attempts INT NOT NULL DEFAULT 0,
    max_attempts INT NOT NULL DEFAULT 3,
    is_consumed BOOLEAN NOT NULL DEFAULT FALSE,
    expires_at TIMESTAMPTZ NOT NULL,  -- Standard: created_at + 300 seconds (5 minutes)
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_otp_identifier_purpose ON otp_verifications(identifier, purpose) WHERE is_consumed = FALSE;

-- ---------------------------------------------------------------------
-- 4. WEBAUTHN / BIOMETRIC CREDENTIALS TABLE
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS user_biometrics (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    credential_id BYTEA NOT NULL UNIQUE, -- Raw WebAuthn Credential ID
    public_key BYTEA NOT NULL,           -- COSE formatted public key
    attestation_type VARCHAR(50) NOT NULL DEFAULT 'none',
    aaguid UUID NULL,
    sign_count INT NOT NULL DEFAULT 0,
    transports TEXT[] NULL,              -- e.g. ARRAY['internal', 'hybrid']
    device_label VARCHAR(100) NOT NULL,  -- e.g. "MacBook TouchID", "Pixel 9 Fingerprint"
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    last_used_at TIMESTAMPTZ NULL
);

CREATE INDEX IF NOT EXISTS idx_biometrics_user_id ON user_biometrics(user_id);

-- ---------------------------------------------------------------------
-- 5. SECURITY AUDIT LOGS TABLE
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS audit_auth_logs (
    id BIGSERIAL PRIMARY KEY,
    user_id UUID NULL REFERENCES users(id) ON DELETE SET NULL,
    event_type VARCHAR(50) NOT NULL, -- LOGIN_SUCCESS, LOGIN_FAIL, SIGNUP, MPIN_CHANGED, ACCOUNT_LOCKED
    ip_address INET NOT NULL,
    user_agent TEXT NOT NULL,
    metadata JSONB NULL,             -- Non-PII telemetry: failed_attempts, auth_factor
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_audit_user_event ON audit_auth_logs(user_id, event_type);
CREATE INDEX IF NOT EXISTS idx_audit_created_at ON audit_auth_logs(created_at);
