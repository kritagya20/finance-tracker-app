package notify

import (
	"bytes"
	"context"
	"crypto/tls"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"log"
	"net"
	"net/http"
	"net/mail"
	"net/smtp"
	"strings"
	"time"

	"github.com/kritagyasingh/finance-tracker-backend/internal/auth/domain"
)

const (
	ProviderConsole = "console"
	ProviderResend  = "resend"
	ProviderSMTP    = "smtp"
)

// Options configures the Email/Console OTP notification service.
type Options struct {
	Provider       string
	EmailFrom      string
	ResendAPIKey   string
	ResendEndpoint string // Optional override for testing; defaults to https://api.resend.com/emails
	SMTPHost       string
	SMTPPort       string
	SMTPUser       string
	SMTPPass       string
	HTTPClient     *http.Client
	SMTPSendFunc   func(addr string, a smtp.Auth, from string, to []string, msg []byte) error
}

// ConsoleNotificationService logs OTPs to stdout in local development only.
type ConsoleNotificationService struct{}

func NewConsoleNotificationService() *ConsoleNotificationService {
	return &ConsoleNotificationService{}
}

func (s *ConsoleNotificationService) SendOTP(ctx context.Context, recipient, otp string, purpose domain.OTPPurpose) error {
	log.Printf("[DEV OTP] recipient=%s otp=%s purpose=%s", maskRecipient(recipient), otp, purpose)
	return nil
}

// ResendNotificationService delivers OTP emails via the Resend HTTPS API.
type ResendNotificationService struct {
	apiKey     string
	from       string
	endpoint   string
	httpClient *http.Client
}

func NewResendNotificationService(apiKey, from, endpoint string, client *http.Client) (*ResendNotificationService, error) {
	if strings.TrimSpace(apiKey) == "" {
		return nil, errors.New("RESEND_API_KEY is required for resend provider")
	}
	if strings.TrimSpace(from) == "" {
		from = "Ledger Finance <no-reply@financetracker.local>"
	}
	if strings.TrimSpace(endpoint) == "" {
		endpoint = "https://api.resend.com/emails"
	}
	if client == nil {
		client = &http.Client{Timeout: 10 * time.Second}
	}
	return &ResendNotificationService{
		apiKey:     strings.TrimSpace(apiKey),
		from:       strings.TrimSpace(from),
		endpoint:   strings.TrimSpace(endpoint),
		httpClient: client,
	}, nil
}

func (s *ResendNotificationService) SendOTP(ctx context.Context, recipient, otp string, purpose domain.OTPPurpose) error {
	if !strings.Contains(recipient, "@") {
		return fmt.Errorf("email OTP requires an email address recipient")
	}
	subject, textBody, htmlBody := formatOTPEmail(otp, purpose)
	payload := map[string]any{
		"from":    s.from,
		"to":      []string{recipient},
		"subject": subject,
		"text":    textBody,
		"html":    htmlBody,
	}
	bodyBytes, err := json.Marshal(payload)
	if err != nil {
		return fmt.Errorf("marshal resend payload: %w", err)
	}

	req, err := http.NewRequestWithContext(ctx, http.MethodPost, s.endpoint, bytes.NewReader(bodyBytes))
	if err != nil {
		return fmt.Errorf("build resend request: %w", err)
	}
	req.Header.Set("Authorization", "Bearer "+s.apiKey)
	req.Header.Set("Content-Type", "application/json")

	resp, err := s.httpClient.Do(req)
	if err != nil {
		return fmt.Errorf("resend request failed: %w", err)
	}
	defer resp.Body.Close()

	if resp.StatusCode < 200 || resp.StatusCode >= 300 {
		respBody, _ := io.ReadAll(io.LimitReader(resp.Body, 512))
		return fmt.Errorf("resend returned HTTP %d: %s", resp.StatusCode, strings.TrimSpace(string(respBody)))
	}
	return nil
}

// SMTPNotificationService delivers OTP emails via SMTP.
type SMTPNotificationService struct {
	host     string
	port     string
	user     string
	pass     string
	from     string
	sendFunc func(addr string, a smtp.Auth, from string, to []string, msg []byte) error
}

func NewSMTPNotificationService(opts Options) (*SMTPNotificationService, error) {
	if strings.TrimSpace(opts.SMTPHost) == "" {
		return nil, errors.New("SMTP_HOST is required for smtp provider")
	}
	port := strings.TrimSpace(opts.SMTPPort)
	if port == "" {
		port = "587"
	}
	from := strings.TrimSpace(opts.EmailFrom)
	if from == "" {
		from = "no-reply@financetracker.local"
	}
	sendFn := opts.SMTPSendFunc
	if sendFn == nil {
		sendFn = sendSMTPWithSTARTTLS
	}
	return &SMTPNotificationService{
		host:     strings.TrimSpace(opts.SMTPHost),
		port:     port,
		user:     strings.TrimSpace(opts.SMTPUser),
		pass:     opts.SMTPPass,
		from:     from,
		sendFunc: sendFn,
	}, nil
}

