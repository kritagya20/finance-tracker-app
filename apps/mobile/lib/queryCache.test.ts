import assert from 'assert';
import { QueryCache } from './queryCache';

export async function runQueryCacheTests() {
  let passed = 0;
  let failed = 0;

  const test = async (name: string, fn: () => Promise<void>) => {
    try {
      await fn();
      passed++;
    } catch (err: any) {
      failed++;
      console.error(`FAIL [${name}]:`, err?.message || err);
    }
  };

  await test('getOrFetch returns cached entry within staleTime and coalesces concurrent calls', async () => {
    const cache = new QueryCache();
    let calls = 0;
    const fetcher = async () => {
      calls++;
      await new Promise((r) => setTimeout(r, 15));
      return { balance: 1000 };
    };

    const [a, b] = await Promise.all([
      cache.getOrFetch('summary', fetcher, { staleTimeMs: 10_000, tags: ['summary'] }),
      cache.getOrFetch('summary', fetcher, { staleTimeMs: 10_000, tags: ['summary'] }),
    ]);
    assert.strictEqual(calls, 1);
    assert.deepStrictEqual(a, { balance: 1000 });
    assert.deepStrictEqual(b, { balance: 1000 });

    const c = await cache.getOrFetch('summary', fetcher, { staleTimeMs: 10_000, tags: ['summary'] });
    assert.strictEqual(calls, 1);
    assert.deepStrictEqual(c, { balance: 1000 });

    const forced = await cache.getOrFetch('summary', fetcher, {
      staleTimeMs: 10_000,
      tags: ['summary'],
      forceRefresh: true,
    });
    assert.strictEqual(calls, 2);
    assert.deepStrictEqual(forced, { balance: 1000 });
  });

  await test('invalidateTags drops matching entries and prevents stale in-flight writeback', async () => {
    const cache = new QueryCache();
    let resolveFirst!: (val: string) => void;
    const firstPromise = cache.getOrFetch(
      'accounts',
      () => new Promise<string>((r) => { resolveFirst = r; }),
      { staleTimeMs: 60_000, tags: ['accounts'] }
    );

    cache.invalidateTags('accounts');
    resolveFirst('stale-accounts');
    await firstPromise;

    // Stale pre-invalidation response must NOT be cached
    assert.strictEqual(cache.getData('accounts'), undefined);
  });

  await test('rejected fetch is never cached and cleans up in-flight state', async () => {
    const cache = new QueryCache();
    let calls = 0;
    await assert.rejects(
      cache.getOrFetch('profile', async () => {
        calls++;
        throw new Error('offline');
      })
    );
    const ok = await cache.getOrFetch('profile', async () => {
      calls++;
      return { name: 'Recovered' };
    });
    assert.strictEqual(calls, 2);
    assert.deepStrictEqual(ok, { name: 'Recovered' });
  });

  console.log(`Query Cache Tests Completed: ${passed} passed, ${failed} failed.`);
  return { passed, failed };
}
