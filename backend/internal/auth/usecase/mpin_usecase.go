package usecase

import (
	"context"
	"errors"
	"strings"

	"github.com/google/uuid"
	"github.com/kritagyasingh/finance-tracker-backend/internal/auth/domain"
	"github.com/kritagyasingh/finance-tracker-backend/pkg/validator"
)

type MpinUseCase struct {
	userRepo  domain.UserRepository
	tokenRepo domain.TokenRepository
	otpRepo   domain.OTPRepository
	hasher    domain.HasherService
}

func NewMpinUseCase(
	userRepo domain.UserRepository,
	tokenRepo domain.TokenRepository,
	otpRepo domain.OTPRepository,
	hasher domain.HasherService,
) *MpinUseCase {
	return &MpinUseCase{
		userRepo:  userRepo,
		tokenRepo: tokenRepo,
		otpRepo:   otpRepo,
		hasher:    hasher,
	}
}

// ChangeMpin handles authenticated MPIN changes requiring step-up verification of the current MPIN.
func (uc *MpinUseCase) ChangeMpin(ctx context.Context, userID uuid.UUID, currentMpin, newMpin string) error {
	if currentMpin == newMpin {
		return domain.ErrSameAsCurrentMpin
	}

	if err := validator.ValidateMpinStrength(newMpin); err != nil {
		switch {
		case errors.Is(err, validator.ErrAllSameDigits):
			return domain.ErrAllSameDigits
		case errors.Is(err, validator.ErrSequentialMpin):
			return domain.ErrSequentialMpin
		default:
			return domain.ErrInvalidMpin
		}
	}

	user, err := uc.userRepo.FindByID(ctx, userID)
	if err != nil {
		return domain.ErrUserNotFound
	}

	// Verify current MPIN
	isValid, err := uc.hasher.Verify(currentMpin, user.MpinHash)
	if err != nil || !isValid {
		return domain.ErrInvalidCurrentMpin
	}

	// Generate new salt and compute hash
	salt, err := uc.hasher.GenerateSalt(16)
	if err != nil {
		return err
	}

	newHash, err := uc.hasher.Hash(newMpin, salt)
	if err != nil {
		return err
	}

	// Update in database
	if err := uc.userRepo.UpdateMpin(ctx, userID, newHash, salt); err != nil {
		return err
	}

	// Security requirement: Revoke all existing sessions when MPIN changes
	_ = uc.tokenRepo.RevokeAllUserTokens(ctx, userID)

	return nil
}

// ResetMpin resets the user's MPIN after verified OTP challenge.
func (uc *MpinUseCase) ResetMpin(ctx context.Context, identifier, otp, newMpin string) error {
	cleanIdentifier := strings.TrimSpace(identifier)

	if err := validator.ValidateMpinStrength(newMpin); err != nil {
		switch {
		case errors.Is(err, validator.ErrAllSameDigits):
			return domain.ErrAllSameDigits
		case errors.Is(err, validator.ErrSequentialMpin):
			return domain.ErrSequentialMpin
		default:
			return domain.ErrInvalidMpin
		}
	}

	// Verify active OTP
	otpUseCase := NewOTPUseCase(uc.otpRepo, nil)
	if err := otpUseCase.VerifyOTP(ctx, cleanIdentifier, domain.OTPPurposeResetMpin, otp); err != nil {
		return err
	}

	// Lookup user by email or mobile
	var user *domain.User
	var err error
	if strings.Contains(cleanIdentifier, "@") {
		user, err = uc.userRepo.FindByEmail(ctx, strings.ToLower(cleanIdentifier))
	} else {
		normalizedPhone, normErr := validator.NormalizeAndValidatePhone(cleanIdentifier)
		if normErr == nil {
			cleanIdentifier = normalizedPhone
		}
		user, err = uc.userRepo.FindByMobile(ctx, cleanIdentifier)
	}

	if err != nil || user == nil {
		return domain.ErrUserNotFound
	}

	// Generate new salt and compute hash
	salt, err := uc.hasher.GenerateSalt(16)
	if err != nil {
		return err
	}

	newHash, err := uc.hasher.Hash(newMpin, salt)
	if err != nil {
		return err
	}

	if err := uc.userRepo.UpdateMpin(ctx, user.ID, newHash, salt); err != nil {
		return err
	}

	// Invalidate all tokens across all devices
	_ = uc.tokenRepo.RevokeAllUserTokens(ctx, user.ID)

	return nil
}

// DeleteAccount verifies the active MPIN, revokes all sessions, and permanently deletes the user account.
func (uc *MpinUseCase) DeleteAccount(ctx context.Context, userID uuid.UUID, mpin string) error {
	user, err := uc.userRepo.FindByID(ctx, userID)
	if err != nil {
		return domain.ErrUserNotFound
	}
	isValid, err := uc.hasher.Verify(strings.TrimSpace(mpin), user.MpinHash)
	if err != nil || !isValid {
		return domain.ErrInvalidCurrentMpin
	}
	_ = uc.tokenRepo.RevokeAllUserTokens(ctx, userID)
	return uc.userRepo.Delete(ctx, userID)
}
