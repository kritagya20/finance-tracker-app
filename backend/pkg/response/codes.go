package response

import "net/http"

// Machine-readable error codes returned inside ResponseEnvelope.Error.Code.
// Centralizing them here prevents handler drift and keeps mobile error mappings
// aligned 1:1 with the backend API contract.
const (
	// Service health & infrastructure
	CodeNotReady                     = "NOT_READY"
	CodeInternalServerError          = "INTERNAL_SERVER_ERROR"
	CodeRateLimitExceeded            = "RATE_LIMIT_EXCEEDED"
	CodeInvalidIdempotencyKey        = "INVALID_IDEMPOTENCY_KEY"
	CodeRequestInProgress            = "REQUEST_IN_PROGRESS"
	CodeIdempotencyPayloadMismatch   = "IDEMPOTENCY_KEY_REUSED_WITH_DIFFERENT_PAYLOAD"

	// Request decoding & input validation
	CodeInvalidRequestBody   = "INVALID_REQUEST_BODY"
	CodeInvalidJSON          = "INVALID_JSON"
	CodeValidationFailed     = "VALIDATION_FAILED"
	CodeInvalidUUID          = "INVALID_UUID"
	CodeInvalidDate          = "INVALID_DATE"
	CodeInvalidDateRange     = "INVALID_DATE_RANGE"
	CodeInvalidExportFormat  = "INVALID_EXPORT_FORMAT"
	CodeInvalidCursor        = "INVALID_CURSOR"
	CodeInvalidSmsPayload    = "INVALID_SMS_PAYLOAD"
	CodeSmsAutoDetectDisabled = "SMS_AUTO_DETECT_DISABLED"
	CodeInvalidPushToken     = "INVALID_PUSH_TOKEN"
	CodeInvalidNotification  = "INVALID_NOTIFICATION"
	CodeInvalidMultipart     = "INVALID_MULTIPART"
	CodeMissingFile          = "MISSING_FILE"
	CodeFileReadFailed       = "FILE_READ_FAILED"
	CodeInvalidCustomMapping = "INVALID_CUSTOM_MAPPING"

	// Authentication, tokens & account credentials
	CodeUnauthorized           = "UNAUTHORIZED"
	CodeTokenExpired           = "TOKEN_EXPIRED"
	CodeTokenRevoked           = "TOKEN_REVOKED"
	CodeMissingRefreshToken    = "MISSING_REFRESH_TOKEN"
	CodeInvalidRefreshToken    = "INVALID_REFRESH_TOKEN"
	CodeCompromisedTokenFamily = "COMPROMISED_TOKEN_FAMILY"
	CodeInvalidName            = "INVALID_NAME"
	CodeInvalidIdentifier      = "INVALID_IDENTIFIER"
	CodeInvalidEmail           = "INVALID_EMAIL"
	CodeInvalidPhone           = "INVALID_PHONE"
	CodeInvalidCurrentMpin     = "INVALID_CURRENT_MPIN"
	CodeSameAsCurrent          = "SAME_AS_CURRENT"
	CodeWeakMpin               = "WEAK_MPIN"
	CodeInvalidMpin            = "INVALID_MPIN"
	CodeInvalidCredentials     = "INVALID_CREDENTIALS"
	CodeAccountLocked          = "ACCOUNT_LOCKED"
	CodeDuplicateEmail         = "DUPLICATE_EMAIL"
	CodeDuplicateMobile        = "DUPLICATE_MOBILE"
	CodeUserNotFound           = "USER_NOT_FOUND"
	CodeLoginFailed            = "LOGIN_FAILED"
	CodeSignupFailed           = "SIGNUP_FAILED"
	CodeOTPDispatchFailed      = "OTP_DISPATCH_FAILED"
	CodeOTPExpired             = "OTP_EXPIRED"
	CodeOTPAttemptsExceeded    = "OTP_ATTEMPTS_EXCEEDED"
	CodeInvalidOTP             = "INVALID_OTP"
	CodeOTPVerificationFailed  = "OTP_VERIFICATION_FAILED"
	CodeResetMpinFailed        = "RESET_MPIN_FAILED"
	CodeChangeMpinFailed       = "CHANGE_MPIN_FAILED"
	CodeDeleteAccountFailed    = "DELETE_ACCOUNT_FAILED"

	// Transaction, account, category, budget, split & recurring resources
	CodeTransactionNotFound        = "TRANSACTION_NOT_FOUND"
	CodeAccountNotFound            = "ACCOUNT_NOT_FOUND"
	CodeCategoryNotFound           = "CATEGORY_NOT_FOUND"
	CodeBudgetNotFound             = "BUDGET_NOT_FOUND"
	CodeSplitContactNotFound       = "SPLIT_CONTACT_NOT_FOUND"
	CodeRecurringSeriesNotFound    = "RECURRING_SERIES_NOT_FOUND"
	CodeDuplicateSms               = "DUPLICATE_SMS"
	CodeAccountInUse               = "ACCOUNT_IN_USE"
	CodeCategoryInUse              = "CATEGORY_IN_USE"
	CodeSplitContactInUse          = "SPLIT_CONTACT_IN_USE"
	CodeSettledTransactionLocked   = "SETTLED_TRANSACTION_LOCKED"
	CodeCannotModifyDefaultCategory = "CANNOT_MODIFY_DEFAULT_CATEGORY"

	// Import, export & optional feature availability
	CodeNoDataToExport           = "NO_DATA_TO_EXPORT"
	CodeExportLimitExceeded      = "EXPORT_LIMIT_EXCEEDED"
	CodeStatementTooLarge        = "STATEMENT_TOO_LARGE"
	CodePDFNotSupported          = "PDF_NOT_SUPPORTED"
	CodeLegacyXLSNotSupported    = "LEGACY_XLS_NOT_SUPPORTED"
	CodeUnsupportedStatementFormat = "UNSUPPORTED_STATEMENT_FORMAT"
	CodeStatementTooManyRows     = "STATEMENT_TOO_MANY_ROWS"
	CodeStatementParseFailed     = "STATEMENT_PARSE_FAILED"
	CodeExportUnavailable        = "EXPORT_UNAVAILABLE"
	CodeImportUnavailable        = "IMPORT_UNAVAILABLE"
	CodeSplitsUnavailable        = "SPLITS_UNAVAILABLE"
	CodeRecurringUnavailable     = "RECURRING_UNAVAILABLE"
	CodeSupportUnavailable       = "SUPPORT_UNAVAILABLE"
	CodeStatementImportUnavailable = "STATEMENT_IMPORT_UNAVAILABLE"
)

