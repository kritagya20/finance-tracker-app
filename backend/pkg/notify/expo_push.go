package notify

import (
	"bytes"
	"context"
	"encoding/json"
	"fmt"
	"net/http"
	"strings"
	"time"
)

// ExpoPushMessage defines a privacy-safe push payload delivered to Expo's push gateway.
// Never embed raw bank SMS text or account balances inside Push Title/Body strings.
type ExpoPushMessage struct {
	To        string         `json:"to"`
	Title     string         `json:"title"`
	Body      string         `json:"body"`
	Sound     string         `json:"sound,omitempty"`
	ChannelID string         `json:"channelId,omitempty"`
	Data      map[string]any `json:"data,omitempty"`
}

// ExpoPushClient sends optional remote OS pushes via Expo Push API with bounded timeouts.
type ExpoPushClient struct {
	enabled    bool
	endpoint   string
	httpClient *http.Client
}

func NewExpoPushClient(enabled bool) *ExpoPushClient {
	return &ExpoPushClient{
		enabled:  enabled,
		endpoint: "https://exp.host/--/api/v2/push/send",
		httpClient: &http.Client{
			Timeout: 5 * time.Second,
		},
	}
}

func IsValidExpoPushToken(token string) bool {
	trimmed := strings.TrimSpace(token)
	if len(trimmed) > 200 || !strings.HasSuffix(trimmed, "]") {
		return false
	}
	var inner string
	switch {
	case strings.HasPrefix(trimmed, "ExponentPushToken["):
		inner = strings.TrimSuffix(strings.TrimPrefix(trimmed, "ExponentPushToken["), "]")
	case strings.HasPrefix(trimmed, "ExpoPushToken["):
		inner = strings.TrimSuffix(strings.TrimPrefix(trimmed, "ExpoPushToken["), "]")
	default:
		return false
	}
	if len(inner) < 8 || len(inner) > 180 {
		return false
	}
	return !strings.ContainsAny(inner, " \t\r\n[]")
}

func (c *ExpoPushClient) Send(ctx context.Context, messages []ExpoPushMessage) error {
	if c == nil || !c.enabled || len(messages) == 0 {
		return nil
	}

	valid := make([]ExpoPushMessage, 0, len(messages))
	for _, m := range messages {
		if IsValidExpoPushToken(m.To) && strings.TrimSpace(m.Title) != "" {
			valid = append(valid, m)
		}
	}
	if len(valid) == 0 {
		return nil
	}

	payload, err := json.Marshal(valid)
	if err != nil {
		return fmt.Errorf("marshal expo push batch: %w", err)
	}

	req, err := http.NewRequestWithContext(ctx, http.MethodPost, c.endpoint, bytes.NewReader(payload))
	if err != nil {
		return fmt.Errorf("create expo push request: %w", err)
	}
	req.Header.Set("Content-Type", "application/json")
	req.Header.Set("Accept", "application/json")

	resp, err := c.httpClient.Do(req)
	if err != nil {
		return fmt.Errorf("send expo push request: %w", err)
	}
	defer resp.Body.Close()

	if resp.StatusCode >= 300 {
		return fmt.Errorf("expo push returned status %d", resp.StatusCode)
	}
	return nil
}
