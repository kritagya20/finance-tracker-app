export const errorCopy = {
  generic: 'Something went wrong. Please try again.',
  networkUnavailable: 'Unable to reach the server. Check your connection and try again.',
  sessionExpired: 'Your session expired. Please log in again.',
  byCode: {
    INVALID_DATE_RANGE: 'End date must be on or after start date.',
    UNAUTHORIZED: 'Invalid credentials or expired session.',
    RATE_LIMITED: 'Too many attempts. Please wait a moment and try again.',
    DUPLICATE_ENTRY: 'This record already exists.',
    VALIDATION_ERROR: 'Please check the highlighted fields and try again.',
  } as Record<string, string>,
  toast: {
    variantTitles: {
      success: 'Success',
      error: 'Error',
      warning: 'Notice',
      info: 'Info',
    },
    genericFallback: 'Something went wrong; please try again',
    connectionTitle: 'Connection error',
    connectionMessage: 'Unable to reach server; check your connection',
    authFailedTitle: 'Authentication failed',
    sessionExpiredTitle: 'Session expired',
    sessionExpiredFallback: 'Please sign in to continue',
    accountLockedTitle: 'Account locked',
    rateLimitTitle: 'Rate limit reached',
    rateLimitFallback: 'Too many requests; please wait a moment',
    invalidInputTitle: 'Invalid input',
    restrictedTitle: 'Action restricted',
    notFoundTitle: 'Not found',
    conflictTitle: 'Conflict',
    cannotCompleteTitle: 'Cannot complete',
    featureUnavailableTitle: 'Feature unavailable',
    serverErrorTitle: 'Server error',
    serverErrorFallback: 'Something went wrong on the server',
    actionFailedTitle: 'Action failed',
    referenceCatalogLoadFailed: 'Unable to load reference catalogs from server',
  },
} as const;

export interface ApiLikeError {
  code?: string;
  message?: string;
}

/**
 * Resolve a user-facing error message from a structured API error or unknown throwable.
 * Prefers mapped code copy -> non-empty server message -> provided fallback -> generic copy.
 */
export function resolveCopyErrorMessage(err: unknown, fallback: string = errorCopy.generic): string {
  if (err && typeof err === 'object') {
    const maybeErr = err as ApiLikeError;
    if (maybeErr.code && typeof errorCopy.byCode[maybeErr.code] === 'string') {
      return errorCopy.byCode[maybeErr.code];
    }
    if (typeof maybeErr.message === 'string' && maybeErr.message.trim().length > 0) {
      return maybeErr.message;
    }
  }
  return fallback;
}
