package validator

import (
	"errors"
	"regexp"
	"strings"
)

var (
	emailRegex = regexp.MustCompile(`^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$`)
	digitsOnly = regexp.MustCompile(`\D`)
)

// ValidateEmail validates an email address against the RFC 5322 regex pattern.
func ValidateEmail(email string) error {
	trimmed := strings.TrimSpace(email)
	if trimmed == "" {
		return errors.New("email address is required")
	}
	if !emailRegex.MatchString(trimmed) {
		return errors.New("invalid email address format")
	}
	return nil
}

// NormalizeAndValidatePhone sanitizes mobile numbers, extracts the core 10 digits,
// validates the Indian telecom prefix (6-9), and returns standard E.164 (+91{10_digits}).
func NormalizeAndValidatePhone(phone string) (string, error) {
	trimmed := strings.TrimSpace(phone)
	if trimmed == "" {
		return "", errors.New("mobile number is required")
	}

	// Strip all non-digit characters
	rawDigits := digitsOnly.ReplaceAllString(trimmed, "")

	// Handle country code +91 or 91 with 12 digits total
	if strings.HasPrefix(rawDigits, "91") && len(rawDigits) == 12 {
		rawDigits = rawDigits[2:]
	} else if strings.HasPrefix(rawDigits, "0") && len(rawDigits) == 11 {
		// Handle trunk zero (e.g. 09876543210)
		rawDigits = rawDigits[1:]
	}

	if len(rawDigits) != 10 {
		return "", errors.New("mobile number must be exactly 10 digits")
	}

	// Must begin with 6, 7, 8, or 9
	firstDigit := rawDigits[0]
	if firstDigit != '6' && firstDigit != '7' && firstDigit != '8' && firstDigit != '9' {
		return "", errors.New("mobile number must start with 9, 8, 7, or 6")
	}

	// Return canonical E.164
	return "+91" + rawDigits, nil
}
