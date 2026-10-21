package config

import (
	"errors"
	"fmt"
	"os"
	"strconv"
	"time"

	"github.com/joho/godotenv"
)

type Config struct {
	Port                   string
	Environment            string
	DatabaseURL            string
	RedisURL               string
	RedisPassword          string
	JWTSecret              string
	AccessTokenTTL         time.Duration
	RefreshTokenTTL        time.Duration
	Argon2Memory           uint32
	Argon2Iterations       uint32
	Argon2Parallelism      uint8
	RateLimitRequestsPerMin int
}

func LoadConfig() (*Config, error) {
	// Try loading .env file if it exists (ignore error if not found in production)
	_ = godotenv.Load()

	cfg := &Config{
		Port:                   getEnv("PORT", "8080"),
		Environment:            getEnv("APP_ENV", "development"),
		DatabaseURL:            getEnv("DATABASE_URL", "postgres://postgres:postgres@localhost:5432/finance_tracker?sslmode=disable"),
		RedisURL:               getEnv("REDIS_URL", "localhost:6379"),
		RedisPassword:          getEnv("REDIS_PASSWORD", ""),
		JWTSecret:              getEnv("JWT_SECRET", "super-secret-production-grade-hmac-sha256-key-32-bytes-minimum!"),
		AccessTokenTTL:         getEnvDuration("ACCESS_TOKEN_TTL", 15*time.Minute),
		RefreshTokenTTL:        getEnvDuration("REFRESH_TOKEN_TTL", 30*24*time.Hour),
		Argon2Memory:           uint32(getEnvInt("ARGON2_MEMORY", 65536)), // 64 MB
		Argon2Iterations:       uint32(getEnvInt("ARGON2_ITERATIONS", 3)),
		Argon2Parallelism:      uint8(getEnvInt("ARGON2_PARALLELISM", 4)),
		RateLimitRequestsPerMin: getEnvInt("RATE_LIMIT_PER_MIN", 5),
	}

	if err := cfg.Validate(); err != nil {
		return nil, fmt.Errorf("config validation failed: %w", err)
	}

	return cfg, nil
}

func (c *Config) Validate() error {
	if c.Port == "" {
		return errors.New("PORT is required")
	}
	if c.DatabaseURL == "" {
		return errors.New("DATABASE_URL is required")
	}
	if len(c.JWTSecret) < 32 {
		return errors.New("JWT_SECRET must be at least 32 characters for HMAC-SHA256 security")
	}
	if c.Argon2Memory < 1024 {
		return errors.New("ARGON2_MEMORY must be at least 1024 KiB")
	}
	if c.Argon2Iterations < 1 {
		return errors.New("ARGON2_ITERATIONS must be at least 1")
	}
	if c.Argon2Parallelism < 1 {
		return errors.New("ARGON2_PARALLELISM must be at least 1")
	}
	return nil
}

func getEnv(key, defaultVal string) string {
	if val, ok := os.LookupEnv(key); ok && val != "" {
		return val
	}
	return defaultVal
}

func getEnvInt(key string, defaultVal int) int {
	if valStr, ok := os.LookupEnv(key); ok && valStr != "" {
		if val, err := strconv.Atoi(valStr); err == nil {
			return val
		}
	}
	return defaultVal
}

func getEnvDuration(key string, defaultVal time.Duration) time.Duration {
	if valStr, ok := os.LookupEnv(key); ok && valStr != "" {
		if val, err := time.ParseDuration(valStr); err == nil {
			return val
		}
	}
	return defaultVal
}
