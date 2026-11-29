# Authentication & Identity Master Architecture Specification (`auth.md`)

> **Module**: Core Authentication, Identity Engine & Cloud Vault  
> **Status**: Approved Production Specification (Frontend & Backend)  
> **Target Platforms**: Web (`src/screens/auth/`), Mobile (`apps/mobile/`), Backend REST API (Golang Clean Architecture), Cloud Vault (`Google Drive appDataFolder`)  
> **Authoritative Sources**: `src/lib/authValidation.ts`, `src/screens/auth/`, `src/screens/profile/ChangeMpinDrawer.tsx`, `agent/backend.md`, `agent/DESIGN_SYSTEM.md`, `agent/PRD.md`

---

# PART A: BACKEND ARCHITECTURE & SPECIFICATION

---

## 1. Database Table Schemas for Auth (PostgreSQL 16)

The authentication system employs a hardened relational schema adhering to third normal form (3NF), foreign key referential integrity, check constraints, and strict cryptographic column lengths.

```sql
-- Enable cryptographic and UUID extensions
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";
CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- ---------------------------------------------------------------------
-- 1.1 USERS TABLE
-- Stores core identity, dual mandatory credentials, and MPIN hash.
-- ---------------------------------------------------------------------
CREATE TABLE users (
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

CREATE INDEX idx_users_email ON users(lower(email));
CREATE INDEX idx_users_mobile ON users(mobile);
CREATE INDEX idx_users_locked_until ON users(locked_until) WHERE locked_until IS NOT NULL;

-- ---------------------------------------------------------------------
-- 1.2 REFRESH TOKENS TABLE (Token Family Pattern for Rotation)
-- ---------------------------------------------------------------------
CREATE TABLE refresh_tokens (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    token_family UUID NOT NULL,       -- Group ID for detection of compromised/reused tokens
    token_hash VARCHAR(64) NOT NULL UNIQUE, -- SHA-256 hash of random 32-byte secret (never store cleartext)
    is_revoked BOOLEAN NOT NULL DEFAULT FALSE,
    expires_at TIMESTAMPTZ NOT NULL,
    user_agent TEXT NULL,
    ip_address INET NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX idx_refresh_tokens_family ON refresh_tokens(token_family);
CREATE INDEX idx_refresh_tokens_user ON refresh_tokens(user_id);
CREATE INDEX idx_refresh_tokens_hash ON refresh_tokens(token_hash);

-- ---------------------------------------------------------------------
-- 1.3 OTP VERIFICATIONS TABLE
-- Ephemeral storage for Mobile/Email OTP verification with attempt counters.
-- ---------------------------------------------------------------------
CREATE TABLE otp_verifications (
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

CREATE INDEX idx_otp_identifier_purpose ON otp_verifications(identifier, purpose) WHERE is_consumed = FALSE;

-- ---------------------------------------------------------------------
-- 1.4 WEBAUTHN / BIOMETRIC CREDENTIALS TABLE
-- FIDO2 / WebAuthn public keys bound to local hardware secure enclaves.
-- ---------------------------------------------------------------------
CREATE TABLE user_biometrics (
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

CREATE INDEX idx_biometrics_user_id ON user_biometrics(user_id);

-- ---------------------------------------------------------------------
-- 1.5 SECURITY AUDIT LOGS TABLE
-- Append-only audit trail for compliance, security alerting, and anomaly detection.
-- ---------------------------------------------------------------------
CREATE TABLE audit_auth_logs (
    id BIGSERIAL PRIMARY KEY,
    user_id UUID NULL REFERENCES users(id) ON DELETE SET NULL,
    event_type VARCHAR(50) NOT NULL, -- LOGIN_SUCCESS, LOGIN_FAIL, SIGNUP, MPIN_CHANGED, ACCOUNT_LOCKED
    ip_address INET NOT NULL,
    user_agent TEXT NOT NULL,
    metadata JSONB NULL,             -- Non-PII telemetry: failed_attempts, auth_factor
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX idx_audit_user_event ON audit_auth_logs(user_id, event_type);
CREATE INDEX idx_audit_created_at ON audit_auth_logs(created_at);
```

---

## 2. File and Folder Structure (Golang Clean Architecture)

The backend follows Uncle Bob's Clean Architecture with strict separation between Delivery (HTTP), Use Cases (Business Logic), Domain (Entities & Interfaces), and Infrastructure (Database & Services).

