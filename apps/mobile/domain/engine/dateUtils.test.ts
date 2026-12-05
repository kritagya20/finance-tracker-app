import assert from 'assert';
import { formatDateDDMMYYYY, parseDDMMYYYYToYMD, toLocalYMD } from './dateUtils';

export function runDateUtilsTests() {
  let passed = 0;

  assert.strictEqual(toLocalYMD('28-11-2026'), '2026-11-28');
  passed++;

  assert.strictEqual(toLocalYMD('2026-11-28'), '2026-11-28');
  passed++;

  assert.strictEqual(toLocalYMD('2026-11-28T10:00:00Z'), toLocalYMD(new Date('2026-11-28T10:00:00Z')));
  passed++;

  assert.strictEqual(formatDateDDMMYYYY('28-11-2026'), '28-11-2026');
  passed++;

  assert.strictEqual(formatDateDDMMYYYY('2026-11-28'), '28-11-2026');
  passed++;

  assert.strictEqual(parseDDMMYYYYToYMD('01-12-2026'), '2026-12-01');
  passed++;

  assert.strictEqual(parseDDMMYYYYToYMD('31-02-2026'), null);
  passed++;

  assert.strictEqual(parseDDMMYYYYToYMD('2026-12-01'), null);
  passed++;

  console.log(`DateUtils Tests Completed: ${passed} passed, 0 failed.`);
  return { passed, failed: 0 };
}
