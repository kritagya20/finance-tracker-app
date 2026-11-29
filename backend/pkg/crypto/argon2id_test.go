package crypto

import (
	"testing"

	"github.com/stretchr/testify/assert"
)

func TestArgon2idHasher_HashAndVerify(t *testing.T) {
	// Using lighter parameters for fast unit tests
	testParams := &Argon2idParams{
		Memory:      1024,
		Iterations:  1,
		Parallelism: 1,
		KeyLength:   32,
		SaltLength:  16,
	}
	hasher := NewArgon2idHasher(testParams)

	salt, err := hasher.GenerateSalt(16)
	assert.NoError(t, err)
	assert.Len(t, salt, 16)

	mpin := "849201"

	encodedHash, err := hasher.Hash(mpin, salt)
	assert.NoError(t, err)
	assert.NotEmpty(t, encodedHash)
	assert.Contains(t, encodedHash, "$argon2id$v=19$")

	// Test correct MPIN verification
	valid, err := hasher.Verify(mpin, encodedHash)
	assert.NoError(t, err)
	assert.True(t, valid)

	// Test incorrect MPIN verification
	invalid, err := hasher.Verify("123456", encodedHash)
	assert.NoError(t, err)
	assert.False(t, invalid)
}

func TestArgon2idHasher_DifferentSaltsDifferentHashes(t *testing.T) {
	testParams := &Argon2idParams{
		Memory:      1024,
		Iterations:  1,
		Parallelism: 1,
		KeyLength:   32,
		SaltLength:  16,
	}
	hasher := NewArgon2idHasher(testParams)

	mpin := "482915"

	salt1, _ := hasher.GenerateSalt(16)
	salt2, _ := hasher.GenerateSalt(16)

	hash1, err1 := hasher.Hash(mpin, salt1)
	hash2, err2 := hasher.Hash(mpin, salt2)

	assert.NoError(t, err1)
	assert.NoError(t, err2)
	assert.NotEqual(t, hash1, hash2)
}
