package http

import (
	"encoding/json"
	"errors"
	"net/http"
	"strings"
	"time"

	"github.com/kritagyasingh/finance-tracker-backend/internal/auth/domain"
	"github.com/kritagyasingh/finance-tracker-backend/internal/auth/usecase"
	"github.com/kritagyasingh/finance-tracker-backend/pkg/response"
	"github.com/kritagyasingh/finance-tracker-backend/pkg/validator"
)

type AuthHandler struct {
	signupUC     *usecase.SignupUseCase
	loginUC      *usecase.LoginUseCase
	tokenUC      *usecase.TokenUseCase
	otpUC        *usecase.OTPUseCase
	mpinUC       *usecase.MpinUseCase
	userRepo     domain.UserRepository
	sessionCache domain.SessionCache
}

func NewAuthHandler(
	signupUC *usecase.SignupUseCase,
	loginUC *usecase.LoginUseCase,
	tokenUC *usecase.TokenUseCase,
	otpUC *usecase.OTPUseCase,
	mpinUC *usecase.MpinUseCase,
	userRepo domain.UserRepository,
	sessionCache domain.SessionCache,
) *AuthHandler {
	return &AuthHandler{
		signupUC:     signupUC,
		loginUC:      loginUC,
		tokenUC:      tokenUC,
		otpUC:        otpUC,
		mpinUC:       mpinUC,
		userRepo:     userRepo,
		sessionCache: sessionCache,
	}
}

// HandleSignup registers a new user with dual mandatory credentials (Email + Mobile) and MPIN.
func (h *AuthHandler) HandleSignup(w http.ResponseWriter, r *http.Request) {
	var req usecase.SignupRequest
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		response.Error(w, http.StatusBadRequest, "INVALID_REQUEST_BODY", "Invalid JSON payload", nil)
		return
	}

	ip := extractClientIP(r)
	ua := r.UserAgent()
	req.IPAddress = &ip
	req.UserAgent = &ua

	res, err := h.signupUC.Execute(r.Context(), req)
	if err != nil {
		switch {
		case errors.Is(err, domain.ErrInvalidName):
			response.Error(w, http.StatusBadRequest, "INVALID_NAME", err.Error(), nil)
		case errors.Is(err, domain.ErrDuplicateEmail):
			response.Error(w, http.StatusConflict, "DUPLICATE_EMAIL", err.Error(), nil)
		case errors.Is(err, domain.ErrDuplicateMobile):
			response.Error(w, http.StatusConflict, "DUPLICATE_MOBILE", err.Error(), nil)
		case errors.Is(err, domain.ErrAllSameDigits), errors.Is(err, domain.ErrSequentialMpin), errors.Is(err, domain.ErrInvalidMpin):
			response.Error(w, http.StatusBadRequest, "WEAK_MPIN", err.Error(), nil)
		default:
			response.Error(w, http.StatusBadRequest, "SIGNUP_FAILED", err.Error(), nil)
		}
		return
	}

	// Set HttpOnly refresh token cookie
	h.setRefreshTokenCookie(w, res.Tokens.RefreshToken, 30*24*time.Hour)

	response.JSON(w, http.StatusCreated, "User registered successfully", res, nil)
}

// HandleLogin authenticates via Email/Mobile and 6-digit MPIN.
func (h *AuthHandler) HandleLogin(w http.ResponseWriter, r *http.Request) {
	var req usecase.LoginRequest
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		response.Error(w, http.StatusBadRequest, "INVALID_REQUEST_BODY", "Invalid JSON payload", nil)
		return
	}

	ip := extractClientIP(r)
	ua := r.UserAgent()
	req.IPAddress = &ip
	req.UserAgent = &ua

	res, err := h.loginUC.Execute(r.Context(), req)
	if err != nil {
		switch {
		case errors.Is(err, domain.ErrAccountLocked):
			response.Error(w, http.StatusLocked, "ACCOUNT_LOCKED", "Account is temporarily locked due to excessive failed attempts. Try again in 15 minutes.", nil)
		case errors.Is(err, domain.ErrInvalidCredentials), errors.Is(err, domain.ErrInvalidMpin):
			response.Error(w, http.StatusUnauthorized, "INVALID_CREDENTIALS", "Invalid credentials", nil)
		default:
			response.Error(w, http.StatusUnauthorized, "LOGIN_FAILED", err.Error(), nil)
		}
		return
	}

	// Set HttpOnly refresh token cookie
	h.setRefreshTokenCookie(w, res.Tokens.RefreshToken, 30*24*time.Hour)

	response.JSON(w, http.StatusOK, "Login successful", res, nil)
}

