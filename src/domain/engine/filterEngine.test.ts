import { filterTransactions, INITIAL_FILTER_STATE } from './filterEngine';
import { Transaction } from '../models/types';

/**
 * Unit Test Suite for Filter Engine Timeframe Operations
 */
export function runFilterEngineTests(): { passed: number; failed: number } {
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

  const now = Date.now();
  const mockTxs: Transaction[] = [
    {
      id: '1',
      merchantName: 'Swiggy Instamart',
      amount: 150000,
      currency: 'INR',
      type: 'EXPENSE',
      categoryId: 'cat_food',
      accountId: 'acc1',
      source: 'MANUAL',
      date: new Date().toISOString(),
      createdAt: now,
      updatedAt: now,
    },
    {
      id: '2',
      merchantName: 'Amazon',
      amount: 500000,
      currency: 'INR',
      type: 'EXPENSE',
      categoryId: 'cat_shopping',
      accountId: 'acc1',
      source: 'MANUAL',
      date: '2020-01-01T10:00:00.000Z',
      createdAt: now - 100000,
      updatedAt: now - 100000,
    },
  ];

  // 1. ALL filter
  const allResult = filterTransactions(mockTxs, INITIAL_FILTER_STATE);
  assert(allResult.length === 2, `INITIAL_FILTER_STATE should return 2 transactions, got ${allResult.length}`);

  // 2. THIS_MONTH filter
  const monthFilter = { ...INITIAL_FILTER_STATE, datePreset: 'THIS_MONTH' as const };
  const monthResult = filterTransactions(mockTxs, monthFilter);
  assert(monthResult.length === 1 && monthResult[0].id === '1', 'THIS_MONTH filter should return only recent transaction');

  console.log(`FilterEngine Tests Completed: ${passed} passed, ${failed} failed.`);
  return { passed, failed };
}

// Execute tests if invoked directly
if (typeof process !== 'undefined' && process.argv && process.argv[1]?.includes('filterEngine.test')) {
  runFilterEngineTests();
}
