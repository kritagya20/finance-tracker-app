package e2e

import (
	"bytes"
	"context"
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"sync"
	"testing"
	"time"

	"github.com/go-chi/chi/v5"
	"github.com/google/uuid"
	authHttp "github.com/kritagyasingh/finance-tracker-backend/internal/auth/delivery/http"
	"github.com/kritagyasingh/finance-tracker-backend/internal/auth/domain"
	authRepo "github.com/kritagyasingh/finance-tracker-backend/internal/auth/repository"
	"github.com/kritagyasingh/finance-tracker-backend/internal/auth/usecase"
	"github.com/kritagyasingh/finance-tracker-backend/pkg/jwt"
	"github.com/kritagyasingh/finance-tracker-backend/pkg/response"
	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
)

// Thread-safe in-memory stores for E2E security adversary simulation

type safeUserStore struct {
	mu            sync.RWMutex
	usersByID     map[uuid.UUID]*domain.User
	usersByEmail  map[string]*domain.User
	usersByMobile map[string]*domain.User
	failedCounts  map[uuid.UUID]int
	lockouts      map[uuid.UUID]time.Time
}

func newSafeUserStore() *safeUserStore {
	return &safeUserStore{
		usersByID:     make(map[uuid.UUID]*domain.User),
		usersByEmail:  make(map[string]*domain.User),
		usersByMobile: make(map[string]*domain.User),
		failedCounts:  make(map[uuid.UUID]int),
		lockouts:      make(map[uuid.UUID]time.Time),
	}
}

func (s *safeUserStore) Create(ctx context.Context, u *domain.User) error {
	s.mu.Lock()
	defer s.mu.Unlock()

	if _, exists := s.usersByEmail[u.Email]; exists {
		return domain.ErrDuplicateEmail
	}
	if _, exists := s.usersByMobile[u.Mobile]; exists {
		return domain.ErrDuplicateMobile
	}

	s.usersByID[u.ID] = u
	s.usersByEmail[u.Email] = u
	s.usersByMobile[u.Mobile] = u
	return nil
}

func (s *safeUserStore) FindByID(ctx context.Context, id uuid.UUID) (*domain.User, error) {
	s.mu.RLock()
	defer s.mu.RUnlock()
	u, ok := s.usersByID[id]
	if !ok {
		return nil, domain.ErrUserNotFound
	}
	return u, nil
}

func (s *safeUserStore) FindByEmail(ctx context.Context, email string) (*domain.User, error) {
	s.mu.RLock()
	defer s.mu.RUnlock()
	u, ok := s.usersByEmail[email]
	if !ok {
		return nil, domain.ErrUserNotFound
	}
	return u, nil
}

func (s *safeUserStore) FindByMobile(ctx context.Context, mobile string) (*domain.User, error) {
	s.mu.RLock()
	defer s.mu.RUnlock()
	u, ok := s.usersByMobile[mobile]
	if !ok {
		return nil, domain.ErrUserNotFound
	}
	return u, nil
}

func (s *safeUserStore) FindByEmailAndMobile(ctx context.Context, email, mobile string) (*domain.User, error) {
	s.mu.RLock()
	defer s.mu.RUnlock()
	u, ok := s.usersByEmail[email]
	if !ok || u.Mobile != mobile {
		return nil, domain.ErrUserNotFound
	}
	return u, nil
}

func (s *safeUserStore) UpdateMpin(ctx context.Context, id uuid.UUID, mpinHash string, mpinSalt []byte) error {
	s.mu.Lock()
	defer s.mu.Unlock()
	u, ok := s.usersByID[id]
	if !ok {
		return domain.ErrUserNotFound
	}
	u.MpinHash = mpinHash
	u.MpinSalt = mpinSalt
	u.FailedLoginAttempts = 0
	u.LockedUntil = nil
	return nil
}

func (s *safeUserStore) IncrementFailedAttempts(ctx context.Context, id uuid.UUID) (int, error) {
	s.mu.Lock()
	defer s.mu.Unlock()
	s.failedCounts[id]++
	if u, ok := s.usersByID[id]; ok {
		u.FailedLoginAttempts = s.failedCounts[id]
	}
	return s.failedCounts[id], nil
}

func (s *safeUserStore) ResetFailedAttempts(ctx context.Context, id uuid.UUID) error {
	s.mu.Lock()
	defer s.mu.Unlock()
	s.failedCounts[id] = 0
	if u, ok := s.usersByID[id]; ok {
		u.FailedLoginAttempts = 0
		u.LockedUntil = nil
	}
	return nil
}