// HandleRefreshToken rotates active refresh tokens with token family reuse defense.
func (h *AuthHandler) HandleRefreshToken(w http.ResponseWriter, r *http.Request) {
	rawToken := ""
	if cookie, err := r.Cookie("refresh_token"); err == nil && cookie.Value != "" {
		rawToken = cookie.Value
	}

	if rawToken == "" {
		var body struct {
			RefreshToken string `json:"refresh_token"`
		}
		_ = json.NewDecoder(r.Body).Decode(&body)
		rawToken = body.RefreshToken
	}

	if rawToken == "" {
		response.Error(w, http.StatusBadRequest, "MISSING_REFRESH_TOKEN", "Refresh token is required in cookie or body", nil)
		return
	}

	ip := extractClientIP(r)
	ua := r.UserAgent()

	tokens, err := h.tokenUC.RotateTokens(r.Context(), rawToken, &ua, &ip)
	if err != nil {
		h.clearRefreshTokenCookie(w)
		switch {
		case errors.Is(err, domain.ErrCompromisedTokenFamily):
			response.Error(w, http.StatusUnauthorized, "COMPROMISED_TOKEN_FAMILY", "Security anomaly: revoked token reuse detected. All sessions revoked.", nil)
		case errors.Is(err, domain.ErrTokenExpired):
			response.Error(w, http.StatusUnauthorized, "TOKEN_EXPIRED", "Refresh token has expired. Please log in again.", nil)
		default:
			response.Error(w, http.StatusUnauthorized, "INVALID_REFRESH_TOKEN", "Invalid refresh token", nil)
		}
		return
	}

	// Set new HttpOnly refresh token cookie
	h.setRefreshTokenCookie(w, tokens.RefreshToken, 30*24*time.Hour)

	response.JSON(w, http.StatusOK, "Token rotated successfully", tokens, nil)
}

// HandleForgotMpin dispatches an OTP challenge to reset MPIN after verifying the user exists.
func (h *AuthHandler) HandleForgotMpin(w http.ResponseWriter, r *http.Request) {
	var body struct {
		Identifier string `json:"identifier"`
		Email      string `json:"email"`
		Mobile     string `json:"mobile"`
	}
	if err := json.NewDecoder(r.Body).Decode(&body); err != nil {
		response.Error(w, http.StatusBadRequest, "INVALID_REQUEST_BODY", "Invalid JSON payload", nil)
		return
	}

	target := strings.TrimSpace(body.Identifier)
	if target == "" {
		target = strings.TrimSpace(body.Email)
	}
	if target == "" {
		target = strings.TrimSpace(body.Mobile)
	}

	if target == "" {
		response.Error(w, http.StatusBadRequest, "INVALID_IDENTIFIER", "Email or mobile number is required", nil)
		return
	}

	var cleanIdentifier string
	if strings.Contains(target, "@") {
		if err := validator.ValidateEmail(target); err != nil {
			response.Error(w, http.StatusBadRequest, "INVALID_EMAIL", "Invalid email address format", nil)
			return
		}
		cleanIdentifier = strings.ToLower(target)

		// Check if email is registered in our system
		user, err := h.userRepo.FindByEmail(r.Context(), cleanIdentifier)
		if err != nil || user == nil {
			response.Error(w, http.StatusNotFound, "USER_NOT_FOUND", "No account registered with this email address", nil)
			return
		}
	} else {
		normalizedPhone, err := validator.NormalizeAndValidatePhone(target)
		if err != nil {
			response.Error(w, http.StatusBadRequest, "INVALID_PHONE", "Invalid mobile phone format", nil)
			return
		}
		cleanIdentifier = normalizedPhone

		// Check if mobile is registered in our system
		user, err := h.userRepo.FindByMobile(r.Context(), cleanIdentifier)
		if err != nil || user == nil {
			response.Error(w, http.StatusNotFound, "USER_NOT_FOUND", "No account registered with this mobile number", nil)
			return
		}
	}

	err := h.otpUC.GenerateAndSendOTP(r.Context(), cleanIdentifier, domain.OTPPurposeResetMpin)
	if err != nil {
		response.Error(w, http.StatusBadRequest, "OTP_DISPATCH_FAILED", err.Error(), nil)
		return
	}

	response.JSON(w, http.StatusOK, "Verification code sent successfully", map[string]string{
		"identifier": cleanIdentifier,
	}, nil)
}