```
backend/
├── cmd/
│   └── api/
│       └── main.go                         # Service entrypoint, dependency injection & wire-up
├── internal/
│   └── auth/
│       ├── delivery/
│       │   └── http/
│       │       ├── handler.go              # HTTP request parsing, JSON marshaling, HTTP status codes
│       │       ├── routes.go               # Gin / Chi routing setup with auth middleware
│       │       └── middleware.go           # JWT Auth, Rate limiting & Request context injection
│       ├── domain/
│       │   ├── models.go                   # User, RefreshToken, OTP, Biometric entities
│       │   ├── contracts.go                # Repository & Service interfaces (DIP)
│       │   └── errors.go                   # Sentinel domain errors (ErrUserNotFound, ErrInvalidMpin)
│       ├── usecase/
│       │   ├── signup_usecase.go           # Multi-step registration, credential checks, salt generation
│       │   ├── login_usecase.go            # Identity verification, Argon2id validation, lockout tracking
│       │   ├── mpin_usecase.go             # Anti-pattern verification, MPIN update & re-hashing
│       │   ├── token_usecase.go            # Access/Refresh issuance, Token Family rotation, revocation
│       │   ├── otp_usecase.go              # Secure 6-digit generation, hashing, rate throttle, verification
│       │   └── biometric_usecase.go        # WebAuthn challenge generation and assertion verification
│       └── repository/
│           ├── postgres_user_repo.go       # SQL queries for users table
│           ├── postgres_token_repo.go      # SQL queries for refresh_tokens with transactional rotation
│           ├── postgres_otp_repo.go        # SQL queries for OTP creation and attempt incrementation
│           ├── postgres_biometric_repo.go  # SQL queries for WebAuthn credentials
│           └── redis_session_repo.go       # Redis distributed cache for rate limiting & blacklisting
├── pkg/
│   ├── crypto/
│   │   ├── argon2id.go                     # Argon2id password hashing & constant-time verify
│   │   └── subtle.go                       # Constant-time comparison wrappers
│   ├── jwt/
│   │   └── token_service.go                # RS256/EdDSA JWT signing, claims validation, expiration
│   ├── webauthn/
│   │   └── relying_party.go                # FIDO2 Relying Party configuration & validation
│   ├── validator/
│   │   ├── credential_validator.go         # RFC 5322 regex, E.164 phone normalizer
│   │   └── mpin_rules.go                   # Pure anti-pattern engine (2 checks: no all-identical, no sequential/reverse)
│   ├── ratelimiter/
│   │   └── redis_limiter.go                # Redis Sliding Window Rate Limiter
│   └── response/
│       └── envelope.go                     # Standard API JSON envelope generator
├── migrations/
│   ├── 000001_create_auth_tables.up.sql    # Schema creation
│   └── 000001_create_auth_tables.down.sql  # Schema rollback
└── config/
    └── config.go                           # Env loader (DB credentials, JWT keys, Argon2id params)
```

---

## 3. List of Files and Their Use Cases

| File Path | Primary Responsibility / Use Case | Key Functions / Structs |
| :--- | :--- | :--- |
| `cmd/api/main.go` | App initialization. Loads env config, connects to PG & Redis, instantiates repos, usecases, and handlers, starts HTTP server. | `main()`, `runServer()` |
| `internal/auth/domain/models.go` | Canonical enterprise data models for User, Session, Token, OTP, and Biometrics. Free of external dependencies. | `User`, `RefreshToken`, `OTPVerification`, `BiometricCredential` |
| `internal/auth/domain/contracts.go` | Ports & Interfaces defining persistence and third-party capabilities. Guarantees loose coupling. | `UserRepository`, `TokenRepository`, `OTPRepository`, `HasherService`, `TokenService` |
| `internal/auth/domain/errors.go` | Typed sentinel domain errors for clean error handling across layers without leaking database internals. | `ErrInvalidName`, `ErrInvalidCredentials`, `ErrAccountLocked`, `ErrWeakMpin`, `ErrOTPExpired` |
| `internal/auth/delivery/http/handler.go` | Translates HTTP requests into domain payloads, calls appropriate use case, and formats unified JSON envelope. | `SignupHandler`, `LoginHandler`, `VerifyOtpHandler`, `ChangeMpinHandler` |
| `internal/auth/delivery/http/middleware.go` | Validates JWT `Authorization: Bearer` header, checks revocation in Redis, injects `user_id` into request context. | `AuthMiddleware()`, `RequireVerified()`, `RateLimitMiddleware()` |
| `internal/auth/usecase/signup_usecase.go` | Executes dual-credential checks, validates MPIN bank-grade rules, hashes via Argon2id, creates user transactionally. | `ExecuteSignup(ctx, req)` |
| `internal/auth/usecase/login_usecase.go` | Resolves user by Email or Phone, checks lockouts, performs constant-time Argon2id comparison, resets failure counters. | `ExecuteLogin(ctx, req)` |
| `internal/auth/usecase/token_usecase.go` | Generates 15-min JWT access token + 30-day refresh token. Detects token reuse to invalidate entire token family. | `RotateTokens(ctx, refreshToken)`, `RevokeFamily(ctx, familyID)` |
| `internal/auth/usecase/otp_usecase.go` | Generates cryptographically secure random 6-digit OTP, hashes it, stores in DB, dispatches via SMS/Email provider. | `GenerateAndSendOTP(ctx, id, purpose)`, `VerifyOTP(ctx, id, otp, purpose)` |
| `internal/auth/usecase/biometric_usecase.go` | Orchestrates WebAuthn registration challenges and login assertion verification. | `BeginRegistration()`, `FinishRegistration()`, `BeginLogin()`, `FinishLogin()` |
| `internal/auth/repository/postgres_user_repo.go` | Database adapter executing parameterized SQL queries for user lookup, creation, and lock state updates. | `Create()`, `FindByEmail()`, `FindByMobile()`, `IncrementFailedAttempts()` |
| `internal/auth/repository/postgres_token_repo.go` | Manages refresh token lifecycle, atomic rotation, and family-wide revocation in an ACID transaction. | `SaveToken()`, `FindByHash()`, `RevokeTokenFamily()` |
| `internal/auth/repository/redis_session_repo.go` | High-speed cache for sliding window rate limits, blacklisted JWTs, and temporary registration state. | `SetRevokedToken()`, `IsRevoked()`, `CheckRateLimit()` |
| `pkg/crypto/argon2id.go` | RFC 9106 compliant password hashing. Generates 16-byte random salts and runs Argon2id with memory-hard parameters. | `HashPassword(password, salt)`, `VerifyPassword(password, hash)` |
| `pkg/jwt/token_service.go` | Issues and verifies RS256/EdDSA asymmetric JWT tokens. Validates issuer, audience, and expiration. | `GenerateAccessToken(user)`, `ValidateAccessToken(tokenStr)` |
| `pkg/validator/mpin_rules.go` | Pure mathematical anti-pattern analyzer enforcing 2 essential checks (no all-identical digits, no sequential/reverse sequential patterns; all other patterns like `515151` accepted). | `ValidateMpinStrength(mpin)` |
| `pkg/ratelimiter/redis_limiter.go` | Sliding window rate limiting using Redis Sorted Sets (`ZREMRANGEBYSCORE`, `ZCARD`, `ZADD`). | `Allow(ctx, key, limit, window)` |

