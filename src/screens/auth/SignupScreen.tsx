import React, { useState, useEffect } from 'react';
import {
  Mail,
  Phone,
  User,
  Eye,
  EyeOff,
  ShieldCheck,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  AlertCircle,
  Sparkles,
  RotateCcw,
  KeyRound,
  Loader2,
} from '../../components/icons';
import {
  validatePhoneNumber,
  isValidEmail,
  validateMpin,
} from '../../lib/authValidation';
import { MpinInput } from '../../components/ui/MpinInput';
import { cn } from '../../lib/utils';
import { authApiClient } from '../../services/api/authApiClient';

interface SignupScreenProps {
  onSignupSuccess: (userName?: string) => void;
  onNavigateLogin: () => void;
}

export const SignupScreen: React.FC<SignupScreenProps> = ({
  onSignupSuccess,
  onNavigateLogin,
}) => {
  useEffect(() => {
    window.scrollTo({ top: 0, left: 0, behavior: 'instant' });
    document.documentElement.scrollTop = 0;
    document.body.scrollTop = 0;
  }, []);

  const [step, setStep] = useState<1 | 2 | 3 | 4>(1);

  // Form State
  const [name, setName] = useState('');
  const [mobile, setMobile] = useState('');
  const [email, setEmail] = useState('');
  const [otp, setOtp] = useState('');
  const [mpin, setMpin] = useState('');
  const [confirmMpin, setConfirmMpin] = useState('');
  const [showMpin, setShowMpin] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [apiError, setApiError] = useState<string | null>(null);

  // OTP Timer State
  const [otpTimer, setOtpTimer] = useState(30);
  const [canResendOtp, setCanResendOtp] = useState(false);

  // Field touched states for clean blur validation
  const [nameTouched, setNameTouched] = useState(false);
  const [mobileTouched, setMobileTouched] = useState(false);
  const [emailTouched, setEmailTouched] = useState(false);
  const [otpTouched, setOtpTouched] = useState(false);
  const [mpinTouched, setMpinTouched] = useState(false);
  const [confirmMpinTouched, setConfirmMpinTouched] = useState(false);

  // Step attempted submits
  const [step1Submitted, setStep1Submitted] = useState(false);
  const [step2Submitted, setStep2Submitted] = useState(false);
  const [step3Submitted, setStep3Submitted] = useState(false);
  const [step4Submitted, setStep4Submitted] = useState(false);

  // OTP Timer Countdown Effect
  useEffect(() => {
    let interval: NodeJS.Timeout | null = null;
    if (step === 3 && otpTimer > 0) {
      interval = setInterval(() => {
        setOtpTimer((prev) => prev - 1);
      }, 1000);
    } else if (otpTimer === 0) {
      setCanResendOtp(true);
    }
    return () => {
      if (interval) clearInterval(interval);
    };
  }, [step, otpTimer]);

  // Validations
  const mobileValidation = validatePhoneNumber(mobile);
  const isEmailValid = email.trim().length > 0 && isValidEmail(email.trim());
  const isOtpValid = otp.trim().length === 6;
  const mpinValidation = validateMpin(mpin);

  const isConfirmMpinMatching = confirmMpin === mpin && mpin.length === 6;
  let confirmMpinError: string | null = null;
  if (!confirmMpin) {
    confirmMpinError = 'Please confirm your 6-digit MPIN.';
  } else if (confirmMpin.length !== 6) {
    confirmMpinError = 'MPIN must be 6 digits.';
  } else if (confirmMpin !== mpin) {
    confirmMpinError = 'MPINs do not match.';
  }

  const showNameError = (nameTouched || step1Submitted) && !name.trim();
  const showMobileError = (mobileTouched || step2Submitted) && !mobileValidation.isValid;
  const showEmailError =
    (emailTouched || step2Submitted) && !isEmailValid;
  const showOtpError = (otpTouched || step3Submitted) && !isOtpValid;
  const showMpinError = (mpinTouched || step4Submitted) && !mpinValidation.isValid;
  const showConfirmMpinError =
    (confirmMpinTouched || step4Submitted) && confirmMpinError !== null;

  // Step Handlers
  const handleStep1Next = (e: React.FormEvent) => {
    e.preventDefault();
    setStep1Submitted(true);
    setApiError(null);
    if (!name.trim()) return;
    setStep(2);
  };

  const handleStep2Next = async (e: React.FormEvent) => {
    e.preventDefault();
    setStep2Submitted(true);
    setApiError(null);
    if (!mobileValidation.isValid || !isEmailValid) return;

    setStep(3);
    setOtpTimer(30);
    setCanResendOtp(false);
  };

  const handleResendOtp = () => {
    setOtpTimer(30);
    setCanResendOtp(false);
    setOtp('948201'); // Pre-fill 6-digit demo OTP
  };

  const handleStep3Next = (e: React.FormEvent) => {
    e.preventDefault();
    setStep3Submitted(true);
    setApiError(null);
    if (!isOtpValid) return;
    setStep(4);
  };

  const handleFinalSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setStep4Submitted(true);
    setApiError(null);
    if (!mpinValidation.isValid || !isConfirmMpinMatching) return;

    setIsLoading(true);
    try {
      const res = await authApiClient.signup({
        name: name.trim(),
        email: email.trim(),
        mobile: mobile.trim(),
        mpin,
      });

      if (!res.success) {
        setApiError(res.error?.message || 'Registration failed');
        setIsLoading(false);
        return;
      }

      // Save Last Logged-in User Info to localStorage for instant auto-remembered lock screen
      const userPayload = {
        identifier: mobile.trim() || email.trim() || name.trim(),
        displayName: name.trim(),
        mobile: mobile.trim(),
        email: email.trim(),
      };
      try {
        localStorage.setItem('ledger_last_user', JSON.stringify(userPayload));
      } catch {
        // fallback
      }

      setIsLoading(false);
      onSignupSuccess(name.trim() || 'User');
    } catch (err: any) {
      setApiError(err?.message || 'Registration failed');
      setIsLoading(false);
    }
  };

  return (
    <div className="flex flex-col justify-between min-h-[85dvh] pt-2 pb-4 select-none">
      {/* Top Header: Navigation & 4-Step Progress Indicator */}
      <div className="flex flex-col gap-2.5 pt-1">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            {step > 1 ? (
              <button
                type="button"
                onClick={() => setStep((prev) => (prev - 1) as 1 | 2 | 3 | 4)}
                aria-label="Previous step"
                className="flex size-9 items-center justify-center rounded-xl text-theme-secondary hover:text-theme-primary hover:bg-theme-card-subtle active:scale-90 transition-all"
              >
                <ArrowLeft className="size-5" />
              </button>
            ) : (
              <button
                type="button"
                onClick={onNavigateLogin}
                aria-label="Back to login"
                className="flex size-9 items-center justify-center rounded-xl text-theme-secondary hover:text-theme-primary hover:bg-theme-card-subtle active:scale-90 transition-all"
              >
                <ArrowLeft className="size-5" />
              </button>
            )}
            <span className="text-xs font-semibold text-theme-secondary">
              Step {step} of 4
            </span>
          </div>

          <span
            className={cn(
              'font-mono text-xs font-bold transition-colors',
              step === 4
                ? 'text-emerald-500 dark:text-emerald-400'
                : 'text-violet-600 dark:text-violet-400'
            )}
          >
            {step === 1 ? '25%' : step === 2 ? '50%' : step === 3 ? '75%' : '100%'}
          </span>
        </div>

        {/* 4-Segment Progress Bar */}
        <div className="grid grid-cols-4 gap-1.5 h-1.5 w-full">
          {[1, 2, 3, 4].map((s) => {
            const isActive = step >= s;
            const isFinished = step === 4;
            return (
              <div
                key={s}
                className={cn(
                  'h-full rounded-full transition-all duration-300',
                  isActive
                    ? isFinished
                      ? 'bg-emerald-500 shadow-xs shadow-emerald-500/30'
                      : 'bg-violet-600 shadow-xs shadow-violet-600/30'
                    : 'bg-theme-card-subtle border border-theme-border/50'
                )}
              />
            );
          })}
        </div>
      </div>

      {/* ------------------------------------------------------------- */}
      {/* STEP 1: IDENTITY (Full Name)                                  */}
      {/* ------------------------------------------------------------- */}
      {step === 1 && (
        <form
          onSubmit={handleStep1Next}
          noValidate
          className="flex flex-col justify-between flex-1 min-h-[70dvh] pt-6 animate-in fade-in slide-in-from-right-2 duration-200"
        >
          <div>
            <div className="flex flex-col items-center text-center">
              <div className="flex size-14 items-center justify-center rounded-3xl bg-gradient-to-br from-violet-600 via-violet-500 to-indigo-600 text-white shadow-xl shadow-violet-900/30 ring-1 ring-white/20">
                <User className="size-7 text-white" />
              </div>
              <h1 className="mt-4 text-2xl font-bold tracking-tight text-theme-primary">
                Create Your Account
              </h1>
              <p className="mt-1 text-xs text-theme-muted max-w-[280px]">
                Enter your full name to personalize your account.
              </p>
            </div>

            <div className="mt-7 rounded-2xl border border-theme-border bg-theme-card p-5 shadow-xl space-y-3.5">
              <div className="space-y-1.5">
                <label className="text-xs font-medium text-theme-secondary">
                  Full Name <span className="text-rose-500 ml-0.5" aria-hidden="true">*</span>
                </label>
                <div className="relative">
                  <User className="absolute left-3.5 top-4 size-4 text-theme-muted" />
                  <input
                    type="text"
                    autoFocus
                    autoComplete="name"
                    placeholder="e.g. Rahul Sharma"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    onBlur={() => {
                      if (name.trim().length > 0) setNameTouched(true);
                    }}
                    className={cn(
                      'w-full h-12 rounded-xl border bg-theme-input pl-10 pr-10 text-sm font-medium text-theme-primary placeholder:text-theme-muted focus:outline-none shadow-sm transition-colors',
                      showNameError
                        ? 'border-2 border-rose-500 focus:border-rose-500 focus:ring-2 focus:ring-rose-500/20'
                        : name.trim().length > 0
                        ? 'border-emerald-500/70 focus:border-emerald-500'
                        : 'border-theme-border focus:border-2 focus:border-violet-500 focus:ring-2 focus:ring-violet-500/20'
                    )}
                  />
                  {name.trim().length > 0 && (
                    <CheckCircle2 className="absolute right-3.5 top-4 size-4 text-emerald-500" />
                  )}
                </div>
                {showNameError && (
                  <p className="text-xs font-medium text-rose-400 flex items-start gap-1.5 mt-1 animate-in fade-in duration-150">
                    <AlertCircle className="size-3.5 shrink-0 mt-0.5" />
                    <span>Please enter your full name to proceed.</span>
                  </p>
                )}
              </div>
            </div>
          </div>

          <div className="pt-6 pb-2 space-y-3">
            <button
              type="submit"
              className="w-full h-12 flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-violet-600 to-violet-500 text-sm font-semibold text-white shadow-lg shadow-violet-900/30 transition-transform active:scale-[0.97] hover:brightness-110"
            >
              <span>Continue</span>
              <ArrowRight className="size-4" />
            </button>

            <div className="text-center text-xs text-theme-muted">
              Already have an account?{' '}
              <button
                type="button"
                onClick={onNavigateLogin}
                className="font-semibold text-violet-600 dark:text-violet-400 hover:underline"
              >
                Log In
              </button>
            </div>
          </div>
        </form>
      )}

      {/* ------------------------------------------------------------- */}
      {/* STEP 2: CONTACT DETAILS (Mobile & Email)                      */}
      {/* ------------------------------------------------------------- */}
      {step === 2 && (
        <form
          onSubmit={handleStep2Next}
          noValidate
          className="flex flex-col justify-between flex-1 min-h-[70dvh] pt-6 animate-in fade-in slide-in-from-right-2 duration-200"
        >
          <div>
            <div className="flex flex-col items-center text-center">
              <div className="flex size-14 items-center justify-center rounded-3xl bg-violet-500/15 text-violet-500 dark:text-violet-400 border border-violet-500/20">
                <Phone className="size-7" />
              </div>
              <h1 className="mt-4 text-2xl font-bold tracking-tight text-theme-primary">
                Mobile Number & Email
              </h1>
              <p className="mt-1 text-xs text-theme-muted max-w-[290px]">
                Mobile number is required for SMS auto-tracking.
              </p>
            </div>

            <div className="mt-7 rounded-2xl border border-theme-border bg-theme-card p-5 shadow-xl space-y-4">
              <div className="space-y-1.5">
                <label className="text-xs font-medium text-theme-secondary">
                  Mobile Number <span className="text-rose-500 ml-0.5" aria-hidden="true">*</span>
                </label>
                <div className="relative">
                  <Phone className="absolute left-3.5 top-4 size-4 text-theme-muted" />
                  <input
                    type="tel"
                    autoFocus
                    inputMode="numeric"
                    autoComplete="tel"
                    maxLength={10}
                    placeholder="10-digit mobile number"
                    value={mobile}
                    onChange={(e) => {
                      const raw = e.target.value;
                      let digits = raw.replace(/\D/g, '');
                      if (digits.startsWith('91') && digits.length > 10) {
                        digits = digits.slice(2);
                      } else if (digits.startsWith('0') && digits.length > 10) {
                        digits = digits.slice(1);
                      }
                      setMobile(digits.slice(0, 10));
                    }}
                    onBlur={() => {
                      if (mobile.trim().length > 0) setMobileTouched(true);
                    }}
                    className={cn(
                      'w-full h-12 rounded-xl border bg-theme-input pl-10 pr-10 text-sm font-medium text-theme-primary placeholder:text-theme-muted focus:outline-none shadow-sm transition-colors',
                      showMobileError
                        ? 'border-2 border-rose-500 focus:border-rose-500 focus:ring-2 focus:ring-rose-500/20'
                        : mobileValidation.isValid
                        ? 'border-emerald-500/70 focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20'
                        : 'border-theme-border focus:border-2 focus:border-violet-500 focus:ring-2 focus:ring-violet-500/20'
                    )}
                  />
                  {mobileValidation.isValid && (
                    <CheckCircle2 className="absolute right-3.5 top-4 size-4 text-emerald-500" />
                  )}
                  {showMobileError && (
                    <AlertCircle className="absolute right-3.5 top-4 size-4 text-rose-500" />
                  )}
                </div>
                {showMobileError && (
                  <p className="text-xs font-medium text-rose-400 flex items-start gap-1.5 mt-1 animate-in fade-in duration-150">
                    <AlertCircle className="size-3.5 shrink-0 mt-0.5" />
                    <span>{mobileValidation.errorMessage}</span>
                  </p>
                )}
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-medium text-theme-secondary block">
                  Email Address <span className="text-rose-500 ml-0.5" aria-hidden="true">*</span>
                </label>
                <div className="relative">
                  <Mail className="absolute left-3.5 top-4 size-4 text-theme-muted" />
                  <input
                    type="email"
                    autoComplete="email"
                    placeholder="alex@example.com"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    onBlur={() => {
                      if (email.trim().length > 0) setEmailTouched(true);
                    }}
                    className={cn(
                      'w-full h-12 rounded-xl border bg-theme-input pl-10 pr-10 text-sm font-medium text-theme-primary placeholder:text-theme-muted focus:outline-none shadow-sm transition-colors',
                      showEmailError
                        ? 'border-2 border-rose-500 focus:border-rose-500 focus:ring-2 focus:ring-rose-500/20'
                        : isEmailValid
                        ? 'border-emerald-500/70 focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20'
                        : 'border-theme-border focus:border-2 focus:border-violet-500 focus:ring-2 focus:ring-violet-500/20'
                    )}
                  />
                  {isEmailValid && (
                    <CheckCircle2 className="absolute right-3.5 top-4 size-4 text-emerald-500" />
                  )}
                  {showEmailError && (
                    <AlertCircle className="absolute right-3.5 top-4 size-4 text-rose-500" />
                  )}
                </div>
                {showEmailError && (
                  <p className="text-xs font-medium text-rose-400 flex items-start gap-1.5 mt-1 animate-in fade-in duration-150">
                    <AlertCircle className="size-3.5 shrink-0 mt-0.5" />
                    <span>{!email.trim() ? 'Email address is required.' : 'Enter a valid email address (e.g. name@domain.com)'}</span>
                  </p>
                )}
              </div>
            </div>
          </div>

          <div className="pt-6 pb-2">
            <button
              type="submit"
              className="w-full h-12 flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-violet-600 to-violet-500 text-sm font-semibold text-white shadow-lg shadow-violet-900/30 transition-transform active:scale-[0.97] hover:brightness-110"
            >
              <span>Send Verification Code</span>
              <ArrowRight className="size-4" />
            </button>
          </div>
        </form>
      )}

      {/* ------------------------------------------------------------- */}
      {/* STEP 3: OTP VERIFICATION (Verify Mobile Number)               */}
      {/* ------------------------------------------------------------- */}
      {step === 3 && (
        <form
          onSubmit={handleStep3Next}
          noValidate
          className="flex flex-col justify-between flex-1 min-h-[70dvh] pt-6 animate-in fade-in slide-in-from-right-2 duration-200"
        >
          <div>
            <div className="flex flex-col items-center text-center">
              <div className="flex size-14 items-center justify-center rounded-3xl bg-indigo-500/15 text-indigo-500 dark:text-indigo-400 border border-indigo-500/20">
                <ShieldCheck className="size-7" />
              </div>
              <h1 className="mt-4 text-2xl font-bold tracking-tight text-theme-primary">
                Verify Credentials
              </h1>
              <p className="mt-1 text-xs text-theme-muted max-w-[290px]">
                Enter 6-digit verification code sent to{' '}
                <span className="font-mono font-medium text-theme-primary">
                  +91 {mobile.slice(0, 5)} {mobile.slice(5)}
                </span>
              </p>
              <button
                type="button"
                onClick={() => setStep(2)}
                className="mt-1 text-xs font-semibold text-violet-600 dark:text-violet-400 hover:underline"
              >
                Edit Mobile & Email
              </button>
            </div>

            {/* OTP Input Card */}
            <div className="mt-6 rounded-2xl border border-theme-border bg-theme-card p-5 shadow-xl space-y-4">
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

              <div className="space-y-2">
                <label className="text-xs font-medium text-theme-secondary block text-center">
                  6-Digit OTP Code <span className="text-rose-500 ml-0.5" aria-hidden="true">*</span>
                </label>
                <MpinInput
                  length={6}
                  value={otp}
                  onChange={setOtp}
                  onBlur={() => setOtpTouched(true)}
                  hasError={showOtpError}
                  isSuccess={isOtpValid}
                  showValue={true}
                  autoFocus={true}
                />
                {showOtpError && (
                  <p className="text-xs font-medium text-rose-400 flex items-center justify-center gap-1.5 mt-1 animate-in fade-in duration-150">
                    <AlertCircle className="size-3.5 shrink-0" />
                    <span>Please enter a valid 6-digit code.</span>
                  </p>
                )}
              </div>

              {/* Resend Timer */}
              <div className="flex items-center justify-between text-xs pt-1 border-t border-theme-border/50">
                <span className="text-theme-muted">Didn't receive code?</span>
                {canResendOtp ? (
                  <button
                    type="button"
                    onClick={handleResendOtp}
                    className="font-semibold text-violet-600 dark:text-violet-400 hover:underline flex items-center gap-1"
                  >
                    <RotateCcw className="size-3" />
                    <span>Resend Code</span>
                  </button>
                ) : (
                  <span className="font-mono text-theme-muted">
                    Resend code in {otpTimer}s
                  </span>
                )}
              </div>
            </div>
          </div>

          <div className="pt-6 pb-2">
            <button
              type="submit"
              className="w-full h-12 flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-violet-600 to-violet-500 text-sm font-semibold text-white shadow-lg shadow-violet-900/30 transition-transform active:scale-[0.97] hover:brightness-110"
            >
              <span>Verify OTP & Set MPIN</span>
              <ArrowRight className="size-4" />
            </button>
          </div>
        </form>
      )}

      {/* ------------------------------------------------------------- */}
      {/* STEP 4: SECURITY MPIN (Create & Confirm 6-Digit MPIN)        */}
      {/* ------------------------------------------------------------- */}
      {step === 4 && (
        <form
          onSubmit={handleFinalSubmit}
          noValidate
          className="flex flex-col justify-between flex-1 min-h-[70dvh] pt-6 animate-in fade-in slide-in-from-right-2 duration-200"
        >
          <div>
            <div className="flex flex-col items-center text-center">
              <div className="flex size-14 items-center justify-center rounded-3xl bg-emerald-500/15 text-emerald-500 dark:text-emerald-400 border border-emerald-500/20">
                <KeyRound className="size-7" />
              </div>
              <h1 className="mt-4 text-2xl font-bold tracking-tight text-theme-primary">
                Set 6-Digit MPIN
              </h1>
              <p className="mt-1 text-xs text-theme-muted max-w-[290px]">
                Create a secret 6-digit MPIN to secure your account on this device.
              </p>
            </div>

            <div className="mt-7 rounded-2xl border border-theme-border bg-theme-card p-5 shadow-xl space-y-5">
              {/* Primary MPIN */}
              <div className="space-y-1.5">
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
                    if (mpin.length > 0) setMpinTouched(true);
                  }}
                  hasError={showMpinError || !!apiError}
                  isSuccess={mpin.length === 6 && !showMpinError && !apiError}
                  showValue={showMpin}
                  autoFocus={true}
                />
                {showMpinError && (
                  <p className="text-xs font-medium text-rose-400 flex items-center gap-1.5 mt-1.5 animate-in fade-in duration-150">
                    <AlertCircle className="size-3.5 shrink-0" />
                    <span>{mpinValidation.errorMessage}</span>
                  </p>
                )}
              </div>

              {/* Confirm MPIN */}
              <div className="space-y-1.5 pt-1">
                <label className="text-xs font-medium text-theme-secondary">
                  Confirm MPIN <span className="text-rose-500 ml-0.5" aria-hidden="true">*</span>
                </label>
                <MpinInput
                  length={6}
                  value={confirmMpin}
                  onChange={(val) => {
                    setConfirmMpin(val);
                    if (apiError) setApiError(null);
                  }}
                  onBlur={() => {
                    if (confirmMpin.length > 0) setConfirmMpinTouched(true);
                  }}
                  hasError={showConfirmMpinError || !!apiError}
                  isSuccess={isConfirmMpinMatching && !apiError}
                  showValue={showMpin}
                />
                {showConfirmMpinError && (
                  <p className="text-xs font-medium text-rose-400 flex items-center gap-1.5 mt-1.5 animate-in fade-in duration-150">
                    <AlertCircle className="size-3.5 shrink-0" />
                    <span>{confirmMpinError}</span>
                  </p>
                )}
              </div>

              {apiError && (
                <p className="text-xs font-medium text-rose-400 flex items-center gap-1.5 mt-1.5 animate-in fade-in duration-150">
                  <AlertCircle className="size-3.5 shrink-0" />
                  <span>{apiError}</span>
                </p>
              )}
            </div>
          </div>

          <div className="pt-6 pb-2">
            <button
              type="submit"
              disabled={isLoading}
              className="w-full h-12 flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-500 text-sm font-semibold text-white shadow-lg shadow-emerald-950/30 transition-transform active:scale-[0.97] hover:brightness-110 disabled:opacity-60 disabled:cursor-not-allowed"
            >
              {isLoading ? (
                <>
                  <Loader2 className="size-4 animate-spin" />
                  <span>Creating Account...</span>
                </>
              ) : (
                <>
                  <ShieldCheck className="size-4" />
                  <span>Complete & Open Account</span>
                </>
              )}
            </button>
          </div>
        </form>
      )}
    </div>
  );
};