// HandleSendOTP dispatches a verification OTP (defaults to SIGNUP Email OTP).
func (h *AuthHandler) HandleSendOTP(w http.ResponseWriter, r *http.Request) {
	var body struct {
		Identifier string            `json:"identifier"`
		Email      string            `json:"email"`
		Purpose    domain.OTPPurpose `json:"purpose"`
	}
	if err := json.NewDecoder(r.Body).Decode(&body); err != nil {
		response.Error(w, http.StatusBadRequest, "INVALID_REQUEST_BODY", "Invalid JSON payload", nil)
		return
	}

	target := strings.TrimSpace(body.Email)
	if target == "" {
		target = strings.TrimSpace(body.Identifier)
	}
	if target == "" {
		response.Error(w, http.StatusBadRequest, "INVALID_IDENTIFIER", "Email address is required", nil)
		return
	}
	if err := validator.ValidateEmail(target); err != nil {
		response.Error(w, http.StatusBadRequest, "INVALID_EMAIL", "Invalid email address format", nil)
		return
	}
	cleanEmail := strings.ToLower(target)

	purpose := body.Purpose
	if purpose == "" {
		purpose = domain.OTPPurposeSignup
	}
	if purpose == domain.OTPPurposeSignup {
		if existing, err := h.userRepo.FindByEmail(r.Context(), cleanEmail); err == nil && existing != nil {
			response.Error(w, http.StatusConflict, "DUPLICATE_EMAIL", "An account with this email already exists", nil)
			return
		}
	}

	if err := h.otpUC.GenerateAndSendOTP(r.Context(), cleanEmail, purpose); err != nil {
		response.Error(w, http.StatusBadRequest, "OTP_DISPATCH_FAILED", err.Error(), nil)
		return
	}

	response.JSON(w, http.StatusOK, "Verification code sent successfully", map[string]string{
		"identifier": cleanEmail,
	}, nil)
}

// HandleVerifyOTP verifies a 6-digit numeric OTP.
func (h *AuthHandler) HandleVerifyOTP(w http.ResponseWriter, r *http.Request) {
	var body struct {
		Identifier string            `json:"identifier"`
		Otp        string            `json:"otp"`
		Purpose    domain.OTPPurpose `json:"purpose"`
	}
	if err := json.NewDecoder(r.Body).Decode(&body); err != nil {
		response.Error(w, http.StatusBadRequest, "INVALID_REQUEST_BODY", "Invalid JSON payload", nil)
		return
	}

	if body.Purpose == "" {
		body.Purpose = domain.OTPPurposeSignup
	}

	err := h.otpUC.VerifyOTP(r.Context(), body.Identifier, body.Purpose, body.Otp)
	if err != nil {
		switch {
		case errors.Is(err, domain.ErrOTPExpired):
			response.Error(w, http.StatusBadRequest, "OTP_EXPIRED", "Verification code has expired. Please request a new code.", nil)
		case errors.Is(err, domain.ErrOTPAttemptsExceeded):
			response.Error(w, http.StatusTooManyRequests, "OTP_ATTEMPTS_EXCEEDED", "Maximum verification attempts exceeded. Please request a new code.", nil)
		case errors.Is(err, domain.ErrInvalidOTP):
			response.Error(w, http.StatusBadRequest, "INVALID_OTP", "Invalid verification code", nil)
		default:
			response.Error(w, http.StatusBadRequest, "OTP_VERIFICATION_FAILED", err.Error(), nil)
		}
		return
	}

	response.JSON(w, http.StatusOK, "Verification code verified successfully", map[string]bool{
		"verified": true,
	}, nil)
}

