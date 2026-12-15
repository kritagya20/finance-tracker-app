package notify_test

import (
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"net/smtp"
	"testing"

	"github.com/kritagyasingh/finance-tracker-backend/internal/auth/domain"
	"github.com/kritagyasingh/finance-tracker-backend/pkg/notify"
	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
)

func TestResendNotificationService_SendOTP(t *testing.T) {
	var authHeader string
	var body map[string]any

	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		authHeader = r.Header.Get("Authorization")
		require.NoError(t, json.NewDecoder(r.Body).Decode(&body))
		w.WriteHeader(http.StatusOK)
		_, _ = w.Write([]byte(`{"id":"email_123"}`))
	}))
	defer srv.Close()

	svc, err := notify.NewOTPNotifier(notify.Options{
		Provider:       notify.ProviderResend,
		ResendAPIKey:   "re_test_123",
		EmailFrom:      "Ledger <otp@example.com>",
		ResendEndpoint: srv.URL,
	})
	require.NoError(t, err)

	err = svc.SendOTP(context.Background(), "user@example.com", "482910", domain.OTPPurposeResetMpin)
	require.NoError(t, err)
	assert.Equal(t, "Bearer re_test_123", authHeader)
	assert.Equal(t, "Ledger <otp@example.com>", body["from"])
	assert.Contains(t, body["subject"], "482910")
	assert.Contains(t, body["text"], "MPIN reset")
}

func TestSMTPNotificationService_SendOTP(t *testing.T) {
	var sentAddr, sentFrom string
	var sentTo []string
	var sentMsg string

	svc, err := notify.NewOTPNotifier(notify.Options{
		Provider:  notify.ProviderSMTP,
		SMTPHost:  "smtp.example.com",
		SMTPPort:  "587",
		SMTPUser:  "apikey",
		SMTPPass:  "secret",
		EmailFrom: "Ledger Finance <otp@example.com>",
		SMTPSendFunc: func(addr string, a smtp.Auth, from string, to []string, msg []byte) error {
			sentAddr = addr
			sentFrom = from
			sentTo = to
			sentMsg = string(msg)
			return nil
		},
	})
	require.NoError(t, err)

	err = svc.SendOTP(context.Background(), "user@example.com", "918273", domain.OTPPurposeSignup)
	require.NoError(t, err)
	assert.Equal(t, "smtp.example.com:587", sentAddr)
	assert.Equal(t, "otp@example.com", sentFrom)
	assert.Equal(t, []string{"user@example.com"}, sentTo)
	assert.Contains(t, sentMsg, "From: Ledger Finance <otp@example.com>")
	assert.Contains(t, sentMsg, "918273")
}

func TestNewOTPNotifier_Validation(t *testing.T) {
	_, err := notify.NewOTPNotifier(notify.Options{Provider: notify.ProviderResend})
	assert.Error(t, err)

	_, err = notify.NewOTPNotifier(notify.Options{Provider: notify.ProviderSMTP})
	assert.Error(t, err)

	_, err = notify.NewOTPNotifier(notify.Options{Provider: "unknown"})
	assert.Error(t, err)
}
