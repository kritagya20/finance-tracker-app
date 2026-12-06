import assert from 'assert';
import { ApiError } from '../lib/apiClient';
import { isAbortError, normalizeApiToast, normalizeToastMessage } from './toastUtils';

export function runToastUtilsTests() {
  let passed = 0;
  let failed = 0;

  const test = (name: string, fn: () => void) => {
    try {
      fn();
      passed++;
    } catch (err: any) {
      failed++;
      console.error(`FAIL [${name}]:`, err?.message || err);
    }
  };

  test('normalizeToastMessage cleans prefixes, whitespace, and trailing periods', () => {
    assert.strictEqual(
      normalizeToastMessage('Error:   failed to export.  '),
      'Failed to export'
    );
    assert.strictEqual(
      normalizeToastMessage('ApiError: invalid date range.'),
      'Invalid date range'
    );
    assert.strictEqual(
      normalizeToastMessage('Loading...'),
      'Loading...'
    );
    assert.strictEqual(
      normalizeToastMessage('', 'Fallback notice'),
      'Fallback notice'
    );
  });

  test('normalizeApiToast maps 401 session errors cleanly', () => {
    const res = normalizeApiToast(
      new ApiError(401, 'TOKEN_EXPIRED', 'Session expired; please sign in again.')
    );
    assert.strictEqual(res.variant, 'warning');
    assert.strictEqual(res.title, 'Session expired');
    assert.strictEqual(res.message, 'Session expired; please sign in again');
  });

  test('normalizeApiToast maps validation errors cleanly', () => {
    const res = normalizeApiToast(
      new ApiError(422, 'VALIDATION_FAILED', 'Amount must be greater than zero.')
    );
    assert.strictEqual(res.variant, 'warning');
    assert.strictEqual(res.title, 'Invalid input');
    assert.strictEqual(res.message, 'Amount must be greater than zero');
  });

  test('normalizeApiToast maps conflict and lock errors cleanly', () => {
    const res = normalizeApiToast(
      new ApiError(409, 'SETTLED_TRANSACTION_LOCKED', 'Settled split transactions cannot be edited or deleted')
    );
    assert.strictEqual(res.variant, 'warning');
    assert.strictEqual(res.title, 'Conflict');
    assert.strictEqual(res.message, 'Settled split transactions cannot be edited or deleted');
  });

  test('normalizeApiToast maps 5xx and offline errors cleanly', () => {
    const serverErr = normalizeApiToast(
      new ApiError(500, 'INTERNAL_SERVER_ERROR', 'Something went wrong on the server')
    );
    assert.strictEqual(serverErr.variant, 'error');
    assert.strictEqual(serverErr.title, 'Server error');

    const netErr = normalizeApiToast(new TypeError('Failed to fetch'));
    assert.strictEqual(netErr.variant, 'error');
    assert.strictEqual(netErr.title, 'Connection error');
    assert.strictEqual(netErr.message, 'Unable to reach server; check your connection');
  });

  test('isAbortError recognizes REQUEST_ABORTED and AbortError', () => {
    assert.strictEqual(isAbortError(new ApiError(0, 'REQUEST_ABORTED', 'Request cancelled')), true);
    const domAbort = new Error('aborted');
    domAbort.name = 'AbortError';
    assert.strictEqual(isAbortError(domAbort), true);
    assert.strictEqual(isAbortError(new ApiError(500, 'INTERNAL_SERVER_ERROR', 'boom')), false);
  });

  test('normalizeApiToast maps idempotency conflict and mismatch cleanly', () => {
    const inProgress = normalizeApiToast(
      new ApiError(409, 'REQUEST_IN_PROGRESS', 'A matching request is already in progress; please wait')
    );
    assert.strictEqual(inProgress.variant, 'warning');
    assert.strictEqual(inProgress.title, 'In progress');

    const mismatch = normalizeApiToast(
      new ApiError(422, 'IDEMPOTENCY_KEY_REUSED_WITH_DIFFERENT_PAYLOAD', 'Payload changed')
    );
    assert.strictEqual(mismatch.variant, 'warning');
    assert.strictEqual(mismatch.title, 'Please retry');
  });

  console.log(`Toast Utils Tests Completed: ${passed} passed, ${failed} failed.`);
  return { passed, failed };
}
