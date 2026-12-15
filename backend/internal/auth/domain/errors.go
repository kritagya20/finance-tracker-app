package domain

import "errors"

var (
	ErrInvalidName            = errors.New("Name must be at least 2 characters")
	ErrUserNotFound           = errors.New("Account not found")
	ErrDuplicateEmail         = errors.New("An account with this email already exists")
	ErrDuplicateMobile        = errors.New("An account with this mobile number already exists")
	ErrInvalidCredentials     = errors.New("Incorrect email, mobile, or MPIN")
	ErrAccountLocked          = errors.New("Too many failed attempts; please try again in 15 minutes")
	ErrInvalidMpin            = errors.New("MPIN must be 6 numeric digits")
	ErrWeakMpin               = errors.New("Please choose a stronger 6-digit MPIN")
	ErrAllSameDigits          = errors.New("MPIN digits cannot all be identical (e.g. 111111)")
	ErrSequentialMpin         = errors.New("Sequential MPINs are not allowed (e.g. 123456 or 654321)")
	ErrInvalidCurrentMpin     = errors.New("Current MPIN is incorrect")
	ErrSameAsCurrentMpin      = errors.New("New MPIN must differ from your current MPIN")
	ErrInvalidOTP             = errors.New("Invalid verification code")
	ErrOTPExpired             = errors.New("Verification code expired; please request a new one")
	ErrOTPAttemptsExceeded    = errors.New("Too many invalid codes; please request a new one")
	ErrInvalidToken           = errors.New("Session expired; please sign in again")
	ErrTokenExpired           = errors.New("Session expired; please sign in again")
	ErrTokenRevoked           = errors.New("Session revoked; please sign in again")
	ErrCompromisedTokenFamily = errors.New("All sessions were signed out for security; please sign in again")
	ErrRateLimitExceeded      = errors.New("Too many requests; please wait a moment and try again")
	ErrBiometricVerifyFailed  = errors.New("Biometric verification failed")
	ErrAuthenticatorCloned    = errors.New("Biometric device check failed; please sign in with MPIN")
)
