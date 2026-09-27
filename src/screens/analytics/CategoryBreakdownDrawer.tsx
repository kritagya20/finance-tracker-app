import React from 'react';
import { DrawerShell } from '../../components/ui/DrawerShell';
import { DrawerHeader } from '../../components/ui/DrawerHeader';
import { CategoryDonutDial, CategorySpendItem } from './CategoryDonutDial';
import { BudgetEnvelopesSection } from './BudgetEnvelopesSection';
import { TopMerchantsCard, MerchantSpendItem } from './TopMerchantsCard';
import { Category, Budget, Transaction } from '../../domain/models/types';

interface CategoryBreakdownDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  categorySpending: CategorySpendItem[];
  totalExpense: number;
  transactions: Transaction[];
  periodLabel: string;
  hideBalances: boolean;
  categoryDeltas: Map<string, { deltaAmount: number; deltaPercent: number; isIncrease: boolean; isNew?: boolean }>;
  categories: Category[];
  budgets: Budget[];
  topMerchants: MerchantSpendItem[];
  onNavigate?: (tab: 'home' | 'activity' | 'analytics' | 'profile') => void;
  onSelectTransaction?: (tx: Transaction) => void;
}

export const CategoryBreakdownDrawer: React.FC<CategoryBreakdownDrawerProps> = ({
  isOpen,
  onClose,
  categorySpending,
  totalExpense,
  transactions,
  periodLabel,
  hideBalances,
  categoryDeltas,
  categories,
  budgets,
  topMerchants,
  onNavigate,
  onSelectTransaction,
}) => {
  return (
    <DrawerShell
      isOpen={isOpen}
      onClose={onClose}
      titleId="category-breakdown-drawer-title"
      defaultSnap="full"
      snapHeights={{ partial: '65vh', full: '92vh' }}
      header={
        <DrawerHeader
          title="Categories & Budgets"
          onBack={onClose}
          titleId="category-breakdown-drawer-title"
          backLabel="Back to Analytics"
        />
      }
    >
      <div className="flex flex-col gap-4 p-4 pb-12">
        {/* Category Breakdown Donut Dial with MoM Deltas */}
        <CategoryDonutDial
          categorySpending={categorySpending}
          totalExpense={totalExpense}
          transactions={transactions}
          periodLabel={periodLabel}
          hideBalances={hideBalances}
          categoryDeltas={categoryDeltas}
          onSelectTransaction={onSelectTransaction}
        />

        {/* Budget Envelopes Section with MoM Deltas */}
        <BudgetEnvelopesSection
          categorySpending={categorySpending}
          categories={categories}
          budgets={budgets}
          transactions={transactions}
          periodLabel={periodLabel}
          hideBalances={hideBalances}
          categoryDeltas={categoryDeltas}
          onSelectTransaction={onSelectTransaction}
        />

        {/* Top Spending Destinations Ranking */}
        <TopMerchantsCard
          merchants={topMerchants}
          hideBalances={hideBalances}
          onSelectMerchant={(_merchantName) => {
            onClose();
            onNavigate?.('activity');
          }}
        />
      </div>
    </DrawerShell>
  );
};
