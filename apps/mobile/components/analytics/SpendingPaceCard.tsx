import React from 'react';
import { View, Text, Pressable } from 'react-native';
import { SlidersHorizontal, TrendingUp, AlertCircle } from '../icons';

interface SpendingPaceCardProps {
  monthlyBudget: number;
  monthToDateSpending: number;
  remainingDays: number;
  totalDaysInPeriod: number;
  hideBalances?: boolean;
  timeframeLabel?: string;
  onConfigureBudget?: () => void;
}

export const SpendingPaceCard: React.FC<SpendingPaceCardProps> = ({
  monthlyBudget,
  monthToDateSpending,
  remainingDays,
  totalDaysInPeriod,
  hideBalances,
  timeframeLabel = 'This Month',
  onConfigureBudget,
}) => {
  const remainingBudget = Math.max(0, monthlyBudget - monthToDateSpending);
  const dailySafeToSpendPaise = remainingDays > 0 ? Math.round(remainingBudget / remainingDays) : 0;

  // Pace Calculation
  const elapsedDays = Math.max(1, totalDaysInPeriod - remainingDays);
  const expectedPaceSpending = (monthlyBudget / totalDaysInPeriod) * elapsedDays;
  const isAhead = monthToDateSpending <= expectedPaceSpending;

  return (
    <View className="rounded-3xl border border-slate-800 bg-slate-900 p-5 my-2 shadow-xl">
      <View className="flex-row items-center justify-between mb-4">
        <View className="flex-row items-center space-x-2">
          <View className="size-8 rounded-xl bg-violet-500/15 items-center justify-center border border-violet-500/30">
            <TrendingUp size={16} color="#8b5cf6" />
          </View>
          <View>
            <Text className="text-white text-base font-bold font-sans">
              Daily Safe-to-Spend
            </Text>
            <Text className="text-slate-400 text-xs font-sans">
              {timeframeLabel} Pace Gauge
            </Text>
          </View>
        </View>

        {onConfigureBudget ? (
          <Pressable
            onPress={onConfigureBudget}
            className="p-2 rounded-xl bg-slate-800 border border-slate-700 active:scale-95"
          >
            <SlidersHorizontal size={16} color="#94a3b8" />
          </Pressable>
        ) : null}
      </View>

      {/* Main Hero Pace Gauge Amount */}
      <View className="items-center py-2">
        <Text className="text-slate-400 text-xs font-sans uppercase tracking-wider mb-1">
          Recommended Daily Limit
        </Text>
        <Text className="text-emerald-400 font-mono text-4xl font-bold tracking-tight">
          {hideBalances ? '₹ ••••••' : `₹${(dailySafeToSpendPaise / 100).toLocaleString('en-IN', { maximumFractionDigits: 0 })}`}
        </Text>
        <Text className="text-slate-400 text-xs font-mono mt-1">
          for the next {remainingDays} days
        </Text>
      </View>

      {/* Pace Status Banner */}
      <View
        className={`flex-row items-center space-x-2 p-3 rounded-2xl border mt-4 ${
          isAhead
            ? 'bg-emerald-500/10 border-emerald-500/30'
            : 'bg-amber-500/10 border-amber-500/30'
        }`}
      >
        <AlertCircle size={16} color={isAhead ? '#34d399' : '#fbbf24'} />
        <Text
          className={`text-xs font-sans font-medium flex-1 ${
            isAhead ? 'text-emerald-300' : 'text-amber-300'
          }`}
        >
          {isAhead
            ? 'Great job! Your spending velocity is within budget limits.'
            : 'Spending pace is higher than target. Adjust daily limit.'}
        </Text>
      </View>

      {/* Footer Metrics */}
      <View className="flex-row items-center justify-between border-t border-slate-800/80 mt-4 pt-3">
        <View>
          <Text className="text-slate-400 text-[11px] font-sans">Total Budget</Text>
          <Text className="text-slate-200 font-mono text-xs font-bold mt-0.5">
            {hideBalances ? '₹ •••' : `₹${(monthlyBudget / 100).toLocaleString('en-IN')}`}
          </Text>
        </View>

        <View className="items-end">
          <Text className="text-slate-400 text-[11px] font-sans">Spent to Date</Text>
          <Text className="text-rose-400 font-mono text-xs font-bold mt-0.5">
            {hideBalances ? '₹ •••' : `₹${(monthToDateSpending / 100).toLocaleString('en-IN')}`}
          </Text>
        </View>
      </View>
    </View>
  );
};
