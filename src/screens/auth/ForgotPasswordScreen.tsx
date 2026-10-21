import React, { useState, useEffect } from 'react';
import {
  KeyRound,
  Mail,
  Phone,
  ArrowLeft,
  ShieldAlert,
  ArrowRight,
  CheckCircle2,
  AlertCircle,
  Eye,
  EyeOff,
  Loader2,
  Sparkles,
} from '../../components/icons';
import { validateLoginIdentifier, detectIdentifierType, validateMpin } from '../../lib/authValidation';
import { MpinInput } from '../../components/ui/MpinInput';
import { authApiClient } from '../../services/api/authApiClient';

interface ForgotPasswordScreenProps {
  onResetSuccess: () => void;
  onNavigateLogin: () => void;
}

export const ForgotPasswordScreen: React.FC<ForgotPasswordScreenProps> = ({
  onResetSuccess,
  onNavigateLogin,
}) => {
  useEffect(() => {
    window.scrollTo({ top: 0, left: 0, behavior: 'instant' });
    document.documentElement.scrollTop = 0;
    document.body.scrollTop = 0;
  }, []);

  // Step state: 1: Request OTP, 2: Enter OTP & New MPIN, 3: Success
  const [step, setStep] = useState<1 | 2 | 3>(1);

  // Form State
  const [identifier, setIdentifier] = useState('');
  const [otp, setOtp] = useState('');
  const [newMpin, setNewMpin] = useState('');
  const [confirmMpin, setConfirmMpin] = useState('');
  const [showMpin, setShowMpin] = useState(false);

  // Status State
  const [isLoading, setIsLoading] = useState(false);
  const [apiError, setApiError] = useState<string | null>(null);

  // Touched states
  const [identifierTouched, setIdentifierTouched] = useState(false);
  const [hasSubmittedStep1, setHasSubmittedStep1] = useState(false);
  const [hasSubmittedStep2, setHasSubmittedStep2] = useState(false);

  const validation = validateLoginIdentifier(identifier);
  const detectedType = detectIdentifierType(identifier);

  const mpinValidation = validateMpin(newMpin);
  const isOtpValid = otp.trim().length === 6;
  const isConfirmMpinMatching = confirmMpin === newMpin && newMpin.length === 6;

  const showIdentifierError =
    (identifierTouched || hasSubmittedStep1) && identifier.trim().length > 0 && !validation.isValid;
  const showEmptyIdentifierError = hasSubmittedStep1 && identifier.trim().length === 0;
  const isIdentifierValid = identifier.trim().length > 0 && validation.isValid;

  // Step 1: Send OTP Challenge
  const handleRequestOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setHasSubmittedStep1(true);
    setApiError(null);

    if (!validation.isValid) {
      return;
    }

    setIsLoading(true);
    try {
      const res = await authApiClient.forgotMpin(identifier.trim());
      if (!res.success) {
        setApiError(res.error?.message || 'Failed to dispatch verification code');
        setIsLoading(false);
        return;
      }
      setIsLoading(false);
      setStep(2);
    } catch (err: any) {
      setApiError(err?.message || 'Network error while dispatching code');
      setIsLoading(false);
    }
  };

  // Step 2: Reset MPIN with OTP
  const handleResetMpin = async (e: React.FormEvent) => {
    e.preventDefault();
    setHasSubmittedStep2(true);
    setApiError(null);

    if (!isOtpValid || !mpinValidation.isValid || !isConfirmMpinMatching) {
      return;
    }

    setIsLoading(true);
    try {
      const res = await authApiClient.resetMpin(identifier.trim(), otp.trim(), newMpin);
      if (!res.success) {
        setApiError(res.error?.message || 'Failed to reset MPIN');
        setIsLoading(false);
        return;
      }
      setIsLoading(false);
      setStep(3);
    } catch (err: any) {
      setApiError(err?.message || 'Network error while resetting MPIN');
      setIsLoading(false);
    }
  };

  return (
    <div className="flex flex-col justify-between min-h-[85dvh] pt-6 pb-4">
      <div>
        {/* Back Button */}
        <button
          type="button"
          onClick={step === 2 ? () => setStep(1) : onNavigateLogin}
          className="flex items-center gap-1.5 min-h-[48px] text-xs font-semibold text-theme-muted hover:text-theme-primary transition-colors active:scale-[0.98]"
        >
          <ArrowLeft className="size-4" />
          <span>{step === 2 ? 'Back to Identifier' : 'Back to Sign In'}</span>
        </button>

        {/* Brand Header */}
        <div className="mt-4 flex flex-col items-center text-center">
          <div className="flex size-14 items-center justify-center rounded-2xl bg-theme-card-subtle text-violet-600 dark:text-violet-400 border border-theme-border shadow-lg">
            <KeyRound className="size-7" />
          </div>
          <h1 className="mt-3 text-2xl font-bold tracking-tight text-theme-primary">
            {step === 2 ? 'Verify & Reset MPIN' : 'Reset 6-Digit MPIN'}
          </h1>
          <p className="mt-1 text-xs text-theme-muted max-w-[280px]">
            {step === 2
              ? 'Enter the 6-digit OTP code and choose your new MPIN.'
              : 'Recover access using your registered email or 10-digit mobile number.'}
          </p>
        </div>

        {/* Form / Content Card */}
        <div className="mt-6 rounded-2xl border border-theme-border bg-theme-card p-5 shadow-xl space-y-4 transition-colors">
          {/* STEP 1: REQUEST OTP */}
          {step === 1 && (
            <form onSubmit={handleRequestOtp} className="space-y-4" noValidate>
              <div className="space-y-1.5">
                <label className="text-xs font-medium text-theme-secondary">
                  Registered Email or Mobile Number <span className="text-rose-500 ml-0.5" aria-hidden="true">*</span>
                </label>
                <div className="relative">
                  {detectedType === 'phone' ? (
                    <Phone className="absolute left-3.5 top-4 size-4 text-violet-500 transition-colors" />
                  ) : (
                    <Mail className="absolute left-3.5 top-4 size-4 text-theme-muted transition-colors" />
                  )}
                  <input
                    type="text"
                    autoComplete="username"
                    autoCapitalize="none"
                    autoCorrect="off"
                    placeholder="Email or Mobile Number"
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
                  <p className="text-xs font-medium text-rose-400 flex items-start gap-1.5 mt-1 animate-in fade-in duration-150">
                    <AlertCircle className="size-3.5 shrink-0 mt-0.5" />
                    <span>{validation.errorMessage}</span>
                  </p>
                )}
                {showEmptyIdentifierError && (
                  <p className="text-xs font-medium text-rose-400 flex items-start gap-1.5 mt-1 animate-in fade-in duration-150">
                    <AlertCircle className="size-3.5 shrink-0 mt-0.5" />
                    <span>Please enter your registered email or mobile number.</span>
                  </p>
                )}
              </div>

              {/* Zero-Knowledge Note */}
              <div className="flex items-start gap-2 rounded-xl bg-amber-500/10 p-3 border border-amber-500/20 text-amber-800 dark:text-amber-300 text-[11px] leading-relaxed">
                <ShieldAlert className="size-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
                <span>
                  Ledger stores data securely. A temporary verification code will be sent to confirm your identity.
                </span>
              </div>

              {apiError && (
                <p className="text-xs font-medium text-rose-400 flex items-center gap-1.5 mt-1.5 animate-in fade-in duration-150">
                  <AlertCircle className="size-3.5 shrink-0" />
                  <span>{apiError}</span>
                </p>
              )}

              {/* Send CTA */}
              <button
                type="submit"
                disabled={isLoading}
                className="w-full h-12 flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-violet-600 to-violet-500 text-sm font-semibold text-white shadow-lg shadow-violet-900/30 transition-transform active:scale-[0.97] hover:brightness-110 disabled:opacity-60"
              >
                {isLoading ? (
                  <>
                    <Loader2 className="size-4 animate-spin" />
                    <span>Sending Code...</span>
                  </>
                ) : (
                  <>
                    <span>Send Verification Code</span>
                    <ArrowRight className="size-4" />
                  </>
                )}
              </button>
            </form>
          )}

          {/* STEP 2: VERIFY OTP & ENTER NEW MPIN */}
          {step === 2 && (
            <form onSubmit={handleResetMpin} className="space-y-4" noValidate>
              {/* Quick Demo OTP Pill */}
              <div className="flex items-center justify-between p-2.5 rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-xs">
                <div className="flex items-center gap-2 text-emerald-600 dark:text-emerald-400 font-medium">
                  <Sparkles className="size-4 shrink-0" />
                  <span>Demo Verification Code</span>
                </div>
                <button
                  type="button"
                  onClick={() => setOtp('948201')}
                  className="px-2 py-0.5 rounded-lg bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 font-mono font-bold hover:bg-emerald-500/30 transition-colors"
                >
                  Auto-fill 948201
                </button>
              </div>

              {/* 6-Digit OTP */}
              <div className="space-y-1.5">
                <label className="text-xs font-medium text-theme-secondary block text-center">
                  6-Digit Verification Code <span className="text-rose-500 ml-0.5" aria-hidden="true">*</span>
                </label>
                <MpinInput
                  length={6}
                  value={otp}
                  onChange={setOtp}
                  hasError={hasSubmittedStep2 && !isOtpValid}
                  isSuccess={isOtpValid}
                  showValue={true}
                  autoFocus={true}
                />
              </div>

              {/* New MPIN */}
              <div className="space-y-1.5 pt-2">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-medium text-theme-secondary">
                    New 6-Digit MPIN <span className="text-rose-500 ml-0.5" aria-hidden="true">*</span>
                  </label>
                  <button
                    type="button"
                    onClick={() => setShowMpin(!showMpin)}
                    className="text-[11px] font-medium text-violet-600 dark:text-violet-400 hover:underline flex items-center gap-1"
                  >
                    {showMpin ? <EyeOff className="size-3.5" /> : <Eye className="size-3.5" />}
                    <span>{showMpin ? 'Hide' : 'Show'}</span>
                  </button>
                </div>
                <MpinInput
                  length={6}
                  value={newMpin}
                  onChange={(val) => {
                    setNewMpin(val);
                    if (apiError) setApiError(null);
                  }}
                  hasError={(hasSubmittedStep2 && !mpinValidation.isValid) || !!apiError}
                  isSuccess={newMpin.length === 6 && mpinValidation.isValid && !apiError}
                  showValue={showMpin}
                />
                {hasSubmittedStep2 && !mpinValidation.isValid && (
                  <p className="text-xs font-medium text-rose-400 flex items-center gap-1.5 mt-1.5 animate-in fade-in duration-150">
                    <AlertCircle className="size-3.5 shrink-0" />
                    <span>{mpinValidation.errorMessage}</span>
                  </p>
                )}
              </div>

              {/* Confirm New MPIN */}
              <div className="space-y-1.5 pt-1">
                <label className="text-xs font-medium text-theme-secondary">
                  Confirm New MPIN <span className="text-rose-500 ml-0.5" aria-hidden="true">*</span>
                </label>
                <MpinInput
                  length={6}
                  value={confirmMpin}
                  onChange={(val) => {
                    setConfirmMpin(val);
                    if (apiError) setApiError(null);
                  }}
                  hasError={(hasSubmittedStep2 && !isConfirmMpinMatching) || !!apiError}
                  isSuccess={isConfirmMpinMatching && !apiError}
                  showValue={showMpin}
                />
                {hasSubmittedStep2 && !isConfirmMpinMatching && (
                  <p className="text-xs font-medium text-rose-400 flex items-center gap-1.5 mt-1.5 animate-in fade-in duration-150">
                    <AlertCircle className="size-3.5 shrink-0" />
                    <span>MPINs do not match.</span>
                  </p>
                )}
              </div>

              {apiError && (
                <p className="text-xs font-medium text-rose-400 flex items-center gap-1.5 mt-1.5 animate-in fade-in duration-150">
                  <AlertCircle className="size-3.5 shrink-0" />
                  <span>{apiError}</span>
                </p>
              )}

              {/* Reset CTA */}
              <button
                type="submit"
                disabled={isLoading}
                className="w-full h-12 flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-violet-600 to-violet-500 text-sm font-semibold text-white shadow-lg shadow-violet-900/30 transition-transform active:scale-[0.97] hover:brightness-110 disabled:opacity-60"
              >
                {isLoading ? (
                  <>
                    <Loader2 className="size-4 animate-spin" />
                    <span>Resetting MPIN...</span>
                  </>
                ) : (
                  <>
                    <span>Confirm & Reset MPIN</span>
                    <ArrowRight className="size-4" />
                  </>
                )}
              </button>
            </form>
          )}

          {/* STEP 3: SUCCESS */}
          {step === 3 && (
            <div className="py-4 text-center space-y-3">
              <div className="inline-flex size-12 items-center justify-center rounded-full bg-emerald-500/20 text-emerald-600 dark:text-emerald-400 font-bold">
                ✓
              </div>
              <h2 className="text-base font-semibold text-theme-primary">
                MPIN Reset Successfully
              </h2>
              <p className="text-xs text-theme-muted leading-relaxed">
                Your 6-digit MPIN has been updated. You can now sign in with your new security credentials.
              </p>
              <button
                type="button"
                onClick={onResetSuccess}
                className="w-full h-12 mt-2 flex items-center justify-center rounded-xl bg-gradient-to-r from-violet-600 to-violet-500 text-sm font-semibold text-white shadow-lg transition-transform active:scale-[0.97]"
              >
                Continue to Sign In
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Return to Sign In */}
      <div className="mt-4 text-center text-xs text-theme-muted">
        Remembered your MPIN?{' '}
        <button
          type="button"
          onClick={onNavigateLogin}
          className="font-semibold text-violet-600 dark:text-violet-400 hover:underline"
        >
          Sign In
        </button>
      </div>
    </div>
  );
};
