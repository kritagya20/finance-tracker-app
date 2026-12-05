package usecase

import (
	"context"
	"crypto/sha256"
	"encoding/hex"
	"errors"
	"testing"
	"time"

	"github.com/google/uuid"
	"github.com/kritagyasingh/finance-tracker-backend/internal/auth/domain"
	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
)

// In-memory mock implementations for domain contracts

type MockUserRepo struct {
	usersByID     map[uuid.UUID]*domain.User
	usersByEmail  map[string]*domain.User
	usersByMobile map[string]*domain.User
	failedCounts  map[uuid.UUID]int
	lockedUntil   map[uuid.UUID]time.Time
}

func NewMockUserRepo() *MockUserRepo {
	return &MockUserRepo{
		usersByID:     make(map[uuid.UUID]*domain.User),
		usersByEmail:  make(map[string]*domain.User),
		usersByMobile: make(map[string]*domain.User),
		failedCounts:  make(map[uuid.UUID]int),
		lockedUntil:   make(map[uuid.UUID]time.Time),
	}
}

func (m *MockUserRepo) Create(ctx context.Context, u *domain.User) error {
	if _, exists := m.usersByEmail[u.Email]; exists {
		return domain.ErrDuplicateEmail
	}
	if _, exists := m.usersByMobile[u.Mobile]; exists {
		return domain.ErrDuplicateMobile
	}
	m.usersByID[u.ID] = u
	m.usersByEmail[u.Email] = u
	m.usersByMobile[u.Mobile] = u
	return nil
}

func (m *MockUserRepo) FindByID(ctx context.Context, id uuid.UUID) (*domain.User, error) {
	u, ok := m.usersByID[id]
	if !ok {
		return nil, domain.ErrUserNotFound
	}
	return u, nil
}

func (m *MockUserRepo) FindByEmail(ctx context.Context, email string) (*domain.User, error) {
	u, ok := m.usersByEmail[email]
	if !ok {
		return nil, domain.ErrUserNotFound
	}
	return u, nil
}

func (m *MockUserRepo) FindByMobile(ctx context.Context, mobile string) (*domain.User, error) {
	u, ok := m.usersByMobile[mobile]
	if !ok {
		return nil, domain.ErrUserNotFound
	}
	return u, nil
}

func (m *MockUserRepo) FindByEmailAndMobile(ctx context.Context, email, mobile string) (*domain.User, error) {
	u, ok := m.usersByEmail[email]
	if !ok || u.Mobile != mobile {
		return nil, domain.ErrUserNotFound
	}
	return u, nil
}

func (m *MockUserRepo) UpdateMpin(ctx context.Context, id uuid.UUID, mpinHash string, mpinSalt []byte) error {
	u, ok := m.usersByID[id]
	if !ok {
		return domain.ErrUserNotFound
	}
	u.MpinHash = mpinHash
	u.MpinSalt = mpinSalt
	u.FailedLoginAttempts = 0
	u.LockedUntil = nil
	return nil
}

func (m *MockUserRepo) IncrementFailedAttempts(ctx context.Context, id uuid.UUID) (int, error) {
	m.failedCounts[id]++
	if u, ok := m.usersByID[id]; ok {
		u.FailedLoginAttempts = m.failedCounts[id]
	}
	return m.failedCounts[id], nil
}

func (m *MockUserRepo) ResetFailedAttempts(ctx context.Context, id uuid.UUID) error {
	m.failedCounts[id] = 0
	if u, ok := m.usersByID[id]; ok {
		u.FailedLoginAttempts = 0
		u.LockedUntil = nil
	}
	return nil
}

func (m *MockUserRepo) LockAccount(ctx context.Context, id uuid.UUID, lockedUntil time.Time) error {
	m.lockedUntil[id] = lockedUntil
	if u, ok := m.usersByID[id]; ok {
		u.LockedUntil = &lockedUntil
	}
	return nil
}

