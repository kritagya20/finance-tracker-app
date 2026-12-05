package http

import (
	"bytes"
	"context"
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"errors"
	"net/http"
	"net/http/httptest"
	"testing"
	"time"

	"github.com/go-chi/chi/v5"
	"github.com/google/uuid"
	"github.com/kritagyasingh/finance-tracker-backend/internal/auth/domain"
	"github.com/kritagyasingh/finance-tracker-backend/internal/auth/usecase"
	"github.com/kritagyasingh/finance-tracker-backend/pkg/response"
	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
)

// Helper test mocks

type mockUserRepo struct {
	users map[string]*domain.User
}

func (m *mockUserRepo) Create(ctx context.Context, u *domain.User) error {
	if _, ok := m.users[u.Email]; ok {
		return domain.ErrDuplicateEmail
	}
	m.users[u.Email] = u
	return nil
}

func (m *mockUserRepo) FindByID(ctx context.Context, id uuid.UUID) (*domain.User, error) {
	for _, u := range m.users {
		if u.ID == id {
			return u, nil
		}
	}
	return nil, domain.ErrUserNotFound
}

func (m *mockUserRepo) FindByEmail(ctx context.Context, email string) (*domain.User, error) {
	if u, ok := m.users[email]; ok {
		return u, nil
	}
	return nil, domain.ErrUserNotFound
}

func (m *mockUserRepo) FindByMobile(ctx context.Context, mobile string) (*domain.User, error) {
	for _, u := range m.users {
		if u.Mobile == mobile {
			return u, nil
		}
	}
	return nil, domain.ErrUserNotFound
}

func (m *mockUserRepo) FindByEmailAndMobile(ctx context.Context, email, mobile string) (*domain.User, error) {
	if u, ok := m.users[email]; ok && u.Mobile == mobile {
		return u, nil
	}
	return nil, domain.ErrUserNotFound
}

func (m *mockUserRepo) UpdateMpin(ctx context.Context, id uuid.UUID, mpinHash string, mpinSalt []byte) error {
	u, err := m.FindByID(ctx, id)
	if err != nil {
		return err
	}
	u.MpinHash = mpinHash
	return nil
}

func (m *mockUserRepo) IncrementFailedAttempts(ctx context.Context, id uuid.UUID) (int, error) {
	u, err := m.FindByID(ctx, id)
	if err != nil {
		return 0, err
	}
	u.FailedLoginAttempts++
	return u.FailedLoginAttempts, nil
}

func (m *mockUserRepo) ResetFailedAttempts(ctx context.Context, id uuid.UUID) error {
	u, err := m.FindByID(ctx, id)
	if err != nil {
		return err
	}
	u.FailedLoginAttempts = 0
	return nil
}

func (m *mockUserRepo) LockAccount(ctx context.Context, id uuid.UUID, lockedUntil time.Time) error {
	u, err := m.FindByID(ctx, id)
	if err != nil {
		return err
	}
	u.LockedUntil = &lockedUntil
	return nil
}

func (m *mockUserRepo) SetVerified(ctx context.Context, id uuid.UUID, isVerified bool) error {
	u, err := m.FindByID(ctx, id)
	if err != nil {
		return err
	}
	u.IsVerified = isVerified
	return nil
}

func (m *mockUserRepo) Delete(ctx context.Context, id uuid.UUID) error {
	u, err := m.FindByID(ctx, id)
	if err != nil {
		return err
	}
	delete(m.users, u.Email)
	return nil
}

type mockTokenRepo struct {
	tokens map[string]*domain.RefreshToken
}

func (m *mockTokenRepo) SaveToken(ctx context.Context, t *domain.RefreshToken) error {
	m.tokens[t.TokenHash] = t
	return nil
}

func (m *mockTokenRepo) FindByTokenHash(ctx context.Context, tokenHash string) (*domain.RefreshToken, error) {
	if t, ok := m.tokens[tokenHash]; ok {
		return t, nil
	}
	return nil, domain.ErrInvalidToken
}

