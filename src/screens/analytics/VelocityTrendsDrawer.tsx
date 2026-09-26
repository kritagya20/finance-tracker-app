import React from 'react';
import { DrawerShell } from '../../components/ui/DrawerShell';
import { DrawerHeader } from '../../components/ui/DrawerHeader';
import { SpendingVelocityCard } from './SpendingVelocityCard';
import { Transaction } from '../../domain/models/types';
import { AnalyticsTimeframe } from './AnalyticsScreen';

interface VelocityTrendsDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  transactions: Transaction[];
  totalExpense: number;
  totalBudget: number;
  periodStart: Date;
  periodEnd: Date;
  hideBalances: boolean;
  timeframe: AnalyticsTimeframe;
  onSelectTransaction?: (tx: Transaction) => void;
}

export const VelocityTrendsDrawer: React.FC<VelocityTrendsDrawerProps> = ({
  isOpen,
  onClose,
  transactions,
  totalExpense,
  totalBudget,
  periodStart,
  periodEnd,
  hideBalances,
  timeframe,
  onSelectTransaction,
}) => {
  return (
    <DrawerShell
      isOpen={isOpen}
      onClose={onClose}
      titleId="velocity-trends-drawer-title"
      defaultSnap="full"
      snapHeights={{ partial: '65vh', full: '90vh' }}
      header={
        <DrawerHeader
          title="Spending Velocity & Trends"
          onBack={onClose}
          titleId="velocity-trends-drawer-title"
          backLabel="Back to Spending"
        />
      }
    >
      <div className="p-4 pb-12">
        <SpendingVelocityCard
          transactions={transactions}
          totalExpense={totalExpense}
          totalBudget={totalBudget}
          periodStart={periodStart}
          periodEnd={periodEnd}
          hideBalances={hideBalances}
          timeframe={timeframe}
          onSelectTransaction={(tx) => {
            onClose();
            onSelectTransaction?.(tx);
          }}
        />
      </div>
    </DrawerShell>
  );
};