func (m *MockUserRepo) SetVerified(ctx context.Context, id uuid.UUID, isVerified bool) error {
	if u, ok := m.usersByID[id]; ok {
		u.IsVerified = isVerified
		return nil
	}
	return domain.ErrUserNotFound
}

func (m *MockUserRepo) Delete(ctx context.Context, id uuid.UUID) error {
	if u, ok := m.usersByID[id]; ok {
		delete(m.usersByID, id)
		delete(m.usersByEmail, u.Email)
		delete(m.usersByMobile, u.Mobile)
		return nil
	}
	return domain.ErrUserNotFound
}

type MockTokenRepo struct {
	tokensByHash   map[string]*domain.RefreshToken
	revokedFamilies map[uuid.UUID]bool
	revokedUsers    map[uuid.UUID]bool
}

func NewMockTokenRepo() *MockTokenRepo {
	return &MockTokenRepo{
		tokensByHash:   make(map[string]*domain.RefreshToken),
		revokedFamilies: make(map[uuid.UUID]bool),
		revokedUsers:    make(map[uuid.UUID]bool),
	}
}

func (m *MockTokenRepo) SaveToken(ctx context.Context, t *domain.RefreshToken) error {
	m.tokensByHash[t.TokenHash] = t
	return nil
}

func (m *MockTokenRepo) FindByTokenHash(ctx context.Context, tokenHash string) (*domain.RefreshToken, error) {
	t, ok := m.tokensByHash[tokenHash]
	if !ok {
		return nil, domain.ErrInvalidToken
	}
	if m.revokedFamilies[t.TokenFamily] || m.revokedUsers[t.UserID] {
		t.IsRevoked = true
	}
	return t, nil
}

func (m *MockTokenRepo) RevokeToken(ctx context.Context, tokenID uuid.UUID) error {
	for _, t := range m.tokensByHash {
		if t.ID == tokenID {
			t.IsRevoked = true
			return nil
		}
	}
	return nil
}

func (m *MockTokenRepo) RevokeTokenFamily(ctx context.Context, tokenFamily uuid.UUID) error {
	m.revokedFamilies[tokenFamily] = true
	for _, t := range m.tokensByHash {
		if t.TokenFamily == tokenFamily {
			t.IsRevoked = true
		}
	}
	return nil
}

func (m *MockTokenRepo) RevokeAllUserTokens(ctx context.Context, userID uuid.UUID) error {
	m.revokedUsers[userID] = true
	for _, t := range m.tokensByHash {
		if t.UserID == userID {
			t.IsRevoked = true
		}
	}
	return nil
}

type MockOTPRepo struct {
	otps map[string]*domain.OTPVerification
}

func NewMockOTPRepo() *MockOTPRepo {
	return &MockOTPRepo{
		otps: make(map[string]*domain.OTPVerification),
	}
}

func (m *MockOTPRepo) CreateOTP(ctx context.Context, o *domain.OTPVerification) error {
	key := o.Identifier + ":" + string(o.Purpose)
	m.otps[key] = o
	return nil
}

func (m *MockOTPRepo) FindActiveOTP(ctx context.Context, identifier string, purpose domain.OTPPurpose) (*domain.OTPVerification, error) {
	key := identifier + ":" + string(purpose)
	o, ok := m.otps[key]
	if !ok || o.IsConsumed || o.ExpiresAt.Before(time.Now().UTC()) {
		return nil, domain.ErrOTPExpired
	}
	return o, nil
}

func (m *MockOTPRepo) IncrementAttempts(ctx context.Context, id uuid.UUID) (int, error) {
	for _, o := range m.otps {
		if o.ID == id {
			o.Attempts++
			return o.Attempts, nil
		}
	}
	return 0, domain.ErrOTPExpired
}

func (m *MockOTPRepo) MarkConsumed(ctx context.Context, id uuid.UUID) error {
	for _, o := range m.otps {
		if o.ID == id {
			o.IsConsumed = true
			return nil
		}
	}
	return nil
}