func (m *mockTokenRepo) RevokeToken(ctx context.Context, tokenID uuid.UUID) error {
	for _, t := range m.tokens {
		if t.ID == tokenID {
			t.IsRevoked = true
		}
	}
	return nil
}

func (m *mockTokenRepo) RevokeTokenFamily(ctx context.Context, tokenFamily uuid.UUID) error {
	for _, t := range m.tokens {
		if t.TokenFamily == tokenFamily {
			t.IsRevoked = true
		}
	}
	return nil
}

func (m *mockTokenRepo) RevokeAllUserTokens(ctx context.Context, userID uuid.UUID) error {
	for _, t := range m.tokens {
		if t.UserID == userID {
			t.IsRevoked = true
		}
	}
	return nil
}

type mockOTPRepo struct {
	otps map[string]*domain.OTPVerification
}

func (m *mockOTPRepo) CreateOTP(ctx context.Context, otp *domain.OTPVerification) error {
	m.otps[otp.Identifier+":"+string(otp.Purpose)] = otp
	return nil
}

func (m *mockOTPRepo) FindActiveOTP(ctx context.Context, identifier string, purpose domain.OTPPurpose) (*domain.OTPVerification, error) {
	if o, ok := m.otps[identifier+":"+string(purpose)]; ok {
		return o, nil
	}
	return nil, domain.ErrOTPExpired
}

func (m *mockOTPRepo) IncrementAttempts(ctx context.Context, id uuid.UUID) (int, error) {
	return 1, nil
}

func (m *mockOTPRepo) MarkConsumed(ctx context.Context, id uuid.UUID) error {
	return nil
}

type mockHasher struct{}

func (m *mockHasher) GenerateSalt(length int) ([]byte, error) {
	return []byte("test_salt_16bytes"), nil
}

func (m *mockHasher) Hash(mpin string, salt []byte) (string, error) {
	return "hash_" + mpin, nil
}

func (m *mockHasher) Verify(mpin, encodedHash string) (bool, error) {
	return encodedHash == "hash_"+mpin, nil
}

type mockTokenService struct {
	validToken string
	claims     *domain.Claims
}

func (m *mockTokenService) GenerateAccessToken(u *domain.User) (string, time.Time, error) {
	return m.validToken, time.Now().Add(15 * time.Minute), nil
}

func (m *mockTokenService) ValidateAccessToken(tokenStr string) (*domain.Claims, error) {
	if tokenStr == m.validToken {
		return m.claims, nil
	}
	return nil, errors.New("invalid token")
}

func (m *mockTokenService) GenerateRefreshTokenSecret() (string, string, error) {
	raw := "mock_raw_secret_" + uuid.New().String()
	h := sha256.Sum256([]byte(raw))
	return raw, hex.EncodeToString(h[:]), nil
}

type mockSessionCache struct{}

func (m *mockSessionCache) BlacklistJTI(ctx context.Context, jti string, ttl time.Duration) error {
	return nil
}

func (m *mockSessionCache) IsJTIBlacklisted(ctx context.Context, jti string) (bool, error) {
	return false, nil
}

func (m *mockSessionCache) SetString(ctx context.Context, key, value string, ttl time.Duration) error {
	return nil
}

func (m *mockSessionCache) GetString(ctx context.Context, key string) (string, error) {
	return "", nil
}