func (s *safeUserStore) LockAccount(ctx context.Context, id uuid.UUID, lockedUntil time.Time) error {
	s.mu.Lock()
	defer s.mu.Unlock()
	s.lockouts[id] = lockedUntil
	if u, ok := s.usersByID[id]; ok {
		u.LockedUntil = &lockedUntil
	}
	return nil
}

func (s *safeUserStore) SetVerified(ctx context.Context, id uuid.UUID, isVerified bool) error {
	s.mu.Lock()
	defer s.mu.Unlock()
	if u, ok := s.usersByID[id]; ok {
		u.IsVerified = isVerified
		return nil
	}
	return domain.ErrUserNotFound
}

func (s *safeUserStore) Delete(ctx context.Context, id uuid.UUID) error {
	s.mu.Lock()
	defer s.mu.Unlock()
	if u, ok := s.usersByID[id]; ok {
		delete(s.usersByID, id)
		delete(s.usersByEmail, u.Email)
		delete(s.usersByMobile, u.Mobile)
		return nil
	}
	return domain.ErrUserNotFound
}

type safeTokenStore struct {
	mu              sync.RWMutex
	tokensByHash    map[string]*domain.RefreshToken
	revokedFamilies map[uuid.UUID]bool
	revokedUsers    map[uuid.UUID]bool
}

func newSafeTokenStore() *safeTokenStore {
	return &safeTokenStore{
		tokensByHash:    make(map[string]*domain.RefreshToken),
		revokedFamilies: make(map[uuid.UUID]bool),
		revokedUsers:    make(map[uuid.UUID]bool),
	}
}

func (s *safeTokenStore) SaveToken(ctx context.Context, t *domain.RefreshToken) error {
	s.mu.Lock()
	defer s.mu.Unlock()
	s.tokensByHash[t.TokenHash] = t
	return nil
}

func (s *safeTokenStore) FindByTokenHash(ctx context.Context, tokenHash string) (*domain.RefreshToken, error) {
	s.mu.RLock()
	defer s.mu.RUnlock()
	t, ok := s.tokensByHash[tokenHash]
	if !ok {
		return nil, domain.ErrInvalidToken
	}
	if s.revokedFamilies[t.TokenFamily] || s.revokedUsers[t.UserID] {
		t.IsRevoked = true
	}
	return t, nil
}

func (s *safeTokenStore) RevokeToken(ctx context.Context, tokenID uuid.UUID) error {
	s.mu.Lock()
	defer s.mu.Unlock()
	for _, t := range s.tokensByHash {
		if t.ID == tokenID {
			t.IsRevoked = true
		}
	}
	return nil
}

func (s *safeTokenStore) RevokeTokenFamily(ctx context.Context, tokenFamily uuid.UUID) error {
	s.mu.Lock()
	defer s.mu.Unlock()
	s.revokedFamilies[tokenFamily] = true
	for _, t := range s.tokensByHash {
		if t.TokenFamily == tokenFamily {
			t.IsRevoked = true
		}
	}
	return nil
}

func (s *safeTokenStore) RevokeAllUserTokens(ctx context.Context, userID uuid.UUID) error {
	s.mu.Lock()
	defer s.mu.Unlock()
	s.revokedUsers[userID] = true
	for _, t := range s.tokensByHash {
		if t.UserID == userID {
			t.IsRevoked = true
		}
	}
	return nil
}

type safeOTPStore struct {
	mu   sync.RWMutex
	otps map[string]*domain.OTPVerification
}

func newSafeOTPStore() *safeOTPStore {
	return &safeOTPStore{
		otps: make(map[string]*domain.OTPVerification),
	}
}

func (s *safeOTPStore) CreateOTP(ctx context.Context, o *domain.OTPVerification) error {
	s.mu.Lock()
	defer s.mu.Unlock()
	s.otps[o.Identifier+":"+string(o.Purpose)] = o
	return nil
}

func (s *safeOTPStore) FindActiveOTP(ctx context.Context, identifier string, purpose domain.OTPPurpose) (*domain.OTPVerification, error) {
	s.mu.RLock()
	defer s.mu.RUnlock()
	o, ok := s.otps[identifier+":"+string(purpose)]
	if !ok || o.IsConsumed || o.ExpiresAt.Before(time.Now().UTC()) {
		return nil, domain.ErrOTPExpired
	}
	return o, nil
}

func (s *safeOTPStore) IncrementAttempts(ctx context.Context, id uuid.UUID) (int, error) {
	s.mu.Lock()
	defer s.mu.Unlock()
	for _, o := range s.otps {
		if o.ID == id {
			o.Attempts++
			return o.Attempts, nil
		}
	}
	return 0, domain.ErrOTPExpired
}

