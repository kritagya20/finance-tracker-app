import React from 'react';
import { DrawerShell } from '../../components/ui/DrawerShell';
import { DrawerHeader } from '../../components/ui/DrawerHeader';
import { CategoryDonutDial, CategorySpendItem } from './CategoryDonutDial';
import { Transaction } from '../../domain/models/types';

interface CategoryDonutDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  categorySpending: CategorySpendItem[];
  totalExpense: number;
  transactions: Transaction[];
  periodLabel: string;
  hideBalances: boolean;
  categoryDeltas?: Map<string, { deltaAmount: number; deltaPercent: number; isIncrease: boolean; isNew?: boolean }>;
  onSelectTransaction?: (tx: Transaction) => void;
}

export const CategoryDonutDrawer: React.FC<CategoryDonutDrawerProps> = ({
  isOpen,
  onClose,
  categorySpending,
  totalExpense,
  transactions,
  periodLabel,
  hideBalances,
  categoryDeltas,
  onSelectTransaction,
}) => {
  return (
    <DrawerShell
      isOpen={isOpen}
      onClose={onClose}
      titleId="category-donut-drawer-title"
      defaultSnap="full"
      snapHeights={{ partial: '65vh', full: '92vh' }}
      header={
        <DrawerHeader
          title="Category Breakdown Donut"
          onBack={onClose}
          titleId="category-donut-drawer-title"
          backLabel="Back to Spending"
        />
      }
    >
      <div className="p-4 pb-12">
        <CategoryDonutDial
          categorySpending={categorySpending}
          totalExpense={totalExpense}
          transactions={transactions}
          periodLabel={periodLabel}
          hideBalances={hideBalances}
          categoryDeltas={categoryDeltas}
          onSelectTransaction={onSelectTransaction}
        />
      </div>
    </DrawerShell>
  );
};
