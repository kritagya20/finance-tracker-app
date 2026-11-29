package usecase

import (
	"context"
	"crypto/rand"
	"crypto/sha256"
	"encoding/hex"
	"fmt"
	"math/big"
	"strings"
	"time"

	"github.com/google/uuid"
	"github.com/kritagyasingh/finance-tracker-backend/internal/auth/domain"
	"github.com/kritagyasingh/finance-tracker-backend/pkg/crypto"
	"github.com/kritagyasingh/finance-tracker-backend/pkg/validator"
)

type OTPUseCase struct {
	otpRepo      domain.OTPRepository
	notification domain.NotificationService
}

func NewOTPUseCase(
	otpRepo domain.OTPRepository,
	notification domain.NotificationService,
) *OTPUseCase {
	return &OTPUseCase{
		otpRepo:      otpRepo,
		notification: notification,
	}
}

// GenerateAndSendOTP generates a cryptographically secure 6-digit OTP, stores its SHA-256 hash, and dispatches it.
func (uc *OTPUseCase) GenerateAndSendOTP(ctx context.Context, identifier string, purpose domain.OTPPurpose) error {
	cleanIdentifier := strings.TrimSpace(identifier)

	// Validate whether identifier is email or mobile
	if strings.Contains(cleanIdentifier, "@") {
		if err := validator.ValidateEmail(cleanIdentifier); err != nil {
			return err
		}
		cleanIdentifier = strings.ToLower(cleanIdentifier)
	} else {
		normalizedPhone, err := validator.NormalizeAndValidatePhone(cleanIdentifier)
		if err != nil {
			return err
		}
		cleanIdentifier = normalizedPhone
	}

	// Generate 6-digit cryptographically random numeric code (100000 to 999999)
	n, err := rand.Int(rand.Reader, big.NewInt(900000))
	if err != nil {
		return fmt.Errorf("failed to generate random OTP: %w", err)
	}
	otpCode := fmt.Sprintf("%06d", n.Int64()+100000)

	// Compute SHA-256 hash of the OTP
	hashBytes := sha256.Sum256([]byte(otpCode))
	otpHash := hex.EncodeToString(hashBytes[:])

	now := time.Now().UTC()
	otpRecord := &domain.OTPVerification{
		ID:          uuid.New(),
		Identifier:  cleanIdentifier,
		OtpHash:     otpHash,
		Purpose:     purpose,
		Attempts:    0,
		MaxAttempts: 3,
		IsConsumed:  false,
		ExpiresAt:   now.Add(5 * time.Minute),
		CreatedAt:   now,
	}

	if err := uc.otpRepo.CreateOTP(ctx, otpRecord); err != nil {
		return err
	}

	if uc.notification != nil {
		if err := uc.notification.SendOTP(ctx, cleanIdentifier, otpCode, purpose); err != nil {
			return fmt.Errorf("failed to dispatch OTP notification: %w", err)
		}
	}

	return nil
}

// VerifyOTP verifies the input OTP against active challenges in constant time.
func (uc *OTPUseCase) VerifyOTP(ctx context.Context, identifier string, purpose domain.OTPPurpose, inputOtp string) error {
	cleanIdentifier := strings.TrimSpace(identifier)
	if strings.Contains(cleanIdentifier, "@") {
		cleanIdentifier = strings.ToLower(cleanIdentifier)
	} else {
		normalizedPhone, err := validator.NormalizeAndValidatePhone(cleanIdentifier)
		if err == nil {
			cleanIdentifier = normalizedPhone
		}
	}

	cleanOtp := strings.TrimSpace(inputOtp)
	if len(cleanOtp) != 6 {
		return domain.ErrInvalidOTP
	}

	record, err := uc.otpRepo.FindActiveOTP(ctx, cleanIdentifier, purpose)
	if err != nil {
		return domain.ErrOTPExpired
	}

	if record.Attempts >= record.MaxAttempts {
		_ = uc.otpRepo.MarkConsumed(ctx, record.ID)
		return domain.ErrOTPAttemptsExceeded
	}

	// Compute SHA-256 hash of input OTP
	hashBytes := sha256.Sum256([]byte(cleanOtp))
	inputHash := hex.EncodeToString(hashBytes[:])

	if !crypto.ConstantTimeCompareStrings(inputHash, record.OtpHash) {
		newAttempts, _ := uc.otpRepo.IncrementAttempts(ctx, record.ID)
		if newAttempts >= record.MaxAttempts {
			_ = uc.otpRepo.MarkConsumed(ctx, record.ID)
			return domain.ErrOTPAttemptsExceeded
		}
		return domain.ErrInvalidOTP
	}

	// Valid OTP: mark consumed
	return uc.otpRepo.MarkConsumed(ctx, record.ID)
}