func (s *SMTPNotificationService) SendOTP(ctx context.Context, recipient, otp string, purpose domain.OTPPurpose) error {
	if !strings.Contains(recipient, "@") {
		return fmt.Errorf("email OTP requires an email address recipient")
	}
	addr := net.JoinHostPort(s.host, s.port)
	var auth smtp.Auth
	if s.user != "" {
		auth = smtp.PlainAuth("", s.user, s.pass, s.host)
	}
	subject, textBody, _ := formatOTPEmail(otp, purpose)
	envelopeFrom := s.from
	if parsed, err := mail.ParseAddress(s.from); err == nil && parsed.Address != "" {
		envelopeFrom = parsed.Address
	}
	msg := fmt.Sprintf("From: %s\r\nTo: %s\r\nSubject: %s\r\nMIME-Version: 1.0\r\nContent-Type: text/plain; charset=\"UTF-8\"\r\n\r\n%s\r\n",
		s.from, recipient, subject, textBody)

	return s.sendFunc(addr, auth, envelopeFrom, []string{recipient}, []byte(msg))
}

func sendSMTPWithSTARTTLS(addr string, auth smtp.Auth, from string, to []string, msg []byte) error {
	host, _, err := net.SplitHostPort(addr)
	if err != nil {
		host = addr
	}
	client, err := smtp.Dial(addr)
	if err != nil {
		return err
	}
	defer client.Close()

	if ok, _ := client.Extension("STARTTLS"); ok {
		if err := client.StartTLS(&tls.Config{ServerName: host, MinVersion: tls.VersionTLS12}); err != nil {
			return err
		}
	}
	if auth != nil {
		if err := client.Auth(auth); err != nil {
			return err
		}
	}
	if err := client.Mail(from); err != nil {
		return err
	}
	for _, rcpt := range to {
		if err := client.Rcpt(rcpt); err != nil {
			return err
		}
	}
	w, err := client.Data()
	if err != nil {
		return err
	}
	if _, err := w.Write(msg); err != nil {
		return err
	}
	if err := w.Close(); err != nil {
		return err
	}
	return client.Quit()
}

// NewOTPNotifier constructs the configured OTP provider.
func NewOTPNotifier(opts Options) (domain.NotificationService, error) {
	switch strings.ToLower(strings.TrimSpace(opts.Provider)) {
	case "", ProviderConsole:
		return NewConsoleNotificationService(), nil
	case ProviderResend:
		return NewResendNotificationService(opts.ResendAPIKey, opts.EmailFrom, opts.ResendEndpoint, opts.HTTPClient)
	case ProviderSMTP:
		return NewSMTPNotificationService(opts)
	default:
		return nil, fmt.Errorf("unsupported OTP_PROVIDER %q (expected console, resend, or smtp)", opts.Provider)
	}
}

func formatOTPEmail(otp string, purpose domain.OTPPurpose) (subject, textBody, htmlBody string) {
	action := "verification"
	switch purpose {
	case domain.OTPPurposeSignup:
		action = "account verification"
	case domain.OTPPurposeResetMpin:
		action = "MPIN reset"
	case domain.OTPPurposeStepUpVerify:
		action = "security confirmation"
	}
	subject = fmt.Sprintf("Your Ledger Finance verification code: %s", otp)
	textBody = fmt.Sprintf("Use verification code %s to complete your %s. This code expires in 5 minutes. Never share this code with anyone.", otp, action)
	htmlBody = fmt.Sprintf(`<div style="font-family:sans-serif;max-width:480px;margin:0 auto;padding:24px;border:1px solid #e2e8f0;border-radius:12px;">
  <h2 style="margin:0 0 12px;color:#0f172a;">Ledger Finance Verification</h2>
  <p style="color:#475569;font-size:14px;">Use the code below to complete your %s:</p>
  <div style="margin:20px 0;padding:16px;background:#f8fafc;border-radius:8px;text-align:center;font-size:28px;font-weight:700;letter-spacing:6px;color:#0f172a;">%s</div>
  <p style="color:#64748b;font-size:12px;">This code expires in 5 minutes. If you did not request this, you can safely ignore this email.</p>
</div>`, action, otp)
	return subject, textBody, htmlBody
}

func maskRecipient(recipient string) string {
	idx := strings.Index(recipient, "@")
	if idx > 2 {
		return recipient[:2] + "***" + recipient[idx:]
	}
	if len(recipient) > 4 {
		return "***" + recipient[len(recipient)-4:]
	}
	return "***"
}
