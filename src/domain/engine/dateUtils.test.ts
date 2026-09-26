import {
  formatDateDDMMYYYY,
  formatDateTimeDDMMYYYY,
  formatDateRangeDDMMYYYY,
  formatContextualDateDDMMYYYY,
} from './dateUtils';

/**
 * Unit Test Suite for Date Invariants (Strict DD-MM-YYYY Display Format)
 */
export function runDateUtilsTests(): { passed: number; failed: number } {
  let passed = 0;
  let failed = 0;

  function assert(condition: boolean, description: string) {
    if (condition) {
      passed++;
    } else {
      failed++;
      console.error(`[FAIL] ${description}`);
    }
  }

  // Sample date: 23 September 2026
  const testDate = new Date(2026, 8, 23, 16, 30, 0);

  // 1. Single Date DD-MM-YYYY
  const formattedDate = formatDateDDMMYYYY(testDate);
  assert(formattedDate === '23-09-2026', `formatDateDDMMYYYY should return 23-09-2026, got: ${formattedDate}`);

  // 2. Date Range Format DD-MM-YYYY – DD-MM-YYYY
  const endDate = new Date(2026, 8, 30);
  const formattedRange = formatDateRangeDDMMYYYY(testDate, endDate);
  assert(formattedRange === '23-09-2026 – 30-09-2026', `formatDateRangeDDMMYYYY should match range pattern, got: ${formattedRange}`);

  // 3. Date Time Format DD-MM-YYYY, hh:mm A
  const formattedDateTime = formatDateTimeDDMMYYYY(testDate);
  assert(formattedDateTime.startsWith('23-09-2026, '), `formatDateTimeDDMMYYYY should start with 23-09-2026, got: ${formattedDateTime}`);

  // 4. Contextual Date Format
  const formattedContextual = formatContextualDateDDMMYYYY(testDate);
  assert(formattedContextual.includes('23-09-2026'), `formatContextualDateDDMMYYYY should include 23-09-2026, got: ${formattedContextual}`);

  console.log(`DateUtils Tests Completed: ${passed} passed, ${failed} failed.`);
  return { passed, failed };
}

// Execute tests if invoked directly
if (typeof process !== 'undefined' && process.argv && process.argv[1]?.includes('dateUtils.test')) {
  runDateUtilsTests();
}
