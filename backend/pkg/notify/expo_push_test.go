package notify

import (
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"testing"

	"github.com/stretchr/testify/require"
)

func TestIsValidExpoPushToken(t *testing.T) {
	require.True(t, IsValidExpoPushToken("ExponentPushToken[abc123def456789012]"))
	require.True(t, IsValidExpoPushToken("ExpoPushToken[abc123def456789012]"))
	require.False(t, IsValidExpoPushToken("invalid-token"))
	require.False(t, IsValidExpoPushToken("ExponentPushToken[s]"))
}

func TestExpoPushClient_Send(t *testing.T) {
	var received []ExpoPushMessage
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		require.Equal(t, http.MethodPost, r.Method)
		require.NoError(t, json.NewDecoder(r.Body).Decode(&received))
		w.WriteHeader(http.StatusOK)
	}))
	defer srv.Close()

	client := NewExpoPushClient(true)
	client.endpoint = srv.URL

	err := client.Send(context.Background(), []ExpoPushMessage{
		{To: "ExponentPushToken[valid-token-12345678]", Title: "Budget Alert", Body: "Dining crossed 80%"},
		{To: "bad-token", Title: "Ignored", Body: "Should skip"},
	})
	require.NoError(t, err)
	require.Len(t, received, 1)
	require.Equal(t, "Budget Alert", received[0].Title)
}
