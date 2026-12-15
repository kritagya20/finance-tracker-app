import React, { useState, useMemo } from 'react';
import { View, Text, Modal, Pressable, ScrollView, TextInput, StyleSheet, Platform } from 'react-native';
import { X, Calendar, Search, ChevronUp, ChevronDown } from '../icons';
import { Transaction } from '@/domain/models/types';
import { formatCurrency } from '@/domain/engine/moneyUtils';
import { getEffectiveExpenseAmount } from '@/domain/engine/splitUtils';
import { formatDateDDMMYYYY } from '@/domain/engine/dateUtils';
import { TransactionItem } from '../common/TransactionItem';
import { useTheme } from '../../context/ThemeContext';
import { usePrivacy } from '../../context/PrivacyContext';
import { COPY } from '@/constants/copy';
import { commonDrawerStyles } from '../ui/DrawerShell';

export interface CategorySpendDrawerProps {
  visible: boolean;
  onClose: () => void;
  categoryId: string | string[];
  categoryName: string;
  categoryColor?: string;
  totalSpent: number;
  budgetLimit?: number;
  periodLabel?: string;
  transactions: Transaction[];
  hideBalances?: boolean;
  onSelectTransaction?: (tx: Transaction) => void;
  onEditTransaction?: (tx: Transaction) => void;
  onDeleteTransaction?: (id: string) => void;
}

type SortField = 'date' | 'amount';

