package jwt

import (
	"crypto/rand"
	"crypto/sha256"
	"encoding/hex"
	"errors"
	"fmt"
	"time"

	"github.com/golang-jwt/jwt/v5"
	"github.com/google/uuid"
	"github.com/kritagyasingh/finance-tracker-backend/internal/auth/domain"
)

type JWTClaims struct {
	UserID uuid.UUID `json:"user_id"`
	Email  string    `json:"email"`
	Mobile string    `json:"mobile"`
	Role   string    `json:"role"`
	jwt.RegisteredClaims
}

type TokenService struct {
	secretKey      []byte
	accessTokenTTL time.Duration
}

func NewTokenService(secretKey string, accessTokenTTL time.Duration) *TokenService {
	return &TokenService{
		secretKey:      []byte(secretKey),
		accessTokenTTL: accessTokenTTL,
	}
}

// GenerateAccessToken signs an asymmetric or HMAC-SHA256 JWT access token with a 15-minute TTL.
func (s *TokenService) GenerateAccessToken(user *domain.User) (string, time.Time, error) {
	now := time.Now().UTC()
	expiresAt := now.Add(s.accessTokenTTL)
	jti := uuid.New().String()

	claims := &JWTClaims{
		UserID: user.ID,
		Email:  user.Email,
		Mobile: user.Mobile,
		Role:   "user",
		RegisteredClaims: jwt.RegisteredClaims{
			Subject:   user.ID.String(),
			Issuer:    "finance-tracker-backend",
			Audience:  jwt.ClaimStrings{"finance-tracker-app"},
			ExpiresAt: jwt.NewNumericDate(expiresAt),
			IssuedAt:  jwt.NewNumericDate(now),
			NotBefore: jwt.NewNumericDate(now),
			ID:        jti,
		},
	}

	token := jwt.NewWithClaims(jwt.SigningMethodHS256, claims)
	tokenStr, err := token.SignedString(s.secretKey)
	if err != nil {
		return "", time.Time{}, fmt.Errorf("failed to sign access token: %w", err)
	}

	return tokenStr, expiresAt, nil
}

// ValidateAccessToken parses and validates a signed JWT token string.
func (s *TokenService) ValidateAccessToken(tokenStr string) (*domain.Claims, error) {
	token, err := jwt.ParseWithClaims(tokenStr, &JWTClaims{}, func(t *jwt.Token) (interface{}, error) {
		if _, ok := t.Method.(*jwt.SigningMethodHMAC); !ok {
			return nil, fmt.Errorf("unexpected signing method: %v", t.Header["alg"])
		}
		return s.secretKey, nil
	})

	if err != nil {
		if errors.Is(err, jwt.ErrTokenExpired) {
			return nil, domain.ErrTokenExpired
		}
		return nil, domain.ErrInvalidToken
	}

	claims, ok := token.Claims.(*JWTClaims)
	if !ok || !token.Valid {
		return nil, domain.ErrInvalidToken
	}

	return &domain.Claims{
		UserID: claims.UserID,
		Email:  claims.Email,
		Mobile: claims.Mobile,
		Role:   claims.Role,
		JTI:    claims.ID,
	}, nil
}

// GenerateRefreshTokenSecret creates a 32-byte cryptographically secure random secret,
// returning the raw secret (for the client) and its hex-encoded SHA-256 hash (for the database).
func (s *TokenService) GenerateRefreshTokenSecret() (rawSecret string, tokenHash string, err error) {
	randomBytes := make([]byte, 32)
	if _, err := rand.Read(randomBytes); err != nil {
		return "", "", fmt.Errorf("failed to generate random token bytes: %w", err)
	}

	rawSecret = hex.EncodeToString(randomBytes)
	hashBytes := sha256.Sum256([]byte(rawSecret))
	tokenHash = hex.EncodeToString(hashBytes[:])

	return rawSecret, tokenHash, nil
}

// HashRefreshTokenSecret computes the SHA-256 hash of an incoming raw refresh token secret.
func HashRefreshTokenSecret(rawSecret string) string {
	hashBytes := sha256.Sum256([]byte(rawSecret))
	return hex.EncodeToString(hashBytes[:])
}
