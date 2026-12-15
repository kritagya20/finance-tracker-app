import { errorCopy } from '../constants/copy/errors';

export type ToastVariant = 'success' | 'error' | 'warning' | 'info';

export interface ToastPayload {
  variant: ToastVariant;
  title: string;
  message: string;
  durationMs?: number;
}

export interface ApiErrorLike {
  status?: number;
  code?: string;
  message?: string;
  details?: unknown;
}

export const DEFAULT_TOAST_TITLES: Record<ToastVariant, string> = {
  success: errorCopy.toast.variantTitles.success,
  error: errorCopy.toast.variantTitles.error,
  warning: errorCopy.toast.variantTitles.warning,
  info: errorCopy.toast.variantTitles.info,
};

export const DEFAULT_TOAST_DURATIONS: Record<ToastVariant, number> = {
  success: 2000,
  info: 2200,
  warning: 3200,
  error: 3600,
};

/**
 * Normalizes raw toast text into clean Sentence case with no trailing period or boilerplate prefix.
 */
export function normalizeToastMessage(
  raw: string,
  fallback: string = errorCopy.toast.genericFallback
): string {
  let cleaned = (raw ?? '')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/^(ApiError|Error):\s*/i, '')
    .trim();

  if (!cleaned) {
    cleaned = fallback;
  }

  // Strip a single trailing period unless it's an ellipsis so all toast messages match visually.
  if (cleaned.endsWith('.') && !cleaned.endsWith('...')) {
    cleaned = cleaned.slice(0, -1).trimEnd();
  }

  if (!cleaned) {
    return fallback;
  }

  return cleaned.charAt(0).toUpperCase() + cleaned.slice(1);
}

export function isAbortError(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  const e = err as { name?: string; code?: string };
  return e.name === 'AbortError' || String(e.code || '').toUpperCase() === 'REQUEST_ABORTED';
}

/**
 * Maps ApiError / network / runtime exceptions into a standardized ToastPayload.
 */
