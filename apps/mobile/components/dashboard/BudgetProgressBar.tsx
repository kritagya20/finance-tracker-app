import React from 'react';
import { View, Text, StyleSheet } from 'react-native';

interface BudgetProgressBarProps {
  spentPaise?: number; // Integer paise spent this month
  limitPaise?: number; // Integer paise monthly budget limit
}

export const BudgetProgressBar: React.FC<BudgetProgressBarProps> = ({
  spentPaise = 3245000, // ₹32,450
  limitPaise = 5000000, // ₹50,000
}) => {
  const ratio = limitPaise > 0 ? Math.min(spentPaise / limitPaise, 1) : 0;
  const percentage = Math.round(ratio * 100);

  // Dynamic alert colors
  let colorClass = 'bg-emerald-500';
  let badgeBg = 'bg-emerald-500/10';
  let badgeText = 'text-emerald-400';
  let badgeBorder = 'border-emerald-500/20';

  if (percentage >= 90) {
    colorClass = 'bg-rose-500';
    badgeBg = 'bg-rose-500/10';
    badgeText = 'text-rose-400';
    badgeBorder = 'border-rose-500/20';
  } else if (percentage >= 70) {
    colorClass = 'bg-amber-500';
    badgeBg = 'bg-amber-500/10';
    badgeText = 'text-amber-400';
    badgeBorder = 'border-amber-500/20';
  }

  const formatRupees = (paise: number) => {
    return `₹${(paise / 100).toLocaleString('en-IN')}`;
  };

  return (
    <View style={styles.card}>
      {/* Header */}
      <View className="flex-row items-center justify-between mb-2">
        <Text className="text-slate-200 text-sm font-semibold font-sans">
          Monthly Budget Limit
        </Text>
        <View
          className={`px-2.5 py-0.5 rounded-full ${badgeBg} border ${badgeBorder}`}
        >
          <Text className={`text-xs font-mono font-bold ${badgeText}`}>
            {percentage}% Spent
          </Text>
        </View>
      </View>

      {/* Figures (Font Mono) */}
      <View className="flex-row items-center justify-between mb-2.5">
        <Text className="text-slate-400 text-xs font-mono">
          Spent: <Text className="text-slate-200 font-bold">{formatRupees(spentPaise)}</Text>
        </Text>
        <Text className="text-slate-400 text-xs font-mono">
          Budget: <Text className="text-slate-200 font-bold">{formatRupees(limitPaise)}</Text>
        </Text>
      </View>

      {/* Progress Track */}
      <View className="h-2.5 w-full rounded-full bg-slate-800 overflow-hidden">
        <View
          className={`h-full rounded-full ${colorClass}`}
          style={{ width: `${percentage}%` }}
        />
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  card: {
    marginHorizontal: 16,
    marginVertical: 8,
    padding: 16,
    borderRadius: 20,
    backgroundColor: '#0f172a', // Slate-900
    borderWidth: 1,
    borderColor: '#1e293b', // Slate-800
  },
});