func (s *safeOTPStore) MarkConsumed(ctx context.Context, id uuid.UUID) error {
	s.mu.Lock()
	defer s.mu.Unlock()
	for _, o := range s.otps {
		if o.ID == id {
			o.IsConsumed = true
		}
	}
	return nil
}

type e2eHasher struct{}

func (h *e2eHasher) GenerateSalt(length int) ([]byte, error) {
	return []byte("e2e_salt_16bytes"), nil
}

func (h *e2eHasher) Hash(mpin string, salt []byte) (string, error) {
	return "hash_e2e_" + mpin, nil
}

func (h *e2eHasher) Verify(mpin, encodedHash string) (bool, error) {
	return encodedHash == "hash_e2e_"+mpin, nil
}

type e2eNotifyService struct {
	mu   sync.Mutex
	otps map[string]string
}

func (n *e2eNotifyService) SendOTP(ctx context.Context, recipient, otp string, purpose domain.OTPPurpose) error {
	n.mu.Lock()
	defer n.mu.Unlock()
	n.otps[recipient] = otp
	return nil
}

func setupE2ETestServer() (*httptest.Server, *safeUserStore, *safeTokenStore, *safeOTPStore, *e2eNotifyService) {
	userStore := newSafeUserStore()
	tokenStore := newSafeTokenStore()
	otpStore := newSafeOTPStore()
	notify := &e2eNotifyService{otps: make(map[string]string)}
	hasher := &e2eHasher{}
	tokenService := jwt.NewTokenService("32-bytes-minimum-e2e-super-secret-key-12345", 15*time.Minute)

	signupUC := usecase.NewSignupUseCase(userStore, tokenStore, hasher, tokenService)
	loginUC := usecase.NewLoginUseCase(userStore, tokenStore, hasher, tokenService)
	tokenUC := usecase.NewTokenUseCase(tokenStore, userStore, tokenService)
	otpUC := usecase.NewOTPUseCase(otpStore, notify)
	mpinUC := usecase.NewMpinUseCase(userStore, tokenStore, otpStore, hasher)

	sessionCache := authRepo.NewMemoryStore()
	handler := authHttp.NewAuthHandler(signupUC, loginUC, tokenUC, otpUC, mpinUC, userStore, sessionCache)

	r := chi.NewRouter()
	authHttp.RegisterAuthRoutes(r, handler, tokenService, nil, sessionCache)

	server := httptest.NewServer(r)
	return server, userStore, tokenStore, otpStore, notify
}

// ---------------------------------------------------------------------
// ADVERSARIAL SCENARIO 1: Brute Force Lockout Attack
// ---------------------------------------------------------------------
func TestE2E_BruteForceLockout(t *testing.T) {
	server, userStore, _, _, _ := setupE2ETestServer()
	defer server.Close()

	// Seed existing target user with MPIN: 849201
	targetUser := &domain.User{
		ID:       uuid.New(),
		Name:     "Target Account",
		Email:    "victim@bank.com",
		Mobile:   "+919876543210",
		MpinHash: "hash_e2e_849201",
	}
	_ = userStore.Create(context.Background(), targetUser)

	client := server.Client()

	// 1. Attacker performs 4 consecutive failed logins
	for i := 1; i <= 4; i++ {
		payload, _ := json.Marshal(map[string]string{
			"email":  "victim@bank.com",
			"mobile": "9876543210",
			"mpin":   "101010",
		})
		resp, err := client.Post(server.URL+"/api/v1/auth/login", "application/json", bytes.NewBuffer(payload))
		require.NoError(t, err)
		assert.Equal(t, http.StatusUnauthorized, resp.StatusCode)
	}

	// 2. 5th consecutive failed login must lock the account (423 Locked)
	payload, _ := json.Marshal(map[string]string{
		"email":  "victim@bank.com",
		"mobile": "9876543210",
		"mpin":   "101010",
	})
	resp, err := client.Post(server.URL+"/api/v1/auth/login", "application/json", bytes.NewBuffer(payload))
	require.NoError(t, err)
	assert.Equal(t, http.StatusLocked, resp.StatusCode)

	// 3. 6th attempt with the CORRECT MPIN must STILL fail with 423 Locked
	validPayload, _ := json.Marshal(map[string]string{
		"email":  "victim@bank.com",
		"mobile": "9876543210",
		"mpin":   "849201",
	})
	resp, err = client.Post(server.URL+"/api/v1/auth/login", "application/json", bytes.NewBuffer(validPayload))
	require.NoError(t, err)
	assert.Equal(t, http.StatusLocked, resp.StatusCode)
}