export const CategorySpendDrawer: React.FC<CategorySpendDrawerProps> = ({
  visible,
  onClose,
  categoryId,
  categoryName,
  categoryColor = '#8b5cf6',
  totalSpent,
  budgetLimit,
  periodLabel = '',
  transactions,
  hideBalances: hideBalancesProp,
  onSelectTransaction,
  onEditTransaction,
  onDeleteTransaction,
}) => {
  const { colors, isDark } = useTheme();
  const { hideBalances: hideBalancesContext } = usePrivacy();
  const hideBalances = hideBalancesProp ?? hideBalancesContext;
  const [searchQuery, setSearchQuery] = useState('');
  const [sortField, setSortField] = useState<SortField>('date');
  const [sortOrder, setSortOrder] = useState<'asc' | 'desc'>('desc');

  const targetCategoryIds = useMemo(() => {
    return Array.isArray(categoryId) ? categoryId : [categoryId];
  }, [categoryId]);

  const matchingTransactions = useMemo(() => {
    if (!visible) return [];
    return transactions.filter((tx) => {
      if (tx.type !== 'EXPENSE' || getEffectiveExpenseAmount(tx) <= 0) return false;
      if (tx.isSplit && tx.splits && tx.splits.length > 0 && tx.personalShareAmount === undefined) {
        return tx.splits.some(
          (s) =>
            targetCategoryIds.includes(s.categoryId) ||
            (targetCategoryIds.includes('cat_other') && (!s.categoryId || s.categoryId === 'cat_other'))
        );
      }
      return (
        targetCategoryIds.includes(tx.categoryId) ||
        (targetCategoryIds.includes('cat_other') && (!tx.categoryId || tx.categoryId === 'cat_other'))
      );
    });
  }, [visible, transactions, targetCategoryIds]);

  const filteredItems = useMemo(() => {
    if (!searchQuery.trim()) return matchingTransactions;
    const q = searchQuery.toLowerCase().trim();
    return matchingTransactions.filter(
      (tx) =>
        tx.merchantName.toLowerCase().includes(q) ||
        (tx.notes && tx.notes.toLowerCase().includes(q))
    );
  }, [matchingTransactions, searchQuery]);

  const sortedItems = useMemo(() => {
    const list = [...filteredItems];
    list.sort((a, b) => {
      if (sortField === 'amount') {
        return sortOrder === 'desc'
          ? getEffectiveExpenseAmount(b) - getEffectiveExpenseAmount(a)
          : getEffectiveExpenseAmount(a) - getEffectiveExpenseAmount(b);
      }
      const timeA = new Date(a.date).getTime();
      const timeB = new Date(b.date).getTime();
      return sortOrder === 'desc' ? timeB - timeA : timeA - timeB;
    });
    return list;
  }, [filteredItems, sortField, sortOrder]);

  const computedTotal =
    totalSpent > 0
      ? totalSpent
      : matchingTransactions.reduce((acc, tx) => acc + getEffectiveExpenseAmount(tx), 0);
  const budgetUsagePercent = budgetLimit && budgetLimit > 0 ? Math.round((computedTotal / budgetLimit) * 100) : null;
  const isOverBudget = budgetUsagePercent !== null && budgetUsagePercent > 100;
  const isNearLimit = budgetUsagePercent !== null && budgetUsagePercent >= 80 && !isOverBudget;

  const toggleSort = (field: SortField) => {
    if (sortField === field) {
      setSortOrder((prev) => (prev === 'desc' ? 'asc' : 'desc'));
    } else {
      setSortField(field);
      setSortOrder('desc');
    }
  };

  if (!visible) return null;

  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      onRequestClose={onClose}
    >
      <View style={[styles.backdrop, { backgroundColor: colors.modalBackdrop }]}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} />

        <View style={[styles.sheetContainer, { backgroundColor: colors.bgCard, borderColor: colors.border }]}>
          {/* Pull Handle */}
          <View style={[styles.pullHandle, { backgroundColor: colors.borderSubtle }]} />

          {/* Header */}
          <View style={[styles.headerRow, { borderBottomColor: colors.borderDivider }]}>
            <View style={styles.headerLeft}>
              <View style={[styles.categoryDot, { backgroundColor: categoryColor }]} />
              <View>
                <Text style={[styles.headerTitle, { color: colors.textPrimary }]}>{categoryName}</Text>
                <Text style={[styles.headerSubtitle, { color: colors.textSecondary }]}>
                  {COPY.analytics.categorySpendDrawer.subtitle(periodLabel, matchingTransactions.length)}
                </Text>
              </View>
            </View>
          </View>

          {/* Summary Metric Card */}
          <View style={[styles.metricCard, { backgroundColor: colors.bgCardSubtle, borderColor: colors.border }]}>
            <View style={styles.metricRow}>
              <View>
                <Text style={[styles.metricLabel, { color: colors.textSecondary }]}>{COPY.analytics.categorySpendDrawer.totalExpenseLabel}</Text>
                <Text style={[styles.metricValue, { color: colors.textPrimary }]}>
                  {hideBalances ? COPY.common.privacy.maskedAmount : formatCurrency(computedTotal)}
                </Text>
              </View>
              {budgetLimit && budgetLimit > 0 ? (
                <View style={styles.budgetRight}>
                  <Text style={[styles.metricLabel, { color: colors.textSecondary }]}>{COPY.analytics.categorySpendDrawer.budgetCeilingLabel}</Text>
                  <Text style={[styles.budgetValue, { color: colors.textSecondary }]}>
                    {hideBalances ? COPY.common.privacy.maskedAmount : formatCurrency(budgetLimit)}
                  </Text>
                </View>
              ) : null}
            </View>

            {budgetLimit && budgetLimit > 0 && budgetUsagePercent !== null ? (
              <View style={[styles.progressContainer, { borderTopColor: colors.borderDivider }]}>
                <View style={[styles.progressBarTrack, { backgroundColor: colors.borderSubtle }]}>
                  <View
                    style={[
                      styles.progressBarFill,
                      {
                        width: `${Math.min(100, budgetUsagePercent)}%`,
                        backgroundColor: isOverBudget ? '#f43f5e' : isNearLimit ? '#f59e0b' : '#10b981',
                      },
                    ]}
                  />
                </View>
                <View style={styles.progressTextRow}>
                  <Text style={[styles.progressStatusText, { color: isOverBudget ? '#f43f5e' : isNearLimit ? '#f59e0b' : '#10b981' }]}>
                    {isOverBudget
                      ? COPY.analytics.categorySpendDrawer.overBudgetBy(budgetUsagePercent - 100)
                      : COPY.analytics.categorySpendDrawer.budgetUsedPct(budgetUsagePercent)}
                  </Text>
                  <Text style={[styles.progressRemainText, { color: colors.textSecondary }]}>
                    {hideBalances
                      ? COPY.common.privacy.maskedAmount
                      : isOverBudget
                      ? `+${formatCurrency(computedTotal - budgetLimit)}`
                      : COPY.analytics.categorySpendDrawer.leftSuffix(formatCurrency(budgetLimit - computedTotal))}
                  </Text>
                </View>
              </View>
            ) : null}
          </View>

          {/* Search Bar & Sort Controls */}
          <View style={styles.controlsRow}>
            <View style={[styles.searchBox, { backgroundColor: colors.bgCardSubtle, borderColor: colors.border }]}>
              <Search size={14} color={colors.textMuted} style={{ marginRight: 6 }} />
              <TextInput
                style={[styles.searchInput, { color: colors.textPrimary }]}
                placeholder={COPY.analytics.categorySpendDrawer.searchPlaceholder}
                placeholderTextColor={colors.textMuted}
                value={searchQuery}
                onChangeText={setSearchQuery}
                autoComplete="off"
                className="outline-none input-bg-subtle"
              />
            </View>

            <View style={styles.sortButtonsRow}>
              <Pressable
                onPress={() => toggleSort('date')}
                style={[
                  styles.sortBtn,
                  {
                    backgroundColor: sortField === 'date' ? colors.primaryBg : colors.bgCardSubtle,
                    borderColor: sortField === 'date' ? colors.primaryBorder : colors.border,
                  },
                ]}
              >
                <Text
                  style={[
                    styles.sortBtnText,
                    {
                      color: sortField === 'date' ? (isDark ? '#c4b5fd' : colors.primary) : colors.textSecondary,
                    },
                  ]}
                >
                  {COPY.analytics.categorySpendDrawer.sortDate}
                </Text>
                {sortField === 'date' && (
                  sortOrder === 'desc' ? (
                    <ChevronDown size={12} color={isDark ? '#c4b5fd' : colors.primary} />
                  ) : (
                    <ChevronUp size={12} color={isDark ? '#c4b5fd' : colors.primary} />
                  )
                )}
              </Pressable>

              <Pressable
                onPress={() => toggleSort('amount')}
                style={[
                  styles.sortBtn,
                  {
                    backgroundColor: sortField === 'amount' ? colors.primaryBg : colors.bgCardSubtle,
                    borderColor: sortField === 'amount' ? colors.primaryBorder : colors.border,
                  },
                ]}
              >
                <Text
                  style={[
                    styles.sortBtnText,
                    {
                      color: sortField === 'amount' ? (isDark ? '#c4b5fd' : colors.primary) : colors.textSecondary,
                    },
                  ]}
                >
                  {COPY.analytics.categorySpendDrawer.sortAmount}
                </Text>
                {sortField === 'amount' && (
                  sortOrder === 'desc' ? (
                    <ChevronDown size={12} color={isDark ? '#c4b5fd' : colors.primary} />
                  ) : (
                    <ChevronUp size={12} color={isDark ? '#c4b5fd' : colors.primary} />
                  )
                )}
              </Pressable>
            </View>
          </View>

          {/* Transaction List */}
          <ScrollView
            showsVerticalScrollIndicator={false}
            contentContainerStyle={styles.listScroll}
          >
            {sortedItems.length === 0 ? (
              <View style={styles.emptyState}>
                <Text style={[styles.emptyTitle, { color: colors.textPrimary }]}>{COPY.analytics.categorySpendDrawer.emptyTitle}</Text>
                <Text style={[styles.emptySubtitle, { color: colors.textSecondary }]}>
                  {searchQuery ? COPY.analytics.categorySpendDrawer.emptyFiltered : COPY.analytics.categorySpendDrawer.emptyPeriod}
                </Text>
              </View>
            ) : (
              sortedItems.map((tx) => (
                <View key={tx.id} style={styles.txItemWrapper}>
                  <TransactionItem
                    transaction={tx}
                    variant="activity"
                    hideBalances={hideBalances}
                    onClick={() => onSelectTransaction?.(tx)}
                    onEdit={() => onEditTransaction?.(tx)}
                    onDelete={() => {
                      onClose();
                      onDeleteTransaction?.(tx.id);
                    }}
                    containerBg={colors.bgCard}
                  />
                </View>
              ))
            )}
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  backdrop: commonDrawerStyles.backdrop,
  sheetContainer: {
    ...commonDrawerStyles.sheetContainer,
    padding: 20,
  },
  pullHandle: {
    width: 36,
    height: 4,
    borderRadius: 2,
    backgroundColor: '#334155',
    alignSelf: 'center',
    marginBottom: 16,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingBottom: 14,
    borderBottomWidth: 1,
    borderBottomColor: '#1e293b',
  },
  headerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  categoryDot: {
    width: 14,
    height: 14,
    borderRadius: 7,
  },
  headerTitle: {
    color: '#ffffff',
    fontSize: 18,
    fontWeight: '700',
    letterSpacing: -0.3,
  },
  headerSubtitle: {
    color: '#94a3b8',
    fontSize: 12,
    marginTop: 2,
  },
  closeBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: '#1e293b',
    alignItems: 'center',
    justifyContent: 'center',
  },
  metricCard: {
    backgroundColor: 'transparent',
    borderRadius: 18,
    borderWidth: 1,
    borderColor: '#1e293b',
    padding: 16,
    marginTop: 14,
  },
  metricRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  metricLabel: {
    color: '#64748b',
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 0.8,
  },
  metricValue: {
    color: '#f8fafc',
    fontSize: 22,
    fontWeight: '700',
    fontFamily: 'JetBrainsMono-Bold',
    marginTop: 4,
  },
  budgetRight: {
    alignItems: 'flex-end',
  },
  budgetValue: {
    color: '#cbd5e1',
    fontSize: 16,
    fontWeight: '600',
    fontFamily: 'JetBrainsMono-Bold',
    marginTop: 4,
  },
  progressContainer: {
    marginTop: 14,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: '#1e293b',
  },
  progressBarTrack: {
    height: 6,
    borderRadius: 3,
    backgroundColor: '#1e293b',
    overflow: 'hidden',
  },
  progressBarFill: {
    height: '100%',
    borderRadius: 3,
  },
  progressTextRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 6,
  },
  progressStatusText: {
    fontSize: 11,
    fontWeight: '600',
  },
  progressRemainText: {
    fontSize: 11,
    color: '#94a3b8',
    fontFamily: 'JetBrainsMono-Bold',
  },
  controlsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 14,
    marginBottom: 8,
  },
  searchBox: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    height: 38,
    borderRadius: 12,
    backgroundColor: 'transparent',
    borderWidth: 1,
    borderColor: '#1e293b',
    paddingHorizontal: 10,
  },
  searchInput: {
    flex: 1,
    color: '#f8fafc',
    fontSize: 12,
    paddingVertical: 0,
    ...Platform.select({
      web: {
        outlineStyle: 'none',
      },
    }),
  },
  sortButtonsRow: {
    flexDirection: 'row',
    gap: 6,
  },
  sortBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    height: 38,
    borderRadius: 12,
    borderWidth: 1,
  },
  sortBtnActive: {},
  sortBtnText: {
    fontSize: 11,
    fontWeight: '600',
  },
  sortBtnTextActive: {},
  listScroll: {
    paddingVertical: 8,
    paddingBottom: 24,
  },
  txItemWrapper: {
    marginBottom: 8,
  },
  emptyState: {
    paddingVertical: 40,
    alignItems: 'center',
  },
  emptyTitle: {
    color: '#cbd5e1',
    fontSize: 14,
    fontWeight: '600',
  },
  emptySubtitle: {
    color: '#64748b',
    fontSize: 12,
    textAlign: 'center',
    marginTop: 4,
    paddingHorizontal: 20,
  },
});
