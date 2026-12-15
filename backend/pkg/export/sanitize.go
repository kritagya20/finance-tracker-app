package export

import (
	"fmt"
	"strings"
	"time"
	"unicode/utf8"
)

var istLocation = time.FixedZone("IST", 5*3600+30*60)

// FormatDateDDMMMYYYY formats a timestamp in IST as "02-Jan-2006" for bank-style statements.
func FormatDateDDMMMYYYY(t time.Time) string {
	return t.In(istLocation).Format("02-Jan-2006")
}

// SanitizeExcelText neutralizes CWE-1236 spreadsheet formula injection while cleaning control characters.
// Values starting with '=', '+', '-', '@', '\t', '\r', or '\n' are prefixed with a single quote
// so spreadsheet engines treat them strictly as literal text.
func SanitizeExcelText(input string, maxRunes int) string {
	cleaned := strings.ReplaceAll(input, "\x00", "")
	cleaned = strings.ReplaceAll(cleaned, "\r\n", " ")
	cleaned = strings.ReplaceAll(cleaned, "\n", " ")
	cleaned = strings.ReplaceAll(cleaned, "\r", " ")
	cleaned = strings.TrimSpace(cleaned)
	if cleaned == "" {
		return ""
	}

	if maxRunes > 0 && utf8.RuneCountInString(cleaned) > maxRunes {
		runes := []rune(cleaned)
		cleaned = string(runes[:maxRunes-3]) + "..."
	}

	first, _ := utf8.DecodeRuneInString(cleaned)
	switch first {
	case '=', '+', '-', '@', '\t', '\r', '\n':
		return "'" + cleaned
	}
	return cleaned
}

// SanitizePDFText cleans control characters and caps length for clean PDF table wrapping.
func SanitizePDFText(input string, maxRunes int) string {
	cleaned := strings.ReplaceAll(input, "\x00", "")
	cleaned = strings.ReplaceAll(cleaned, "\r\n", " ")
	cleaned = strings.ReplaceAll(cleaned, "\n", " ")
	cleaned = strings.ReplaceAll(cleaned, "\r", " ")
	cleaned = strings.ReplaceAll(cleaned, "\t", " ")
	cleaned = strings.TrimSpace(cleaned)
	if cleaned == "" {
		return ""
	}

	if maxRunes > 0 && utf8.RuneCountInString(cleaned) > maxRunes {
		runes := []rune(cleaned)
		cleaned = string(runes[:maxRunes-3]) + "..."
	}
	return cleaned
}

// FormatINR formats paise using the Indian numbering system with the Rupee symbol (e.g. "₹1,42,650.00").
func FormatINR(paise int64) string {
	neg := paise < 0
	if neg {
		paise = -paise
	}
	rupees := paise / 100
	frac := paise % 100
	formattedInt := formatIndianGrouping(rupees)
	if neg {
		return fmt.Sprintf("-₹%s.%02d", formattedInt, frac)
	}
	return fmt.Sprintf("₹%s.%02d", formattedInt, frac)
}

func formatIndianGrouping(n int64) string {
	s := fmt.Sprintf("%d", n)
	if len(s) <= 3 {
		return s
	}
	last3 := s[len(s)-3:]
	rest := s[:len(s)-3]
	var parts []string
	for len(rest) > 2 {
		parts = append([]string{rest[len(rest)-2:]}, parts...)
		rest = rest[:len(rest)-2]
	}
	if len(rest) > 0 {
		parts = append([]string{rest}, parts...)
	}
	return strings.Join(parts, ",") + "," + last3
}

// MaskEmail hides local-part characters for header display (e.g. "kr***@example.com").
func MaskEmail(email string) string {
	email = strings.TrimSpace(email)
	at := strings.IndexByte(email, '@')
	if at <= 0 {
		return ""
	}
	local := email[:at]
	domain := email[at:]
	if len(local) <= 2 {
		return local[:1] + "***" + domain
	}
	return local[:2] + "***" + domain
}

// MaskMobile masks middle digits of a phone number while keeping last 4 visible.
func MaskMobile(mobile string) string {
	mobile = strings.TrimSpace(mobile)
	if len(mobile) < 4 {
		return ""
	}
	tail := mobile[len(mobile)-4:]
	if strings.HasPrefix(mobile, "+91") {
		return "+91 ••••••" + tail
	}
	return "••••••" + tail
}

// MaskAccountLabel formats a human-readable account label with optional masking and zero DB IDs.
func MaskAccountLabel(name string, maskDigits *string, hideDigits bool) string {
	cleanName := strings.TrimSpace(name)
	if cleanName == "" {
		cleanName = "Account"
	}
	if hideDigits {
		return fmt.Sprintf("%s (••••)", cleanName)
	}
	if maskDigits != nil && strings.TrimSpace(*maskDigits) != "" {
		digits := strings.TrimSpace(*maskDigits)
		if len(digits) > 4 {
			digits = digits[len(digits)-4:]
		}
		return fmt.Sprintf("%s (••••%s)", cleanName, digits)
	}
	return cleanName
}
