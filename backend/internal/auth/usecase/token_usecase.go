package usecase

import (
	"context"
	"crypto/sha256"
	"encoding/hex"
	"strings"
	"time"

	"github.com/google/uuid"
	"github.com/kritagyasingh/finance-tracker-backend/internal/auth/domain"
)

type TokenUseCase struct {
	tokenRepo    domain.TokenRepository
	userRepo     domain.UserRepository
	tokenService domain.TokenService
}

func NewTokenUseCase(
	tokenRepo domain.TokenRepository,
	userRepo domain.UserRepository,
	tokenService domain.TokenService,
) *TokenUseCase {
	return &TokenUseCase{
		tokenRepo:    tokenRepo,
		userRepo:     userRepo,
		tokenService: tokenService,
	}
}

// RotateTokens rotates an active refresh token, detecting reuse anomalies.
func (uc *TokenUseCase) RotateTokens(
	ctx context.Context,
	rawRefreshToken string,
	userAgent *string,
	ipAddress *string,
) (*domain.TokenPair, error) {
	cleanToken := strings.TrimSpace(rawRefreshToken)
	if cleanToken == "" {
		return nil, domain.ErrInvalidToken
	}

	// Compute SHA-256 hash of incoming refresh token
	hashBytes := sha256.Sum256([]byte(cleanToken))
	tokenHash := hex.EncodeToString(hashBytes[:])

	tokenRecord, err := uc.tokenRepo.FindByTokenHash(ctx, tokenHash)
	if err != nil {
		return nil, domain.ErrInvalidToken
	}

	// Token Reuse Anomaly Detection:
	// If a revoked token is presented, someone may have stolen the token!
	// Invalidate the ENTIRE token family immediately.
	if tokenRecord.IsRevoked {
		_ = uc.tokenRepo.RevokeTokenFamily(ctx, tokenRecord.TokenFamily)
		return nil, domain.ErrCompromisedTokenFamily
	}

	// Check expiration
	now := time.Now().UTC()
	if tokenRecord.ExpiresAt.Before(now) {
		return nil, domain.ErrTokenExpired
	}

	// Revoke the current token
	if err := uc.tokenRepo.RevokeToken(ctx, tokenRecord.ID); err != nil {
		return nil, err
	}

	// Fetch user details
	user, err := uc.userRepo.FindByID(ctx, tokenRecord.UserID)
	if err != nil {
		return nil, domain.ErrUserNotFound
	}

	// Generate new access token
	accessToken, accessExp, err := uc.tokenService.GenerateAccessToken(user)
	if err != nil {
		return nil, err
	}

	// Generate new refresh token within the same token family
	newRawSecret, newTokenHash, err := uc.tokenService.GenerateRefreshTokenSecret()
	if err != nil {
		return nil, err
	}

	newRefreshToken := &domain.RefreshToken{
		ID:          uuid.New(),
		UserID:      user.ID,
		TokenFamily: tokenRecord.TokenFamily, // Keep the same family
		TokenHash:   newTokenHash,
		IsRevoked:   false,
		ExpiresAt:   now.Add(30 * 24 * time.Hour),
		UserAgent:   userAgent,
		IPAddress:   ipAddress,
		CreatedAt:   now,
	}

	if err := uc.tokenRepo.SaveToken(ctx, newRefreshToken); err != nil {
		return nil, err
	}

	return &domain.TokenPair{
		AccessToken:  accessToken,
		RefreshToken: newRawSecret,
		ExpiresAt:    accessExp,
		TokenType:    "Bearer",
	}, nil
}

// RevokeSession revokes a single active session matching the refresh token.
func (uc *TokenUseCase) RevokeSession(ctx context.Context, rawRefreshToken string) error {
	cleanToken := strings.TrimSpace(rawRefreshToken)
	if cleanToken == "" {
		return nil
	}

	hashBytes := sha256.Sum256([]byte(cleanToken))
	tokenHash := hex.EncodeToString(hashBytes[:])

	tokenRecord, err := uc.tokenRepo.FindByTokenHash(ctx, tokenHash)
	if err != nil {
		return nil // idempotent logout
	}

	return uc.tokenRepo.RevokeToken(ctx, tokenRecord.ID)
}

// RevokeAllSessions revokes all sessions for a user (security event).
func (uc *TokenUseCase) RevokeAllSessions(ctx context.Context, userID uuid.UUID) error {
	return uc.tokenRepo.RevokeAllUserTokens(ctx, userID)
}
