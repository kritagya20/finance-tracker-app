/**
 * Pure utilities for form baseline diffing, dirty-state checks, and client idempotency keys.
 * Kept framework-agnostic so all logic is directly unit-testable in Node without React DOM.
 */

function isPlainObject(value: unknown): value is Record<string, unknown> {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    return false;
  }
  const proto = Object.getPrototypeOf(value);
  return proto === Object.prototype || proto === null;
}

/**
 * Recursively normalizes a form snapshot for deterministic dirty-state comparisons:
 * - Trims strings so leading/trailing whitespace changes are not treated as edits
 * - Normalizes undefined object properties out so `{ notes: undefined }` matches `{}`
 * - Sorts object keys deterministically and recursively normalizes arrays
 */
export function stableNormalize(value: unknown): unknown {
  if (typeof value === 'string') {
    return value.trim();
  }
  if (typeof value === 'number') {
    return Number.isNaN(value) ? null : value;
  }
  if (value === null || value === undefined || typeof value === 'boolean') {
    return value ?? null;
  }
  if (value instanceof Date) {
    return value.toISOString();
  }
  if (Array.isArray(value)) {
    return value.map((item) => stableNormalize(item));
  }
  if (isPlainObject(value)) {
    const out: Record<string, unknown> = {};
    const keys = Object.keys(value).sort();
    for (const key of keys) {
      const normalized = stableNormalize(value[key]);
      if (normalized !== null) {
        out[key] = normalized;
      }
    }
    return out;
  }
  return value;
}

/**
 * Deep structural equality after deterministic normalization.
 */
export function areSnapshotsEqual(baseline: unknown, current: unknown): boolean {
  const a = stableNormalize(baseline);
  const b = stableNormalize(current);
  return deepEqualNormalized(a, b);
}

function deepEqualNormalized(a: unknown, b: unknown): boolean {
  if (Object.is(a, b)) return true;
  if (typeof a !== typeof b || a === null || b === null) return false;

  if (Array.isArray(a) || Array.isArray(b)) {
    if (!Array.isArray(a) || !Array.isArray(b) || a.length !== b.length) {
      return false;
    }
    for (let i = 0; i < a.length; i++) {
      if (!deepEqualNormalized(a[i], b[i])) return false;
    }
    return true;
  }

  if (typeof a === 'object' && typeof b === 'object') {
    const recA = a as Record<string, unknown>;
    const recB = b as Record<string, unknown>;
    const keysA = Object.keys(recA);
    const keysB = Object.keys(recB);
    if (keysA.length !== keysB.length) return false;
    for (const k of keysA) {
      if (!Object.prototype.hasOwnProperty.call(recB, k)) return false;
      if (!deepEqualNormalized(recA[k], recB[k])) return false;
    }
    return true;
  }

  return false;
}

/**
 * Extracts only the fields in `current` that differ from `baseline`.
 */
export function pickChangedFields<T extends Record<string, unknown>>(
  baseline: T,
  current: T
): Partial<T> {
  const changed: Partial<T> = {};
  const keys = new Set([...Object.keys(baseline), ...Object.keys(current)]) as Set<keyof T>;
  for (const key of keys) {
    if (!areSnapshotsEqual(baseline[key], current[key])) {
      changed[key] = current[key];
    }
  }
  return changed;
}

/**
 * Generates a unique Idempotency-Key per user submit intent.
 */
export function generateIdempotencyKey(): string {
  try {
    if (
      typeof globalThis !== 'undefined' &&
      typeof (globalThis as any).crypto?.randomUUID === 'function'
    ) {
      return (globalThis as any).crypto.randomUUID();
    }
  } catch {
    // Fallback below on older RN runtimes
  }
  const timePart = Date.now().toString(36);
  const randA = Math.random().toString(36).slice(2, 10);
  const randB = Math.random().toString(36).slice(2, 10);
  return `idem_${timePart}_${randA}${randB}`;
}
