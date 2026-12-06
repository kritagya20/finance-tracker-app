import {
  IntegerMoney,
  RecurringSeriesRollup,
  Transaction,
} from '../models/types';
import {
  FEED_MONTH_NAMES,
  FeedMonthSection,
} from './feedUtils';
import {
  getEffectiveExpenseAmount,
  getEffectiveIncomeAmount,
} from './splitUtils';
import type { MonthlyTransactionTotal } from '../../services/contracts/IFinanceRepository';

export type ActivityFeedRow =
  | { kind: 'transaction'; id: string; sortDateMs: number; transaction: Transaction }
  | { kind: 'rollup'; id: string; sortDateMs: number; rollup: RecurringSeriesRollup };

export interface GroupedFeedSection {
  year: number;
  month: number; // 0..11
  monthName: string;
  key: string;
  data: ActivityFeedRow[];
  totalExpense: IntegerMoney;
  totalIncome: IntegerMoney;
  isSurplus: boolean;
  displayAmount: IntegerMoney;
}

export interface EntryBaselineDiff {
  hasReference: boolean;
  deltaPaise: IntegerMoney; // positive = above baseline, negative = below baseline
  absDeltaPaise: IntegerMoney;
  relation: 'higher' | 'lower' | 'equal' | 'none';
}

export interface MonthOverMonthDiff {
  deltaPaise: IntegerMoney;
  absDeltaPaise: IntegerMoney;
  percentChange: number | null;
  direction: 'up' | 'down' | 'flat';
}

/**
 * Computes deviation of a single entry against a series' reference/baseline amount in integer paise.
 */
export function computeEntryBaselineDiff(
  entryAmountPaise: IntegerMoney,
  referenceAmountPaise?: IntegerMoney
): EntryBaselineDiff {
  if (!referenceAmountPaise || referenceAmountPaise <= 0) {
    return {
      hasReference: false,
      deltaPaise: 0,
      absDeltaPaise: 0,
      relation: 'none',
    };
  }
  const delta = entryAmountPaise - referenceAmountPaise;
  if (delta > 0) {
    return { hasReference: true, deltaPaise: delta, absDeltaPaise: delta, relation: 'higher' };
  }
  if (delta < 0) {
    return { hasReference: true, deltaPaise: delta, absDeltaPaise: Math.abs(delta), relation: 'lower' };
  }
  return { hasReference: true, deltaPaise: 0, absDeltaPaise: 0, relation: 'equal' };
}

/**
 * Computes Month-over-Month change between this month cumulative spend and previous month cumulative spend.
 */
export function computeMonthOverMonthDiff(
  thisMonthPaise: IntegerMoney,
  prevMonthPaise: IntegerMoney
): MonthOverMonthDiff {
  const delta = thisMonthPaise - prevMonthPaise;
  const absDelta = Math.abs(delta);
  const direction = delta > 0 ? 'up' : delta < 0 ? 'down' : 'flat';
  const percentChange =
    prevMonthPaise > 0 ? Math.round((delta / prevMonthPaise) * 100) : null;
  return {
    deltaPaise: delta,
    absDeltaPaise: absDelta,
    percentChange,
    direction,
  };
}

/**
 * Merges individual feed transactions and monthly recurring series rollups into calendar month sections,
 * preserving exact server-computed monthly header totals and chronological sort order.
 */
