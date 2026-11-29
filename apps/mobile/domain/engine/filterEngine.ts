import { Transaction, ActivityFilterState } from '../models/types';

export const INITIAL_FILTER_STATE: ActivityFilterState = {
  type: 'ALL',
  datePreset: 'ALL',
  categoryIds: [],
  source: 'ALL',
};

 // Pure function to filter transactions based on search query and structured filter criteria.
export function filterTransactions(
  transactions: Transaction[],
  filter: ActivityFilterState,
  searchQuery = ''
): Transaction[] {
  const query = searchQuery.trim().toLowerCase();
  const categorySet = filter.categoryIds.length > 0 ? new Set(filter.categoryIds) : null;

  // Precompute date boundary timestamps once outside the iteration loop to avoid
  // allocating thousands of Date objects on each filter frame.
  let minTimestamp: number | null = null;
  let maxTimestamp: number | null = null;

  if (filter.datePreset !== 'ALL') {
    const now = new Date();
    const endOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59, 999).getTime();

    switch (filter.datePreset) {
      case 'LAST_7_DAYS': {
        const d = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
        d.setHours(0, 0, 0, 0);
        minTimestamp = d.getTime();
        maxTimestamp = endOfToday;
        break;
      }
      case 'LAST_15_DAYS': {
        const d = new Date(now.getTime() - 15 * 24 * 60 * 60 * 1000);
        d.setHours(0, 0, 0, 0);
        minTimestamp = d.getTime();
        maxTimestamp = endOfToday;
        break;
      }
      case 'LAST_30_DAYS': {
        const d = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
        d.setHours(0, 0, 0, 0);
        minTimestamp = d.getTime();
        maxTimestamp = endOfToday;
        break;
      }
      case 'THIS_WEEK': {
        const day = now.getDay();
        const diffToMonday = (day + 6) % 7;
        const startOfWeek = new Date(now.getFullYear(), now.getMonth(), now.getDate() - diffToMonday, 0, 0, 0, 0);
        minTimestamp = startOfWeek.getTime();
        maxTimestamp = startOfWeek.getTime() + 7 * 24 * 60 * 60 * 1000 - 1;
        break;
      }
      case 'LAST_WEEK': {
        const day = now.getDay();
        const diffToMonday = (day + 6) % 7;
        const startOfThisWeek = new Date(now.getFullYear(), now.getMonth(), now.getDate() - diffToMonday, 0, 0, 0, 0);
        minTimestamp = startOfThisWeek.getTime() - 7 * 24 * 60 * 60 * 1000;
        maxTimestamp = startOfThisWeek.getTime() - 1;
        break;
      }
      case 'THIS_MONTH': {
        minTimestamp = new Date(now.getFullYear(), now.getMonth(), 1, 0, 0, 0, 0).getTime();
        maxTimestamp = new Date(now.getFullYear(), now.getMonth() + 1, 0, 23, 59, 59, 999).getTime();
        break;
      }
      case 'LAST_MONTH': {
        minTimestamp = new Date(now.getFullYear(), now.getMonth() - 1, 1, 0, 0, 0, 0).getTime();
        maxTimestamp = new Date(now.getFullYear(), now.getMonth(), 0, 23, 59, 59, 999).getTime();
        break;
      }
      case 'LAST_60_DAYS': {
        const d = new Date(now.getTime() - 60 * 24 * 60 * 60 * 1000);
        d.setHours(0, 0, 0, 0);
        minTimestamp = d.getTime();
        maxTimestamp = endOfToday;
        break;
      }
      case 'LAST_90_DAYS': {
        const d = new Date(now.getTime() - 90 * 24 * 60 * 60 * 1000);
        d.setHours(0, 0, 0, 0);
        minTimestamp = d.getTime();
        maxTimestamp = endOfToday;
        break;
      }
      case 'THIS_YEAR': {
        minTimestamp = new Date(now.getFullYear(), 0, 1, 0, 0, 0, 0).getTime();
        maxTimestamp = new Date(now.getFullYear(), 11, 31, 23, 59, 59, 999).getTime();
        break;
      }
      case 'CUSTOM': {
        if (filter.startDate) {
          const s = new Date(filter.startDate);
          s.setHours(0, 0, 0, 0);
          minTimestamp = s.getTime();
        }
        if (filter.endDate) {
          const e = new Date(filter.endDate);
          e.setHours(23, 59, 59, 999);
          maxTimestamp = e.getTime();
        }
        break;
      }
    }
  }

  return transactions.filter((tx) => {
    // 1. Search Query
    if (query) {
      const matchMerchant = tx.merchantName.toLowerCase().includes(query);
      const matchNotes = tx.notes ? tx.notes.toLowerCase().includes(query) : false;
      if (!matchMerchant && !matchNotes) return false;
    }

    // 2. Transaction Type (Debit = EXPENSE, Credit = INCOME)
    if (filter.type !== 'ALL' && tx.type !== filter.type) {
      return false;
    }

    // 3. Source (Auto-SMS vs Manual)
    if (filter.source !== 'ALL' && tx.source !== filter.source) {
      return false;
    }

    // 4. Categories (O(1) Set lookup)
    if (categorySet && !categorySet.has(tx.categoryId)) {
      return false;
    }

    // 5. Date-wise filtering (timestamp comparison)
    if (minTimestamp !== null || maxTimestamp !== null) {
      const txTime = new Date(tx.date).getTime();
      if (minTimestamp !== null && txTime < minTimestamp) return false;
      if (maxTimestamp !== null && txTime > maxTimestamp) return false;
    }

    return true;
  });
}

 // Computes human-readable summary of active filters count
export function getActiveFilterCount(filter: ActivityFilterState): number {
  let count = 0;
  if (filter.type !== 'ALL') count++;
  if (filter.datePreset !== 'ALL') count++;
  if (filter.categoryIds.length > 0) count += filter.categoryIds.length;
  if (filter.source !== 'ALL') count++;
  return count;
}