type MockHasher struct{}

func (m *MockHasher) GenerateSalt(length int) ([]byte, error) {
	return []byte("16_bytes_salt___"), nil
}

func (m *MockHasher) Hash(mpin string, salt []byte) (string, error) {
	return "mock_hash_of_" + mpin, nil
}

func (m *MockHasher) Verify(mpin, encodedHash string) (bool, error) {
	return encodedHash == "mock_hash_of_"+mpin, nil
}

type MockTokenService struct{}

func (m *MockTokenService) GenerateAccessToken(u *domain.User) (string, time.Time, error) {
	return "mock.jwt.token", time.Now().Add(15 * time.Minute), nil
}

func (m *MockTokenService) ValidateAccessToken(tokenStr string) (*domain.Claims, error) {
	if tokenStr == "mock.jwt.token" {
		return &domain.Claims{Role: "user"}, nil
	}
	return nil, errors.New("invalid token")
}

func (m *MockTokenService) GenerateRefreshTokenSecret() (string, string, error) {
	raw := "mock_raw_secret_" + uuid.New().String()
	h := sha256.Sum256([]byte(raw))
	return raw, hex.EncodeToString(h[:]), nil
}

type MockNotificationService struct {
	sentOTPs map[string]string
}

func NewMockNotificationService() *MockNotificationService {
	return &MockNotificationService{sentOTPs: make(map[string]string)}
}

func (m *MockNotificationService) SendOTP(ctx context.Context, recipient, otp string, purpose domain.OTPPurpose) error {
	m.sentOTPs[recipient] = otp
	return nil
}

// ---------------------------------------------------------------------
// TEST CASES
// ---------------------------------------------------------------------

func TestSignupUseCase_Success(t *testing.T) {
	userRepo := NewMockUserRepo()
	tokenRepo := NewMockTokenRepo()
	hasher := &MockHasher{}
	tokenService := &MockTokenService{}

	uc := NewSignupUseCase(userRepo, tokenRepo, hasher, tokenService)

	res, err := uc.Execute(context.Background(), SignupRequest{
		Name:   "Kritagya Singh",
		Email:  "test@example.com",
		Mobile: "9876543210",
		Mpin:   "849201",
	})

	require.NoError(t, err)
	assert.NotNil(t, res)
	assert.Equal(t, "Kritagya Singh", res.User.Name)
	assert.Equal(t, "test@example.com", res.User.Email)
	assert.Equal(t, "+919876543210", res.User.Mobile)
	assert.NotEmpty(t, res.Tokens.AccessToken)
	assert.NotEmpty(t, res.Tokens.RefreshToken)
}

func TestSignupUseCase_WeakMpinRejection(t *testing.T) {
	userRepo := NewMockUserRepo()
	tokenRepo := NewMockTokenRepo()
	hasher := &MockHasher{}
	tokenService := &MockTokenService{}

	uc := NewSignupUseCase(userRepo, tokenRepo, hasher, tokenService)

	// Name too short (< 2 characters)
	_, err := uc.Execute(context.Background(), SignupRequest{
		Name:   "A",
		Email:  "test@example.com",
		Mobile: "9876543210",
		Mpin:   "849201",
	})
	assert.Equal(t, domain.ErrInvalidName, err)

	// Sequential MPIN
	_, err = uc.Execute(context.Background(), SignupRequest{
		Name:   "Test User",
		Email:  "test@example.com",
		Mobile: "9876543210",
		Mpin:   "123456",
	})
	assert.Equal(t, domain.ErrSequentialMpin, err)

	// All same digits
	_, err = uc.Execute(context.Background(), SignupRequest{
		Name:   "Test User",
		Email:  "test@example.com",
		Mobile: "9876543210",
		Mpin:   "999999",
	})
	assert.Equal(t, domain.ErrAllSameDigits, err)

	// Patterns like 515151 and 121212 are accepted for optimal UX
	resp51, err51 := uc.Execute(context.Background(), SignupRequest{
		Name:   "Pattern User 1",
		Email:  "pattern1@example.com",
		Mobile: "9876543211",
		Mpin:   "515151",
	})
	assert.NoError(t, err51)
	assert.NotNil(t, resp51)

	resp12, err12 := uc.Execute(context.Background(), SignupRequest{
		Name:   "Pattern User 2",
		Email:  "pattern2@example.com",
		Mobile: "9876543212",
		Mpin:   "121212",
	})
	assert.NoError(t, err12)
	assert.NotNil(t, resp12)
}

