package domain

import (
	"encoding/base64"
	"encoding/json"
	"strings"
	"time"

	"github.com/google/uuid"
)

type cursorPayload struct {
	Date      string `json:"d"`
	CreatedAt string `json:"c"`
	ID        string `json:"i"`
}

// EncodeTransactionCursor serializes the deterministic keyset boundary
// (date, created_at, id) into an opaque Base64URL token.
func EncodeTransactionCursor(c TransactionCursor) string {
	payload := cursorPayload{
		Date:      c.Date.UTC().Format(time.RFC3339Nano),
		CreatedAt: c.CreatedAt.UTC().Format(time.RFC3339Nano),
		ID:        c.ID.String(),
	}
	raw, _ := json.Marshal(payload)
	return base64.RawURLEncoding.EncodeToString(raw)
}

// DecodeTransactionCursor validates and parses an opaque Base64URL cursor token.
func DecodeTransactionCursor(token string) (*TransactionCursor, error) {
	trimmed := strings.TrimSpace(token)
	if trimmed == "" || len(trimmed) > 512 {
		return nil, ErrInvalidCursor
	}
	raw, err := base64.RawURLEncoding.DecodeString(trimmed)
	if err != nil {
		return nil, ErrInvalidCursor
	}
	var payload cursorPayload
	if err := json.Unmarshal(raw, &payload); err != nil {
		return nil, ErrInvalidCursor
	}
	d, err := time.Parse(time.RFC3339Nano, payload.Date)
	if err != nil {
		return nil, ErrInvalidCursor
	}
	c, err := time.Parse(time.RFC3339Nano, payload.CreatedAt)
	if err != nil {
		return nil, ErrInvalidCursor
	}
	id, err := uuid.Parse(payload.ID)
	if err != nil || id == uuid.Nil {
		return nil, ErrInvalidCursor
	}
	return &TransactionCursor{
		Date:      d.UTC(),
		CreatedAt: c.UTC(),
		ID:        id,
	}, nil
}