---

## 4. LLD and HLD Architecture Diagrams

### 4.1 High-Level Architecture (HLD)

```mermaid
flowchart TD
    Client["Client Devices\n(Web / React 19 • Mobile / Expo)"]
    Gateway["Reverse Proxy & API Gateway\n(TLS Termination • DDoS Mitigation • WAF)"]
    
    subgraph AppCluster ["Go Authentication Service Cluster"]
        Router["HTTP Router & Middleware\n(CORS • Rate Limiter • JWT Verifier)"]
        AuthSvc["Auth Core Controller\n(Signup • Login • MPIN • Biometrics)"]
        KDF["Argon2id Engine\n(m=64MB, t=3, p=4)"]
        TokenEng["JWT Token Engine\n(RS256 Signing)"]
    end

    subgraph DataPersistence ["Persistence & Caching Tier"]
        PG[(PostgreSQL 16 Primary\n• Users Table\n• Refresh Tokens\n• WebAuthn Keys\n• Audit Logs)]
        Redis[(Redis 7 Cluster\n• Sliding Window Rate Limits\n• Active JTI Revocation\n• Ephemeral Challenges)]
    end

    subgraph ExternalProviders ["External Services & BYOC Vault"]
        SMS["Telecom SMS / Email Provider\n(Transactional OTP Dispatch)"]
        GDrive["User's Google Drive\n(appDataFolder • Encrypted Snapshot)"]
    end

    Client -->|HTTPS / TLS 1.3| Gateway
    Gateway --> Router
    Router --> AuthSvc
    AuthSvc --> KDF
    AuthSvc --> TokenEng
    AuthSvc -->|ACID Transactions| PG
    AuthSvc -->|Sub-millisecond Ops| Redis
    AuthSvc -->|Dispatch OTP| SMS
    Client -.->|Direct Zero-Knowledge Backup| GDrive
```

### 4.2 Low-Level Design (LLD) Clean Architecture Class Diagram

```mermaid
classDiagram
    class AuthHandler {
        -signupUsecase: SignupUsecase
        -loginUsecase: LoginUsecase
        -tokenUsecase: TokenUsecase
        -otpUsecase: OtpUsecase
        +HandleSignup(ctx)
        +HandleLogin(ctx)
        +HandleRefreshToken(ctx)
        +HandleVerifyOTP(ctx)
        +HandleChangeMpin(ctx)
    }

    class SignupUsecase {
        -userRepo: UserRepository
        -hasher: HasherService
        -validator: CredentialValidator
        -otpRepo: OTPRepository
        +ExecuteSignup(req) Result
    }

    class LoginUsecase {
        -userRepo: UserRepository
        -hasher: HasherService
        -tokenSvc: TokenService
        -tokenRepo: TokenRepository
        -limiter: RateLimiter
        +ExecuteLogin(req) AuthResult
    }

    class TokenUsecase {
        -tokenRepo: TokenRepository
        -tokenSvc: TokenService
        +RotateTokens(refreshTokenStr) TokenPair
        +RevokeFamily(familyID) error
    }

    class UserRepository {
        <<interface>>
        +Create(user) error
        +FindByEmail(email) User
        +FindByMobile(mobile) User
        +UpdateMpin(userID, newHash, newSalt) error
        +IncrementFailedAttempts(userID) int
        +ResetFailedAttempts(userID) error
        +LockAccount(userID, until) error
    }

    class PostgresUserRepo {
        -db: *sql.DB
        +Create(user) error
        +FindByEmail(email) User
        +FindByMobile(mobile) User
    }

    class HasherService {
        <<interface>>
        +Hash(plain, salt) string
        +Verify(plain, encodedHash) bool
    }

    class Argon2idHasher {
        -memory: uint32
        -iterations: uint32
        -parallelism: uint8
        +Hash(plain, salt) string
        +Verify(plain, encodedHash) bool
    }

    AuthHandler --> SignupUsecase
    AuthHandler --> LoginUsecase
    AuthHandler --> TokenUsecase
    SignupUsecase --> UserRepository
    SignupUsecase --> HasherService
    LoginUsecase --> UserRepository
    LoginUsecase --> HasherService
    PostgresUserRepo ..|> UserRepository
    Argon2idHasher ..|> HasherService
```

---

## 5. End-to-End Code Flow Diagrams (All Auth Cases)

### Case A: Signup with Dual Mandatory Identity (Email + Mobile) & 6-Digit MPIN

