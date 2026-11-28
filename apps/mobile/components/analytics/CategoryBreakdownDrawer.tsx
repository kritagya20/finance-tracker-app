import React from 'react';
import { View, Text, Modal, Pressable, ScrollView, StyleSheet, Platform } from 'react-native';
import { ArrowLeft, X } from '../icons';
import { Category, Budget, Transaction } from '@/domain/models/types';
import { formatCurrency } from '@/domain/engine/moneyUtils';

interface CategoryBreakdownDrawerProps {
  visible: boolean;
  onClose: () => void;
  categories: Category[];
  budgets: Budget[];
  transactions: Transaction[];
  periodLabel?: string;
  onSelectCategory?: (category: Category) => void;
}

export const CategoryBreakdownDrawer: React.FC<CategoryBreakdownDrawerProps> = ({
  visible,
  onClose,
  categories,
  budgets,
  transactions,
  periodLabel = 'Sep 2026',
  onSelectCategory,
}) => {
  const categoryTotals = categories.map((cat) => {
    const catTxs = transactions.filter(
      (tx) => tx.categoryId === cat.id && tx.type === 'EXPENSE'
    );
    const spentPaise = catTxs.reduce((sum, tx) => sum + tx.amount, 0);
    const budgetObj = budgets.find((b) => b.categoryId === cat.id);
    const limitPaise = budgetObj?.limitAmount || 0;
    const pct = limitPaise > 0 ? Math.min(100, Math.round((spentPaise / limitPaise) * 100)) : 0;

    return {
      category: cat,
      spentPaise,
      limitPaise,
      pct,
    };
  }).sort((a, b) => b.spentPaise - a.spentPaise);

  const totalSpent = categoryTotals.reduce((sum, c) => sum + c.spentPaise, 0);

  return (
    <Modal visible={visible} animationType="slide" transparent>
      <View style={styles.backdrop}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} />
        <View style={styles.sheetContainer}>
          {/* Pull Handle */}
          <View className="w-9 h-1 rounded-full bg-slate-700/60 mx-auto my-2.5" />

          {/* Header */}
          <View className="flex-row items-center justify-between px-5 py-3 border-b border-slate-800">
            <View className="flex-row items-center gap-x-3">
              <Pressable
                onPress={onClose}
                className="size-10 rounded-full bg-slate-800/80 border border-slate-700 items-center justify-center active:scale-95"
              >
                <ArrowLeft size={18} color="#94a3b8" />
              </Pressable>
              <View>
                <Text className="text-white text-lg font-bold font-sans">
                  Categories & Budgets
                </Text>
                <Text className="text-slate-400 text-xs font-sans">
                  {periodLabel} • Outflow Breakdown
                </Text>
              </View>
            </View>

            <Pressable
              onPress={onClose}
              className="size-10 rounded-full bg-slate-800/80 border border-slate-700 items-center justify-center active:scale-95"
            >
              <X size={18} color="#94a3b8" />
            </Pressable>
          </View>

          {/* Body List */}
          <ScrollView className="flex-1 p-5 gap-y-4">
            {/* Summary Hero Card */}
            <View className="p-4 rounded-2xl bg-slate-950 border border-slate-800 flex-row items-center justify-between">
              <View>
                <Text className="text-slate-400 text-xs font-sans font-medium uppercase tracking-wider">
                  Total Tracked Expense
                </Text>
                <Text className="text-rose-400 font-mono text-2xl font-bold mt-0.5">
                  {formatCurrency(totalSpent)}
                </Text>
              </View>
              <View className="px-3 py-1 rounded-full bg-rose-500/10 border border-rose-500/20">
                <Text className="text-rose-400 font-mono text-xs font-semibold">
                  {categories.length} Categories
                </Text>
              </View>
            </View>

            {/* Category Rows */}
            <View className="gap-y-3 pt-2">
              {categoryTotals.map(({ category, spentPaise, limitPaise, pct }) => (
                <Pressable
                  key={category.id}
                  onPress={() => onSelectCategory?.(category)}
                  className="p-4 rounded-2xl bg-slate-950 border border-slate-800/80 active:bg-slate-800/40 gap-y-2"
                >
                  <View className="flex-row items-center justify-between">
                    <View className="flex-row items-center gap-x-3">
                      <View
                        className="size-10 rounded-xl items-center justify-center"
                        style={{ backgroundColor: category.colorHex ? `${category.colorHex}20` : '#38bdf820' }}
                      >
                        <Text className="text-base font-bold text-white">
                          {category.name.charAt(0)}
                        </Text>
                      </View>
                      <View>
                        <Text className="text-slate-100 font-semibold text-sm font-sans">
                          {category.name}
                        </Text>
                        <Text className="text-slate-400 text-xs font-sans">
                          {limitPaise > 0 ? `Budget: ${formatCurrency(limitPaise)}` : 'No budget set'}
                        </Text>
                      </View>
                    </View>

                    <View className="items-end">
                      <Text className="text-white font-mono font-bold text-sm">
                        {formatCurrency(spentPaise)}
                      </Text>
                      {limitPaise > 0 && (
                        <Text
                          className={`font-mono text-xs font-medium ${
                            pct >= 90 ? 'text-rose-400' : pct >= 75 ? 'text-amber-400' : 'text-slate-400'
                          }`}
                        >
                          {pct}% used
                        </Text>
                      )}
                    </View>
                  </View>

                  {/* Progress Bar */}
                  {limitPaise > 0 && (
                    <View className="h-1.5 w-full bg-slate-800 rounded-full overflow-hidden mt-1">
                      <View
                        className={`h-full rounded-full ${
                          pct >= 90 ? 'bg-rose-500' : pct >= 75 ? 'bg-amber-500' : 'bg-violet-500'
                        }`}
                        style={{ width: `${pct}%` }}
                      />
                    </View>
                  )}
                </Pressable>
              ))}
            </View>
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.75)',
    justifyContent: 'flex-end',
    alignItems: 'center',
    width: '100%',
  },
  sheetContainer: {
    height: '88%',
    width: '100%',
    maxWidth: 500,
    alignSelf: 'center',
    backgroundColor: '#0f172a',
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    borderTopWidth: 1,
    borderLeftWidth: 1,
    borderRightWidth: 1,
    borderColor: '#1e293b',
    ...Platform.select({
      ios: {
        shadowColor: '#000000',
        shadowOffset: { width: 0, height: -10 },
        shadowOpacity: 0.5,
        shadowRadius: 20,
      },
      android: {
        elevation: 24,
      },
      web: {
        boxShadow: '0 -10px 20px rgba(0, 0, 0, 0.5)',
      },
    }),
    flexDirection: 'column',
  },
});