func TestLoginUseCase_SuccessAndLockout(t *testing.T) {
	userRepo := NewMockUserRepo()
	tokenRepo := NewMockTokenRepo()
	hasher := &MockHasher{}
	tokenService := &MockTokenService{}

	loginUC := NewLoginUseCase(userRepo, tokenRepo, hasher, tokenService)

	// Pre-seed user with MPIN: 849201 -> mock_hash_of_849201
	userID := uuid.New()
	user := &domain.User{
		ID:       userID,
		Name:     "Test User",
		Email:    "login@example.com",
		Mobile:   "+919876543210",
		MpinHash: "mock_hash_of_849201",
	}
	_ = userRepo.Create(context.Background(), user)

	// 1. Wrong MPIN attempts 1 to 4
	for i := 1; i <= 4; i++ {
		_, err := loginUC.Execute(context.Background(), LoginRequest{
			Email:  "login@example.com",
			Mobile: "9876543210",
			Mpin:   "101010",
		})
		assert.Equal(t, domain.ErrInvalidCredentials, err)
	}

	// 2. 5th consecutive wrong MPIN triggers lockout
	_, err := loginUC.Execute(context.Background(), LoginRequest{
		Email:  "login@example.com",
		Mobile: "9876543210",
		Mpin:   "101010",
	})
	assert.Equal(t, domain.ErrAccountLocked, err)

	// 3. Attempt with CORRECT MPIN during lockout must still return ErrAccountLocked
	_, err = loginUC.Execute(context.Background(), LoginRequest{
		Email:  "login@example.com",
		Mobile: "9876543210",
		Mpin:   "849201",
	})
	assert.Equal(t, domain.ErrAccountLocked, err)

	// 4. Manually clear lockout
	_ = userRepo.ResetFailedAttempts(context.Background(), userID)

	// 5. Successful login
	res, err := loginUC.Execute(context.Background(), LoginRequest{
		Email:  "login@example.com",
		Mobile: "9876543210",
		Mpin:   "849201",
	})
	require.NoError(t, err)
	assert.NotNil(t, res)
	assert.Equal(t, "login@example.com", res.User.Email)
	assert.NotEmpty(t, res.Tokens.AccessToken)
}

func TestTokenUseCase_RotationAndReuseAnomaly(t *testing.T) {
	userRepo := NewMockUserRepo()
	tokenRepo := NewMockTokenRepo()
	tokenService := &MockTokenService{}

	tokenUC := NewTokenUseCase(tokenRepo, userRepo, tokenService)

	userID := uuid.New()
	user := &domain.User{
		ID:     userID,
		Name:   "Token User",
		Email:  "token@example.com",
		Mobile: "+919876543210",
	}
	_ = userRepo.Create(context.Background(), user)

	// Seed Refresh Token R1
	rawR1 := "raw_refresh_token_1"
	h1 := sha256.Sum256([]byte(rawR1))
	familyID := uuid.New()
	t1 := &domain.RefreshToken{
		ID:          uuid.New(),
		UserID:      userID,
		TokenFamily: familyID,
		TokenHash:   hex.EncodeToString(h1[:]),
		IsRevoked:   false,
		ExpiresAt:   time.Now().Add(24 * time.Hour),
	}
	_ = tokenRepo.SaveToken(context.Background(), t1)

	// Step 1: Legitimate Rotation R1 -> R2
	pair2, err := tokenUC.RotateTokens(context.Background(), rawR1, nil, nil)
	require.NoError(t, err)
	assert.NotEmpty(t, pair2.RefreshToken)

	// Verify R1 is marked revoked
	t1Refetched, _ := tokenRepo.FindByTokenHash(context.Background(), t1.TokenHash)
	assert.True(t, t1Refetched.IsRevoked)

	// Step 2: Attacker replays revoked R1!
	// Reuse detection should fire and revoke the ENTIRE token family!
	_, err = tokenUC.RotateTokens(context.Background(), rawR1, nil, nil)
	assert.Equal(t, domain.ErrCompromisedTokenFamily, err)

	// Step 3: Now legitimate user with R2 is also revoked because family is compromised!
	_, err = tokenUC.RotateTokens(context.Background(), pair2.RefreshToken, nil, nil)
	assert.Equal(t, domain.ErrCompromisedTokenFamily, err)
}