func setupTestServer() (http.Handler, *mockUserRepo, *mockTokenService, uuid.UUID) {
	testUserID := uuid.New()
	userRepo := &mockUserRepo{
		users: map[string]*domain.User{
			"existing@example.com": {
				ID:       testUserID,
				Name:     "Existing User",
				Email:    "existing@example.com",
				Mobile:   "+919876543210",
				MpinHash: "hash_849201",
			},
		},
	}
	tokenRepo := &mockTokenRepo{tokens: make(map[string]*domain.RefreshToken)}
	hasher := &mockHasher{}
	tokenService := &mockTokenService{
		validToken: "test.bearer.token",
		claims: &domain.Claims{
			UserID: testUserID,
			Email:  "existing@example.com",
			Mobile: "+919876543210",
			Role:   "user",
			JTI:    "test-jti-123",
		},
	}
	sessionCache := &mockSessionCache{}
	otpRepo := &mockOTPRepo{otps: make(map[string]*domain.OTPVerification)}

	signupUC := usecase.NewSignupUseCase(userRepo, tokenRepo, hasher, tokenService)
	loginUC := usecase.NewLoginUseCase(userRepo, tokenRepo, hasher, tokenService)
	tokenUC := usecase.NewTokenUseCase(tokenRepo, userRepo, tokenService)
	otpUC := usecase.NewOTPUseCase(otpRepo, nil)
	mpinUC := usecase.NewMpinUseCase(userRepo, tokenRepo, otpRepo, hasher)

	handler := NewAuthHandler(signupUC, loginUC, tokenUC, otpUC, mpinUC, userRepo, sessionCache)

	r := chi.NewRouter()
	RegisterAuthRoutes(r, handler, tokenService, nil, sessionCache)

	return r, userRepo, tokenService, testUserID
}

func TestHTTP_HandleSignup(t *testing.T) {
	server, _, _, _ := setupTestServer()

	// 1. Invalid JSON body
	req := httptest.NewRequest(http.MethodPost, "/api/v1/auth/signup", bytes.NewBufferString("invalid json"))
	w := httptest.NewRecorder()
	server.ServeHTTP(w, req)
	assert.Equal(t, http.StatusBadRequest, w.Code)

	// 2. Valid signup
	signupPayload := map[string]string{
		"name":   "New Member",
		"email":  "newmember@example.com",
		"mobile": "9998887776",
		"mpin":   "849201",
	}
	bodyBytes, _ := json.Marshal(signupPayload)
	req = httptest.NewRequest(http.MethodPost, "/api/v1/auth/signup", bytes.NewBuffer(bodyBytes))
	req.Header.Set("Content-Type", "application/json")
	w = httptest.NewRecorder()
	server.ServeHTTP(w, req)

	assert.Equal(t, http.StatusCreated, w.Code)
	cookies := w.Result().Cookies()
	var refreshCookie *http.Cookie
	for _, c := range cookies {
		if c.Name == "refresh_token" {
			refreshCookie = c
			break
		}
	}
	require.NotNil(t, refreshCookie)
	assert.NotEmpty(t, refreshCookie.Value)
	assert.True(t, refreshCookie.HttpOnly)

	var res response.ResponseEnvelope
	err := json.Unmarshal(w.Body.Bytes(), &res)
	assert.NoError(t, err)
	assert.True(t, res.Success)

	// 3. Duplicate email
	req = httptest.NewRequest(http.MethodPost, "/api/v1/auth/signup", bytes.NewBuffer(bodyBytes))
	req.Header.Set("Content-Type", "application/json")
	w = httptest.NewRecorder()
	server.ServeHTTP(w, req)
	assert.Equal(t, http.StatusConflict, w.Code)
}

func TestHTTP_HandleLogin(t *testing.T) {
	server, _, _, _ := setupTestServer()

	// Valid login
	loginPayload := map[string]string{
		"email":  "existing@example.com",
		"mobile": "9876543210",
		"mpin":   "849201",
	}
	bodyBytes, _ := json.Marshal(loginPayload)
	req := httptest.NewRequest(http.MethodPost, "/api/v1/auth/login", bytes.NewBuffer(bodyBytes))
	req.Header.Set("Content-Type", "application/json")
	w := httptest.NewRecorder()
	server.ServeHTTP(w, req)

	assert.Equal(t, http.StatusOK, w.Code)
	var res response.ResponseEnvelope
	_ = json.Unmarshal(w.Body.Bytes(), &res)
	assert.True(t, res.Success)

	// Wrong MPIN
	loginPayload["mpin"] = "101010"
	bodyBytes, _ = json.Marshal(loginPayload)
	req = httptest.NewRequest(http.MethodPost, "/api/v1/auth/login", bytes.NewBuffer(bodyBytes))
	req.Header.Set("Content-Type", "application/json")
	w = httptest.NewRecorder()
	server.ServeHTTP(w, req)

	assert.Equal(t, http.StatusUnauthorized, w.Code)
}

