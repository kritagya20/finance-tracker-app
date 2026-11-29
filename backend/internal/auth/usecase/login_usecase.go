package usecase

import (
	"context"
	"strings"
	"time"

	"github.com/google/uuid"
	"github.com/kritagyasingh/finance-tracker-backend/internal/auth/domain"
	"github.com/kritagyasingh/finance-tracker-backend/pkg/validator"
)

type LoginRequest struct {
	Email     string  `json:"email"`
	Mobile    string  `json:"mobile"`
	Mpin      string  `json:"mpin"`
	UserAgent *string `json:"user_agent,omitempty"`
	IPAddress *string `json:"ip_address,omitempty"`
}

type LoginResponse struct {
	User   *domain.User      `json:"user"`
	Tokens *domain.TokenPair `json:"tokens"`
}

type LoginUseCase struct {
	userRepo     domain.UserRepository
	tokenRepo    domain.TokenRepository
	hasher       domain.HasherService
	tokenService domain.TokenService
}

func NewLoginUseCase(
	userRepo domain.UserRepository,
	tokenRepo domain.TokenRepository,
	hasher domain.HasherService,
	tokenService domain.TokenService,
) *LoginUseCase {
	return &LoginUseCase{
		userRepo:     userRepo,
		tokenRepo:    tokenRepo,
		hasher:       hasher,
		tokenService: tokenService,
	}
}

// Dummy hash used for constant-time comparison when user does not exist to prevent account enumeration.
const dummyArgon2idHash = "$argon2id$v=19$m=65536,t=3,p=4$dGVzdHNhbHQxMjM0NTY3OA$77I7n0w848kX5l1w6N5K+z0gP1vL0u9O2k7R+x3T5yU"

func (uc *LoginUseCase) Execute(ctx context.Context, req LoginRequest) (*LoginResponse, error) {
	// MPIN must be exactly 6 digits
	if len(req.Mpin) != 6 {
		return nil, domain.ErrInvalidMpin
	}

	cleanEmail := strings.ToLower(strings.TrimSpace(req.Email))
	cleanPhone := strings.TrimSpace(req.Mobile)

	var user *domain.User
	var err error

	// Dual credentials support: if both provided, verify both match the same user
	if cleanEmail != "" && cleanPhone != "" {
		normalizedPhone, normErr := validator.NormalizeAndValidatePhone(cleanPhone)
		if normErr == nil {
			cleanPhone = normalizedPhone
		}
		user, err = uc.userRepo.FindByEmailAndMobile(ctx, cleanEmail, cleanPhone)
	} else if cleanEmail != "" {
		user, err = uc.userRepo.FindByEmail(ctx, cleanEmail)
	} else if cleanPhone != "" {
		normalizedPhone, normErr := validator.NormalizeAndValidatePhone(cleanPhone)
		if normErr == nil {
			cleanPhone = normalizedPhone
		}
		user, err = uc.userRepo.FindByMobile(ctx, cleanPhone)
	} else {
		return nil, domain.ErrInvalidCredentials
	}

	// Timing attack prevention: if user is nil, compute dummy verify and return ErrInvalidCredentials
	if err != nil || user == nil {
		_, _ = uc.hasher.Verify(req.Mpin, dummyArgon2idHash)
		return nil, domain.ErrInvalidCredentials
	}

	// Check if account is locked
	now := time.Now().UTC()
	if user.LockedUntil != nil && user.LockedUntil.After(now) {
		return nil, domain.ErrAccountLocked
	}

	// Verify MPIN using Argon2id
	isValid, err := uc.hasher.Verify(req.Mpin, user.MpinHash)
	if err != nil || !isValid {
		failedCount, incErr := uc.userRepo.IncrementFailedAttempts(ctx, user.ID)
		if incErr == nil && failedCount >= 5 {
			lockUntil := now.Add(15 * time.Minute)
			_ = uc.userRepo.LockAccount(ctx, user.ID, lockUntil)
			return nil, domain.ErrAccountLocked
		}
		return nil, domain.ErrInvalidCredentials
	}

	// Credentials valid: reset failed attempts counter
	_ = uc.userRepo.ResetFailedAttempts(ctx, user.ID)

	// Issue new token pair with a new token family
	accessToken, accessExp, err := uc.tokenService.GenerateAccessToken(user)
	if err != nil {
		return nil, err
	}

	rawRefreshSecret, tokenHash, err := uc.tokenService.GenerateRefreshTokenSecret()
	if err != nil {
		return nil, err
	}

	tokenFamily := uuid.New()
	refreshToken := &domain.RefreshToken{
		ID:          uuid.New(),
		UserID:      user.ID,
		TokenFamily: tokenFamily,
		TokenHash:   tokenHash,
		IsRevoked:   false,
		ExpiresAt:   now.Add(30 * 24 * time.Hour),
		UserAgent:   req.UserAgent,
		IPAddress:   req.IPAddress,
		CreatedAt:   now,
	}

	if err := uc.tokenRepo.SaveToken(ctx, refreshToken); err != nil {
		return nil, err
	}

	tokens := &domain.TokenPair{
		AccessToken:  accessToken,
		RefreshToken: rawRefreshSecret,
		ExpiresAt:    accessExp,
		TokenType:    "Bearer",
	}

	return &LoginResponse{
		User:   user,
		Tokens: tokens,
	}, nil
}