// HandleResetMpin resets the user's MPIN following OTP verification.
func (h *AuthHandler) HandleResetMpin(w http.ResponseWriter, r *http.Request) {
	var body struct {
		Identifier string `json:"identifier"`
		Otp        string `json:"otp"`
		NewMpin    string `json:"new_mpin"`
	}
	if err := json.NewDecoder(r.Body).Decode(&body); err != nil {
		response.Error(w, http.StatusBadRequest, "INVALID_REQUEST_BODY", "Invalid JSON payload", nil)
		return
	}

	err := h.mpinUC.ResetMpin(r.Context(), body.Identifier, body.Otp, body.NewMpin)
	if err != nil {
		switch {
		case errors.Is(err, domain.ErrAllSameDigits), errors.Is(err, domain.ErrSequentialMpin), errors.Is(err, domain.ErrInvalidMpin):
			response.Error(w, http.StatusBadRequest, "WEAK_MPIN", err.Error(), nil)
		case errors.Is(err, domain.ErrUserNotFound):
			response.Error(w, http.StatusNotFound, "USER_NOT_FOUND", "No user found with the provided identifier", nil)
		case errors.Is(err, domain.ErrOTPAttemptsExceeded):
			response.Error(w, http.StatusTooManyRequests, "OTP_ATTEMPTS_EXCEEDED", err.Error(), nil)
		default:
			response.Error(w, http.StatusBadRequest, "RESET_MPIN_FAILED", err.Error(), nil)
		}
		return
	}

	h.clearRefreshTokenCookie(w)
	response.JSON(w, http.StatusOK, "MPIN has been reset successfully. Please log in with your new MPIN.", nil, nil)
}

// HandleChangeMpin changes MPIN for an already authenticated user.
func (h *AuthHandler) HandleChangeMpin(w http.ResponseWriter, r *http.Request) {
	userID, ok := GetUserIDFromContext(r.Context())
	if !ok {
		response.Error(w, http.StatusUnauthorized, "UNAUTHORIZED", "Missing user context", nil)
		return
	}

	var body struct {
		CurrentMpin string `json:"current_mpin"`
		NewMpin     string `json:"new_mpin"`
	}
	if err := json.NewDecoder(r.Body).Decode(&body); err != nil {
		response.Error(w, http.StatusBadRequest, "INVALID_REQUEST_BODY", "Invalid JSON payload", nil)
		return
	}

	err := h.mpinUC.ChangeMpin(r.Context(), userID, body.CurrentMpin, body.NewMpin)
	if err != nil {
		switch {
		case errors.Is(err, domain.ErrInvalidCurrentMpin):
			response.Error(w, http.StatusUnauthorized, "INVALID_CURRENT_MPIN", "Current MPIN is incorrect", nil)
		case errors.Is(err, domain.ErrSameAsCurrentMpin):
			response.Error(w, http.StatusBadRequest, "SAME_AS_CURRENT", "New MPIN must be different from current MPIN", nil)
		case errors.Is(err, domain.ErrAllSameDigits), errors.Is(err, domain.ErrSequentialMpin), errors.Is(err, domain.ErrInvalidMpin):
			response.Error(w, http.StatusBadRequest, "WEAK_MPIN", err.Error(), nil)
		default:
			response.Error(w, http.StatusBadRequest, "CHANGE_MPIN_FAILED", err.Error(), nil)
		}
		return
	}

	// Revoke cookie
	h.clearRefreshTokenCookie(w)
	response.JSON(w, http.StatusOK, "MPIN changed successfully. Please log in again.", nil, nil)
}