func TestHTTP_ProtectedRoutes(t *testing.T) {
	server, _, tokenService, _ := setupTestServer()

	// 1. Missing Authorization header -> 401
	req := httptest.NewRequest(http.MethodGet, "/api/v1/auth/me", nil)
	w := httptest.NewRecorder()
	server.ServeHTTP(w, req)
	assert.Equal(t, http.StatusUnauthorized, w.Code)

	// 2. Valid Authorization header -> 200 OK
	req = httptest.NewRequest(http.MethodGet, "/api/v1/auth/me", nil)
	req.Header.Set("Authorization", "Bearer "+tokenService.validToken)
	w = httptest.NewRecorder()
	server.ServeHTTP(w, req)

	assert.Equal(t, http.StatusOK, w.Code)
	var res response.ResponseEnvelope
	err := json.Unmarshal(w.Body.Bytes(), &res)
	assert.NoError(t, err)
	assert.True(t, res.Success)

	// 3. Logout -> 200 OK and clears cookie
	req = httptest.NewRequest(http.MethodPost, "/api/v1/auth/logout", nil)
	req.Header.Set("Authorization", "Bearer "+tokenService.validToken)
	w = httptest.NewRecorder()
	server.ServeHTTP(w, req)

	assert.Equal(t, http.StatusOK, w.Code)
	cookies := w.Result().Cookies()
	for _, c := range cookies {
		if c.Name == "refresh_token" {
			assert.Equal(t, -1, c.MaxAge)
		}
	}
}

func TestHTTP_ForgotMpin(t *testing.T) {
	server, _, _, _ := setupTestServer()

	// 1. Registered email -> 200 OK
	payload := map[string]string{"email": "existing@example.com"}
	b, _ := json.Marshal(payload)
	req := httptest.NewRequest(http.MethodPost, "/api/v1/auth/forgot-mpin", bytes.NewBuffer(b))
	req.Header.Set("Content-Type", "application/json")
	w := httptest.NewRecorder()
	server.ServeHTTP(w, req)
	assert.Equal(t, http.StatusOK, w.Code)

	// 2. Unregistered email -> 404 USER_NOT_FOUND
	payload = map[string]string{"email": "unregistered@example.com"}
	b, _ = json.Marshal(payload)
	req = httptest.NewRequest(http.MethodPost, "/api/v1/auth/forgot-mpin", bytes.NewBuffer(b))
	req.Header.Set("Content-Type", "application/json")
	w = httptest.NewRecorder()
	server.ServeHTTP(w, req)
	assert.Equal(t, http.StatusNotFound, w.Code)

	var errRes response.ResponseEnvelope
	_ = json.Unmarshal(w.Body.Bytes(), &errRes)
	assert.False(t, errRes.Success)
	assert.Equal(t, "USER_NOT_FOUND", errRes.Error.Code)

	// 3. Invalid email format -> 400 INVALID_EMAIL
	payload = map[string]string{"email": "not-an-email@"}
	b, _ = json.Marshal(payload)
	req = httptest.NewRequest(http.MethodPost, "/api/v1/auth/forgot-mpin", bytes.NewBuffer(b))
	req.Header.Set("Content-Type", "application/json")
	w = httptest.NewRecorder()
	server.ServeHTTP(w, req)
	assert.Equal(t, http.StatusBadRequest, w.Code)
}
