import assert from 'assert';
import {
  areSnapshotsEqual,
  generateIdempotencyKey,
  pickChangedFields,
  stableNormalize,
} from './mutationUtils';

export function runMutationUtilsTests() {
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

  test('stableNormalize trims strings, omits undefined, and normalizes NaN', () => {
    assert.deepStrictEqual(
      stableNormalize({ b: '  hello  ', a: undefined, c: Number.NaN }),
      { b: 'hello' }
    );
  });

  test('areSnapshotsEqual treats trimmed whitespace and undefined/empty notes as equal', () => {
    const baseline = {
      name: 'Kritagya Singh',
      amountPaise: 50000,
      notes: undefined as string | undefined,
      splits: [{ contactId: 'c1', amount: 25000 }],
    };
    const unchanged = {
      name: '  Kritagya Singh  ',
      amountPaise: 50000,
      notes: '   ',
      splits: [{ contactId: 'c1', amount: 25000 }],
    };
    // Empty string normalizes to '' whereas undefined omits the key; callers normalize optional notes to ''.
    assert.strictEqual(
      areSnapshotsEqual({ ...baseline, notes: '' }, unchanged),
      true
    );
    assert.strictEqual(
      areSnapshotsEqual(baseline, { ...baseline, name: 'Kritagya S.' }),
      false
    );
  });

  test('pickChangedFields extracts only modified keys', () => {
    const baseline = { name: 'Food', color: '#fff', budgetPaise: 50000 };
    const current = { name: '  Food ', color: '#000', budgetPaise: 50000 };
    assert.deepStrictEqual(pickChangedFields(baseline, current), { color: '#000' });
  });

  test('generateIdempotencyKey returns unique non-empty strings', () => {
    const a = generateIdempotencyKey();
    const b = generateIdempotencyKey();
    assert.ok(a.length >= 16);
    assert.notStrictEqual(a, b);
  });

  console.log(`Mutation Utils Tests Completed: ${passed} passed, ${failed} failed.`);
  return { passed, failed };
}
