package validator

import (
	"errors"
	"regexp"
	"strconv"
)

var (
	mpinDigitsRegex = regexp.MustCompile(`^\d{6}$`)

	knownSequentialPatterns = map[string]bool{
		"012345": true, "123456": true, "234567": true, "345678": true,
		"456789": true, "987654": true, "876543": true, "765432": true,
		"654321": true, "543210": true,
	}
)

var (
	ErrMpinLength     = errors.New("MPIN must be of exactly 6 digits")
	ErrAllSameDigits  = errors.New("all digits cannot be the same (e.g. 111111)")
	ErrSequentialMpin = errors.New("sequential numbers or reverse sequential numbers are not allowed (e.g. 123456 or 654321)")
)

// ValidateMpinStrength validates that a 6-digit MPIN satisfies the 2 essential security rules:
// 1. All digits cannot be the same (e.g. 000000, 111111).
// 2. Sequential numbers (e.g. 123456) or reverse sequential numbers (e.g. 654321) are rejected.
// All other combinations (including patterns like 515151) are accepted for optimal UX.
func ValidateMpinStrength(mpin string) error {
	if !mpinDigitsRegex.MatchString(mpin) {
		return ErrMpinLength
	}

	// Rule 1: All Digits Identical Check (e.g. 000000, 111111, 999999)
	isAllSame := true
	for i := 1; i < len(mpin); i++ {
		if mpin[i] != mpin[0] {
			isAllSame = false
			break
		}
	}
	if isAllSame {
		return ErrAllSameDigits
	}

	// Rule 2: Sequential or Reverse Sequential Check
	if knownSequentialPatterns[mpin] {
		return ErrSequentialMpin
	}

	// Dynamic Sequential Check (Delta = +1 or -1 across all digits)
	isAsc := true
	isDesc := true
	for i := 1; i < len(mpin); i++ {
		prev, _ := strconv.Atoi(string(mpin[i-1]))
		curr, _ := strconv.Atoi(string(mpin[i]))
		if curr != prev+1 {
			isAsc = false
		}
		if curr != prev-1 {
			isDesc = false
		}
	}
	if isAsc || isDesc {
		return ErrSequentialMpin
	}

	return nil
}