export function normalizeApiToast(err: unknown, fallbackMessage?: string): ToastPayload {
  const errObj = (err && typeof err === 'object' ? (err as ApiErrorLike & { name?: string }) : null);
  const status = typeof errObj?.status === 'number' ? errObj.status : undefined;
  const code = typeof errObj?.code === 'string' ? errObj.code.toUpperCase() : '';
  const rawMessage =
    typeof err === 'string'
      ? err
      : typeof errObj?.message === 'string'
      ? errObj.message
      : '';

  const fallback = fallbackMessage
    ? normalizeToastMessage(fallbackMessage)
    : errorCopy.toast.genericFallback;

  // Network offline / unreachable detection (browser fetch or RN network exception)
  if (
    status === 0 ||
    /network request failed|failed to fetch|network error|load failed/i.test(rawMessage)
  ) {
    return {
      variant: 'error',
      title: errorCopy.toast.connectionTitle,
      message: errorCopy.toast.connectionMessage,
      durationMs: DEFAULT_TOAST_DURATIONS.error,
    };
  }

  if (code === 'INVALID_CREDENTIALS' || code === 'INVALID_CURRENT_MPIN') {
    return {
      variant: 'error',
      title: errorCopy.toast.authFailedTitle,
      message: normalizeToastMessage(rawMessage, fallback),
      durationMs: DEFAULT_TOAST_DURATIONS.error,
    };
  }

  if (
    status === 401 ||
    code === 'UNAUTHORIZED' ||
    code === 'TOKEN_EXPIRED' ||
    code === 'TOKEN_REVOKED' ||
    code === 'INVALID_REFRESH_TOKEN' ||
    code === 'COMPROMISED_TOKEN_FAMILY' ||
    code === 'MISSING_REFRESH_TOKEN'
  ) {
    return {
      variant: 'warning',
      title: errorCopy.toast.sessionExpiredTitle,
      message: normalizeToastMessage(rawMessage, errorCopy.toast.sessionExpiredFallback),
      durationMs: DEFAULT_TOAST_DURATIONS.warning,
    };
  }

  if (status === 423 || code === 'ACCOUNT_LOCKED') {
    return {
      variant: 'warning',
      title: errorCopy.toast.accountLockedTitle,
      message: normalizeToastMessage(rawMessage, fallback),
      durationMs: DEFAULT_TOAST_DURATIONS.error,
    };
  }

  if (status === 429 || code === 'RATE_LIMIT_EXCEEDED' || code === 'OTP_ATTEMPTS_EXCEEDED') {
    return {
      variant: 'warning',
      title: errorCopy.toast.rateLimitTitle,
      message: normalizeToastMessage(rawMessage, errorCopy.toast.rateLimitFallback),
      durationMs: DEFAULT_TOAST_DURATIONS.warning,
    };
  }

  if (
    code === 'REQUEST_IN_PROGRESS' ||
    code === 'IDEMPOTENCY_KEY_REUSED_WITH_DIFFERENT_PAYLOAD'
  ) {
    return {
      variant: 'warning',
      title: code === 'REQUEST_IN_PROGRESS' ? 'In progress' : 'Please retry',
      message: normalizeToastMessage(
        rawMessage,
        code === 'REQUEST_IN_PROGRESS'
          ? 'A matching request is already in progress; please wait'
          : 'Please review your changes and try again'
      ),
      durationMs: DEFAULT_TOAST_DURATIONS.warning,
    };
  }

  if (
    code === 'VALIDATION_FAILED' ||
    code === 'INVALID_JSON' ||
    code === 'INVALID_REQUEST_BODY' ||
    code === 'INVALID_UUID' ||
    code === 'WEAK_MPIN' ||
    code === 'SAME_AS_CURRENT' ||
    code.startsWith('INVALID_')
  ) {
    return {
      variant: 'warning',
      title: errorCopy.toast.invalidInputTitle,
      message: normalizeToastMessage(rawMessage, fallback),
      durationMs: DEFAULT_TOAST_DURATIONS.warning,
    };
  }

  if (status === 403 || code === 'CANNOT_MODIFY_DEFAULT_CATEGORY') {
    return {
      variant: 'warning',
      title: errorCopy.toast.restrictedTitle,
      message: normalizeToastMessage(rawMessage, fallback),
      durationMs: DEFAULT_TOAST_DURATIONS.warning,
    };
  }

  if (status === 404 || code.endsWith('_NOT_FOUND')) {
    return {
      variant: 'error',
      title: errorCopy.toast.notFoundTitle,
      message: normalizeToastMessage(rawMessage, fallback),
      durationMs: DEFAULT_TOAST_DURATIONS.error,
    };
  }

  if (
    status === 409 ||
    code.endsWith('_IN_USE') ||
    code.startsWith('DUPLICATE_') ||
    code === 'SETTLED_TRANSACTION_LOCKED'
  ) {
    return {
      variant: 'warning',
      title: errorCopy.toast.conflictTitle,
      message: normalizeToastMessage(rawMessage, fallback),
      durationMs: DEFAULT_TOAST_DURATIONS.warning,
    };
  }

  if (status === 422 || code === 'NO_DATA_TO_EXPORT' || code === 'EXPORT_LIMIT_EXCEEDED') {
    return {
      variant: 'warning',
      title: errorCopy.toast.cannotCompleteTitle,
      message: normalizeToastMessage(rawMessage, fallback),
      durationMs: DEFAULT_TOAST_DURATIONS.warning,
    };
  }

  if (status === 503 || code.endsWith('_UNAVAILABLE')) {
    return {
      variant: 'warning',
      title: errorCopy.toast.featureUnavailableTitle,
      message: normalizeToastMessage(rawMessage, fallback),
      durationMs: DEFAULT_TOAST_DURATIONS.warning,
    };
  }

  if (status !== undefined && status >= 500) {
    return {
      variant: 'error',
      title: errorCopy.toast.serverErrorTitle,
      message: normalizeToastMessage(rawMessage, errorCopy.toast.serverErrorFallback),
      durationMs: DEFAULT_TOAST_DURATIONS.error,
    };
  }

  return {
    variant: 'error',
    title: errorCopy.toast.actionFailedTitle,
    message: normalizeToastMessage(rawMessage, fallback),
    durationMs: DEFAULT_TOAST_DURATIONS.error,
  };
}
