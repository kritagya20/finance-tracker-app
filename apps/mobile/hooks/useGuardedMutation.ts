import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { areSnapshotsEqual, generateIdempotencyKey } from '@/lib/mutationUtils';

/**
 * Tracks whether normalized form state differs from its initial baseline snapshot.
 */
export function useFormDirtyState<T>(baseline: T, current: T): { isDirty: boolean } {
  const isDirty = useMemo(() => !areSnapshotsEqual(baseline, current), [baseline, current]);
  return { isDirty };
}

export interface GuardedMutationMeta {
  idempotencyKey?: string;
}

export interface UseGuardedMutationOptions {
  /** Generate and preserve one Idempotency-Key per user submit intent. */
  idempotent?: boolean;
  /** When explicitly false, short-circuit without firing the mutation and call onNoChanges. */
  isDirty?: boolean;
  /** Invoked when submit is triggered while isDirty === false. */
  onNoChanges?: () => void;
  /** Optional error handler; when provided, errors are routed here instead of rejecting execute(). */
  onError?: (err: unknown) => void;
  /**
   * Optional serialization/version key representing the current payload.
   * When it changes after a failed submit, the pending Idempotency-Key rotates automatically
   * so edited retries do not collide with the backend's payload-mismatch check.
   */
  payloadSignature?: string;
}

export interface GuardedMutationHandle<TArgs extends any[], TResult> {
  execute: (...args: TArgs) => Promise<TResult | undefined>;
  isSubmitting: boolean;
  resetIntent: () => void;
}

/**
 * Centralizes synchronous double-tap locking (useRef mutex), reactive loading state,
 * no-change short-circuiting, and submit-intent Idempotency-Key lifecycle.
 */
export function useGuardedMutation<TArgs extends any[] = [], TResult = void>(
  fn: (meta: GuardedMutationMeta, ...args: TArgs) => Promise<TResult> | TResult,
  options: UseGuardedMutationOptions = {}
): GuardedMutationHandle<TArgs, TResult> {
  const { idempotent = false, isDirty, onNoChanges, onError, payloadSignature } = options;

  const [isSubmitting, setIsSubmitting] = useState(false);
  const inFlightRef = useRef(false);
  const mountedRef = useRef(true);
  const intentKeyRef = useRef<string | null>(null);
  const prevSigRef = useRef<string | undefined>(payloadSignature);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  useEffect(() => {
    if (payloadSignature !== prevSigRef.current) {
      prevSigRef.current = payloadSignature;
      intentKeyRef.current = null;
    }
  }, [payloadSignature]);

  const resetIntent = useCallback(() => {
    intentKeyRef.current = null;
  }, []);

  const execute = useCallback(
    async (...args: TArgs): Promise<TResult | undefined> => {
      if (inFlightRef.current) {
        return undefined;
      }

      if (isDirty === false) {
        onNoChanges?.();
        return undefined;
      }

      inFlightRef.current = true;
      if (mountedRef.current) {
        setIsSubmitting(true);
      }

      let idempotencyKey: string | undefined;
      if (idempotent) {
        if (!intentKeyRef.current) {
          intentKeyRef.current = generateIdempotencyKey();
        }
        idempotencyKey = intentKeyRef.current;
      }

      try {
        const result = await fn({ idempotencyKey }, ...args);
        // Rotate key only after success; transient failures retain the same key for safe retries.
        intentKeyRef.current = null;
        return result;
      } catch (err) {
        if (onError) {
          onError(err);
          return undefined;
        }
        throw err;
      } finally {
        inFlightRef.current = false;
        if (mountedRef.current) {
          setIsSubmitting(false);
        }
      }
    },
    [fn, idempotent, isDirty, onError, onNoChanges]
  );

  return { execute, isSubmitting, resetIntent };
}
