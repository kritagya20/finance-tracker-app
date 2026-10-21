package domain

import "errors"

var (
	ErrInvalidName            = errors.New("name must be at least 2 characters")
	ErrUserNotFound           = errors.New("user not found")
	ErrDuplicateEmail         = errors.New("account with this email already exists")
	ErrDuplicateMobile        = errors.New("account with this mobile number already exists")
	ErrInvalidCredentials     = errors.New("invalid email/mobile or MPIN")
	ErrAccountLocked          = errors.New("account is temporarily locked due to excessive failed attempts")
	ErrInvalidMpin            = errors.New("invalid MPIN format or strength")
	ErrWeakMpin               = errors.New("MPIN does not meet bank-grade security standards")
	ErrAllSameDigits          = errors.New("all digits cannot be the same (e.g. 111111)")
	ErrSequentialMpin         = errors.New("sequential numbers or reverse sequential numbers are not allowed (e.g. 123456 or 654321)")
	ErrInvalidCurrentMpin     = errors.New("current MPIN is incorrect")
	ErrSameAsCurrentMpin      = errors.New("new MPIN must be different from current MPIN")
	ErrInvalidOTP             = errors.New("invalid verification code")
	ErrOTPExpired             = errors.New("verification code has expired")
	ErrOTPAttemptsExceeded    = errors.New("maximum verification attempts exceeded")
	ErrInvalidToken           = errors.New("invalid or malformed authorization token")
	ErrTokenExpired           = errors.New("authorization token has expired")
	ErrTokenRevoked           = errors.New("authorization token has been revoked")
	ErrCompromisedTokenFamily = errors.New("security anomaly detected: revoked token reuse, all sessions invalidated")
	ErrRateLimitExceeded      = errors.New("rate limit exceeded, please try again later")
	ErrBiometricVerifyFailed  = errors.New("biometric assertion verification failed")
	ErrAuthenticatorCloned    = errors.New("authenticator cloning anomaly detected")
)