```mermaid
sequenceDiagram
    autonumber
    actor User as Client App (Web / Mobile)
    participant API as Auth HTTP Handler
    participant V as Credential Validator
    participant UC as Signup UseCase
    participant KDF as Argon2id Hasher
    participant DB as PostgreSQL Database
    participant SMS as SMS / Email Gateway

    User->>API: POST /api/v1/auth/signup { name, email, mobile, mpin }
    API->>V: Validate RFC 5322 Email & E.164 Phone
    alt Validation Failure
        V-->>API: Field format error
        API-->>User: 422 Unprocessable Entity { field, message }
    end
    API->>V: Validate MPIN Strength (2 checks: No all-same digits, no sequential/reverse sequential)
    alt Weak MPIN
        V-->>API: Weak MPIN error
        API-->>User: 422 Unprocessable Entity { code: "WEAK_MPIN" }
    end
    API->>UC: ExecuteSignup(name, email, mobile, mpin)
    UC->>DB: Check Unique Constraints (Email & Mobile)
    alt Conflict Found
        DB-->>UC: Duplicate key violation
        UC-->>API: ErrUserAlreadyExists
        API-->>User: 409 Conflict { message: "Account already exists" }
    end
    UC->>KDF: Generate 16B Salt + Compute Argon2id(mpin, salt)
    KDF-->>UC: Return encoded mpin_hash and raw salt
    UC->>DB: INSERT INTO users (...) & INSERT INTO otp_verifications (...)
    UC->>SMS: Dispatch 6-Digit OTP to Mobile Number
    UC-->>API: Success (User created in unverified state)
    API-->>User: 201 Created { user_id, mobile_masked, otp_sent: true }
```

### Case B: Login via Dual Credentials + MPIN (with Lockout Defense)

```mermaid
sequenceDiagram
    autonumber
    actor User as Client App
    participant API as Auth HTTP Handler
    participant RL as Redis Rate Limiter
    participant UC as Login UseCase
    participant DB as PostgreSQL Database
    participant KDF as Argon2id Hasher
    participant T as Token Service

    User->>API: POST /api/v1/auth/login { email, mobile, mpin }
    API->>RL: Check IP/Identifier Sliding Window (Max 5 req/min)
    alt Rate Limit Exceeded
        RL-->>API: Blocked
        API-->>User: 429 Too Many Requests { retry_after: 60 }
    end
    API->>UC: ExecuteLogin(email, mobile, mpin)
    UC->>DB: SELECT * FROM users WHERE email = ? AND mobile = ?
    alt User Not Found
        DB-->>UC: nil
        UC-->>API: ErrInvalidCredentials (Generic to avoid enumeration)
        API-->>User: 401 Unauthorized { message: "Invalid credentials" }
    end
    UC->>UC: Check locked_until > NOW()
    alt Account Locked
        UC-->>API: ErrAccountLocked
        API-->>User: 423 Locked { locked_until, message: "Account temporarily locked" }
    end
    UC->>KDF: Verify(mpin, user.mpin_hash)
    alt MPIN Mismatch
        KDF-->>UC: false
        UC->>DB: Increment failed_login_attempts
        alt Failed Attempts >= 5
            UC->>DB: SET locked_until = NOW() + INTERVAL '15 minutes'
            UC-->>API: ErrAccountLocked
            API-->>User: 423 Locked { message: "Too many failed attempts. Locked for 15m." }
        else
            UC-->>API: ErrInvalidCredentials
            API-->>User: 401 Unauthorized { message: "Invalid credentials", remaining_attempts }
        end
    end
    UC->>DB: Reset failed_login_attempts = 0, locked_until = NULL
    UC->>T: Generate AccessToken (15m) + RefreshToken (30d, new family)
    UC->>DB: INSERT INTO refresh_tokens (token_family, token_hash, expires_at)
    UC-->>API: AuthSession { accessToken, refreshToken, user }
    API-->>User: 200 OK + Set-Cookie: refresh_token (HttpOnly, Secure)
```

### Case C: Returning User Biometric Unlock (WebAuthn / Passkey)

```mermaid
sequenceDiagram
    autonumber
    actor User as Client App (FaceID / Fingerprint)
    participant API as Auth HTTP Handler
    participant Redis as Redis Cache
    participant UC as Biometric UseCase
    participant DB as PostgreSQL Database
    participant T as Token Service

    User->>API: POST /api/v1/auth/biometric/begin-login { user_id }
    API->>UC: GenerateAssertionChallenge(user_id)
    UC->>Redis: Store 32-byte challenge (TTL = 120s)
    UC->>DB: Get Registered Credential IDs for user
    UC-->>API: WebAuthn PublicKeyCredentialRequestOptions
    API-->>User: 200 OK { challenge, allowCredentials }
    User->>User: Hardware Secure Enclave signs challenge
    User->>API: POST /api/v1/auth/biometric/finish-login { credential_id, authenticatorData, clientDataJSON, signature }
    API->>UC: VerifyAssertion(payload)
    UC->>Redis: Pop Challenge (Single-Use Replay Protection)
    UC->>DB: Fetch public_key & sign_count for credential_id
    UC->>UC: Verify Signature with Public Key & Ensure new sign_count > old sign_count
    alt Cloned Authenticator Detected (sign_count <= stored)
        UC-->>API: ErrAuthenticatorCloned
        API-->>User: 403 Forbidden { code: "SECURITY_BREACH_DETECTED" }
    end
    UC->>DB: UPDATE sign_count, last_used_at = NOW()
    UC->>T: Issue fresh AccessToken + RefreshToken
    UC-->>API: TokenPair
    API-->>User: 200 OK { accessToken, user }
```

### Case D: Forgot MPIN via SMS/Email OTP Challenge & Reset

