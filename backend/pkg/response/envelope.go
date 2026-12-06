package response

import (
	"encoding/json"
	"net/http"
	"strings"
)

// ResponseEnvelope represents the standardized unified JSON response format.
type ResponseEnvelope struct {
	Success    bool        `json:"success"`
	StatusCode int         `json:"statusCode"`
	RequestID  string      `json:"request_id,omitempty"`
	Message    string      `json:"message,omitempty"`
	Data       interface{} `json:"data,omitempty"`
	Error      *ErrorBody  `json:"error,omitempty"`
	Meta       interface{} `json:"meta,omitempty"`
}

type ErrorBody struct {
	Code    string      `json:"code"`
	Message string      `json:"message"`
	Details interface{} `json:"details,omitempty"`
}

// JSON writes a standardized JSON response envelope with HTTP headers.
func JSON(w http.ResponseWriter, statusCode int, message string, data interface{}, meta interface{}) {
	w.Header().Set("Content-Type", "application/json; charset=utf-8")
	reqID := strings.TrimSpace(w.Header().Get("X-Correlation-ID"))
	w.WriteHeader(statusCode)

	isSuccess := statusCode >= 200 && statusCode < 300

	env := ResponseEnvelope{
		Success:    isSuccess,
		StatusCode: statusCode,
		RequestID:  reqID,
		Message:    message,
		Data:       data,
		Meta:       meta,
	}

	_ = json.NewEncoder(w).Encode(env)
}

// Error writes a standardized error envelope.
func Error(w http.ResponseWriter, statusCode int, errorCode, message string, details interface{}) {
	w.Header().Set("Content-Type", "application/json; charset=utf-8")
	reqID := strings.TrimSpace(w.Header().Get("X-Correlation-ID"))
	w.WriteHeader(statusCode)

	env := ResponseEnvelope{
		Success:    false,
		StatusCode: statusCode,
		RequestID:  reqID,
		Error: &ErrorBody{
			Code:    errorCode,
			Message: message,
			Details: details,
		},
	}

	_ = json.NewEncoder(w).Encode(env)
}
