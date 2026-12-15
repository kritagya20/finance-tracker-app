import React from 'react';
import { View, Text, Modal, Pressable, ScrollView, StyleSheet, Platform } from 'react-native';
import { Category, Budget, Transaction } from '@/domain/models/types';
import { formatCurrency } from '@/domain/engine/moneyUtils';
import { getEffectiveExpenseAmount } from '@/domain/engine/splitUtils';
import { useTheme } from '../../context/ThemeContext';
import { usePrivacy } from '../../context/PrivacyContext';
import { COPY } from '@/constants/copy';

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
  periodLabel = '',
  onSelectCategory,
}) => {
  const { colors } = useTheme();
  const { hideBalances } = usePrivacy();
  const categoryTotals = categories.map((cat) => {
    const catTxs = transactions.filter(
      (tx) => tx.categoryId === cat.id && tx.type === 'EXPENSE' && !tx.isSettlement
    );
    const spentPaise = catTxs.reduce((sum, tx) => sum + getEffectiveExpenseAmount(tx), 0);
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
    <Modal visible={visible} animationType="slide" transparent onRequestClose={onClose}>
      <View style={[styles.backdrop, { backgroundColor: colors.modalBackdrop }]}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} />
        <View style={[styles.sheetContainer, { backgroundColor: colors.bgCard, borderColor: colors.border }]}>
          {/* Pull Handle */}
          <View style={{ backgroundColor: colors.borderSubtle }} className="w-9 h-1 rounded-full mx-auto my-2.5" />

          {/* Header */}
          <View style={{ borderBottomColor: colors.borderDivider }} className="px-5 py-3.5 border-b">
            <Text style={{ color: colors.textPrimary }} className="text-lg font-bold font-sans">
              {COPY.analytics.categoryBreakdown.title}
            </Text>
            <Text style={{ color: colors.textSecondary }} className="text-xs font-sans mt-0.5">
              {COPY.analytics.categoryBreakdown.subtitle(periodLabel)}
            </Text>
          </View>

          {/* Body List */}
          <ScrollView
            className="flex-1"
            contentContainerStyle={{ padding: 20, gap: 16 }}
          >
            {/* Summary Hero Card */}
            <View style={{ backgroundColor: colors.bgCardSubtle, borderColor: colors.border }} className="p-4 rounded-2xl border flex-row items-center justify-between">
              <View>
                <Text style={{ color: colors.textSecondary }} className="text-xs font-sans font-medium uppercase tracking-wider">
                  {COPY.analytics.categoryBreakdown.totalTrackedLabel}
                </Text>
                <Text className="text-rose-400 font-mono text-2xl font-bold mt-0.5">
                  {hideBalances ? COPY.common.privacy.maskedAmount : formatCurrency(totalSpent)}
                </Text>
              </View>
              <View className="px-3 py-1 rounded-full bg-rose-500/10 border border-rose-500/20">
                <Text className="text-rose-400 font-mono text-xs font-semibold">
                  {COPY.analytics.categoryBreakdown.categoriesCountBadge(categories.length)}
                </Text>
              </View>
            </View>

            {/* Category Rows */}
            <View className="gap-y-3 pt-2">
              {categoryTotals.map(({ category, spentPaise, limitPaise, pct }) => (
                <Pressable
                  key={category.id}
                  onPress={() => onSelectCategory?.(category)}
                  style={{ backgroundColor: colors.bgCardSubtle, borderColor: colors.border }}
                  className="p-4 rounded-2xl border active:opacity-75 gap-y-2"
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
                        <Text style={{ color: colors.textPrimary }} className="font-semibold text-sm font-sans">
                          {category.name}
                        </Text>
                        <Text style={{ color: colors.textSecondary }} className="text-xs font-sans">
                          {limitPaise > 0
                            ? COPY.analytics.categoryBreakdown.budgetSubtitle(
                                hideBalances ? COPY.common.privacy.maskedAmount : formatCurrency(limitPaise)
                              )
                            : COPY.analytics.categoryBreakdown.noBudgetSet}
                        </Text>
                      </View>
                    </View>

                    <View className="items-end">
                      <Text style={{ color: colors.textPrimary }} className="font-mono font-bold text-sm">
                        {hideBalances ? COPY.common.privacy.maskedAmount : formatCurrency(spentPaise)}
                      </Text>
                      {limitPaise > 0 && (
                        <Text
                          className={`font-mono text-xs font-medium ${
                            pct >= 90 ? 'text-rose-400' : pct >= 75 ? 'text-amber-400' : 'text-slate-400'
                          }`}
                        >
                          {COPY.analytics.categoryBreakdown.percentUsed(pct)}
                        </Text>
                      )}
                    </View>
                  </View>

                  {/* Progress Bar */}
                  {limitPaise > 0 && (
                    <View style={{ backgroundColor: colors.borderSubtle }} className="h-1.5 w-full rounded-full overflow-hidden mt-1">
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
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    borderTopWidth: 1,
    borderLeftWidth: 1,
    borderRightWidth: 1,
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
