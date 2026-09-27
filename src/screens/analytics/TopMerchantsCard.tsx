import React from 'react';
import { Store, Wallet, ChevronRight, LucideIcon } from '../../components/icons';
import { IntegerMoney } from '../../domain/models/types';
import { formatAdaptiveCardCurrency } from '../../domain/engine/moneyUtils';
import { CardShell } from '../../components/ui/CardShell';
import { CardHeader } from '../../components/ui/CardHeader';
import { cn } from '../../lib/utils';

export interface MerchantSpendItem {
  name: string;
  amount: IntegerMoney;
  transactionCount: number;
}

interface TopMerchantsCardProps {
  title?: string;
  icon?: LucideIcon;
  isIncome?: boolean;
  merchants: MerchantSpendItem[];
  hideBalances: boolean;
  onSelectMerchant?: (name: string) => void;
  className?: string;
}

/**
 * Standardized TopMerchantsCard component.
 * Supports both Top Spending Destinations (expense) and Top Income Sources (income).
 */
export const TopMerchantsCard: React.FC<TopMerchantsCardProps> = ({
  title = 'Top Spending',
  icon: HeaderIcon = Store,
  isIncome = false,
  merchants,
  hideBalances,
  onSelectMerchant,
  className,
}) => {
  const defaultIcon = isIncome ? Wallet : Store;
  const EffectiveIcon = HeaderIcon || defaultIcon;

  // Edge case: No data
  if (!merchants || merchants.length === 0) {
    return (
      <CardShell className={className}>
        <div className="flex items-center gap-3">
          <div
            className={cn(
              'size-10 rounded-2xl flex items-center justify-center shrink-0',
              isIncome ? 'bg-emerald-500/10 text-emerald-500' : 'bg-violet-500/10 text-violet-500'
            )}
          >
            <EffectiveIcon className="size-5" />
          </div>
          <div>
            <h3 className="text-sm font-semibold text-theme-primary">{title}</h3>
            <p className="text-xs text-theme-muted mt-0.5 leading-relaxed">
              {isIncome
                ? 'Log income transactions with payees to discover your top income sources.'
                : 'Log merchant names on your transactions to discover your top spending destinations.'}
            </p>
          </div>
        </div>
      </CardShell>
    );
  }

  // Calculate highest amount for relative scale bar fill
  const maxAmount = Math.max(...merchants.map((m) => m.amount), 1);

  return (
    <CardShell className={className}>
      {/* Card Header Primitive */}
      <CardHeader
        title={title}
        icon={EffectiveIcon}
        badge={`Top ${merchants.length}`}
      />

      {/* Structured Merchant / Source List */}
      <div className="mt-3.5 space-y-2">
        {merchants.map((merchant, idx) => {
          const rank = idx + 1;
          const relativeWidthPercent = Math.min(100, Math.max(4, Math.round((merchant.amount / maxAmount) * 100)));
          const formattedAmount = hideBalances
            ? '••••••'
            : (isIncome ? '+ ' : '') + formatAdaptiveCardCurrency(merchant.amount, true, undefined, true);

          return (
            <div
              key={merchant.name + idx}
              role={onSelectMerchant ? 'button' : undefined}
              tabIndex={onSelectMerchant ? 0 : undefined}
              onClick={() => onSelectMerchant?.(merchant.name)}
              className={cn(
                'group flex flex-col rounded-2xl border border-theme-border/40 bg-theme-card-subtle/50 transition-all duration-150 overflow-hidden',
                onSelectMerchant && 'cursor-pointer hover:bg-theme-card-subtle hover:border-theme-border/80 active:scale-[0.99]'
              )}
            >
              {/* Content Tier */}
              <div className="p-3 flex items-center justify-between gap-2.5 min-w-0">
                {/* Left: Distinct Rank Badge & Name */}
                <div className="flex items-center gap-2.5 min-w-0 flex-1">
                  <span
                    className={cn(
                      'text-xs font-mono font-bold size-6 rounded-lg flex items-center justify-center shrink-0 transition-colors',
                      isIncome
                        ? rank === 1
                          ? 'bg-emerald-500/20 text-emerald-600 dark:text-emerald-400 border border-emerald-500/35 shadow-sm'
                          : rank === 2
                          ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border border-emerald-500/25'
                          : 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400/90 border border-emerald-500/20'
                        : rank === 1
                        ? 'bg-violet-500/20 text-violet-600 dark:text-violet-400 border border-violet-500/35 shadow-sm'
                        : rank === 2
                        ? 'bg-violet-500/15 text-violet-600 dark:text-violet-400 border border-violet-500/25'
                        : 'bg-violet-500/10 text-violet-600 dark:text-violet-400/90 border border-violet-500/20'
                    )}
                  >
                    {rank}
                  </span>
                  <span className="text-xs sm:text-sm font-semibold text-theme-primary truncate">
                    {merchant.name}
                  </span>
                </div>

                {/* Right: Amount & Navigation Chevron */}
                <div className="flex items-center gap-1.5 shrink-0">
                  <span
                    className={cn(
                      'font-mono text-xs sm:text-sm font-bold',
                      isIncome ? 'text-emerald-600 dark:text-emerald-400' : 'text-theme-primary'
                    )}
                  >
                    {formattedAmount}
                  </span>
                  {onSelectMerchant && (
                    <ChevronRight className="size-4 text-theme-muted group-hover:translate-x-0.5 transition-transform" />
                  )}
                </div>
              </div>

              {/* Full-Width Flush Bottom Rail */}
              <div className="h-1 w-full bg-theme-card-hover">
                <div
                  style={{ width: `${relativeWidthPercent}%` }}
                  className={cn(
                    'h-full transition-all duration-500 ease-out',
                    isIncome
                      ? rank === 1
                        ? 'bg-gradient-to-r from-emerald-600 to-emerald-400 shadow-[0_0_8px_rgba(16,185,129,0.5)]'
                        : 'bg-emerald-500/60 dark:bg-emerald-400/50 shadow-[0_0_6px_rgba(16,185,129,0.3)]'
                      : rank === 1
                      ? 'bg-gradient-to-r from-violet-600 to-violet-400 shadow-[0_0_8px_rgba(139,92,246,0.5)]'
                      : 'bg-violet-500/60 dark:bg-violet-400/50 shadow-[0_0_6px_rgba(139,92,246,0.3)]'
                  )}
                />
              </div>
            </div>
          );
        })}
      </div>
    </CardShell>
  );
};