// HandleLogout revokes the refresh session and blacklists the current JWT.
func (h *AuthHandler) HandleLogout(w http.ResponseWriter, r *http.Request) {
	// Extract refresh token from cookie or body
	rawToken := ""
	if cookie, err := r.Cookie("refresh_token"); err == nil {
		rawToken = cookie.Value
	}
	if rawToken != "" {
		_ = h.tokenUC.RevokeSession(r.Context(), rawToken)
	}

	// Blacklist current access token JTI if present
	if claims, ok := GetUserClaimsFromContext(r.Context()); ok && claims != nil && h.sessionCache != nil {
		_ = h.sessionCache.BlacklistJTI(r.Context(), claims.JTI, 15*time.Minute)
	}

	h.clearRefreshTokenCookie(w)
	response.JSON(w, http.StatusOK, "Logged out successfully", nil, nil)
}

// HandleGetMe returns the authenticated user's profile.
func (h *AuthHandler) HandleGetMe(w http.ResponseWriter, r *http.Request) {
	userID, ok := GetUserIDFromContext(r.Context())
	if !ok {
		response.Error(w, http.StatusUnauthorized, "UNAUTHORIZED", "Missing user context", nil)
		return
	}

	user, err := h.userRepo.FindByID(r.Context(), userID)
	if err != nil {
		response.Error(w, http.StatusNotFound, "USER_NOT_FOUND", "User not found", nil)
		return
	}

	response.JSON(w, http.StatusOK, "User profile retrieved", user, nil)
}

// HandleDeleteMe permanently deletes the authenticated user after active MPIN step-up verification.
func (h *AuthHandler) HandleDeleteMe(w http.ResponseWriter, r *http.Request) {
	userID, ok := GetUserIDFromContext(r.Context())
	if !ok {
		response.Error(w, http.StatusUnauthorized, "UNAUTHORIZED", "Missing user context", nil)
		return
	}

	var body struct {
		Mpin string `json:"mpin"`
	}
	if err := json.NewDecoder(r.Body).Decode(&body); err != nil {
		response.Error(w, http.StatusBadRequest, "INVALID_REQUEST_BODY", "Invalid JSON payload", nil)
		return
	}

	if err := h.mpinUC.DeleteAccount(r.Context(), userID, body.Mpin); err != nil {
		switch {
		case errors.Is(err, domain.ErrInvalidCurrentMpin):
			response.Error(w, http.StatusUnauthorized, "INVALID_CURRENT_MPIN", "Current MPIN is incorrect", nil)
		case errors.Is(err, domain.ErrUserNotFound):
			response.Error(w, http.StatusNotFound, "USER_NOT_FOUND", "User not found", nil)
		default:
			response.Error(w, http.StatusInternalServerError, "DELETE_ACCOUNT_FAILED", "Failed to delete account", nil)
		}
		return
	}

	if claims, ok := GetUserClaimsFromContext(r.Context()); ok && claims != nil && h.sessionCache != nil {
		_ = h.sessionCache.BlacklistJTI(r.Context(), claims.JTI, 15*time.Minute)
	}
	h.clearRefreshTokenCookie(w)
	response.JSON(w, http.StatusOK, "Account deleted permanently", nil, nil)
}

// setRefreshTokenCookie sets an HTTP-only secure cookie for the refresh token.
func (h *AuthHandler) setRefreshTokenCookie(w http.ResponseWriter, token string, maxAge time.Duration) {
	http.SetCookie(w, &http.Cookie{
		Name:     "refresh_token",
		Value:    token,
		Path:     "/api/v1/auth",
		MaxAge:   int(maxAge.Seconds()),
		HttpOnly: true,
		Secure:   false, // Set to true in TLS/production
		SameSite: http.SameSiteStrictMode,
	})
}

// clearRefreshTokenCookie invalidates the refresh token cookie.
func (h *AuthHandler) clearRefreshTokenCookie(w http.ResponseWriter) {
	http.SetCookie(w, &http.Cookie{
		Name:     "refresh_token",
		Value:    "",
		Path:     "/api/v1/auth",
		MaxAge:   -1,
		HttpOnly: true,
		Secure:   false,
		SameSite: http.SameSiteStrictMode,
	})
}
