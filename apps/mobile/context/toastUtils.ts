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
  success: 'Success',
  error: 'Error',
  warning: 'Notice',
  info: 'Info',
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
export function normalizeToastMessage(raw: string, fallback = 'Something went wrong; please try again'): string {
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
    : 'Something went wrong; please try again';

  // Network offline / unreachable detection (browser fetch or RN network exception)
  if (
    status === 0 ||
    /network request failed|failed to fetch|network error|load failed/i.test(rawMessage)
  ) {
    return {
      variant: 'error',
      title: 'Connection error',
      message: 'Unable to reach server; check your connection',
      durationMs: DEFAULT_TOAST_DURATIONS.error,
    };
  }

  if (code === 'INVALID_CREDENTIALS' || code === 'INVALID_CURRENT_MPIN') {
    return {
      variant: 'error',
      title: 'Authentication failed',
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
      title: 'Session expired',
      message: normalizeToastMessage(rawMessage, 'Please sign in to continue'),
      durationMs: DEFAULT_TOAST_DURATIONS.warning,
    };
  }

  if (status === 423 || code === 'ACCOUNT_LOCKED') {
    return {
      variant: 'warning',
      title: 'Account locked',
      message: normalizeToastMessage(rawMessage, fallback),
      durationMs: DEFAULT_TOAST_DURATIONS.error,
    };
  }

  if (status === 429 || code === 'RATE_LIMIT_EXCEEDED' || code === 'OTP_ATTEMPTS_EXCEEDED') {
    return {
      variant: 'warning',
      title: 'Rate limit reached',
      message: normalizeToastMessage(rawMessage, 'Too many requests; please wait a moment'),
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
      title: 'Invalid input',
      message: normalizeToastMessage(rawMessage, fallback),
      durationMs: DEFAULT_TOAST_DURATIONS.warning,
    };
  }

  if (status === 403 || code === 'CANNOT_MODIFY_DEFAULT_CATEGORY') {
    return {
      variant: 'warning',
      title: 'Action restricted',
      message: normalizeToastMessage(rawMessage, fallback),
      durationMs: DEFAULT_TOAST_DURATIONS.warning,
    };
  }

  if (status === 404 || code.endsWith('_NOT_FOUND')) {
    return {
      variant: 'error',
      title: 'Not found',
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
      title: 'Conflict',
      message: normalizeToastMessage(rawMessage, fallback),
      durationMs: DEFAULT_TOAST_DURATIONS.warning,
    };
  }

  if (status === 422 || code === 'NO_DATA_TO_EXPORT' || code === 'EXPORT_LIMIT_EXCEEDED') {
    return {
      variant: 'warning',
      title: 'Cannot complete',
      message: normalizeToastMessage(rawMessage, fallback),
      durationMs: DEFAULT_TOAST_DURATIONS.warning,
    };
  }

  if (status === 503 || code.endsWith('_UNAVAILABLE')) {
    return {
      variant: 'warning',
      title: 'Feature unavailable',
      message: normalizeToastMessage(rawMessage, fallback),
      durationMs: DEFAULT_TOAST_DURATIONS.warning,
    };
  }

  if (status !== undefined && status >= 500) {
    return {
      variant: 'error',
      title: 'Server error',
      message: normalizeToastMessage(rawMessage, 'Something went wrong on the server'),
      durationMs: DEFAULT_TOAST_DURATIONS.error,
    };
  }

  return {
    variant: 'error',
    title: 'Action failed',
    message: normalizeToastMessage(rawMessage, fallback),
    durationMs: DEFAULT_TOAST_DURATIONS.error,
  };
}
