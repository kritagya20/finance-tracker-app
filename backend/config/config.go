package config

import (
	"errors"
	"fmt"
	"os"
	"strconv"
	"strings"
	"time"

	"github.com/joho/godotenv"
)

const DefaultDevJWTSecret = "super-secret-production-grade-hmac-sha256-key-32-bytes-minimum!"

type Config struct {
	Port                    string
	Environment             string
	DatabaseURL             string
	RedisURL                string
	RedisPassword           string
	JWTSecret               string
	AccessTokenTTL          time.Duration
	RefreshTokenTTL         time.Duration
	Argon2Memory            uint32
	Argon2Iterations        uint32
	Argon2Parallelism       uint8
	RateLimitRequestsPerMin int
	OTPProvider             string
	EmailFrom               string
	ResendAPIKey            string
	SMTPHost                string
	SMTPPort                string
	SMTPUser                string
	SMTPPass                string
	CORSAllowedOrigins      []string
	LogFilePath             string
	LogLevel                string
	LogMaxSizeMB            int
	LogMaxBackups           int
	LogMaxAgeDays           int
}

func LoadConfig() (*Config, error) {
	// Try loading .env file if it exists (ignore error if not found in production)
	_ = godotenv.Load()

	defaultCORS := []string{
		"http://localhost:5173",
		"http://localhost:3000",
		"http://localhost:8081",
		"http://127.0.0.1:5173",
		"http://127.0.0.1:3000",
		"http://127.0.0.1:8081",
	}

	cfg := &Config{
		Port:                    getEnv("PORT", "8080"),
		Environment:             getEnv("APP_ENV", "development"),
		DatabaseURL:             getEnv("DATABASE_URL", "postgres://postgres:postgres@localhost:5432/finance_tracker?sslmode=disable"),
		RedisURL:                getEnv("REDIS_URL", "localhost:6379"),
		RedisPassword:           getEnv("REDIS_PASSWORD", ""),
		JWTSecret:               getEnv("JWT_SECRET", DefaultDevJWTSecret),
		AccessTokenTTL:          getEnvDuration("ACCESS_TOKEN_TTL", 15*time.Minute),
		RefreshTokenTTL:         getEnvDuration("REFRESH_TOKEN_TTL", 30*24*time.Hour),
		Argon2Memory:            uint32(getEnvInt("ARGON2_MEMORY", 65536)), // 64 MB
		Argon2Iterations:        uint32(getEnvInt("ARGON2_ITERATIONS", 3)),
		Argon2Parallelism:       uint8(getEnvInt("ARGON2_PARALLELISM", 4)),
		RateLimitRequestsPerMin: getEnvInt("RATE_LIMIT_PER_MIN", 5),
		OTPProvider:             strings.ToLower(getEnv("OTP_PROVIDER", "console")),
		EmailFrom:               getEnv("EMAIL_FROM", "Ledger Finance <no-reply@financetracker.local>"),
		ResendAPIKey:            getEnv("RESEND_API_KEY", ""),
		SMTPHost:                getEnv("SMTP_HOST", ""),
		SMTPPort:                getEnv("SMTP_PORT", "587"),
		SMTPUser:                getEnv("SMTP_USER", ""),
		SMTPPass:                getEnv("SMTP_PASS", ""),
		CORSAllowedOrigins:      getEnvCSV("CORS_ALLOWED_ORIGINS", defaultCORS),
		LogFilePath:             getEnv("LOG_FILE", "logs/api.log"),
		LogLevel:                getEnv("LOG_LEVEL", "info"),
		LogMaxSizeMB:            getEnvInt("LOG_MAX_SIZE_MB", 50),
		LogMaxBackups:           getEnvInt("LOG_MAX_BACKUPS", 14),
		LogMaxAgeDays:           getEnvInt("LOG_MAX_AGE_DAYS", 30),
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

	switch strings.ToLower(strings.TrimSpace(c.OTPProvider)) {
	case "", "console", "resend", "smtp":
	default:
		return fmt.Errorf("unsupported OTP_PROVIDER %q (must be console, resend, or smtp)", c.OTPProvider)
	}

	if strings.EqualFold(c.Environment, "production") {
		if c.JWTSecret == DefaultDevJWTSecret {
			return errors.New("JWT_SECRET must not use the default development key in production")
		}
		provider := strings.ToLower(strings.TrimSpace(c.OTPProvider))
		if provider == "" || provider == "console" {
			return errors.New("OTP_PROVIDER=console is forbidden in production; configure resend or smtp")
		}
		if provider == "resend" && strings.TrimSpace(c.ResendAPIKey) == "" {
			return errors.New("RESEND_API_KEY is required in production when OTP_PROVIDER=resend")
		}
		if provider == "smtp" && strings.TrimSpace(c.SMTPHost) == "" {
			return errors.New("SMTP_HOST is required in production when OTP_PROVIDER=smtp")
		}
		if len(c.CORSAllowedOrigins) == 0 {
			return errors.New("CORS_ALLOWED_ORIGINS must not be empty in production")
		}
		for _, orig := range c.CORSAllowedOrigins {
			if strings.TrimSpace(orig) == "*" {
				return errors.New("wildcard '*' CORS origin is forbidden in production")
			}
		}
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

func getEnvCSV(key string, defaultVal []string) []string {
	if valStr, ok := os.LookupEnv(key); ok && strings.TrimSpace(valStr) != "" {
		parts := strings.Split(valStr, ",")
		out := make([]string, 0, len(parts))
		for _, p := range parts {
			if clean := strings.TrimSpace(p); clean != "" {
				out = append(out, clean)
			}
		}
		if len(out) > 0 {
			return out
		}
	}
	return defaultVal
}
