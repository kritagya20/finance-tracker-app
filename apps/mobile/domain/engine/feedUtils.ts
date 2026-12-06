import { IntegerMoney, Transaction } from '../models/types';
import { getEffectiveExpenseAmount, getEffectiveIncomeAmount } from './splitUtils';
import type {
  MonthlyTransactionTotal,
  TransactionFeedFilter,
  TransactionFeedPage,
} from '../../services/contracts/IFinanceRepository';

export const FEED_MONTH_NAMES = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];

export interface FeedMonthSection {
  year: number;
  monthName: string;
  key: string;
  data: Transaction[];
  totalExpense: IntegerMoney;
  totalIncome: IntegerMoney;
  isSurplus: boolean;
  displayAmount: IntegerMoney;
}

function compareTxDescending(a: Transaction, b: Transaction): number {
  const dateDiff = new Date(b.date).getTime() - new Date(a.date).getTime();
  if (dateDiff !== 0) return dateDiff;
  const createdDiff = (b.createdAt || 0) - (a.createdAt || 0);
  if (createdDiff !== 0) return createdDiff;
  return b.id.localeCompare(a.id);
}

/**
 * Merges incoming cursor-paginated transactions cleanly into existing pages:
 * deduplicates by ID (updating existing rows if edited) and maintains strict descending total order
 * even if real-time SMS/manual additions arrive mid-scroll.
 */
export function mergeTransactionPages(
  existing: Transaction[],
  incoming: Transaction[]
): Transaction[] {
  const byId = new Map<string, Transaction>();
  for (const tx of existing) {
    byId.set(tx.id, tx);
  }
  for (const tx of incoming) {
    byId.set(tx.id, tx);
  }
  return Array.from(byId.values()).sort(compareTxDescending);
}

/**
 * Groups paginated transactions into calendar Month & Year sections without duplicating month headers.
 * Uses authoritative server `monthlyTotals` (when available) so month headers stay 100% accurate
 * even when only a subset of that month's transactions has been scrolled into view.
 */
