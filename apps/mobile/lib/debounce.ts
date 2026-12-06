export const STANDARD_SEARCH_DEBOUNCE_MS = 300;

export interface Debouncer<TArgs extends unknown[]> {
  /** Schedule trailing execution after delayMs, resetting any active timer. */
  schedule: (...args: TArgs) => void;
  /** Cancel any queued execution without invoking the callback. */
  cancel: () => void;
  /**
   * Cancel any queued execution and invoke immediately.
   * Uses explicit override args if supplied, otherwise the latest queued args.
   */
  flush: (...args: TArgs | []) => void;
  /** True while a scheduled execution is still waiting on its timer. */
  isPending: () => boolean;
}

/**
 * Create a framework-agnostic trailing-edge debouncer with cancel and flush controls.
 */
export function createDebouncer<TArgs extends unknown[]>(
  fn: (...args: TArgs) => void,
  delayMs: number = STANDARD_SEARCH_DEBOUNCE_MS
): Debouncer<TArgs> {
  const safeDelay = Number.isFinite(delayMs) && delayMs > 0 ? Math.floor(delayMs) : 0;
  let timer: ReturnType<typeof setTimeout> | null = null;
  let pendingArgs: TArgs | null = null;

  const cancel = () => {
    if (timer !== null) {
      clearTimeout(timer);
      timer = null;
    }
    pendingArgs = null;
  };

  const schedule = (...args: TArgs) => {
    if (timer !== null) {
      clearTimeout(timer);
    }
    pendingArgs = args;
    timer = setTimeout(() => {
      const argsToRun = pendingArgs;
      timer = null;
      pendingArgs = null;
      if (argsToRun) {
        fn(...argsToRun);
      }
    }, safeDelay);
  };

  const flush = (...overrideArgs: TArgs | []) => {
    const argsToRun = overrideArgs.length > 0 ? (overrideArgs as TArgs) : pendingArgs;
    cancel();
    if (argsToRun) {
      fn(...argsToRun);
    }
  };

  const isPending = () => timer !== null;

  return { schedule, cancel, flush, isPending };
}
