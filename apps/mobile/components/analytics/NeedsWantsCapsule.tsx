import React from 'react';
import { View, Text } from 'react-native';

interface AllocationRule {
  category: 'Needs' | 'Wants' | 'Savings';
  actualPercent: number;
  targetPercent: number;
  amountPaise: number;
}

export const NeedsWantsCapsule: React.FC = () => {
  const items: AllocationRule[] = [
    { category: 'Needs', actualPercent: 52, targetPercent: 50, amountPaise: 4420000 },
    { category: 'Wants', actualPercent: 28, targetPercent: 30, amountPaise: 2380000 },
    { category: 'Savings', actualPercent: 20, targetPercent: 20, amountPaise: 1700000 },
  ];

  const formatRupees = (paise: number) => {
    return `₹${(paise / 100).toLocaleString('en-IN')}`;
  };

  return (
    <View className="p-4 rounded-3xl bg-slate-900 border border-slate-800 my-2">
      {/* Flexible Card Title Invariant: Needs, Wants & Savings Breakdown */}
      <Text className="text-white text-base font-bold font-sans">
        Needs, Wants & Savings Breakdown
      </Text>

      {/* Dedicated Line 2 Benchmark Guidance Invariant:
          font-mono text-[11px] text-slate-400 with prefix "Recommended benchmark:" */}
      <Text className="font-mono text-[11px] text-slate-400 mt-1 mb-4">
        Recommended benchmark: 50% Needs • 30% Wants • 20% Savings
      </Text>

      {/* Capsules with Contextual Alert Backgrounds */}
      <View className="space-y-3">
        {items.map((item) => {
          const isOver = item.actualPercent > item.targetPercent;
          const isOptimal = item.actualPercent === item.targetPercent;

          let alertBg = 'bg-emerald-500/[0.08] border-emerald-500/20';
          let textColor = 'text-emerald-400';

          if (isOver) {
            alertBg = 'bg-rose-500/[0.08] border-rose-500/20';
            textColor = 'text-rose-400';
          } else if (!isOptimal) {
            alertBg = 'bg-amber-500/[0.08] border-amber-500/20';
            textColor = 'text-amber-400';
          }

          return (
            <View
              key={item.category}
              className={`p-3.5 rounded-2xl border ${alertBg} flex-row items-center justify-between`}
            >
              <View>
                <Text className="text-slate-100 text-sm font-semibold font-sans">
                  {item.category}
                </Text>
                <Text className="text-slate-400 text-xs font-mono mt-0.5">
                  {formatRupees(item.amountPaise)}
                </Text>
              </View>

              <View className="items-end">
                <Text className={`text-base font-bold font-mono ${textColor}`}>
                  {item.actualPercent}%
                </Text>
                <Text className="text-slate-500 text-[10px] font-mono">
                  Target: {item.targetPercent}%
                </Text>
              </View>
            </View>
          );
        })}
      </View>
    </View>
  );
};
