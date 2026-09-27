import React, { useState, useMemo } from 'react';
import { Calendar, Receipt } from '../../components/icons';
import { Transaction } from '../../domain/models/types';
import { formatAdaptiveCardCurrency } from '../../domain/engine/moneyUtils';
import { formatDateDDMMYYYY } from '../../domain/engine/dateUtils';
import { DrawerShell } from '../../components/ui/DrawerShell';
import { DrawerHeader } from '../../components/ui/DrawerHeader';
import { SearchInput } from '../../components/ui/SearchInput';
import { SortBar, SortOption } from '../../components/ui/SortBar';
import { TransactionRow } from '../../components/common/TransactionRow';
import { cn } from '../../lib/utils';

export interface TopMerchantsDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  merchantName: string | null;
  isIncome?: boolean;
  transactions: Transaction[];
  periodLabel?: string;
  hideBalances: boolean;
  onSelectTransaction?: (tx: Transaction) => void;
}

type SortField = 'date' | 'amount';

const SORT_OPTIONS: SortOption<SortField>[] = [
  { key: 'date', label: 'Date', icon: Calendar },
  { key: 'amount', label: 'Amount' },
];

/**
 * Merchant Detail Drawer for inspectable drill-downs on Top Spending Destinations & Top Income Sources.
 * Standardized using DrawerShell, DrawerHeader, SearchInput, SortBar, and TransactionRow primitives.
 */
