import React from 'react';
import { Store, ChevronRight } from 'lucide-react';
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
  merchants: MerchantSpendItem[];
  hideBalances: boolean;
  onSelectMerchant?: (name: string) => void;
  className?: string;
}

/**
 * Standardized TopMerchantsCard component.
 * Product & UI/UX Audit:
 * Replaces clipping full-height background boxes with clean full-row container cards
 * featuring a dedicated bottom micro progress rail. Eliminates text truncation and visual clipping artifacts.
 */
export const TopMerchantsCard: React.FC<TopMerchantsCardProps> = ({
  merchants,
  hideBalances,
  onSelectMerchant,
  className,
}) => {
  // Edge case: No merchant data
  if (!merchants || merchants.length === 0) {
    return (
      <CardShell className={className}>
        <div className="flex items-center gap-3">
          <div className="size-10 rounded-2xl bg-violet-500/10 text-violet-500 flex items-center justify-center shrink-0">
            <Store className="size-5" />
          </div>
          <div>
            <h3 className="text-sm font-semibold text-theme-primary">Top Spending Destinations</h3>
            <p className="text-xs text-theme-muted mt-0.5 leading-relaxed">
              Log merchant names on your transactions to discover your top spending destinations.
            </p>
          </div>
        </div>
      </CardShell>
    );
  }

  // Calculate highest spend for relative scale bar fill
  const maxAmount = Math.max(...merchants.map((m) => m.amount), 1);

  return (
    <CardShell className={className}>
      {/* Card Header Primitive */}
      <CardHeader
        title="Top Spending Destinations"
        icon={Store}
        badge={`Top ${merchants.length}`}
      />

      {/* Structured Merchant List */}
      <div className="mt-3.5 space-y-2">
        {merchants.map((merchant, idx) => {
          const rank = idx + 1;
          const relativeWidthPercent = Math.min(100, Math.max(4, Math.round((merchant.amount / maxAmount) * 100)));
          const formattedAmount = hideBalances
            ? '••••••'
            : formatAdaptiveCardCurrency(merchant.amount, true, undefined, true);

          return (
            <div
              key={merchant.name + idx}
              role={onSelectMerchant ? 'button' : undefined}
              tabIndex={onSelectMerchant ? 0 : undefined}
              onClick={() => onSelectMerchant?.(merchant.name)}
              className={cn(
                'group flex flex-col gap-2 rounded-2xl p-3 border border-theme-border/40 bg-theme-card-subtle/50 transition-all duration-150',
                onSelectMerchant && 'cursor-pointer hover:bg-theme-card-subtle hover:border-theme-border/80 active:scale-[0.99]'
              )}
            >
              {/* Top Row: Rank Badge + Merchant Name + Amount + Chevron */}
              <div className="flex items-center justify-between gap-2.5 min-w-0">
                {/* Left: Distinct Rank Badge & Merchant Name */}
                <div className="flex items-center gap-2.5 min-w-0 flex-1">
                  <span
                    className={cn(
                      'text-xs font-mono font-bold size-6 rounded-lg flex items-center justify-center shrink-0 transition-colors',
                      rank === 1
                        ? 'bg-violet-500/15 text-violet-600 dark:text-violet-400 border border-violet-500/30'
                        : rank === 2
                        ? 'bg-violet-500/10 text-violet-500 border border-violet-500/20'
                        : 'bg-slate-100 dark:bg-white/[0.06] text-theme-muted border border-transparent'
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
                  <span className="font-mono text-xs sm:text-sm font-bold text-theme-primary">
                    {formattedAmount}
                  </span>
                  {onSelectMerchant && (
                    <ChevronRight className="size-4 text-theme-muted group-hover:translate-x-0.5 transition-transform" />
                  )}
                </div>
              </div>

              {/* Bottom Row: Micro Progress Bar Rail */}
              <div className="w-full h-1.5 rounded-full bg-slate-200/70 dark:bg-white/[0.08] overflow-hidden">
                <div
                  style={{ width: `${relativeWidthPercent}%` }}
                  className={cn(
                    'h-full rounded-full transition-all duration-500',
                    rank === 1
                      ? 'bg-gradient-to-r from-violet-600 to-violet-400'
                      : 'bg-violet-500/60 dark:bg-violet-400/50'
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
