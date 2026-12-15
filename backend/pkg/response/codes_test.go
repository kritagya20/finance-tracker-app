package response

import (
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"testing"
)

func TestErrorCodeConstantsNonEmpty(t *testing.T) {
	codes := []string{
		CodeNotReady,
		CodeInternalServerError,
		CodeRateLimitExceeded,
		CodeInvalidRequestBody,
		CodeInvalidJSON,
		CodeValidationFailed,
		CodeInvalidUUID,
		CodeInvalidDate,
		CodeInvalidDateRange,
		CodeInvalidExportFormat,
		CodeInvalidCursor,
		CodeInvalidSmsPayload,
		CodeSmsAutoDetectDisabled,
		CodeInvalidPushToken,
		CodeInvalidNotification,
		CodeInvalidMultipart,
		CodeMissingFile,
		CodeFileReadFailed,
		CodeInvalidCustomMapping,
		CodeUnauthorized,
		CodeTokenExpired,
		CodeTokenRevoked,
		CodeMissingRefreshToken,
		CodeInvalidRefreshToken,
		CodeCompromisedTokenFamily,
		CodeInvalidName,
		CodeInvalidIdentifier,
		CodeInvalidEmail,
		CodeInvalidPhone,
		CodeInvalidCurrentMpin,
		CodeSameAsCurrent,
		CodeWeakMpin,
		CodeInvalidMpin,
		CodeInvalidCredentials,
		CodeAccountLocked,
		CodeDuplicateEmail,
		CodeDuplicateMobile,
		CodeUserNotFound,
		CodeLoginFailed,
		CodeSignupFailed,
		CodeOTPDispatchFailed,
		CodeOTPExpired,
		CodeOTPAttemptsExceeded,
		CodeInvalidOTP,
		CodeOTPVerificationFailed,
		CodeResetMpinFailed,
		CodeChangeMpinFailed,
		CodeDeleteAccountFailed,
		CodeTransactionNotFound,
		CodeAccountNotFound,
		CodeCategoryNotFound,
		CodeBudgetNotFound,
		CodeSplitContactNotFound,
		CodeRecurringSeriesNotFound,
		CodeDuplicateSms,
		CodeAccountInUse,
		CodeCategoryInUse,
		CodeSplitContactInUse,
		CodeSettledTransactionLocked,
		CodeCannotModifyDefaultCategory,
		CodeNoDataToExport,
		CodeExportLimitExceeded,
		CodeStatementTooLarge,
		CodePDFNotSupported,
		CodeLegacyXLSNotSupported,
		CodeUnsupportedStatementFormat,
		CodeStatementTooManyRows,
		CodeStatementParseFailed,
		CodeExportUnavailable,
		CodeImportUnavailable,
		CodeSplitsUnavailable,
		CodeRecurringUnavailable,
		CodeSupportUnavailable,
		CodeStatementImportUnavailable,
	}

	seen := make(map[string]struct{}, len(codes))
	for _, code := range codes {
		if code == "" {
			t.Fatal("encountered empty response error code constant")
		}
		if _, exists := seen[code]; exists {
			t.Fatalf("duplicate response error code constant: %s", code)
		}
		seen[code] = struct{}{}
	}
}

func TestResponseConvenienceHelpers(t *testing.T) {
	tests := []struct {
		name       string
		invoke     func(w http.ResponseWriter)
		wantStatus int
		wantCode   string
		wantMsg    string
	}{
		{
			name:       "Unauthorized",
			invoke:     Unauthorized,
			wantStatus: http.StatusUnauthorized,
			wantCode:   CodeUnauthorized,
			wantMsg:    MsgUnauthorized,
		},
		{
			name: "InvalidJSON",
			invoke: func(w http.ResponseWriter) {
				InvalidJSON(w, CodeInvalidJSON)
			},
			wantStatus: http.StatusBadRequest,
			wantCode:   CodeInvalidJSON,
			wantMsg:    MsgInvalidRequestFormat,
		},
		{
			name:       "InternalServerError",
			invoke:     InternalServerError,
			wantStatus: http.StatusInternalServerError,
			wantCode:   CodeInternalServerError,
			wantMsg:    MsgInternalServerError,
		},
	}

	for _, tc := range tests {
		t.Run(tc.name, func(t *testing.T) {
			rec := httptest.NewRecorder()
			tc.invoke(rec)

			if rec.Code != tc.wantStatus {
				t.Fatalf("expected status %d, got %d", tc.wantStatus, rec.Code)
			}

			var env ResponseEnvelope
			if err := json.Unmarshal(rec.Body.Bytes(), &env); err != nil {
				t.Fatalf("failed to unmarshal response envelope: %v", err)
			}
			if env.Success || env.Error == nil {
				t.Fatalf("expected error envelope, got %+v", env)
			}
			if env.Error.Code != tc.wantCode || env.Error.Message != tc.wantMsg {
				t.Fatalf("expected (%s, %q), got (%s, %q)", tc.wantCode, tc.wantMsg, env.Error.Code, env.Error.Message)
			}
		})
	}
}