```mermaid
sequenceDiagram
    autonumber
    actor User as Client App
    participant API as Auth HTTP Handler
    participant UC as OtpUseCase / MpinUseCase
    participant DB as PostgreSQL Database
    participant SMS as SMS Gateway
    participant KDF as Argon2id Hasher

    User->>API: POST /api/v1/auth/forgot-mpin { email }
    API->>UC: RequestMpinReset(email)
    UC->>DB: Verify registered user exists by email/mobile
    alt User Not Registered
        DB-->>UC: null (ErrUserNotFound)
        UC-->>API: ErrUserNotFound
        API-->>User: 404 Not Found { code: "USER_NOT_FOUND", message: "No account registered with this email address" }
    end
    UC->>UC: Generate 6-digit cryptographic OTP + Hash with SHA-256
    UC->>DB: INSERT INTO otp_verifications (identifier, otp_hash, purpose='RESET_MPIN', expires_at=NOW()+300s)
    UC->>SMS: Send SMS / Email ("Your verification code is: 481920. Expires in 5 minutes.")
    UC-->>API: OTP Dispatched
    API-->>User: 200 OK { message: "Verification code sent successfully" }
    
    User->>API: POST /api/v1/auth/verify-otp { mobile, otp, purpose='RESET_MPIN' }
    API->>UC: VerifyOTP(mobile, otp)
    UC->>DB: Lookup active OTP record where is_consumed=FALSE
    alt OTP Mismatch / Max Attempts Exceeded
        UC->>DB: Increment attempts counter
        UC-->>API: ErrInvalidOTP
        API-->>User: 400 Bad Request { message: "Invalid or expired OTP" }
    end
    UC->>DB: UPDATE otp_verifications SET is_consumed = TRUE
    UC->>UC: Issue ephemeral ResetToken (JWT, TTL = 10m, purpose='mpin_reset')
    UC-->>API: ResetToken
    API-->>User: 200 OK { reset_token: "eyJhbGciOi..." }

    User->>API: POST /api/v1/auth/reset-mpin { reset_token, new_mpin }
    API->>UC: ExecuteResetMpin(reset_token, new_mpin)
    UC->>UC: Validate ResetToken signature & expiry
    UC->>UC: Validate new_mpin against bank-grade anti-pattern rules
    UC->>KDF: Generate fresh Salt + Hash new_mpin via Argon2id
    UC->>DB: UPDATE users SET mpin_hash = ?, mpin_salt = ?, updated_at = NOW()
    UC->>DB: Revoke all existing refresh token families (forced logout on all devices)
    UC-->>API: Success
    API-->>User: 200 OK { message: "MPIN updated successfully. Please login." }
```

### Case E: Authenticated Change MPIN Step-Up Drawer Flow

```mermaid
sequenceDiagram
    autonumber
    actor User as Client App (ChangeMpinDrawer)
    participant API as Auth HTTP Handler
    participant MW as Auth Middleware
    participant UC as MpinUseCase
    participant DB as PostgreSQL Database
    participant KDF as Argon2id Hasher

    User->>API: POST /api/v1/auth/change-mpin (Bearer AccessToken) { current_mpin, new_mpin }
    API->>MW: Validate AccessToken
    MW-->>API: Inject authenticated user_id into context
    API->>UC: ChangeMpin(userID, current_mpin, new_mpin)
    UC->>DB: Fetch user by userID
    UC->>KDF: Verify(current_mpin, user.mpin_hash)
    alt Current MPIN Incorrect
        KDF-->>UC: false
        UC-->>API: ErrInvalidCurrentMpin
        API-->>User: 401 Unauthorized { message: "Current MPIN is incorrect" }
    end
    UC->>UC: Validate new_mpin anti-pattern rules (reject if identical to current_mpin)
    UC->>KDF: Hash new_mpin with new salt via Argon2id
    UC->>DB: UPDATE users SET mpin_hash = ?, mpin_salt = ?
    UC->>DB: Revoke all refresh tokens EXCEPT current device session
    UC-->>API: Success
    API-->>User: 200 OK { message: "MPIN successfully changed." }
```

### Case F: Refresh Token Rotation & Compromised Token Family Revocation

```mermaid
sequenceDiagram
    autonumber
    actor Attacker as Malicious Actor (Stolen Token)
    actor Victim as Legitimate Client
    participant API as Auth HTTP Handler
    participant UC as TokenUseCase
    participant DB as PostgreSQL Database
    participant T as Token Service

    Note over Victim, DB: Token Family UUID: 7e2c9a... Active Token: R1
    Victim->>API: POST /api/v1/auth/refresh { refresh_token: R1 }
    API->>UC: RotateTokens(R1)
    UC->>DB: Lookup R1. Find active.
    UC->>DB: Mark R1 as is_revoked = TRUE
    UC->>T: Issue R2 (same token_family)
    UC->>DB: INSERT R2 (active)
    UC-->>API: TokenPair { AccessToken2, R2 }
    API-->>Victim: 200 OK (Victim now holds R2)

    Note over Attacker, DB: Attacker attempts to reuse old stolen token R1!
    Attacker->>API: POST /api/v1/auth/refresh { refresh_token: R1 }
    API->>UC: RotateTokens(R1)
    UC->>DB: Lookup R1 -> Found record with is_revoked = TRUE!
    Note over UC, DB: TOKEN REUSE DETECTED! Family compromised!
    UC->>DB: UPDATE refresh_tokens SET is_revoked = TRUE WHERE token_family = R1.token_family
    UC-->>API: ErrCompromisedTokenFamily
    API-->>Attacker: 401 Unauthorized { code: "SESSION_COMPROMISED", message: "Token reuse detected. All sessions revoked." }
    
    Note over Victim, API: When legitimate client tries to use R2 later:
    Victim->>API: POST /api/v1/auth/refresh { refresh_token: R2 }
    API->>UC: RotateTokens(R2)
    UC->>DB: Lookup R2 -> is_revoked is TRUE (revoked during family purge)
    API-->>Victim: 401 Unauthorized { message: "Session expired. Please log in again." }
```

