import assert from 'node:assert/strict';
import {
  buildGroupedFeedSections,
  computeEntryBaselineDiff,
  computeMonthOverMonthDiff,
} from './recurringUtils';
import type { RecurringSeriesRollup, Transaction } from '../models/types';

export function runRecurringUtilsTests(): { passed: number; failed: number } {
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

  check('computeEntryBaselineDiff reports positive/negative/equal/none in integer paise', () => {
    const higher = computeEntryBaselineDiff(16000, 15000);
    assert.equal(higher.relation, 'higher');
    assert.equal(higher.deltaPaise, 1000);

    const lower = computeEntryBaselineDiff(14000, 15000);
    assert.equal(lower.relation, 'lower');
    assert.equal(lower.deltaPaise, -1000);
    assert.equal(lower.absDeltaPaise, 1000);

    const equal = computeEntryBaselineDiff(15000, 15000);
    assert.equal(equal.relation, 'equal');
    assert.equal(equal.deltaPaise, 0);

    const none = computeEntryBaselineDiff(15000, undefined);
    assert.equal(none.hasReference, false);
  });

  check('computeMonthOverMonthDiff handles zero baseline safely', () => {
    const up = computeMonthOverMonthDiff(660000, 600000);
    assert.equal(up.direction, 'up');
    assert.equal(up.percentChange, 10);

    const noPrev = computeMonthOverMonthDiff(15000, 0);
    assert.equal(noPrev.direction, 'up');
    assert.equal(noPrev.percentChange, null);
  });

  check('buildGroupedFeedSections merges rollups into month sections even for rollup-only months', () => {
    const txApril: Transaction = {
      id: 'tx_1',
      accountId: 'acc_1',
      categoryId: 'cat_bills',
      type: 'EXPENSE',
      amount: 108000,
      currency: 'INR',
      merchantName: 'Health Insurance',
      date: '2026-04-28T10:00:00.000Z',
      source: 'MANUAL',
      createdAt: 1,
      updatedAt: 1,
    };

    const rollupApril: RecurringSeriesRollup = {
      seriesId: 'rec_cab',
      title: 'Cab Commute',
      seriesKind: 'TRACKED_GROUP',
      type: 'EXPENSE',
      categoryId: 'cat_travel',
      referenceAmount: 15000,
      year: 2026,
      month: 4,
      totalAmount: 600000,
      entryCount: 40,
      averageAmount: 15000,
      latestDate: '2026-04-29T09:00:00.000Z',
    };

    const rollupMarchOnly: RecurringSeriesRollup = {
      seriesId: 'rec_cab',
      title: 'Cab Commute',
      seriesKind: 'TRACKED_GROUP',
      type: 'EXPENSE',
      categoryId: 'cat_travel',
      referenceAmount: 15000,
      year: 2026,
      month: 3,
      totalAmount: 540000,
      entryCount: 36,
      averageAmount: 15000,
      latestDate: '2026-03-31T09:00:00.000Z',
    };

    const sections = buildGroupedFeedSections(
      [txApril],
      [
        { year: 2026, month: 4, totalIncome: 0, totalExpense: 708000, transactionCount: 41 },
        { year: 2026, month: 3, totalIncome: 0, totalExpense: 540000, transactionCount: 36 },
      ],
      [rollupApril, rollupMarchOnly]
    );

    assert.equal(sections.length, 2);
    assert.equal(sections[0].monthName, 'April');
    assert.equal(sections[0].data.length, 2);
    assert.equal(sections[0].data[0].kind, 'rollup'); // 29th > 28th
    assert.equal(sections[0].data[1].kind, 'transaction');
    assert.equal(sections[0].totalExpense, 708000);

    assert.equal(sections[1].monthName, 'March');
    assert.equal(sections[1].data.length, 1);
    assert.equal(sections[1].data[0].kind, 'rollup');
    assert.equal(sections[1].totalExpense, 540000);
  });

  console.log(`✅ recurringUtils.test.ts: ${passed} passed, ${failed} failed`);
  return { passed, failed };
}
