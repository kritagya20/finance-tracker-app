import React from 'react';
import { TrendingUp } from 'lucide-react';
import { FinanceSummary, Transaction } from '../../domain/models/types';
import { formatAdaptiveCardCurrency } from '../../domain/engine/moneyUtils';
import { CardShell } from '../../components/ui/CardShell';
import { CardHeader } from '../../components/ui/CardHeader';
import { cn } from '../../lib/utils';

interface BudgetProgressBarProps {
  summary: FinanceSummary | null;
  transactions?: Transaction[];
  hideBalances: boolean;
  className?: string;
}

export const BudgetProgressBar: React.FC<BudgetProgressBarProps> = ({
  summary,
  transactions = [],
  hideBalances,
  className,
}) => {
  const now = new Date();
  const currentYear = now.getFullYear();
  const currentMonth = now.getMonth();
  const currentDay = Math.max(1, now.getDate());
  const daysInMonth = new Date(currentYear, currentMonth + 1, 0).getDate();

  // Days elapsed percentage
  const monthProgressPercent = Math.min(100, Math.round((currentDay / daysInMonth) * 100));

  // Current month spent calculation
  const monthlySpent = summary?.monthlySpent || (() => {
    let sum = 0;
    for (const t of transactions) {
      if (t.type !== 'EXPENSE') continue;
      const d = new Date(t.date);
      if (d.getFullYear() === currentYear && d.getMonth() === currentMonth) {
        sum += t.amount;
      }
    }
    return sum;
  })();

  const monthlyIncome = summary?.monthlyIncome || 0;
  // Dynamic benchmark target (income or baseline 1L rupees in paise)
  const benchmarkTarget = monthlyIncome > 0 ? monthlyIncome : 10000000;
  const spentPercent = Math.min(100, Math.round((monthlySpent / benchmarkTarget) * 100));

  // Daily pace calculation (ceiled to whole rupees without decimal points per design system rules)
  const dailyPaceRupees = Math.ceil(monthlySpent / (100 * currentDay));
  const dailyPacePaise = dailyPaceRupees * 100;
  const isPacingHealthy = spentPercent <= monthProgressPercent;

  const formattedPace = hideBalances
    ? '••••/d'
    : `${formatAdaptiveCardCurrency(dailyPacePaise, true, undefined, true)}/d`;

  const formattedSpent = hideBalances
    ? '••••••'
    : formatAdaptiveCardCurrency(monthlySpent, true, undefined, true);

  return (
    <CardShell padding="p-4 sm:p-5" className={cn('select-none', className)}>
      {/* Header with Compact Status Badge to prevent title squeeze */}
      <CardHeader
        title="Spending Pace"
        icon={TrendingUp}
        subtitle="Month progress vs burn rate"
        noTruncate={true}
        action={
          <span
            className={cn(
              'px-2.5 py-1 rounded-full text-[11px] font-mono font-bold border shrink-0 whitespace-nowrap',
              isPacingHealthy
                ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/25'
                : 'bg-amber-500/10 text-amber-600 dark:text-amber-400 border-amber-500/25'
            )}
          >
            {isPacingHealthy ? 'On Track' : 'Pacing High'}
          </span>
        }
      />

      {/* Key Velocity Metrics Grid */}
      <div className="mt-3.5 pt-3 border-t border-theme-border/60 grid grid-cols-2 gap-3">
        <div className="bg-theme-card-subtle/50 p-2.5 rounded-xl border border-theme-border/40">
          <span className="text-[11px] text-theme-muted font-medium block">Daily Pace</span>
          <span className="text-xs sm:text-sm font-mono font-bold text-theme-primary mt-0.5 block truncate">
            {formattedPace}
          </span>
        </div>
        <div className="bg-theme-card-subtle/50 p-2.5 rounded-xl border border-theme-border/40">
          <span className="text-[11px] text-theme-muted font-medium block">Month Outflow</span>
          <span className="text-xs sm:text-sm font-mono font-bold text-theme-primary mt-0.5 block truncate">
            {formattedSpent}
          </span>
        </div>
      </div>

      {/* Dual Progress Bars */}
      <div className="mt-3.5 space-y-3">
        {/* Row 1: Month Elapsed Progress Bar */}
        <div>
          <div className="flex items-center justify-between text-xs font-mono mb-1.5">
            <span className="text-theme-secondary font-sans text-[11px]">
              Day {currentDay} of {daysInMonth}
            </span>
            <span className="text-theme-primary font-bold text-[11px]">
              {monthProgressPercent}% elapsed
            </span>
          </div>
          <div className="h-2 w-full overflow-hidden rounded-full bg-theme-card-subtle">
            <div
              className="h-full rounded-full bg-violet-600 transition-all duration-500"
              style={{ width: `${monthProgressPercent}%` }}
            />
          </div>
        </div>

        {/* Row 2: Cash Burn Progress Bar */}
        <div>
          <div className="flex items-center justify-between text-xs font-mono mb-1.5">
            <span className="text-theme-secondary font-sans text-[11px]">Cash Burn</span>
            <span className="text-theme-primary font-bold text-[11px]">
              {spentPercent}% benchmark
            </span>
          </div>
          <div className="h-2 w-full overflow-hidden rounded-full bg-theme-card-subtle">
            <div
              className={cn(
                'h-full rounded-full transition-all duration-500',
                isPacingHealthy ? 'bg-emerald-500' : 'bg-amber-500'
              )}
              style={{ width: `${Math.max(4, spentPercent)}%` }}
            />
          </div>
        </div>
      </div>
    </CardShell>
  );
};