func TestOTPUseCase_FlowAndAttemptsLimit(t *testing.T) {
	otpRepo := NewMockOTPRepo()
	notify := NewMockNotificationService()

	uc := NewOTPUseCase(otpRepo, notify)
	identifier := "test@example.com"
	purpose := domain.OTPPurposeResetMpin

	// Generate and send OTP
	err := uc.GenerateAndSendOTP(context.Background(), identifier, purpose)
	require.NoError(t, err)

	sentCode := notify.sentOTPs[identifier]
	assert.Len(t, sentCode, 6)

	// Wrong OTP attempt 1
	err = uc.VerifyOTP(context.Background(), identifier, purpose, "000000")
	assert.Equal(t, domain.ErrInvalidOTP, err)

	// Wrong OTP attempt 2
	err = uc.VerifyOTP(context.Background(), identifier, purpose, "000000")
	assert.Equal(t, domain.ErrInvalidOTP, err)

	// Wrong OTP attempt 3 -> exceeds max attempts!
	err = uc.VerifyOTP(context.Background(), identifier, purpose, "000000")
	assert.Equal(t, domain.ErrOTPAttemptsExceeded, err)

	// Even if now presenting correct code, challenge was consumed and locked out
	err = uc.VerifyOTP(context.Background(), identifier, purpose, sentCode)
	assert.Error(t, err)
}

func TestMpinUseCase_ChangeMpin(t *testing.T) {
	userRepo := NewMockUserRepo()
	tokenRepo := NewMockTokenRepo()
	otpRepo := NewMockOTPRepo()
	hasher := &MockHasher{}

	uc := NewMpinUseCase(userRepo, tokenRepo, otpRepo, hasher)

	userID := uuid.New()
	user := &domain.User{
		ID:       userID,
		Name:     "Mpin User",
		Email:    "mpin@example.com",
		Mobile:   "+919876543210",
		MpinHash: "mock_hash_of_849201",
	}
	_ = userRepo.Create(context.Background(), user)

	// 1. Same MPIN rejected
	err := uc.ChangeMpin(context.Background(), userID, "849201", "849201")
	assert.Equal(t, domain.ErrSameAsCurrentMpin, err)

	// 2. Weak MPIN rejected
	err = uc.ChangeMpin(context.Background(), userID, "849201", "123456")
	assert.Equal(t, domain.ErrSequentialMpin, err)

	// 3. Wrong current MPIN rejected
	err = uc.ChangeMpin(context.Background(), userID, "999999", "482915")
	assert.Equal(t, domain.ErrInvalidCurrentMpin, err)

	// 4. Successful change
	err = uc.ChangeMpin(context.Background(), userID, "849201", "482915")
	assert.NoError(t, err)

	// User's hash updated
	updatedUser, _ := userRepo.FindByID(context.Background(), userID)
	assert.Equal(t, "mock_hash_of_482915", updatedUser.MpinHash)
}