// ---------------------------------------------------------------------
// ADVERSARIAL SCENARIO 2: Token Theft & Replay Attack (Token Family Revocation)
// ---------------------------------------------------------------------
func TestE2E_TokenTheftAndReplay(t *testing.T) {
	server, userStore, tokenStore, _, _ := setupE2ETestServer()
	defer server.Close()

	userID := uuid.New()
	user := &domain.User{
		ID:     userID,
		Name:   "Legitimate User",
		Email:  "user@domain.com",
		Mobile: "+919876543210",
	}
	_ = userStore.Create(context.Background(), user)

	// Seed Refresh Token R1
	rawR1 := "stolen_refresh_token_r1"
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
	_ = tokenStore.SaveToken(context.Background(), t1)

	client := server.Client()

	// 1. Legitimate user rotates R1 -> gets R2
	reqBody, _ := json.Marshal(map[string]string{"refresh_token": rawR1})
	resp, err := client.Post(server.URL+"/api/v1/auth/refresh", "application/json", bytes.NewBuffer(reqBody))
	require.NoError(t, err)
	assert.Equal(t, http.StatusOK, resp.StatusCode)

	var env response.ResponseEnvelope
	_ = json.NewDecoder(resp.Body).Decode(&env)
	dataMap := env.Data.(map[string]interface{})
	rawR2 := dataMap["refresh_token"].(string)
	assert.NotEmpty(t, rawR2)

	// 2. Malicious adversary replays stolen R1!
	replayBody, _ := json.Marshal(map[string]string{"refresh_token": rawR1})
	resp, err = client.Post(server.URL+"/api/v1/auth/refresh", "application/json", bytes.NewBuffer(replayBody))
	require.NoError(t, err)
	assert.Equal(t, http.StatusUnauthorized, resp.StatusCode)

	// 3. Legitimate user subsequently tries to rotate R2:
	// Because the family was compromised by the replay, R2 is now ALSO revoked!
	reqR2Body, _ := json.Marshal(map[string]string{"refresh_token": rawR2})
	resp, err = client.Post(server.URL+"/api/v1/auth/refresh", "application/json", bytes.NewBuffer(reqR2Body))
	require.NoError(t, err)
	assert.Equal(t, http.StatusUnauthorized, resp.StatusCode)
}

// ---------------------------------------------------------------------
// ADVERSARIAL SCENARIO 3: Concurrent Registration Race Condition
// ---------------------------------------------------------------------
func TestE2E_RegistrationRaceCondition(t *testing.T) {
	server, _, _, _, _ := setupE2ETestServer()
	defer server.Close()

	client := server.Client()
	signupPayload, _ := json.Marshal(map[string]string{
		"name":   "Race User",
		"email":  "race@example.com",
		"mobile": "9876543210",
		"mpin":   "849201",
	})

	const numGoroutines = 15
	var wg sync.WaitGroup
	statusCodes := make([]int, numGoroutines)

	for i := 0; i < numGoroutines; i++ {
		wg.Add(1)
		go func(idx int) {
			defer wg.Done()
			resp, err := client.Post(server.URL+"/api/v1/auth/signup", "application/json", bytes.NewBuffer(signupPayload))
			if err == nil {
				statusCodes[idx] = resp.StatusCode
			}
		}(i)
	}

	wg.Wait()

	// Exactly 1 request must succeed with 201 Created; all remaining must fail with 409 Conflict
	createdCount := 0
	conflictCount := 0
	for _, code := range statusCodes {
		if code == http.StatusCreated {
			createdCount++
		} else if code == http.StatusConflict {
			conflictCount++
		}
	}

	assert.Equal(t, 1, createdCount, "Exactly one concurrent registration should succeed")
	assert.Equal(t, numGoroutines-1, conflictCount, "All duplicate concurrent requests must return 409 Conflict")
}

