package crypto

import (
	"crypto/rand"
	"encoding/base64"
	"errors"
	"fmt"
	"strconv"
	"strings"

	"golang.org/x/crypto/argon2"
)

type Argon2idParams struct {
	Memory      uint32
	Iterations  uint32
	Parallelism uint8
	KeyLength   uint32
	SaltLength  uint32
}

var DefaultArgon2idParams = Argon2idParams{
	Memory:      64 * 1024, // 64 MB (65536 KiB)
	Iterations:  3,
	Parallelism: 4,
	KeyLength:   32,
	SaltLength:  16,
}

type Argon2idHasher struct {
	params Argon2idParams
}

func NewArgon2idHasher(params *Argon2idParams) *Argon2idHasher {
	if params == nil {
		p := DefaultArgon2idParams
		params = &p
	}
	return &Argon2idHasher{params: *params}
}

// GenerateSalt creates a cryptographically secure random byte slice of specified length.
func (h *Argon2idHasher) GenerateSalt(length int) ([]byte, error) {
	if length <= 0 {
		length = int(h.params.SaltLength)
	}
	salt := make([]byte, length)
	if _, err := rand.Read(salt); err != nil {
		return nil, fmt.Errorf("failed to generate random salt: %w", err)
	}
	return salt, nil
}

// Hash derives an Argon2id hash from the plaintext MPIN and salt, returning a standard encoded string.
func (h *Argon2idHasher) Hash(mpin string, salt []byte) (string, error) {
	if len(salt) == 0 {
		var err error
		salt, err = h.GenerateSalt(int(h.params.SaltLength))
		if err != nil {
			return "", err
		}
	}

	hash := argon2.IDKey([]byte(mpin), salt, h.params.Iterations, h.params.Memory, h.params.Parallelism, h.params.KeyLength)

	b64Salt := base64.RawStdEncoding.EncodeToString(salt)
	b64Hash := base64.RawStdEncoding.EncodeToString(hash)

	// Format: $argon2id$v=19$m=65536,t=3,p=4$<b64Salt>$<b64Hash>
	encoded := fmt.Sprintf("$argon2id$v=%d$m=%d,t=%d,p=%d$%s$%s",
		argon2.Version, h.params.Memory, h.params.Iterations, h.params.Parallelism, b64Salt, b64Hash)

	return encoded, nil
}

// Verify decodes the stored hash string, extracts salt & parameters, and verifies in constant time.
func (h *Argon2idHasher) Verify(mpin, encodedHash string) (bool, error) {
	vals := strings.Split(encodedHash, "$")
	if len(vals) != 6 {
		return false, errors.New("invalid encoded hash format")
	}

	if vals[1] != "argon2id" {
		return false, errors.New("incompatible hash algorithm: expected argon2id")
	}

	var version int
	if _, err := fmt.Sscanf(vals[2], "v=%d", &version); err != nil {
		return false, fmt.Errorf("malformed hash version: %w", err)
	}
	if version != argon2.Version {
		return false, errors.New("incompatible argon2 version")
	}

	var memory uint32
	var iterations uint32
	var parallelism uint8

	params := strings.Split(vals[3], ",")
	if len(params) != 3 {
		return false, errors.New("malformed hash parameter segment")
	}

	for _, p := range params {
		kv := strings.Split(p, "=")
		if len(kv) != 2 {
			continue
		}
		switch kv[0] {
		case "m":
			m, err := strconv.ParseUint(kv[1], 10, 32)
			if err != nil {
				return false, err
			}
			memory = uint32(m)
		case "t":
			t, err := strconv.ParseUint(kv[1], 10, 32)
			if err != nil {
				return false, err
			}
			iterations = uint32(t)
		case "p":
			pr, err := strconv.ParseUint(kv[1], 10, 8)
			if err != nil {
				return false, err
			}
			parallelism = uint8(pr)
		}
	}

	salt, err := base64.RawStdEncoding.DecodeString(vals[4])
	if err != nil {
		return false, fmt.Errorf("failed to decode salt: %w", err)
	}

	storedHash, err := base64.RawStdEncoding.DecodeString(vals[5])
	if err != nil {
		return false, fmt.Errorf("failed to decode hash: %w", err)
	}

	comparisonHash := argon2.IDKey([]byte(mpin), salt, iterations, memory, parallelism, uint32(len(storedHash)))

	return ConstantTimeCompareBytes(storedHash, comparisonHash), nil
}
