import assert from 'assert';
import { createDebouncer, STANDARD_SEARCH_DEBOUNCE_MS } from './debounce';

interface ScheduledTask {
  id: number;
  runAt: number;
  fn: () => void;
}

function withFakeTimers(run: (advanceBy: (ms: number) => void) => void) {
  const originalSetTimeout = globalThis.setTimeout;
  const originalClearTimeout = globalThis.clearTimeout;

  let now = 0;
  let nextId = 1;
  let queue: ScheduledTask[] = [];

  (globalThis as any).setTimeout = (fn: () => void, ms = 0) => {
    const id = nextId++;
    queue.push({ id, runAt: now + ms, fn });
    return id as any;
  };

  (globalThis as any).clearTimeout = (id: any) => {
    queue = queue.filter((task) => task.id !== id);
  };

  const advanceBy = (ms: number) => {
    const target = now + ms;
    while (true) {
      queue.sort((a, b) => a.runAt - b.runAt);
      const next = queue[0];
      if (!next || next.runAt > target) break;
      queue.shift();
      now = next.runAt;
      next.fn();
    }
    now = target;
  };

  try {
    run(advanceBy);
  } finally {
    globalThis.setTimeout = originalSetTimeout;
    globalThis.clearTimeout = originalClearTimeout;
  }
}

export function runDebounceTests() {
  let passed = 0;
  let failed = 0;

  const check = (name: string, fn: () => void) => {
    try {
      fn();
      passed++;
    } catch (err) {
      failed++;
      console.error(`❌ ${name}:`, err);
    }
  };

  check('standard search debounce constant is 300ms', () => {
    assert.strictEqual(STANDARD_SEARCH_DEBOUNCE_MS, 300);
  });

  check('coalesces rapid keystrokes and fires once with latest value', () => {
    withFakeTimers((advanceBy) => {
      const calls: string[] = [];
      const debounced = createDebouncer((q: string) => calls.push(q), STANDARD_SEARCH_DEBOUNCE_MS);

      debounced.schedule('s');
      advanceBy(100);
      debounced.schedule('sw');
      advanceBy(150);
      debounced.schedule('swi');
      advanceBy(299);

      assert.strictEqual(calls.length, 0);
      assert.strictEqual(debounced.isPending(), true);

      advanceBy(1);
      assert.deepStrictEqual(calls, ['swi']);
      assert.strictEqual(debounced.isPending(), false);
    });
  });

  check('cancel aborts pending execution cleanly', () => {
    withFakeTimers((advanceBy) => {
      const calls: string[] = [];
      const debounced = createDebouncer((q: string) => calls.push(q), 300);

      debounced.schedule('uber');
      assert.strictEqual(debounced.isPending(), true);
      advanceBy(150);
      debounced.cancel();

      assert.strictEqual(debounced.isPending(), false);
      advanceBy(500);
      assert.deepStrictEqual(calls, []);
    });
  });

  check('flush executes pending call immediately and prevents duplicate timer fire', () => {
    withFakeTimers((advanceBy) => {
      const calls: string[] = [];
      const debounced = createDebouncer((q: string) => calls.push(q), 300);

      debounced.schedule('zomato');
      advanceBy(120);
      debounced.flush();

      assert.deepStrictEqual(calls, ['zomato']);
      assert.strictEqual(debounced.isPending(), false);

      advanceBy(500);
      assert.deepStrictEqual(calls, ['zomato']);
    });
  });

  check('flush with override runs immediately (e.g., clear or keyboard submit)', () => {
    withFakeTimers((advanceBy) => {
      const calls: string[] = [];
      const debounced = createDebouncer((q: string) => calls.push(q), 300);

      debounced.schedule('amazon');
      debounced.flush('');

      assert.deepStrictEqual(calls, ['']);
      assert.strictEqual(debounced.isPending(), false);

      advanceBy(500);
      assert.deepStrictEqual(calls, ['']);
    });
  });

  console.log(`Debounce Tests Completed: ${passed} passed, ${failed} failed.`);
  return { passed, failed };
}