---

## 6. Important Edge Cases & Threat Mitigation Matrix

| Category | Edge Case / Attack Vector | Real-World Scenario | Mitigation Strategy in Code |
| :--- | :--- | :--- | :--- |
| **Concurrency** | **Race Condition on Registration** | User taps "Submit" rapidly twice, or concurrent requests arrive with the same email/mobile at the exact same millisecond. | Database unique indexes (`UNIQUE(email)`, `UNIQUE(mobile)`) + database-level transaction with `INSERT ... ON CONFLICT DO NOTHING`. Application catches SQL state `23505` and returns clean `409 Conflict`. |
| **Cryptography** | **Side-Channel Timing Attacks** | Attacker measures microseconds taken to compare MPIN or OTP characters to guess digits iteratively. | Strict utilization of constant-time equality checks via `crypto/subtle.ConstantTimeCompare([]byte(a), []byte(b))`. Never use `==` for secrets. |
| **Session** | **Refresh Token Interception & Replay** | Attacker sniffs or extracts a refresh token from storage. | **Token Family Rotation**: Every refresh generates a new single-use token and invalidates the previous one. If a revoked token is ever presented, the backend instantly revokes all tokens sharing that `token_family`. |
| **Brute Force** | **MPIN Guessing / Pinpad Botting** | Automated dictionary attack attempting 1,000,000 combinations on the 6-digit MPIN. | Two-tiered defense: (1) **IP & Identifier Sliding Window** via Redis (5 attempts per minute max), (2) **Progressive Account Lockout** in PostgreSQL: 5 failed attempts locks the account for 15 minutes (`locked_until`). |
| **SMS / Financial** | **OTP SMS Flooding & Cost Exhaustion** | Attacker triggers `/forgot-mpin` 5,000 times in 10 minutes to drain Twilio/SMS credits or spam victims. | Redis Rate Limiter enforces: Max 1 OTP per phone per 60 seconds; Max 5 OTP requests per phone per 24 hours. Attempt counter capped at 3 failed tries before the OTP record is permanently invalidated. |
| **Data Integrity** | **Phone Number Canonicalization Flaws** | User enters `09876543210`, `+91 98765 43210`, or `9876543210`. | Explicit normalization pipeline in `extract10DigitMobile()` and backend `NormalizeE164()`. All formats are stripped of non-digits, trunk zero, and country prefix, then saved strictly as `+91{10_digits}`. |
| **Enumeration** | **Account Probing via Auth Responses** | Attacker queries `/login` with target emails to discover whether a victim has an account based on error messages ("User not found" vs "Wrong password"). | **Non-Enumerable Error Policy**: The API emits identical HTTP `401 Unauthorized` responses with `{ "message": "Invalid email/mobile or MPIN" }` regardless of whether the user exists or the MPIN was wrong. |
| **WebAuthn** | **Replay & Authenticator Cloning** | Attacker intercepts a valid WebAuthn assertion payload and replays it, or clones a software authenticator. | (1) Cryptographic challenge is single-use and stored in Redis with 120s TTL; deleted immediately upon first validation attempt. (2) Strictly enforce monotonic increment check on `sign_count`. |
| **Token Hijacking** | **XSS Token Stealing** | Malicious third-party script injected via XSS attempts to read user auth tokens from `localStorage`. | Refresh tokens are stored strictly in **`HttpOnly; Secure; SameSite=Strict`** cookies, which are completely inaccessible to JavaScript `document.cookie`. Access tokens are held strictly in transient memory. |

---

## 7. Important Concepts to Learn & Study Notes

### 7.1 Argon2id vs. bcrypt, scrypt, and PBKDF2
- **Why Argon2id?**: Winner of the Password Hashing Competition (PHC, RFC 9106).
- **Hybrid Construction**: Combines **Argon2d** (data-dependent memory access, maximizing GPU/ASIC resistance) and **Argon2i** (data-independent memory access, eliminating cache-timing side-channels).
- **Tuning Parameters**:
  - `Memory (m)`: 64 MB (`65536` KiB) forces attackers to allocate massive RAM per guess.
  - `Time (t)`: 3 iterations ensures sufficient CPU work (~100ms on modern servers).
  - `Parallelism (p)`: 4 threads matches typical multi-core server hardware.
- **bcrypt Comparison**: bcrypt has an 8-thread limit, is memory-light (only 4 KB), and truncates input at 72 bytes. Argon2id has no length truncation and is vastly superior at defeating GPU farms.

### 7.2 Token Family Refresh Token Rotation (OAuth 2.0 BCP)
- Traditional refresh tokens are static, creating long exposure windows if compromised.
- **Token Family Mechanics**:
  - Every login assigns a UUID `token_family`.
  - When the client exchanges `RefreshToken_A`, the server marks `A` as revoked, generates `RefreshToken_B`, links it to the same family, and returns `B`.
  - If a bad actor intercepts `A` and later tries to use it, the server sees an already-revoked token being exchanged, flags **token reuse**, and immediately invalidates `A`, `B`, and any other token in that `token_family`, forcing all parties to re-authenticate.

