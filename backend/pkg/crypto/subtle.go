package crypto

import "crypto/subtle"

// ConstantTimeCompareStrings compares two strings in constant time to prevent side-channel timing attacks.
func ConstantTimeCompareStrings(a, b string) bool {
	return subtle.ConstantTimeCompare([]byte(a), []byte(b)) == 1
}

// ConstantTimeCompareBytes compares two byte slices in constant time.
func ConstantTimeCompareBytes(a, b []byte) bool {
	return subtle.ConstantTimeCompare(a, b) == 1
}
