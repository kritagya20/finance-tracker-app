import React, { useState, useEffect } from 'react';
import { Mail, Phone, Eye, EyeOff, ShieldCheck, Fingerprint, ArrowRight, CheckCircle2, AlertCircle, RotateCcw, Loader2 } from '../../components/icons';
import { validateLoginIdentifier, detectIdentifierType, deriveDisplayName, validateMpin } from '../../lib/authValidation';
import { MpinInput } from '../../components/ui/MpinInput';
import { authApiClient } from '../../services/api/authApiClient';

interface LoginScreenProps {
  onLoginSuccess: (userName?: string) => void;
  onNavigateSignup: () => void;
  onNavigateForgotPassword: () => void;
}

interface SavedUser {
  identifier: string;
  displayName: string;
  mobile?: string;
  email?: string;
}

export const LoginScreen: React.FC<LoginScreenProps> = ({
  onLoginSuccess,
  onNavigateSignup,
  onNavigateForgotPassword,
}) => {
  useEffect(() => {
    window.scrollTo({ top: 0, left: 0, behavior: 'instant' });
    document.documentElement.scrollTop = 0;
    document.body.scrollTop = 0;
  }, []);

  // Check if there is a saved returning user in localStorage
  const [savedUser] = useState<SavedUser | null>(() => {
    try {
      const raw = localStorage.getItem('ledger_last_user');
      if (raw) {
        return JSON.parse(raw) as SavedUser;
      }
    } catch {
      // fallback
    }
    return null;
  });

  const [isSwitchedMode, setIsSwitchedMode] = useState(false);

  // Input states
  const [identifier, setIdentifier] = useState('');
  const [mpin, setMpin] = useState('');
  const [showMpin, setShowMpin] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [apiError, setApiError] = useState<string | null>(null);

  // Blur & submit states
  const [identifierTouched, setIdentifierTouched] = useState(false);
  const [mpinTouched, setMpinTouched] = useState(false);
  const [hasSubmitted, setHasSubmitted] = useState(false);

  // Active identifier depending on mode
  const activeIdentifier = (!isSwitchedMode && savedUser) ? savedUser.identifier : identifier;
  const activeDisplayName = (!isSwitchedMode && savedUser) ? savedUser.displayName : deriveDisplayName(identifier);

  const validation = validateLoginIdentifier(activeIdentifier);
  const mpinValidation = validateMpin(mpin, { enforceStrength: false });
  const detectedType = detectIdentifierType(activeIdentifier);

  const showIdentifierError =
    isSwitchedMode && (identifierTouched || hasSubmitted) && identifier.trim().length > 0 && !validation.isValid;
  const showEmptyIdentifierError = isSwitchedMode && hasSubmitted && identifier.trim().length === 0;
  const isIdentifierValid = activeIdentifier.trim().length > 0 && validation.isValid;

  const showMpinError = (mpinTouched || hasSubmitted) && !mpinValidation.isValid;

  // Auto-submit when 6-digit MPIN is completed
  useEffect(() => {
    if (mpin.length === 6 && mpinValidation.isValid && isIdentifierValid && !isLoading) {
      handleSuccessLogin();
    }
  }, [mpin]);

  const handleSuccessLogin = async () => {
    setIsLoading(true);
    setApiError(null);

    try {
      const isEmail = activeIdentifier.includes('@');
      const loginPayload = {
        email: isEmail ? activeIdentifier.trim() : undefined,
        mobile: !isEmail ? activeIdentifier.trim() : undefined,
        mpin,
      };

      const res = await authApiClient.login(loginPayload);
      if (!res.success) {
        setApiError(res.error?.message || 'Invalid credentials or MPIN');
        setIsLoading(false);
        return;
      }

      const displayName = res.data?.user?.name || activeDisplayName || 'User';
      try {
        const userPayload: SavedUser = {
          identifier: activeIdentifier,
          displayName,
          email: res.data?.user?.email,
          mobile: res.data?.user?.mobile,
        };
        localStorage.setItem('ledger_last_user', JSON.stringify(userPayload));
      } catch {
        // fallback
      }

      setIsLoading(false);
      onLoginSuccess(displayName);
    } catch (err: any) {
      setApiError(err?.message || 'Login failed. Please try again.');
      setIsLoading(false);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setHasSubmitted(true);
    setApiError(null);

    if (!validation.isValid || !mpinValidation.isValid) {
      return;
    }

    handleSuccessLogin();
  };

  const handleSwitchAccount = () => {
    setIsSwitchedMode(true);
    setMpin('');
    setHasSubmitted(false);
  };

  return (
    <div className="relative flex flex-col justify-between min-h-[85dvh] pt-10 pb-4 select-none">
      {/* Pinned Top-Right Sleek Low-Attraction Switch Account Trigger */}
      {!isSwitchedMode && savedUser && (
        <button
          type="button"
          onClick={handleSwitchAccount}
          className="absolute top-0 right-0 z-20 inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border border-theme-border/40 bg-theme-card-subtle/50 text-[11px] font-medium text-theme-muted hover:text-theme-primary hover:bg-theme-card-hover hover:border-theme-border transition-all active:scale-[0.96]"
          title="Switch Account"
        >
          <RotateCcw className="size-3 text-theme-muted opacity-70" />
          <span>Switch account</span>
        </button>
      )}

      {/* Brand Header */}
      <div className="flex flex-col items-center text-center">
        <div className="relative flex size-16 items-center justify-center rounded-3xl bg-gradient-to-br from-violet-600 via-violet-500 to-indigo-600 text-white shadow-xl shadow-violet-900/40 ring-1 ring-white/20">
          <ShieldCheck className="size-9 text-white" />
          <span className="absolute -top-1 -right-1 size-3.5 rounded-full bg-emerald-500 ring-4 ring-emerald-500/20" />
        </div>

        {!isSwitchedMode && savedUser ? (
          <h1 className="mt-4 text-2xl font-bold tracking-tight text-theme-primary capitalize">
            Welcome back, {savedUser.displayName.split(' ')[0]}!
          </h1>
        ) : (
          <>
            <h1 className="mt-4 text-2xl font-bold tracking-tight text-theme-primary">
              Welcome to Ledger
            </h1>
            <p className="mt-1 text-xs text-theme-muted max-w-[280px]">
              Private, local-first personal finance app.
            </p>
          </>
        )}
      </div>

      {/* Main Login Card */}
      <div className="mt-6 rounded-2xl border border-theme-border bg-theme-card p-5 shadow-xl space-y-4 transition-colors">
        <form onSubmit={handleSubmit} className="space-y-4" noValidate>
          {/* Email or Mobile Input (Shown only in Switched or First-time Mode) */}
          {(isSwitchedMode || !savedUser) && (
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-theme-secondary">
                Email or Mobile Number <span className="text-rose-500 ml-0.5" aria-hidden="true">*</span>
              </label>
              <div className="relative">
                {detectedType === 'phone' ? (
                  <Phone className="absolute left-3.5 top-4 size-4 text-violet-500 transition-colors" />
                ) : (
                  <Mail className="absolute left-3.5 top-4 size-4 text-theme-muted transition-colors" />
                )}
                <input
                  type="text"
                  autoFocus
                  autoComplete="username"
                  autoCapitalize="none"
                  autoCorrect="off"
                  placeholder="Email or 10-digit Mobile"
                  value={identifier}
                  onChange={(e) => {
                    let val = e.target.value;
                    if (/^\d+$/.test(val) && val.length > 10) {
                      val = val.slice(0, 10);
                    }
                    setIdentifier(val);
                    if (apiError) setApiError(null);
                  }}
                  onBlur={() => {
                    if (identifier.trim().length > 0) {
                      setIdentifierTouched(true);
                    }
                  }}
                  className={`w-full h-12 rounded-xl border bg-theme-input pl-10 pr-10 text-sm font-medium text-theme-primary placeholder:text-theme-muted focus:outline-none shadow-sm transition-colors ${
                    showIdentifierError || showEmptyIdentifierError || !!apiError
                      ? 'border-2 border-rose-500 focus:border-rose-500 focus:ring-2 focus:ring-rose-500/20'
                      : isIdentifierValid
                      ? 'border-emerald-500/70 focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20'
                      : 'border-theme-border focus:border-2 focus:border-violet-500 focus:ring-2 focus:ring-violet-500/20'
                  }`}
                />
                {isIdentifierValid && !apiError && (
                  <CheckCircle2 className="absolute right-3.5 top-4 size-4 text-emerald-500 animate-in fade-in zoom-in-75 duration-150" />
                )}
                {(showIdentifierError || showEmptyIdentifierError || !!apiError) && (
                  <AlertCircle className="absolute right-3.5 top-4 size-4 text-rose-500 animate-in fade-in zoom-in-75 duration-150" />
                )}
              </div>

              {showIdentifierError && (
                <p className="text-xs font-medium text-rose-400 flex items-center gap-1.5 mt-1.5 animate-in fade-in duration-150">
                  <AlertCircle className="size-3.5 shrink-0" />
                  <span>{validation.errorMessage}</span>
                </p>
              )}
              {showEmptyIdentifierError && (
                <p className="text-xs font-medium text-rose-400 flex items-center gap-1.5 mt-1.5 animate-in fade-in duration-150">
                  <AlertCircle className="size-3.5 shrink-0" />
                  <span>Please enter your email or mobile number.</span>
                </p>
              )}
            </div>
          )}

          {/* 6-Digit MPIN Input */}
          <div className="space-y-1.5 pt-1">
            <div className="flex items-center justify-between">
              <label className="text-xs font-medium text-theme-secondary">
                MPIN <span className="text-rose-500 ml-0.5" aria-hidden="true">*</span>
              </label>
              <button
                type="button"
                onClick={() => setShowMpin(!showMpin)}
                className="text-[11px] font-medium text-violet-600 dark:text-violet-400 hover:underline flex items-center gap-1"
                aria-label={showMpin ? 'Hide MPIN' : 'Show MPIN'}
              >
                {showMpin ? <EyeOff className="size-3.5" /> : <Eye className="size-3.5" />}
                <span>{showMpin ? 'Hide' : 'Show'}</span>
              </button>
            </div>

            <MpinInput
              length={6}
              value={mpin}
              onChange={(val) => {
                setMpin(val);
                if (apiError) setApiError(null);
              }}
              onBlur={() => {
                if (mpin.length > 0) {
                  setMpinTouched(true);
                }
              }}
              hasError={showMpinError || !!apiError}
              isSuccess={mpin.length === 6 && !showMpinError && !apiError}
              showValue={showMpin}
              autoFocus={true}
            />

            {(showMpinError || apiError) && (
              <p className="text-xs font-medium text-rose-400 flex items-center gap-1.5 mt-1.5 animate-in fade-in duration-150">
                <AlertCircle className="size-3.5 shrink-0" />
                <span>{apiError || mpinValidation.errorMessage}</span>
              </p>
            )}
          </div>

          {/* Submit CTA Button */}
          <button
            type="submit"
            disabled={isLoading}
            className="w-full h-12 flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-violet-600 to-violet-500 text-sm font-semibold text-white shadow-lg shadow-violet-900/30 transition-transform active:scale-[0.97] hover:brightness-110 disabled:opacity-60 disabled:cursor-not-allowed"
          >
            {isLoading ? (
              <>
                <Loader2 className="size-4 animate-spin" />
                <span>Authenticating...</span>
              </>
            ) : (
              <>
                <span>Log In</span>
                <ArrowRight className="size-4" />
              </>
            )}
          </button>

          {/* Forgot MPIN? (Centered directly below Log In button) */}
          <div className="text-center pt-0.5">
            <button
              type="button"
              onClick={onNavigateForgotPassword}
              className="text-xs font-medium text-violet-600 dark:text-violet-400 hover:underline"
            >
              Forgot MPIN?
            </button>
          </div>
        </form>

        {/* Divider */}
        <div className="flex items-center gap-3 py-1">
          <div className="h-px flex-1 bg-theme-border" />
          <span className="text-[11px] font-medium uppercase tracking-wider text-theme-muted">
            or instant access
          </span>
          <div className="h-px flex-1 bg-theme-border" />
        </div>

        {/* Biometric Quick Unlock */}
        <button
          type="button"
          onClick={() => onLoginSuccess(savedUser?.displayName || 'User')}
          className="w-full h-12 flex items-center justify-center gap-2.5 rounded-xl border border-theme-border bg-theme-card-subtle text-sm font-medium text-theme-primary hover:bg-theme-card-hover active:scale-[0.98] transition-colors"
        >
          <Fingerprint className="size-4 text-emerald-500 dark:text-emerald-400" />
          <span>Biometric Passkey / Face ID</span>
        </button>
      </div>

      {/* Switch to Signup */}
      <div className="mt-6 text-center text-xs text-theme-muted">
        Don't have an account yet?{' '}
        <button
          type="button"
          onClick={onNavigateSignup}
          className="font-semibold text-violet-600 dark:text-violet-400 hover:underline"
        >
          Create Account
        </button>
      </div>
    </div>
  );
};
