import assert from 'assert';
import { buildCategoryDonutGroups } from './categoryBreakdown';

function test(name: string, fn: () => void) {
  try {
    fn();
  } catch (err) {
    console.error(`FAIL: ${name}`);
    throw err;
  }
}

export function runCategoryBreakdownTests() {
  let passed = 0;

  test('keeps categories >= 5% separate and clubs only < 5% (Dec 2026 scenario)', () => {
    const input = [
      { id: 'gifts', name: 'Gifts & Family', total: 820000, colorHex: '#ec4899' },
      { id: 'health', name: 'Health & Personal Care', total: 446400, colorHex: '#f43f5e' },
      { id: 'travel', name: 'Fuel/Travel', total: 361000, colorHex: '#38bdf8' },
      { id: 'ent', name: 'Entertainment', total: 300000, colorHex: '#ec4899' },
      { id: 'groc', name: 'Groceries', total: 125000, colorHex: '#10b981' },
      { id: 'dining', name: 'Dining', total: 52500, colorHex: '#f59e0b' }, // 2.48%
      { id: 'bills', name: 'Bills', total: 14900, colorHex: '#a855f7' },   // 0.70%
    ];
    const groups = buildCategoryDonutGroups(input, 2119800);
    assert.deepStrictEqual(
      groups.map((g) => g.name),
      ['Gifts & Family', 'Health & Personal Care', 'Fuel/Travel', 'Entertainment', 'Groceries', 'Other']
    );
    const other = groups[groups.length - 1];
    assert.strictEqual(other.total, 52500 + 14900);
    assert.deepStrictEqual(other.ids, ['dining', 'bills']);
    // Duplicate #ec4899 on Entertainment should get a distinct color
    assert.notStrictEqual(groups[0].color.toLowerCase(), groups[3].color.toLowerCase());
    passed++;
  });

  test('does not club when <= 6 categories are all >= 5%', () => {
    const input = [
      { id: '1', name: 'Rent', total: 35000 },
      { id: '2', name: 'Food', total: 20000 },
      { id: '3', name: 'Travel', total: 18000 },
      { id: '4', name: 'Shopping', total: 15000 },
      { id: '5', name: 'Bills', total: 12000 },
    ];
    const groups = buildCategoryDonutGroups(input, 100000);
    assert.strictEqual(groups.length, 5);
    assert.strictEqual(groups.some((g) => g.id === 'other'), false);
    passed++;
  });

  test('clubs overflow beyond 6 primary categories even when all are >= 5%', () => {
    const input = [
      { id: 'c1', name: 'C1', total: 20000 },
      { id: 'c2', name: 'C2', total: 18000 },
      { id: 'c3', name: 'C3', total: 16000 },
      { id: 'c4', name: 'C4', total: 14000 },
      { id: 'c5', name: 'C5', total: 12000 },
      { id: 'c6', name: 'C6', total: 11000 },
      { id: 'c7', name: 'C7', total: 9000 },
    ];
    const groups = buildCategoryDonutGroups(input, 100000);
    assert.strictEqual(groups.length, 7); // 6 primary + 1 Other
    assert.strictEqual(groups[6].id, 'other');
    assert.deepStrictEqual(groups[6].ids, ['c7']);
    assert.strictEqual(groups[6].total, 9000);
    passed++;
  });

  test('merges explicit Other category into clubbed Other bucket to avoid duplicate Other rows', () => {
    const input = [
      { id: 'rent', name: 'Rent', total: 50000 },
      { id: 'other_uuid', name: 'Other', total: 10000 }, // 10%
      { id: 'food', name: 'Food', total: 37000 },
      { id: 'bills', name: 'Bills', total: 3000 }, // 3% -> clubbed
    ];
    const groups = buildCategoryDonutGroups(input, 100000);
    assert.deepStrictEqual(
      groups.map((g) => g.name),
      ['Rent', 'Food', 'Other']
    );
    assert.strictEqual(groups[2].total, 13000);
    assert.deepStrictEqual(groups[2].ids, ['other_uuid', 'bills']);
    passed++;
  });

  console.log(`CategoryBreakdown Tests Completed: ${passed} passed, 0 failed.`);
  return { passed, failed: 0 };
}