### 7.3 WebAuthn / FIDO2 Relying Party Architecture
- **Asymmetric Keypairs**: The private key never leaves the device's hardware Secure Enclave (Apple Secure Enclave, Android StrongBox).
- **Relying Party (RP)**: The backend server.
  - Generates a cryptographically random challenge.
  - Receives `clientDataJSON` (containing challenge, origin, type) and `authenticatorData` (containing flags, sign counter, and public key).
  - Validates the signature using the stored public key.

### 7.4 Redis Sliding Window Rate Limiting (Sorted Sets)
- Simple counters have "boundary reset" vulnerabilities (e.g. 5 requests at 11:59:59 and 5 requests at 12:00:01).
- **Sliding Window Implementation**:
  1. Key: `ratelimit:{user_or_ip}:{endpoint}`.
  2. Score and Value: Current Unix timestamp in milliseconds.
  3. Step 1: Remove old entries: `ZREMRANGEBYSCORE key 0 (now - windowMs)`.
  4. Step 2: Count remaining events: `ZCARD key`.
  5. Step 3: If count < limit, add event: `ZADD key now now` and set `EXPIRE key windowSeconds`.

### 7.5 Zero-Knowledge Client Key Derivation (SRP-6a vs. Local Vault)
- In a zero-knowledge architecture, the backend never learns the client's decryption key.
- The server stores only an authentication hash (to verify identity), while the client uses a local salt + MPIN through Argon2id on-device to derive the AES-256-GCM symmetric key used to encrypt the local SQLite database.

---

## 8. Top SDE-2 Backend Interview Questions & Answers

### Q1: How do you protect a short, low-entropy credential like a 6-digit MPIN against brute-force attacks on a high-concurrency backend?
> **Answer**:  
> A 6-digit PIN has only $10^6$ combinations. We employ a 4-layer defense:
> 1. **Client-Side Anti-Patterns**: Block trivial MPINs (strictly 2 checks: all digits identical or sequential/reverse sequential numbers; patterns like `515151` are accepted) before submission.
> 2. **Compute-Intensive KDF**: Hash using Argon2id ($m=64\text{MB}, t=3, p=4$), capping offline dictionary cracking to tens of hashes per second per GPU rather than millions.
> 3. **Redis Sliding Window Rate Limiter**: Rate limit by IP and by target account to 5 requests per minute.
> 4. **Progressive Database Lockout**: In PostgreSQL, maintain `failed_login_attempts`. At attempt 5, set `locked_until = NOW() + 15 minutes`. Reset counter to 0 only upon a successful login.

### Q2: Explain Refresh Token Rotation and how it protects users against token theft. What happens when a race condition causes two legitimate requests to refresh simultaneously?
> **Answer**:  
> Every time a refresh token is used, it is revoked and replaced with a new one. All tokens originating from an initial login share a `token_family` UUID. If an attacker steals a token and exchanges it after the user has already refreshed, the server detects that an already-revoked token was presented. The server treats this as token theft and executes a cascade revocation of all tokens in that family.  
> **Handling Race Conditions**: Fast double-clicks or parallel network calls can cause legitimate token reuse. We provide a **15-second grace period**: when a token is rotated, its status is updated to `REVOKED_GRACE`, allowing concurrent in-flight requests to receive the new token instead of immediately locking the user out.

### Q3: Why should refresh tokens be stored as SHA-256 hashes in the database rather than in plaintext?
> **Answer**:  
> If an attacker achieves SQL injection or dumps the database, plaintext refresh tokens allow immediate generation of valid access tokens. By storing `token_hash = SHA256(raw_secret)`, the database holds only non-invertible hashes. The client sends `raw_secret`; the backend hashes it on arrival and compares hashes using `subtle.ConstantTimeCompare()`.

### Q4: How do you prevent account enumeration on public registration and login endpoints?
> **Answer**:  
> 1. **Uniform Responses**: Login always returns `401 Unauthorized` with `"Invalid email/mobile or MPIN"`, whether the user does not exist or the MPIN was wrong.
> 2. **Timing Equalization**: If a user does not exist during login, run a dummy Argon2id hash against a constant salt before returning 401. This prevents attackers from measuring CPU latency differences (user lookup vs. Argon2id computation).
> 3. **Registration Blind Responses**: On forgot password/MPIN endpoints, always return `200 OK` with `"If the account exists, a code was sent"`.

### Q5: What is a constant-time comparison, and why is it critical in authentication systems?
> **Answer**:  
> Standard equality operators (`==`, `strings.Compare`) short-circuit on the first mismatched byte. An attacker can transmit varying payloads and measure nanosecond differences in network response times to determine character-by-character values. `subtle.ConstantTimeCompare([]byte(x), []byte(y))` executes an XOR across all bytes regardless of mismatches, ensuring identical execution duration.

### Q6: How do you handle database failover and distributed session consistency in a microservices deployment?
> **Answer**:  
> 1. Stateless JWT access tokens (15m expiry) signed with asymmetric RS256/EdDSA private keys mean API services verify tokens without querying a central database.
> 2. Instant session revocation uses a Redis Bloom filter or blacklisted JTI set with 15-minute TTL.
> 3. PostgreSQL primary-replica replication handles database high availability; write operations (rotations, lockouts) route to the primary via read-write connection pooling, while reads route to replicas.

### Q7: How does WebAuthn / Passkeys prevent phishing attacks where a user enters credentials on a fake lookalike domain?
> **Answer**:  
> WebAuthn binds the authentication credential directly to the browser's cryptographic Origin (e.g. `https://finance.example.com`). The browser constructs `clientDataJSON` containing the true domain visited. If an attacker lures a user to `https://evil-finance.com`, the browser signs the challenge using the evil domain's origin. When the backend verifies `clientDataJSON.origin`, it detects a mismatch against its configured Relying Party ID and rejects the assertion.

