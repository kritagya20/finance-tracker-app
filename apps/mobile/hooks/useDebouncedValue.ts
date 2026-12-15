import { useCallback, useEffect, useRef, useState } from 'react';
import { createDebouncer, STANDARD_SEARCH_DEBOUNCE_MS } from '@/lib/debounce';

export interface UseDebouncedValueResult<T> {
  debouncedValue: T;
  isPending: boolean;
  flush: (...overrideArgs: [] | [T]) => void;
  cancel: () => void;
}

/**
 * Debounce rapidly changing values (default 300ms) while preserving immediate
 * flush (e.g. clear button or keyboard submit) and duplicate-value suppression.
 */
export function useDebouncedValue<T>(
  value: T,
  delayMs: number = STANDARD_SEARCH_DEBOUNCE_MS
): UseDebouncedValueResult<T> {
  const [debouncedValue, setDebouncedValue] = useState<T>(value);
  const [isPending, setIsPending] = useState<boolean>(false);

  const latestValueRef = useRef<T>(value);
  latestValueRef.current = value;

  const debouncedValueRef = useRef<T>(value);

  const commit = useCallback((next: T) => {
    debouncedValueRef.current = next;
    setDebouncedValue(next);
    setIsPending(false);
  }, []);

  const debouncerRef = useRef<ReturnType<typeof createDebouncer<[T]>> | null>(null);
  const debouncerDelayRef = useRef<number>(delayMs);

  if (!debouncerRef.current || debouncerDelayRef.current !== delayMs) {
    debouncerRef.current?.cancel();
    debouncerRef.current = createDebouncer((next: T) => {
      commit(next);
    }, delayMs);
    debouncerDelayRef.current = delayMs;
  }

  useEffect(() => {
    const debouncer = debouncerRef.current;
    if (!debouncer) return;

    // Skip queuing if the effective value already matches the committed value.
    if (Object.is(value, debouncedValueRef.current)) {
      debouncer.cancel();
      setIsPending(false);
      return;
    }

    setIsPending(true);
    debouncer.schedule(value);
  }, [value, delayMs]);

  useEffect(() => {
    return () => {
      debouncerRef.current?.cancel();
    };
  }, []);

  const flush = useCallback(
    (...overrideArgs: [] | [T]) => {
      const next = overrideArgs.length > 0 ? overrideArgs[0]! : latestValueRef.current;
      debouncerRef.current?.cancel();
      commit(next);
    },
    [commit]
  );

  const cancel = useCallback(() => {
    debouncerRef.current?.cancel();
    setIsPending(false);
  }, []);

  return { debouncedValue, isPending, flush, cancel };
}
