import React from 'react';
import { View, Text } from 'react-native';
import { TrendingUp, Wallet } from '../icons';

interface SavingsRateRingProps {
  totalIncome: number;
  totalExpense: number;
  previousPeriodRate?: number | null;
  hideBalances?: boolean;
}

export const SavingsRateRing: React.FC<SavingsRateRingProps> = ({
  totalIncome,
  totalExpense,
  previousPeriodRate,
  hideBalances,
}) => {
  const retainedIncomePaise = Math.max(0, totalIncome - totalExpense);
  const savingsRatePercent = totalIncome > 0 ? Math.round((retainedIncomePaise / totalIncome) * 100) : 0;

  return (
    <View className="rounded-3xl border border-slate-800 bg-slate-900 p-5 my-3 shadow-xl">
      <View className="flex-row items-center justify-between mb-4">
        <View className="flex-row items-center space-x-2">
          <View className="size-8 rounded-xl bg-emerald-500/15 items-center justify-center border border-emerald-500/30">
            <Wallet size={16} color="#34d399" />
          </View>
          <Text className="text-white text-base font-bold font-sans">
            Savings & Inflow Retention Rate
          </Text>
        </View>
      </View>

      <View className="flex-row items-center justify-around py-4 bg-slate-950/60 rounded-2xl border border-slate-800">
        {/* Ring Center Metrics */}
        <View className="items-center">
          <Text className="text-emerald-400 font-mono text-4xl font-bold">
            {savingsRatePercent}%
          </Text>
          <Text className="text-slate-400 text-xs font-sans mt-1">
            Savings Rate Ratio
          </Text>
        </View>

        <View className="h-12 w-px bg-slate-800" />

        <View className="items-start">
          <Text className="text-slate-400 text-[11px] font-sans">Retained Surplus</Text>
          <Text className="text-white font-mono text-lg font-bold mt-0.5">
            {hideBalances ? '₹ ••••••' : `₹${(retainedIncomePaise / 100).toLocaleString('en-IN')}`}
          </Text>
          {previousPeriodRate != null ? (
            <View className="flex-row items-center space-x-1 mt-1">
              <TrendingUp size={12} color="#34d399" />
              <Text className="text-emerald-400 font-mono text-[11px]">
                {savingsRatePercent >= previousPeriodRate ? '+' : ''}
                {savingsRatePercent - previousPeriodRate}% vs prev
              </Text>
            </View>
          ) : null}
        </View>
      </View>
    </View>
  );
};