// ---------------------------------------------------------------------
// ADVERSARIAL SCENARIO 4: OTP Brute-Force Lockout Defense
// ---------------------------------------------------------------------
func TestE2E_OTPBruteForceDefense(t *testing.T) {
	server, _, _, otpStore, _ := setupE2ETestServer()
	defer server.Close()

	// Seed OTP challenge: correct code is 948201
	h := sha256.Sum256([]byte("948201"))
	_ = otpStore.CreateOTP(context.Background(), &domain.OTPVerification{
		ID:          uuid.New(),
		Identifier:  "target@example.com",
		OtpHash:     hex.EncodeToString(h[:]),
		Purpose:     domain.OTPPurposeSignup,
		Attempts:    0,
		MaxAttempts: 3,
		IsConsumed:  false,
		ExpiresAt:   time.Now().Add(5 * time.Minute),
	})

	client := server.Client()

	// 2 incorrect attempts -> 400 Bad Request
	for i := 1; i <= 2; i++ {
		body, _ := json.Marshal(map[string]string{
			"identifier": "target@example.com",
			"otp":        "000000",
			"purpose":    "SIGNUP",
		})
		resp, err := client.Post(server.URL+"/api/v1/auth/verify-otp", "application/json", bytes.NewBuffer(body))
		require.NoError(t, err)
		assert.Equal(t, http.StatusBadRequest, resp.StatusCode)
	}

	// 3rd incorrect attempt -> 429 Too Many Requests (Attempts Exceeded)
	body, _ := json.Marshal(map[string]string{
		"identifier": "target@example.com",
		"otp":        "000000",
		"purpose":    "SIGNUP",
	})
	resp, err := client.Post(server.URL+"/api/v1/auth/verify-otp", "application/json", bytes.NewBuffer(body))
	require.NoError(t, err)
	assert.Equal(t, http.StatusTooManyRequests, resp.StatusCode)

	// Even if attacker now guesses the correct code 948201, challenge is consumed and locked out
	validBody, _ := json.Marshal(map[string]string{
		"identifier": "target@example.com",
		"otp":        "948201",
		"purpose":    "SIGNUP",
	})
	resp, err = client.Post(server.URL+"/api/v1/auth/verify-otp", "application/json", bytes.NewBuffer(validBody))
	require.NoError(t, err)
	assert.NotEqual(t, http.StatusOK, resp.StatusCode)
}

// ---------------------------------------------------------------------
// ADVERSARIAL SCENARIO 5: Account Self-Deletion Step-Up & JTI Blacklist
// ---------------------------------------------------------------------
func TestE2E_DeleteAccountCompliance(t *testing.T) {
	server, _, _, _, _ := setupE2ETestServer()
	defer server.Close()

	client := server.Client()

	// 1. Signup a fresh user
	signupBody, _ := json.Marshal(map[string]string{
		"name":     "Delete Me",
		"email":    "deleteme@example.com",
		"mobile":   "+919111222333",
		"mpin":     "258014",
	})
	sResp, err := client.Post(server.URL+"/api/v1/auth/signup", "application/json", bytes.NewBuffer(signupBody))
	require.NoError(t, err)
	require.Equal(t, http.StatusCreated, sResp.StatusCode)

	var signupEnvelope response.ResponseEnvelope
	require.NoError(t, json.NewDecoder(sResp.Body).Decode(&signupEnvelope))
	dataMap := signupEnvelope.Data.(map[string]any)
	tokensMap := dataMap["tokens"].(map[string]any)
	accessToken := tokensMap["access_token"].(string)

	// 2. Wrong MPIN must reject with 401 UNAUTHORIZED
	wrongBody, _ := json.Marshal(map[string]string{"mpin": "999999"})
	reqWrong, _ := http.NewRequest(http.MethodDelete, server.URL+"/api/v1/auth/me", bytes.NewBuffer(wrongBody))
	reqWrong.Header.Set("Authorization", "Bearer "+accessToken)
	reqWrong.Header.Set("Content-Type", "application/json")
	respWrong, err := client.Do(reqWrong)
	require.NoError(t, err)
	assert.Equal(t, http.StatusUnauthorized, respWrong.StatusCode)

	// 3. Correct MPIN must return 200 OK
	okBody, _ := json.Marshal(map[string]string{"mpin": "258014"})
	reqOk, _ := http.NewRequest(http.MethodDelete, server.URL+"/api/v1/auth/me", bytes.NewBuffer(okBody))
	reqOk.Header.Set("Authorization", "Bearer "+accessToken)
	reqOk.Header.Set("Content-Type", "application/json")
	respOk, err := client.Do(reqOk)
	require.NoError(t, err)
	assert.Equal(t, http.StatusOK, respOk.StatusCode)

	// 4. Subsequent request with the same JWT must be rejected (blacklisted JTI)
	reqMe, _ := http.NewRequest(http.MethodGet, server.URL+"/api/v1/auth/me", nil)
	reqMe.Header.Set("Authorization", "Bearer "+accessToken)
	respMe, err := client.Do(reqMe)
	require.NoError(t, err)
	assert.Equal(t, http.StatusUnauthorized, respMe.StatusCode)
}
