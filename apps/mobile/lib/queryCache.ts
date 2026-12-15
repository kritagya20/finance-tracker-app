/**
 * Centralized TTL query cache with concurrent read coalescing and cross-entity tag invalidation.
 * Eliminates redundant focus/mount refetches while keeping financial views consistent after mutations.
 */

export type CacheTag =
  | 'profile'
  | 'accounts'
  | 'categories'
  | 'budgets'
  | 'transactions'
  | 'summary'
  | 'analytics'
  | 'splits'
  | 'recurring'
  | 'reports'
  | 'notifications';

export const DEFAULT_STALE_TIMES = {
  profile: 180_000, // 3 minutes
  accounts: 120_000, // 2 minutes
  categories: 120_000, // 2 minutes
  budgets: 120_000, // 2 minutes
  splits: 120_000, // 2 minutes
  recurring: 60_000, // 1 minute
  transactions: 30_000, // 30 seconds
  summary: 30_000, // 30 seconds
  analytics: 30_000, // 30 seconds
} as const;

interface CacheEntry<T = unknown> {
  data: T;
  updatedAt: number;
  tags: Set<CacheTag>;
}

export interface GetOrFetchOptions {
  staleTimeMs?: number;
  tags?: CacheTag[];
  forceRefresh?: boolean;
  skipCache?: boolean;
}

export class QueryCache {
  private readonly entries = new Map<string, CacheEntry>();
  private readonly inFlight = new Map<string, { promise: Promise<unknown>; generation: number }>();
  private generation = 0;

  public getData<T>(key: string): T | undefined {
    return this.entries.get(key)?.data as T | undefined;
  }

  public setData<T>(key: string, data: T, tags: CacheTag[] = []): void {
    this.entries.set(key, {
      data,
      updatedAt: Date.now(),
      tags: new Set(tags),
    });
  }

  public async getOrFetch<T>(
    key: string,
    fetcher: () => Promise<T>,
    options: GetOrFetchOptions = {}
  ): Promise<T> {
    if (options.skipCache) {
      return fetcher();
    }

    const staleTimeMs = options.staleTimeMs ?? 30_000;
    const now = Date.now();
    const existing = this.entries.get(key);

    if (!options.forceRefresh && existing && now - existing.updatedAt < staleTimeMs) {
      return existing.data as T;
    }

    if (!options.forceRefresh) {
      const pending = this.inFlight.get(key);
      if (pending) {
        return pending.promise as Promise<T>;
      }
    }

    const startGen = this.generation;
    const tags = options.tags ?? [];
    const reqPromise = fetcher()
      .then((data) => {
        // Only write to cache if no mutation/clear invalidated the cache generation mid-flight
        if (this.generation === startGen) {
          this.setData(key, data, tags);
        }
        return data;
      })
      .finally(() => {
        const current = this.inFlight.get(key);
        if (current && current.promise === reqPromise) {
          this.inFlight.delete(key);
        }
      });

    this.inFlight.set(key, { promise: reqPromise, generation: startGen });
    return reqPromise;
  }

  public invalidateTags(...tags: CacheTag[]): void {
    if (tags.length === 0) return;
    this.generation += 1;
    const tagSet = new Set(tags);

    for (const [key, entry] of this.entries.entries()) {
      for (const tag of tagSet) {
        if (entry.tags.has(tag)) {
          this.entries.delete(key);
          break;
        }
      }
    }

    // Clear in-flight entries so subsequent callers fetch post-mutation truth instead of joining pre-mutation reads
    this.inFlight.clear();
  }

  public invalidateKey(key: string): void {
    this.generation += 1;
    this.entries.delete(key);
    this.inFlight.delete(key);
  }

  public invalidateAll(): void {
    this.clear();
  }

  public clear(): void {
    this.generation += 1;
    this.entries.clear();
    this.inFlight.clear();
  }
}

export const appQueryCache = new QueryCache();
