import assert from 'assert';
import { Transaction } from '../models/types';
import {
  buildMonthlySectionsFromFeed,
  datePresetToIsoRange,
  mergeTransactionPages,
  paginateTransactionsLocally,
} from './feedUtils';

let passed = 0;
let failed = 0;

function testCase(name: string, fn: () => void) {
  try {
    fn();
    passed++;
  } catch (err) {
    failed++;
    console.error(`FAIL [feedUtils]: ${name}`, err);
  }
}

function makeTx(overrides: Partial<Transaction> & { id: string }): Transaction {
  return {
    accountId: 'acc_hdfc',
    categoryId: 'cat_dining',
    type: 'EXPENSE',
    amount: 10000,
    currency: 'INR',
    merchantName: 'Vendor',
    date: '2026-12-05T10:00:00.000Z',
    source: 'MANUAL',
    isSplit: false,
    createdAt: 1000,
    updatedAt: 1000,
    ...overrides,
  };
}

export function runFeedUtilsTests() {
  testCase('mergeTransactionPages deduplicates IDs and keeps descending total order', () => {
    const p1 = [
      makeTx({ id: 'b', date: '2026-12-05T10:00:00.000Z', createdAt: 200 }),
      makeTx({ id: 'a', date: '2026-12-05T10:00:00.000Z', createdAt: 100 }),
    ];
    const p2 = [
      makeTx({ id: 'a', amount: 25000, date: '2026-12-05T10:00:00.000Z', createdAt: 100 }),
      makeTx({ id: 'c', date: '2026-12-06T12:00:00.000Z', createdAt: 300 }), // newer arrival mid-scroll
    ];
    const merged = mergeTransactionPages(p1, p2);
    assert.strictEqual(merged.length, 3);
    assert.strictEqual(merged[0].id, 'c');
    assert.strictEqual(merged[1].id, 'b');
    assert.strictEqual(merged[2].id, 'a');
    assert.strictEqual(merged[2].amount, 25000);
  });

  testCase('buildMonthlySectionsFromFeed uses authoritative server monthlyTotals over partial pages', () => {
    const partialRows = [
      makeTx({ id: '1', type: 'EXPENSE', amount: 5000, date: '2026-12-05T10:00:00.000Z' }),
    ];
    const sections = buildMonthlySectionsFromFeed(
      partialRows,
      [{ year: 2026, month: 12, totalIncome: 500000, totalExpense: 120000, transactionCount: 8 }],
      'ALL'
    );
    assert.strictEqual(sections.length, 1);
    assert.strictEqual(sections[0].monthName, 'December');
    assert.strictEqual(sections[0].isSurplus, true);
    assert.strictEqual(sections[0].displayAmount, 380000); // ₹5,000 - ₹1,200 even though only 1 row loaded!
  });

  testCase('paginateTransactionsLocally cursor traverses identical-date rows with zero overlap', () => {
    const dataset = [
      makeTx({ id: 'tx1', date: '2026-12-05T10:00:00.000Z', createdAt: 300, amount: 15000 }),
      makeTx({ id: 'tx2', date: '2026-12-05T10:00:00.000Z', createdAt: 200, amount: 35000 }),
      makeTx({ id: 'tx3', date: '2026-12-05T10:00:00.000Z', createdAt: 100, amount: 650000 }),
      makeTx({ id: 'tx4', date: '2026-11-20T09:00:00.000Z', createdAt: 50, merchantName: 'Groww SIP', amount: 100000 }),
    ];

    const p1 = paginateTransactionsLocally(dataset, { limit: 2, includeTotals: true });
    assert.strictEqual(p1.transactions.length, 2);
    assert.strictEqual(p1.hasMore, true);
    assert.strictEqual(p1.monthlyTotals.length, 2);

    const p2 = paginateTransactionsLocally(dataset, { limit: 2, cursor: p1.nextCursor });
    assert.strictEqual(p2.transactions.length, 2);
    assert.strictEqual(p2.hasMore, false);
    assert.strictEqual(p2.nextCursor, null);

    const bucketFiltered = paginateTransactionsLocally(dataset, { amountBuckets: ['UP_TO_200', 'ABOVE_5000'] });
    assert.strictEqual(bucketFiltered.transactions.length, 2);

    const invFiltered = paginateTransactionsLocally(dataset, { investmentOnly: true });
    assert.strictEqual(invFiltered.transactions.length, 1);
    assert.strictEqual(invFiltered.transactions[0].id, 'tx4');
  });

  testCase('datePresetToIsoRange computes THIS_MONTH bounds', () => {
    const fixedNow = new Date(2026, 11, 6, 13, 0, 0);
    const range = datePresetToIsoRange('THIS_MONTH', fixedNow);
    assert.ok(range.startDate && range.endDate);
    assert.strictEqual(new Date(range.startDate!).getMonth(), 11);
    assert.strictEqual(new Date(range.startDate!).getDate(), 1);
    assert.strictEqual(new Date(range.endDate!).getDate(), 31);
  });

  console.log(`FeedUtils Tests Completed: ${passed} passed, ${failed} failed.`);
  return { passed, failed };
}
