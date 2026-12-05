package config

import (
	"os"
	"testing"
	"time"

	"github.com/stretchr/testify/assert"
)

func TestLoadConfig_Defaults(t *testing.T) {
	// Clean environment variables for test
	os.Unsetenv("PORT")
	os.Unsetenv("APP_ENV")
	os.Unsetenv("DATABASE_URL")
	os.Unsetenv("JWT_SECRET")
	os.Unsetenv("OTP_PROVIDER")

	cfg, err := LoadConfig()
	assert.NoError(t, err)
	assert.NotNil(t, cfg)

	assert.Equal(t, "8080", cfg.Port)
	assert.Equal(t, "development", cfg.Environment)
	assert.Equal(t, "console", cfg.OTPProvider)
	assert.Equal(t, 15*time.Minute, cfg.AccessTokenTTL)
	assert.Equal(t, 30*24*time.Hour, cfg.RefreshTokenTTL)
	assert.Equal(t, uint32(65536), cfg.Argon2Memory)
	assert.Equal(t, uint32(3), cfg.Argon2Iterations)
	assert.Equal(t, uint8(4), cfg.Argon2Parallelism)
	assert.Equal(t, 5, cfg.RateLimitRequestsPerMin)
}

func TestLoadConfig_Overrides(t *testing.T) {
	t.Setenv("PORT", "9090")
	t.Setenv("APP_ENV", "production")
	t.Setenv("JWT_SECRET", "this-is-a-custom-32-byte-long-production-key-for-testing!")
	t.Setenv("ACCESS_TOKEN_TTL", "30m")
	t.Setenv("ARGON2_MEMORY", "131072")
	t.Setenv("OTP_PROVIDER", "resend")
	t.Setenv("RESEND_API_KEY", "re_live_dummy_key")
	t.Setenv("CORS_ALLOWED_ORIGINS", "https://app.example.com, https://admin.example.com")

	cfg, err := LoadConfig()
	assert.NoError(t, err)
	assert.NotNil(t, cfg)

	assert.Equal(t, "9090", cfg.Port)
	assert.Equal(t, "production", cfg.Environment)
	assert.Equal(t, "resend", cfg.OTPProvider)
	assert.Equal(t, []string{"https://app.example.com", "https://admin.example.com"}, cfg.CORSAllowedOrigins)
	assert.Equal(t, 30*time.Minute, cfg.AccessTokenTTL)
	assert.Equal(t, uint32(131072), cfg.Argon2Memory)
}

func TestConfig_Validate_Errors(t *testing.T) {
	tests := []struct {
		name      string
		modify    func(c *Config)
		errSubstr string
	}{
		{
			name: "short JWT secret",
			modify: func(c *Config) {
				c.JWTSecret = "short"
			},
			errSubstr: "JWT_SECRET must be at least 32 characters",
		},
		{
			name: "low Argon2 memory",
			modify: func(c *Config) {
				c.Argon2Memory = 512
			},
			errSubstr: "ARGON2_MEMORY must be at least 1024 KiB",
		},
		{
			name: "zero iterations",
			modify: func(c *Config) {
				c.Argon2Iterations = 0
			},
			errSubstr: "ARGON2_ITERATIONS must be at least 1",
		},
		{
			name: "zero parallelism",
			modify: func(c *Config) {
				c.Argon2Parallelism = 0
			},
			errSubstr: "ARGON2_PARALLELISM must be at least 1",
		},
		{
			name: "production default jwt rejected",
			modify: func(c *Config) {
				c.Environment = "production"
				c.JWTSecret = DefaultDevJWTSecret
				c.OTPProvider = "resend"
				c.ResendAPIKey = "re_test"
			},
			errSubstr: "default development key in production",
		},
		{
			name: "production console otp rejected",
			modify: func(c *Config) {
				c.Environment = "production"
				c.OTPProvider = "console"
			},
			errSubstr: "OTP_PROVIDER=console is forbidden in production",
		},
		{
			name: "production wildcard cors rejected",
			modify: func(c *Config) {
				c.Environment = "production"
				c.OTPProvider = "smtp"
				c.SMTPHost = "smtp.example.com"
				c.CORSAllowedOrigins = []string{"*"}
			},
			errSubstr: "wildcard '*' CORS origin is forbidden in production",
		},
	}

	for _, tc := range tests {
		t.Run(tc.name, func(t *testing.T) {
			cfg := &Config{
				Port:               "8080",
				Environment:        "development",
				DatabaseURL:        "postgres://localhost/test",
				JWTSecret:          "test-secure-secret-key-at-least-32-chars!!",
				Argon2Memory:       65536,
				Argon2Iterations:   3,
				Argon2Parallelism:  4,
				OTPProvider:        "console",
				CORSAllowedOrigins: []string{"http://localhost:3000"},
			}
			tc.modify(cfg)
			err := cfg.Validate()
			assert.Error(t, err)
			assert.Contains(t, err.Error(), tc.errSubstr)
		})
	}
}
