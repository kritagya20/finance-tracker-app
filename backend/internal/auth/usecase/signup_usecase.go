package usecase

import (
	"context"
	"errors"
	"strings"
	"time"

	"github.com/google/uuid"
	"github.com/kritagyasingh/finance-tracker-backend/internal/auth/domain"
	"github.com/kritagyasingh/finance-tracker-backend/pkg/validator"
)

type SignupRequest struct {
	Name      string  `json:"name"`
	Email     string  `json:"email"`
	Mobile    string  `json:"mobile"`
	Mpin      string  `json:"mpin"`
	UserAgent *string `json:"user_agent,omitempty"`
	IPAddress *string `json:"ip_address,omitempty"`
}

type SignupResponse struct {
	User   *domain.User      `json:"user"`
	Tokens *domain.TokenPair `json:"tokens"`
}

type SignupUseCase struct {
	userRepo     domain.UserRepository
	tokenRepo    domain.TokenRepository
	hasher       domain.HasherService
	tokenService domain.TokenService
}

func NewSignupUseCase(
	userRepo domain.UserRepository,
	tokenRepo domain.TokenRepository,
	hasher domain.HasherService,
	tokenService domain.TokenService,
) *SignupUseCase {
	return &SignupUseCase{
		userRepo:     userRepo,
		tokenRepo:    tokenRepo,
		hasher:       hasher,
		tokenService: tokenService,
	}
}

func (uc *SignupUseCase) Execute(ctx context.Context, req SignupRequest) (*SignupResponse, error) {
	name := strings.TrimSpace(req.Name)
	if len(name) < 2 {
		return nil, domain.ErrInvalidName
	}

	if err := validator.ValidateEmail(req.Email); err != nil {
		return nil, err
	}
	cleanEmail := strings.ToLower(strings.TrimSpace(req.Email))

	cleanPhone, err := validator.NormalizeAndValidatePhone(req.Mobile)
	if err != nil {
		return nil, err
	}

	if err := validator.ValidateMpinStrength(req.Mpin); err != nil {
		switch {
		case errors.Is(err, validator.ErrAllSameDigits):
			return nil, domain.ErrAllSameDigits
		case errors.Is(err, validator.ErrSequentialMpin):
			return nil, domain.ErrSequentialMpin
		default:
			return nil, domain.ErrInvalidMpin
		}
	}

	// Pre-check duplicate accounts
	if existing, _ := uc.userRepo.FindByEmail(ctx, cleanEmail); existing != nil {
		return nil, domain.ErrDuplicateEmail
	}
	if existing, _ := uc.userRepo.FindByMobile(ctx, cleanPhone); existing != nil {
		return nil, domain.ErrDuplicateMobile
	}

	// Generate salt and compute Argon2id hash
	salt, err := uc.hasher.GenerateSalt(16)
	if err != nil {
		return nil, err
	}

	mpinHash, err := uc.hasher.Hash(req.Mpin, salt)
	if err != nil {
		return nil, err
	}

	userID := uuid.New()
	now := time.Now().UTC()
	user := &domain.User{
		ID:                  userID,
		Name:                name,
		Email:               cleanEmail,
		Mobile:              cleanPhone,
		MpinHash:            mpinHash,
		MpinSalt:            salt,
		IsActive:            true,
		IsVerified:          true,
		FailedLoginAttempts: 0,
		LockedUntil:         nil,
		CreatedAt:           now,
		UpdatedAt:           now,
	}

	if err := uc.userRepo.Create(ctx, user); err != nil {
		return nil, err
	}

	// Generate JWT Access Token
	accessToken, accessExp, err := uc.tokenService.GenerateAccessToken(user)
	if err != nil {
		return nil, err
	}

	// Generate Refresh Token secret and SHA-256 hash
	rawRefreshSecret, tokenHash, err := uc.tokenService.GenerateRefreshTokenSecret()
	if err != nil {
		return nil, err
	}

	tokenFamily := uuid.New()
	refreshToken := &domain.RefreshToken{
		ID:          uuid.New(),
		UserID:      userID,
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

	return &SignupResponse{
		User:   user,
		Tokens: tokens,
	}, nil
}