export function buildMonthlySectionsFromFeed(
  transactions: Transaction[],
  monthlyTotals: MonthlyTransactionTotal[],
  paymentTypeFilter: string = 'ALL'
): FeedMonthSection[] {
  const sorted = [...transactions].sort(compareTxDescending);

  const serverTotalsByKey = new Map<string, MonthlyTransactionTotal>();
  for (const mt of monthlyTotals) {
    // Server month is 1..12; JS Date.getMonth() is 0..11
    serverTotalsByKey.set(`${mt.year}-${mt.month - 1}`, mt);
  }

  const groupMap = new Map<string, { year: number; month: number; data: Transaction[] }>();
  for (const tx of sorted) {
    const d = new Date(tx.date);
    const year = d.getFullYear();
    const month = d.getMonth();
    const key = `${year}-${month}`;
    let group = groupMap.get(key);
    if (!group) {
      group = { year, month, data: [] };
      groupMap.set(key, group);
    }
    group.data.push(tx);
  }

  const sections: FeedMonthSection[] = [];
  groupMap.forEach(({ year, month, data }, key) => {
    const serverAgg = serverTotalsByKey.get(key);
    let totalExpense = 0;
    let totalIncome = 0;

    if (serverAgg) {
      totalExpense = serverAgg.totalExpense;
      totalIncome = serverAgg.totalIncome;
    } else {
      for (const tx of data) {
        if (tx.type === 'EXPENSE') {
          totalExpense += getEffectiveExpenseAmount(tx);
        } else if (tx.type === 'INCOME') {
          totalIncome += getEffectiveIncomeAmount(tx);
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

    sections.push({
      year,
      monthName: FEED_MONTH_NAMES[month] || '',
      key,
      data,
      totalExpense,
      totalIncome,
      isSurplus,
      displayAmount,
    });
  });

  return sections;
}

/**
 * Converts Activity date filter presets into UTC ISO-8601 bounds for server query pushdown.
 */
export function datePresetToIsoRange(
  preset: string,
  now: Date = new Date()
): { startDate?: string; endDate?: string } {
  if (preset === 'LAST_30_DAYS') {
    const limit = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
    limit.setHours(0, 0, 0, 0);
    return { startDate: limit.toISOString() };
  }
  if (preset === 'LAST_3_MONTHS') {
    const limit = new Date(now.getTime() - 90 * 24 * 60 * 60 * 1000);
    limit.setHours(0, 0, 0, 0);
    return { startDate: limit.toISOString() };
  }
  if (preset === 'LAST_6_MONTHS') {
    const limit = new Date(now.getTime() - 180 * 24 * 60 * 60 * 1000);
    limit.setHours(0, 0, 0, 0);
    return { startDate: limit.toISOString() };
  }
  if (preset === 'THIS_MONTH') {
    const start = new Date(now.getFullYear(), now.getMonth(), 1, 0, 0, 0, 0);
    const end = new Date(now.getFullYear(), now.getMonth() + 1, 0, 23, 59, 59, 999);
    return { startDate: start.toISOString(), endDate: end.toISOString() };
  }
  if (preset === 'THIS_YEAR') {
    const start = new Date(now.getFullYear(), 0, 1, 0, 0, 0, 0);
    const end = new Date(now.getFullYear(), 11, 31, 23, 59, 59, 999);
    return { startDate: start.toISOString(), endDate: end.toISOString() };
  }
  return {};
}

interface LocalCursorPayload {
  d: number;
  c: number;
  i: string;
}

function encodeLocalCursor(tx: Transaction): string {
  const payload: LocalCursorPayload = {
    d: new Date(tx.date).getTime(),
    c: tx.createdAt || 0,
    i: tx.id,
  };
  return JSON.stringify(payload);
}

function decodeLocalCursor(raw?: string | null): LocalCursorPayload | null {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw);
    if (typeof parsed?.d === 'number' && typeof parsed?.c === 'number' && typeof parsed?.i === 'string') {
      return parsed;
    }
  } catch {
    return null;
  }
  return null;
}

function matchesAmountBucket(amountPaise: number, buckets: string[]): boolean {
  const rupees = amountPaise / 100;
  return buckets.some((b) => {
    switch (b) {
      case 'UP_TO_200':
        return rupees <= 200;
      case '200_TO_500':
        return rupees > 200 && rupees <= 500;
      case '500_TO_2000':
        return rupees > 500 && rupees <= 2000;
      case '2000_TO_5000':
        return rupees > 2000 && rupees <= 5000;
      case 'ABOVE_5000':
        return rupees > 5000;
      default:
        return false;
    }
  });
}

/**
 * Shared local keyset pagination & monthly aggregation engine used by SQLite & Mock adapters
 * to guarantee exact behavioral parity with the Go PostgreSQL ListFeed implementation.
 */
export function paginateTransactionsLocally(
  allTransactions: Transaction[],
  filter: TransactionFeedFilter = {}
): TransactionFeedPage {
  const q = filter.query?.trim().toLowerCase() || '';
  const startMs = filter.startDate ? new Date(filter.startDate).getTime() : null;
  const endMs = filter.endDate ? new Date(filter.endDate).getTime() : null;

  const filtered = allTransactions
    .filter((tx) => {
      if (filter.type && tx.type !== filter.type) return false;
      if (filter.categoryId && tx.categoryId !== filter.categoryId) return false;
      if (filter.accountId && tx.accountId !== filter.accountId && tx.destinationAccountId !== filter.accountId) {
        return false;
      }
      if (filter.source && tx.source !== filter.source) return false;
      const txMs = new Date(tx.date).getTime();
      if (startMs !== null && txMs < startMs) return false;
      if (endMs !== null && txMs > endMs) return false;
      if (q) {
        const mMatch = tx.merchantName.toLowerCase().includes(q);
        const nMatch = tx.notes ? tx.notes.toLowerCase().includes(q) : false;
        if (!mMatch && !nMatch) return false;
      }
      if (filter.amountBuckets && filter.amountBuckets.length > 0) {
        if (!matchesAmountBucket(tx.amount, filter.amountBuckets)) return false;
      }
      if (filter.investmentOnly) {
        const lm = tx.merchantName.toLowerCase();
        const ln = (tx.notes || '').toLowerCase();
        const isInv =
          tx.categoryId === 'cat_investment' ||
          lm.includes('invest') ||
          lm.includes('sip') ||
          lm.includes('zerodha') ||
          lm.includes('groww') ||
          ln.includes('mutual fund') ||
          ln.includes('stock');
        if (!isInv) return false;
      }
      return true;
    })
    .sort(compareTxDescending);

  const monthlyTotals: MonthlyTransactionTotal[] = [];
  if (filter.includeTotals && !filter.cursor) {
    const aggMap = new Map<string, MonthlyTransactionTotal>();
    for (const tx of filtered) {
      const d = new Date(tx.date);
      const yr = d.getFullYear();
      const mo = d.getMonth() + 1;
      const key = `${yr}-${mo}`;
      let entry = aggMap.get(key);
      if (!entry) {
        entry = { year: yr, month: mo, totalIncome: 0, totalExpense: 0, transactionCount: 0 };
        aggMap.set(key, entry);
      }
      entry.totalIncome += getEffectiveIncomeAmount(tx);
      entry.totalExpense += getEffectiveExpenseAmount(tx);
      entry.transactionCount += 1;
    }
    aggMap.forEach((v) => monthlyTotals.push(v));
  }

  const cursor = decodeLocalCursor(filter.cursor);
  const afterCursor = cursor
    ? filtered.filter((tx) => {
        const txMs = new Date(tx.date).getTime();
        if (txMs < cursor.d) return true;
        if (txMs > cursor.d) return false;
        const txC = tx.createdAt || 0;
        if (txC < cursor.c) return true;
        if (txC > cursor.c) return false;
        return tx.id.localeCompare(cursor.i) < 0;
      })
    : filtered;

  const limit = Math.min(200, Math.max(1, filter.limit || 25));
  const slice = afterCursor.slice(0, limit);
  const hasMore = afterCursor.length > limit;
  const nextCursor = hasMore && slice.length > 0 ? encodeLocalCursor(slice[slice.length - 1]) : null;

  return {
    transactions: slice,
    nextCursor,
    hasMore,
    monthlyTotals,
  };
}