// Shared default error messages for repeated transport, middleware, and auth responses.
const (
	MsgServiceNotReady         = "Required dependencies are not ready"
	MsgInternalServerError     = "Something went wrong on the server"
	MsgInvalidRequestFormat    = "Invalid request format"
	MsgUnauthorized            = "Please sign in to continue"
	MsgSessionExpired          = "Session expired; please sign in again"
	MsgSessionSignedOut        = "Session signed out; please sign in again"
	MsgSessionInvalid          = "Session invalid; please sign in again"
	MsgCompromisedSession      = "All sessions were signed out for security; please sign in again"
	MsgRateLimitExceeded         = "Too many requests; please try again shortly"
	MsgExportRateLimitExceeded   = "Export rate limit reached; please wait a minute"
	MsgInvalidIdempotencyKey     = "Invalid Idempotency-Key header"
	MsgRequestInProgress         = "A matching request is already in progress; please wait"
	MsgIdempotencyPayloadMismatch = "Idempotency-Key cannot be reused with a different request payload"

	MsgInvalidEmail        = "Please enter a valid email address"
	MsgInvalidPhone        = "Please enter a valid mobile number"
	MsgInvalidCurrentMpin  = "Current MPIN is incorrect"
	MsgSameAsCurrentMpin   = "New MPIN must differ from your current MPIN"
	MsgAccountLocked       = "Account locked after too many failed attempts; please try again in 15 minutes"
	MsgInvalidCredentials  = "Incorrect email, mobile, or MPIN"
	MsgAccountNotFound     = "Account not found"
	MsgDeleteAccountFailed = "Failed to delete account"
	MsgOTPExpired          = "Verification code expired; please request a new one"
	MsgOTPAttemptsExceeded = "Too many invalid codes; please request a new one"
	MsgInvalidOTP          = "Invalid verification code"
	MsgDuplicateEmail      = "An account with this email already exists"
)

// Unauthorized writes the standard 401 UNAUTHORIZED error envelope.
func Unauthorized(w http.ResponseWriter) {
	Error(w, http.StatusUnauthorized, CodeUnauthorized, MsgUnauthorized, nil)
}

// InvalidJSON writes a 400 Bad Request envelope with the standard malformed request message
// using the caller's contract error code (e.g. CodeInvalidJSON or CodeInvalidRequestBody).
func InvalidJSON(w http.ResponseWriter, code string) {
	Error(w, http.StatusBadRequest, code, MsgInvalidRequestFormat, nil)
}

// InternalServerError writes the standard 500 INTERNAL_SERVER_ERROR envelope.
func InternalServerError(w http.ResponseWriter) {
	Error(w, http.StatusInternalServerError, CodeInternalServerError, MsgInternalServerError, nil)
}