### Q8: How would you design a distributed rate limiter that avoids race conditions across multiple backend nodes?
> **Answer**:  
> Execute the sliding window rate-limiting logic inside a single atomic Redis Lua script. Lua scripts run with atomicity inside Redis's single-threaded event loop, preventing race conditions between the `ZREMRANGEBYSCORE`, `ZCARD`, and `ZADD` commands.

### Q9: What is the difference between OAuth 2.0 PKCE and standard OAuth 2.0 Authorization Code flow? Why is PKCE required for Single Page Apps (SPA) and mobile apps?
> **Answer**:  
> Standard authorization code flows require a `client_secret` to exchange the authorization code for tokens. SPAs and mobile apps are "public clients" that cannot securely store secrets (decompilation reveals embedded secrets). PKCE (Proof Key for Code Exchange) solves this: the client creates a random `code_verifier`, hashes it to create a `code_challenge`, and sends the challenge with the initial auth request. During the token exchange, it transmits the raw `code_verifier`. The server hashes it and verifies it matches the original challenge, ensuring authorization codes cannot be intercepted and exchanged by third-party apps.

### Q10: How do you safely migrate millions of user password hashes if you decide to upgrade your KDF parameters (e.g. increasing Argon2id memory from 32MB to 64MB)?
> **Answer**:  
> Employ **Just-In-Time (JIT) Hash Re-encryption**:
> 1. Store algorithm metadata in the hash string (e.g., `$argon2id$v=19$m=65536,t=3,p=4$...`).
> 2. When a user logs in, verify their password against the stored hash.
> 3. Once verified, inspect the hash parameters. If the parameters are below target specs, re-hash the plaintext password using the updated parameters and update the database row within the same login transaction.
> 4. For inactive users, run a background worker to upgrade hashes whenever older password format layers allow transparent re-wrapping.

---

## 9. Important Conventions Followed with Reasons

| Convention | Implementation Rule | Engineering Rationale |
| :--- | :--- | :--- |
| **Strict Unified JSON Envelope** | All endpoints return `{ "success": bool, "statusCode": int, "data": ..., "error": ..., "meta": ... }` | Guarantees predictable client parsing, clean type generation in TypeScript, and prevents unhandled JSON formatting breaks. |
| **Dual Mandatory Identity** | Both Email AND Mobile Number are mandatory with `<span className="text-rose-500 ml-0.5">*</span>`. | Binds the user's Google Drive backup vault (via Email) with Indian SMS banking ingestion and account mask matching (via Mobile). |
| **No "Optional" Labels** | The word `(optional)` is strictly prohibited across all screens and forms. | Keeps UI clean and professional; non-mandatory fields are simply unadorned. |
| **E.164 Canonical Phone Format** | All phone numbers are stored as `+919876543210`. | Eliminates duplicate accounts created via formatting variations (`09876543210` vs `+91 9876543210`) and ensures global telecom interoperability. |
| **UTC-Only Database Timestamps** | All database timestamps use `TIMESTAMPTZ` and ISO-8601 UTC. | Prevents daylight saving time ambiguities and cross-timezone sync calculation errors. Frontend formats to `DD-MM-YYYY, hh:mm A` via `dateUtils.ts`. |
| **Monetary Minor Units (`IntegerMoney`)** | Stored and transmitted strictly as 64-bit integers in minor units (paise/cents). | Prevents catastrophic IEEE-754 floating-point drift and rounding errors across database engines and JavaScript runtimes. |
| **HttpOnly Secure SameSite=Strict Cookies** | Refresh tokens are transmitted only via HTTP cookies with `SameSite=Strict`. | Neutralizes Cross-Site Scripting (XSS) token theft and Cross-Site Request Forgery (CSRF). |
| **Constant-Time Verification** | All cryptographic comparisons use `subtle.ConstantTimeCompare`. | Eliminates microsecond timing side-channel attacks during authentication. |
| **Zero Plaintext Credentials in Logs** | MPINs, tokens, and raw OTPs are masked or stripped from structured logger outputs. | Prevents credential leaks to centralized logging platforms (Datadog, Loki, CloudWatch). |

---

# PART B: FRONTEND AUTHENTICATION SPECIFICATION

*(Maintained in lock-step with Part A)*

- **Screen Implementations**: [`LoginScreen.tsx`](file:///Users/kritagyasinghchouhan/Desktop/projects/finance-tracker-app/src/screens/auth/LoginScreen.tsx), [`SignupScreen.tsx`](file:///Users/kritagyasinghchouhan/Desktop/projects/finance-tracker-app/src/screens/auth/SignupScreen.tsx), [`ForgotPasswordScreen.tsx`](file:///Users/kritagyasinghchouhan/Desktop/projects/finance-tracker-app/src/screens/auth/ForgotPasswordScreen.tsx), [`ChangeMpinDrawer.tsx`](file:///Users/kritagyasinghchouhan/Desktop/projects/finance-tracker-app/src/screens/profile/ChangeMpinDrawer.tsx).
- **Validation Engine**: [`authValidation.ts`](file:///Users/kritagyasinghchouhan/Desktop/projects/finance-tracker-app/src/lib/authValidation.ts) enforcing RFC 5322 Email regex, 10-digit Indian Mobile regex (starts with 6–9), and bank-grade 6-digit MPIN checks.
- **Local Vault & Zero-Knowledge**: Argon2id derivation on-device using local salt + MPIN; ciphertext snapshot synced to Google Drive `appDataFolder`.