export function buildGroupedFeedSections(
  transactions: Transaction[],
  monthlyTotals: MonthlyTransactionTotal[],
  seriesRollups: RecurringSeriesRollup[] = [],
  paymentTypeFilter: string = 'ALL',
  baseSectionsFallback?: FeedMonthSection[]
): GroupedFeedSection[] {
  const serverTotalsByKey = new Map<string, MonthlyTransactionTotal>();
  for (const mt of monthlyTotals) {
    serverTotalsByKey.set(`${mt.year}-${mt.month - 1}`, mt);
  }

  const groupMap = new Map<
    string,
    { year: number; month: number; rows: ActivityFeedRow[] }
  >();

  const ensureGroup = (year: number, month: number) => {
    const key = `${year}-${month}`;
    let group = groupMap.get(key);
    if (!group) {
      group = { year, month, rows: [] };
      groupMap.set(key, group);
    }
    return group;
  };

  for (const tx of transactions) {
    const d = new Date(tx.date);
    const group = ensureGroup(d.getFullYear(), d.getMonth());
    group.rows.push({
      kind: 'transaction',
      id: `tx:${tx.id}`,
      sortDateMs: d.getTime(),
      transaction: tx,
    });
  }

  for (const ru of seriesRollups) {
    const monthZero = Math.max(0, Math.min(11, ru.month - 1));
    const group = ensureGroup(ru.year, monthZero);
    const sortMs = new Date(ru.latestDate).getTime();
    group.rows.push({
      kind: 'rollup',
      id: `rollup:${ru.seriesId}:${ru.year}-${ru.month}`,
      sortDateMs: Number.isFinite(sortMs) ? sortMs : Date.UTC(ru.year, monthZero, 1),
      rollup: ru,
    });
  }

  // Fallback for edge case where base sections exist without rollups
  if (groupMap.size === 0 && baseSectionsFallback && baseSectionsFallback.length > 0) {
    for (const sec of baseSectionsFallback) {
      const mIdx = Math.max(0, FEED_MONTH_NAMES.indexOf(sec.monthName));
      const group = ensureGroup(sec.year, mIdx);
      for (const tx of sec.data) {
        group.rows.push({
          kind: 'transaction',
          id: `tx:${tx.id}`,
          sortDateMs: new Date(tx.date).getTime(),
          transaction: tx,
        });
      }
    }
  }

  const groups = Array.from(groupMap.entries()).sort((a, b) => {
    if (b[1].year !== a[1].year) return b[1].year - a[1].year;
    return b[1].month - a[1].month;
  });

  return groups.map(([key, { year, month, rows }]) => {
    rows.sort((a, b) => {
      if (b.sortDateMs !== a.sortDateMs) return b.sortDateMs - a.sortDateMs;
      if (a.kind !== b.kind) return a.kind === 'rollup' ? -1 : 1;
      return b.id.localeCompare(a.id);
    });

    const serverAgg = serverTotalsByKey.get(key);
    let totalExpense = 0;
    let totalIncome = 0;

    if (serverAgg) {
      totalExpense = serverAgg.totalExpense;
      totalIncome = serverAgg.totalIncome;
    } else {
      for (const row of rows) {
        if (row.kind === 'transaction') {
          if (row.transaction.type === 'EXPENSE') {
            totalExpense += getEffectiveExpenseAmount(row.transaction);
          } else if (row.transaction.type === 'INCOME') {
            totalIncome += getEffectiveIncomeAmount(row.transaction);
          }
        } else {
          if (row.rollup.type === 'EXPENSE') {
            totalExpense += row.rollup.totalAmount;
          } else if (row.rollup.type === 'INCOME') {
            totalIncome += row.rollup.totalAmount;
          }
        }
      }
    }

    let isSurplus = false;
    let displayAmount = 0;
    if (paymentTypeFilter === 'MONEY_RECEIVED') {
      isSurplus = true;
      displayAmount = totalIncome;
    } else if (paymentTypeFilter === 'MONEY_SENT') {
      isSurplus = false;
      displayAmount = totalExpense;
    } else if (totalIncome > totalExpense) {
      isSurplus = true;
      displayAmount = totalIncome - totalExpense;
    } else {
      isSurplus = false;
      displayAmount = totalExpense;
    }

    return {
      year,
      month,
      monthName: FEED_MONTH_NAMES[month] || '',
      key,
      data: rows,
      totalExpense,
      totalIncome,
      isSurplus,
      displayAmount,
    };
  });
}