export const TopMerchantsDrawer: React.FC<TopMerchantsDrawerProps> = ({
  isOpen,
  onClose,
  merchantName,
  isIncome = false,
  transactions,
  periodLabel,
  hideBalances,
  onSelectTransaction,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [sortField, setSortField] = useState<SortField>('date');
  const [sortOrder, setSortOrder] = useState<'asc' | 'desc'>('desc');

  // Filter transactions for this specific merchant / income source
  const matchingTxList = useMemo(() => {
    if (!isOpen || !merchantName) return [];
    const normalizedTarget = merchantName.trim().toLowerCase();

    return transactions.filter((tx) => {
      if (isIncome) {
        if (tx.type !== 'INCOME') return false;
        return (tx.merchantName || '').trim().toLowerCase() === normalizedTarget;
      } else {
        if (tx.type !== 'EXPENSE') return false;
        return (tx.merchantName || '').trim().toLowerCase() === normalizedTarget;
      }
    });
  }, [isOpen, merchantName, isIncome, transactions]);

  // Compute metric stats
  const { totalAmount, txCount, avgAmount, latestDateStr } = useMemo(() => {
    let sum = 0;
    let latestTs = 0;
    let latestStr = '';

    matchingTxList.forEach((tx) => {
      sum += tx.amount;
      const txDate = new Date(tx.date);
      if (txDate.getTime() > latestTs) {
        latestTs = txDate.getTime();
        latestStr = formatDateDDMMYYYY(txDate);
      }
    });

    const count = matchingTxList.length;
    const avg = count > 0 ? Math.round(sum / count) : 0;

    return {
      totalAmount: sum,
      txCount: count,
      avgAmount: avg,
      latestDateStr: latestStr,
    };
  }, [matchingTxList]);

  // Apply search query filter
  const filteredItems = useMemo(() => {
    if (!searchQuery.trim()) return matchingTxList;
    const q = searchQuery.toLowerCase().trim();
    return matchingTxList.filter((tx) => {
      const notesMatch = tx.notes ? tx.notes.toLowerCase().includes(q) : false;
      const categoryMatch = tx.categoryId ? tx.categoryId.toLowerCase().includes(q) : false;
      const amtMatch = tx.amount.toString().includes(q);
      return notesMatch || categoryMatch || amtMatch;
    });
  }, [matchingTxList, searchQuery]);

  // Sort matching items
  const sortedItems = useMemo(() => {
    return [...filteredItems].sort((a, b) => {
      if (sortField === 'amount') {
        return sortOrder === 'desc' ? b.amount - a.amount : a.amount - b.amount;
      }
      // Date sort
      const dA = new Date(a.date).getTime();
      const dB = new Date(b.date).getTime();
      return sortOrder === 'desc' ? dB - dA : dA - dB;
    });
  }, [filteredItems, sortField, sortOrder]);

  if (!merchantName) return null;

  return (
    <DrawerShell
      isOpen={isOpen}
      onClose={onClose}
      titleId="merchant-detail-drawer-title"
      defaultSnap="full"
      snapHeights={{ partial: '70vh', full: '92vh' }}
      header={
        <DrawerHeader
          title={merchantName}
          onBack={onClose}
          titleId="merchant-detail-drawer-title"
          backLabel={isIncome ? 'Back to Income' : 'Back to Trends'}
        />
      }
    >
      <div className="p-4 sm:p-5 space-y-4 pb-12">
        {/* Hero Insights Card */}
        <div
          className={cn(
            'p-4 sm:p-5 rounded-2xl border shadow-sm select-none',
            isIncome
              ? 'bg-emerald-500/[0.06] border-emerald-500/20'
              : 'bg-violet-500/[0.06] border-violet-500/20'
          )}
        >
          {/* Main Hero Amount */}
          <div className="flex items-center justify-between gap-3">
            <div>
              <div className="text-[10px] font-medium text-theme-muted uppercase tracking-wider">
                Total {isIncome ? 'Received' : 'Spent'}
              </div>
              <div
                className={cn(
                  'text-2xl sm:text-3xl font-bold font-mono tracking-tight mt-1',
                  isIncome ? 'text-emerald-500 dark:text-emerald-400' : 'text-theme-primary'
                )}
              >
                {hideBalances
                  ? '••••••'
                  : (isIncome ? '+ ' : '') + formatAdaptiveCardCurrency(totalAmount, true, undefined, true)}
              </div>
            </div>

            {/* Total Transaction Count Badge */}
            <div
              className={cn(
                'flex flex-col items-end px-3 py-2 rounded-xl border text-right',
                isIncome
                  ? 'bg-emerald-500/10 border-emerald-500/25 text-emerald-600 dark:text-emerald-400'
                  : 'bg-violet-500/10 border-violet-500/25 text-violet-600 dark:text-violet-400'
              )}
            >
              <div className="text-xs font-mono font-bold">
                {txCount} {txCount === 1 ? 'tx' : 'txs'}
              </div>
              <div className="text-[10px] font-mono opacity-80 mt-0.5">
                {periodLabel || 'This Period'}
              </div>
            </div>
          </div>

          {/* Sub-Metrics Grid */}
          <div className="mt-4 pt-3.5 border-t border-theme-border/40 grid grid-cols-2 gap-4 text-xs">
            {/* Average Per Transaction */}
            <div className="flex flex-col">
              <span className="text-[10px] font-medium text-theme-muted uppercase tracking-wider">
                AVERAGE PER TX
              </span>
              <span className="font-mono font-semibold text-theme-primary mt-0.5">
                {hideBalances ? '••••' : formatAdaptiveCardCurrency(avgAmount, true, undefined, true)}
              </span>
            </div>

            {/* Latest Activity Date */}
            <div className="flex flex-col">
              <span className="text-[10px] font-medium text-theme-muted uppercase tracking-wider">
                LATEST ACTIVITY
              </span>
              <span className="font-mono font-semibold text-theme-primary mt-0.5 truncate">
                {latestDateStr || 'N/A'}
              </span>
            </div>
          </div>
        </div>

        {/* Toolbar: Search + Sort Controls */}
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-2.5">
          <SearchInput
            value={searchQuery}
            onChange={setSearchQuery}
            placeholder="Search transactions..."
            className="flex-1"
          />

          <SortBar
            options={SORT_OPTIONS}
            activeField={sortField}
            activeOrder={sortOrder}
            onSortChange={(field, order) => {
              setSortField(field);
              setSortOrder(order);
            }}
          />
        </div>

        {/* Transaction History List */}
        {sortedItems.length > 0 ? (
          <div className="space-y-2">
            {sortedItems.map((tx) => (
              <TransactionRow
                key={tx.id}
                item={{
                  id: tx.id,
                  merchantName: tx.merchantName || merchantName,
                  amount: tx.amount,
                  date: tx.date,
                  categoryId: tx.categoryId,
                  isSplit: tx.isSplit,
                  splits: tx.splits,
                  originalTx: tx,
                }}
                hideBalances={hideBalances}
                onClick={() => onSelectTransaction?.(tx)}
              />
            ))}
          </div>
        ) : matchingTxList.length === 0 ? (
          <div className="py-12 flex flex-col items-center justify-center text-center px-4 rounded-2xl border border-dashed border-theme-border/60 bg-theme-card/30">
            <Receipt className="size-10 text-theme-muted mx-auto mb-2 opacity-40" />
            <p className="text-sm font-medium text-theme-primary">No transactions found</p>
            <p className="text-xs text-theme-muted max-w-[260px] mt-0.5">
              No {isIncome ? 'income' : 'expense'} transactions logged for {merchantName} in {periodLabel || 'this period'}.
            </p>
          </div>
        ) : (
          <div className="py-8 text-center text-xs text-theme-muted font-mono">
            No transactions match "{searchQuery}".
          </div>
        )}
      </div>
    </DrawerShell>
  );
};

