import React, { useState } from 'react';
import { BarChart3, Calendar } from '../../components/icons';
import { IntegerMoney } from '../../domain/models/types';
import { formatAdaptiveCardCurrency } from '../../domain/engine/moneyUtils';
import { cn } from '../../lib/utils';
import { CardShell } from '../../components/ui/CardShell';
import { CardHeader } from '../../components/ui/CardHeader';

export interface MonthlyCashFlowPoint {
  label: string; // Short tick label for X-axis (e.g. "17/08" or "Sep")
  fullLabel?: string; // Full range label for inspection readout (e.g. "17/08–23/08")
  income: IntegerMoney;
  expense: IntegerMoney;
}

interface CashFlowBarChartProps {
  data: MonthlyCashFlowPoint[];
  hideBalances: boolean;
  timeframeLabel?: string;
  subtitle?: string;
  className?: string;
}

export const CashFlowBarChart: React.FC<CashFlowBarChartProps> = ({
  data,
  hideBalances,
  timeframeLabel = 'Monthly Cash Flow',
  subtitle = 'Inflow & Outflow Analysis',
  className,
}) => {
  const [activeIdx, setActiveIdx] = useState<number | null>(null);
  const [viewMode, setViewMode] = useState<'SPLIT' | 'NET'>('SPLIT');

  if (!data || data.length === 0) {
    return null;
  }

  // Calculate max values to calibrate Y-axis
  const maxBarValue = Math.max(
    ...data.map((d) => Math.max(d.income, d.expense)),
    10000 // minimum threshold
  );

  const maxNetValue = Math.max(
    ...data.map((d) => Math.abs(d.income - d.expense)),
    10000
  );

  const plotHeight = 90;

  // Always find a valid active item so card height never shifts or collapses
  const defaultIdx = data.findIndex((d) => d.income > 0 || d.expense > 0);
  const currentIdx = activeIdx !== null 
    ? activeIdx 
    : (defaultIdx !== -1 ? defaultIdx : data.length - 1);
  
  const activeItem = data[currentIdx] || data[0];
  const activeNet = activeItem.income - activeItem.expense;
  const isNetPositive = activeNet >= 0;
  const retentionRate = activeItem.income > 0
    ? Math.max(0, Math.round((activeNet / activeItem.income) * 100))
    : 0;

  return (
    <CardShell padding="p-4 sm:p-5" className={cn('select-none', className)}>
      {/* Header with View Mode Switcher */}
      <CardHeader
        title={timeframeLabel}
        icon={BarChart3}
        subtitle={subtitle}
        action={
          <div className="flex items-center gap-1 bg-theme-elevated p-0.5 rounded-lg border border-theme-border/60">
            <button
              type="button"
              onClick={() => setViewMode('SPLIT')}
              className={cn(
                'px-2.5 py-1 rounded-md text-[11px] font-medium transition-all',
                viewMode === 'SPLIT'
                  ? 'bg-violet-600 text-white shadow-xs font-semibold'
                  : 'text-theme-secondary hover:text-theme-primary'
              )}
            >
              Split
            </button>
            <button
              type="button"
              onClick={() => setViewMode('NET')}
              className={cn(
                'px-2.5 py-1 rounded-md text-[11px] font-medium transition-all',
                viewMode === 'NET'
                  ? 'bg-violet-600 text-white shadow-xs font-semibold'
                  : 'text-theme-secondary hover:text-theme-primary'
              )}
            >
              Net
            </button>
          </div>
        }
      />

      {/* Sub-Header Legend */}
      <div className="mt-3 flex items-center justify-between text-[11px] text-theme-secondary font-mono border-b border-theme-border/40 pb-2">
        {viewMode === 'SPLIT' ? (
          <div className="flex items-center gap-3">
            <div className="flex items-center gap-1.5">
              <span className="size-2 rounded-full bg-emerald-500 shrink-0" />
              <span>Inflow</span>
            </div>
            <div className="flex items-center gap-1.5">
              <span className="size-2 rounded-full bg-rose-400 shrink-0" />
              <span>Outflow</span>
            </div>
          </div>
        ) : (
          <div className="flex items-center gap-3">
            <div className="flex items-center gap-1.5">
              <span className="size-2 rounded-full bg-emerald-500 shrink-0" />
              <span>Surplus (+Net)</span>
            </div>
            <div className="flex items-center gap-1.5">
              <span className="size-2 rounded-full bg-amber-500 shrink-0" />
              <span>Deficit (-Net)</span>
            </div>
          </div>
        )}
      </div>

      {/* Interactive Bar Chart Canvas */}
      <div className="relative mt-3 w-full">
        {/* CSS Flexbox Bar Grid */}
        <div className="flex items-end justify-between gap-1.5 sm:gap-2 h-[115px] pt-4 pb-1 border-b border-theme-border/60 relative">
          {/* Baseline zero guideline */}
          <div className="absolute left-0 right-0 bottom-0 h-px bg-theme-border/50 pointer-events-none" />

          {data.map((item, idx) => {
            const isHovered = currentIdx === idx;
            const hasData = item.income > 0 || item.expense > 0;
            const net = item.income - item.expense;

            // Heights calculated cleanly without forcing ghost 4px bars on 0-data months
            const incomeHeight = item.income > 0
              ? Math.max(6, Math.round((item.income / maxBarValue) * plotHeight))
              : 0;
            const expenseHeight = item.expense > 0
              ? Math.max(6, Math.round((item.expense / maxBarValue) * plotHeight))
              : 0;
            const netHeight = Math.abs(net) > 0
              ? Math.max(6, Math.round((Math.abs(net) / maxNetValue) * plotHeight))
              : 0;

            return (
              <div
                key={item.label + idx}
                onClick={() => setActiveIdx(idx)}
                className={cn(
                  'flex-1 flex flex-col items-center justify-end h-full cursor-pointer transition-all duration-200 group relative rounded-lg px-0.5',
                  isHovered ? 'bg-violet-500/[0.08]' : 'opacity-60 hover:opacity-90'
                )}
              >
                {!hasData ? (
                  // Zero Data State: Subtle muted dot instead of colored rectangles
                  <div className="size-1 rounded-full bg-theme-border/60 mb-1" />
                ) : viewMode === 'SPLIT' ? (
                  // Split View: Dual Bars Pair
                  <div className="flex items-end gap-1 w-full max-w-[28px] justify-center pb-0.5">
                    {/* Income Bar (Emerald) */}
                    <div
                      style={{ height: incomeHeight > 0 ? `${incomeHeight}px` : '0px' }}
                      className={cn(
                        'flex-1 min-w-[5px] max-w-[12px] rounded-t-xs bg-emerald-500 transition-all duration-300',
                        isHovered && 'brightness-110 shadow-xs'
                      )}
                    />
                    {/* Expense Bar (Rose) */}
                    <div
                      style={{ height: expenseHeight > 0 ? `${expenseHeight}px` : '0px' }}
                      className={cn(
                        'flex-1 min-w-[5px] max-w-[12px] rounded-t-xs bg-rose-400 transition-all duration-300',
                        isHovered && 'brightness-110 shadow-xs'
                      )}
                    />
                  </div>
                ) : (
                  /* Net View: Single Net Surplus/Deficit Bar */
                  <div className="w-full max-w-[20px] flex justify-center pb-0.5">
                    <div
                      style={{ height: `${netHeight}px` }}
                      className={cn(
                        'w-full max-w-[14px] rounded-t-xs transition-all duration-300',
                        net >= 0 ? 'bg-emerald-500' : 'bg-amber-500',
                        isHovered && 'brightness-110 shadow-xs'
                      )}
                    />
                  </div>
                )}
              </div>
            );
          })}
        </div>

        {/* X-Axis Month Labels */}
        <div className="mt-2 flex items-center justify-between gap-1.5 sm:gap-2">
          {data.map((item, idx) => {
            const isHovered = currentIdx === idx;
            return (
              <div
                key={item.label + idx + '-lbl'}
                onClick={() => setActiveIdx(idx)}
                className="flex-1 text-center cursor-pointer py-0.5"
              >
                <span
                  className={cn(
                    'text-[10px] font-mono whitespace-nowrap transition-all block truncate',
                    isHovered
                      ? 'text-violet-400 font-bold'
                      : 'text-theme-muted'
                  )}
                >
                  {item.label}
                </span>
              </div>
            );
          })}
        </div>
      </div>

      {/* Permanently Rendered Inspection Card (Guarantees Stable Height & Structured Layout) */}
      <div className="mt-3.5 p-3.5 rounded-2xl border border-theme-border/80 bg-theme-card-subtle/80 shadow-xs select-none">
        {/* Row 1 (Top Line): Period Title & Net Surplus / Deficit Status Badge */}
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 text-xs font-mono font-bold text-theme-primary">
            <Calendar className="size-3.5 text-theme-secondary shrink-0" />
            <span>{activeItem.fullLabel || activeItem.label}</span>
          </div>

          <span
            className={cn(
              'px-2.5 py-1 rounded-lg text-[11px] font-mono font-bold border shrink-0',
              isNetPositive
                ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/25'
                : 'bg-rose-500/10 text-rose-600 dark:text-rose-400 border-rose-500/25'
            )}
          >
            Net {isNetPositive ? 'Surplus' : 'Deficit'}: {isNetPositive ? '+' : ''}
            {hideBalances ? '••••••' : formatAdaptiveCardCurrency(activeNet, true, undefined, true)}
          </span>
        </div>

        {/* Row 2 (Second Line): Inflow, Outflow & Net Retention Breakdown Grid */}
        <div className="mt-3 pt-2.5 border-t border-theme-border/50 grid grid-cols-3 gap-2 text-xs font-mono">
          <div>
            <span className="text-[10px] text-theme-muted uppercase tracking-wider font-sans block">Inflow</span>
            <span className="text-emerald-600 dark:text-emerald-400 font-bold mt-0.5 block truncate">
              +{hideBalances ? '••••••' : formatAdaptiveCardCurrency(activeItem.income, true, undefined, true)}
            </span>
          </div>
          <div>
            <span className="text-[10px] text-theme-muted uppercase tracking-wider font-sans block">Outflow</span>
            <span className="text-rose-600 dark:text-rose-400 font-bold mt-0.5 block truncate">
              -{hideBalances ? '••••••' : formatAdaptiveCardCurrency(activeItem.expense, true, undefined, true)}
            </span>
          </div>
          <div>
            <span className="text-[10px] text-theme-muted uppercase tracking-wider font-sans block">Retained</span>
            <span className="text-theme-primary font-bold mt-0.5 block truncate">
              {hideBalances ? '••%' : `${retentionRate}%`}
            </span>
          </div>
        </div>
      </div>

      {/* Non-Intrusive Bottom Inspection Hint */}
      <p className="mt-2 text-center text-[10px] text-theme-muted font-sans tracking-wide">
        Tap any month column to inspect breakdown
      </p>
    </CardShell>
  );
};



