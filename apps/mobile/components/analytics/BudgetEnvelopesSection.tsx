import React from 'react';
import { View, Text, Pressable } from 'react-native';
import { Tag, ChevronRight } from '../icons';
import { Category, Budget, Transaction } from '@finance-tracker/shared/domain/models/types';

interface BudgetEnvelopesSectionProps {
  categorySpending: Array<{ id: string; name: string; total: number; colorHex?: string }>;
  categories: Category[];
  budgets: Budget[];
  transactions: Transaction[];
  periodLabel?: string;
  hideBalances?: boolean;
  onSelectCategory?: (catId: string) => void;
}

export const BudgetEnvelopesSection: React.FC<BudgetEnvelopesSectionProps> = ({
  categorySpending,
  categories,
  budgets,
  hideBalances,
  onSelectCategory,
}) => {
  return (
    <View className="rounded-3xl border border-slate-800 bg-slate-900 p-5 my-3 shadow-xl">
      <View className="flex-row items-center justify-between mb-4">
        <View className="flex-row items-center space-x-2">
          <View className="size-8 rounded-xl bg-violet-500/15 items-center justify-center border border-violet-500/30">
            <Tag size={16} color="#8b5cf6" />
          </View>
          <Text className="text-white text-base font-bold font-sans">
            Category Budget Envelopes
          </Text>
        </View>
      </View>

      {categorySpending.length === 0 ? (
        <Text className="text-slate-400 text-xs font-sans text-center py-4">
          No category spending recorded for this period.
        </Text>
      ) : (
        categorySpending.map((catItem) => {
          const budgetObj = budgets.find((b) => b.categoryId === catItem.id);
          const limitPaise = budgetObj?.limitAmount || 5000000; // default ₹50,000 if not set
          const percent = Math.min(100, Math.round((catItem.total / limitPaise) * 100));

          let barColor = 'bg-emerald-500';
          if (percent > 70) barColor = 'bg-amber-500';
          if (percent > 90) barColor = 'bg-rose-500';

          return (
            <Pressable
              key={catItem.id}
              onPress={() => onSelectCategory?.(catItem.id)}
              className="p-3.5 rounded-2xl bg-slate-950/60 border border-slate-800/80 mb-3 active:scale-98"
            >
              <View className="flex-row items-center justify-between mb-2">
                <View className="flex-row items-center space-x-2">
                  <View className="size-2.5 rounded-full bg-violet-500" />
                  <Text className="text-white text-xs font-bold font-sans">
                    {catItem.name}
                  </Text>
                </View>

                <View className="flex-row items-center space-x-1.5">
                  <Text className="text-slate-300 font-mono text-xs font-semibold">
                    {hideBalances ? '₹ •••' : `₹${(catItem.total / 100).toLocaleString('en-IN')}`}
                  </Text>
                  <Text className="text-slate-400 font-mono text-[11px]">
                    / ₹{(limitPaise / 100).toLocaleString('en-IN')}
                  </Text>
                  <ChevronRight size={14} color="#64748b" />
                </View>
              </View>

              {/* Progress Track */}
              <View className="h-2 w-full rounded-full bg-slate-800 overflow-hidden">
                <View className={`h-full rounded-full ${barColor}`} style={{ width: `${percent}%` }} />
              </View>
            </Pressable>
          );
        })
      )}
    </View>
  );
};
