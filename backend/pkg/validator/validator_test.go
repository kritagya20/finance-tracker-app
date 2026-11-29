package validator

import (
	"testing"

	"github.com/stretchr/testify/assert"
)

func TestValidateEmail(t *testing.T) {
	assert.NoError(t, ValidateEmail("john.doe@example.com"))
	assert.NoError(t, ValidateEmail("user+tag@gmail.com"))
	assert.NoError(t, ValidateEmail("test_123@sub.domain.co"))

	assert.Error(t, ValidateEmail(""))
	assert.Error(t, ValidateEmail("invalid-email"))
	assert.Error(t, ValidateEmail("@domain.com"))
	assert.Error(t, ValidateEmail("user@"))
}

func TestNormalizeAndValidatePhone(t *testing.T) {
	tests := []struct {
		input       string
		expected    string
		shouldError bool
	}{
		{input: "9876543210", expected: "+919876543210", shouldError: false},
		{input: "+91 98765 43210", expected: "+919876543210", shouldError: false},
		{input: "09876543210", expected: "+919876543210", shouldError: false},
		{input: "919876543210", expected: "+919876543210", shouldError: false},
		{input: "8123456789", expected: "+918123456789", shouldError: false},
		{input: "7123456789", expected: "+917123456789", shouldError: false},
		{input: "6123456789", expected: "+916123456789", shouldError: false},
		// Invalid formats
		{input: "5123456789", expected: "", shouldError: true}, // Invalid prefix 5
		{input: "12345", expected: "", shouldError: true},      // Short length
		{input: "987654321000", expected: "", shouldError: true}, // Too long
		{input: "", expected: "", shouldError: true},           // Empty
	}

	for _, tt := range tests {
		normalized, err := NormalizeAndValidatePhone(tt.input)
		if tt.shouldError {
			assert.Error(t, err, "expected error for input: %s", tt.input)
		} else {
			assert.NoError(t, err, "unexpected error for input: %s", tt.input)
			assert.Equal(t, tt.expected, normalized)
		}
	}
}

func TestValidateMpinStrength(t *testing.T) {
	// Valid MPINs (including repetitive combinations for friendly UX)
	assert.NoError(t, ValidateMpinStrength("849201"))
	assert.NoError(t, ValidateMpinStrength("482915"))
	assert.NoError(t, ValidateMpinStrength("951753"))
	assert.NoError(t, ValidateMpinStrength("739104"))
	assert.NoError(t, ValidateMpinStrength("515151")) // 515151 is now allowed!
	assert.NoError(t, ValidateMpinStrength("121212")) // 121212 is now allowed!

	// Length checks
	assert.Equal(t, ErrMpinLength, ValidateMpinStrength("12345"))
	assert.Equal(t, ErrMpinLength, ValidateMpinStrength("1234567"))
	assert.Equal(t, ErrMpinLength, ValidateMpinStrength("abcdef"))

	// Rule 1: All identical digits rejected
	assert.Equal(t, ErrAllSameDigits, ValidateMpinStrength("000000"))
	assert.Equal(t, ErrAllSameDigits, ValidateMpinStrength("111111"))
	assert.Equal(t, ErrAllSameDigits, ValidateMpinStrength("999999"))

	// Rule 2: Sequential numbers & reverse sequential numbers rejected
	assert.Equal(t, ErrSequentialMpin, ValidateMpinStrength("012345"))
	assert.Equal(t, ErrSequentialMpin, ValidateMpinStrength("123456"))
	assert.Equal(t, ErrSequentialMpin, ValidateMpinStrength("234567"))
	assert.Equal(t, ErrSequentialMpin, ValidateMpinStrength("987654"))
	assert.Equal(t, ErrSequentialMpin, ValidateMpinStrength("654321"))
	assert.Equal(t, ErrSequentialMpin, ValidateMpinStrength("543210"))
}
