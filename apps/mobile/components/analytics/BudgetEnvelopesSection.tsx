import React, { useState, useMemo } from 'react';
import { View, Text, Pressable, StyleSheet } from 'react-native';
import { AlertTriangle, Check, ChevronRight } from '../icons';
import { Budget, Category, Transaction } from '@/domain/models/types';
import { formatCurrency } from '@/domain/engine/moneyUtils';
import { CategorySpendItem } from './CategoryDonutDial';
import { CategorySpendDrawer } from './CategorySpendDrawer';
import { useTheme } from '../../context/ThemeContext';
import { COPY } from '@/constants/copy';

export interface BudgetEnvelopesSectionProps {
  categorySpending: CategorySpendItem[];
  categories: Category[];
  budgets: Budget[];
  transactions: Transaction[];
  periodLabel?: string;
  hideBalances?: boolean;
  categoryDeltas?: Map<string, { deltaAmount: number; deltaPercent: number; isIncrease: boolean; isNew?: boolean }>;
  onSelectTransaction?: (tx: Transaction) => void;
  onEditTransaction?: (tx: Transaction) => void;
  onDeleteTransaction?: (id: string) => void;
}

interface EnvelopeItem {
  categoryId: string;
  categoryName: string;
  spent: number;
  limit: number;
  percent: number;
  status: 'HEALTHY' | 'NEAR_LIMIT' | 'OVER_BUDGET' | 'UNSET';
  overAmount: number;
}

export const BudgetEnvelopesSection: React.FC<BudgetEnvelopesSectionProps> = ({
  categorySpending,
  categories,
  budgets,
  transactions,
  periodLabel = '',
  hideBalances = false,
  categoryDeltas,
  onSelectTransaction,
  onEditTransaction,
  onDeleteTransaction,
}) => {
  const { colors, isDark } = useTheme();
  const [selectedEnvelope, setSelectedEnvelope] = useState<EnvelopeItem | null>(null);

  const envelopes = useMemo<EnvelopeItem[]>(() => {
    const budgetMap = new Map<string, Budget>();
    budgets.forEach((b) => budgetMap.set(b.categoryId, b));

    const expenseCategories = categories.filter((c) => !c.isIncome);

    const items: EnvelopeItem[] = expenseCategories
      .map((cat) => {
        const spendRecord = categorySpending.find((s) => s.id === cat.id);
        const spent = spendRecord ? spendRecord.total : 0;
        const configuredBudget = budgetMap.get(cat.id);

        const limit = configuredBudget ? configuredBudget.limitAmount : 0;
        const hasLimit = limit > 0;

        const percent = hasLimit ? Math.round((spent / limit) * 100) : 0;
        const overAmount = hasLimit ? Math.max(0, spent - limit) : 0;

        let status: 'HEALTHY' | 'NEAR_LIMIT' | 'OVER_BUDGET' | 'UNSET' = 'UNSET';
        if (!hasLimit) {
          status = 'UNSET';
        } else if (spent > limit) {
          status = 'OVER_BUDGET';
        } else if (percent >= 75) {
          status = 'NEAR_LIMIT';
        } else {
          status = 'HEALTHY';
        }

        return {
          categoryId: cat.id,
          categoryName: cat.name,
          spent,
          limit,
          percent,
          status,
          overAmount,
        };
      })
      .filter((env) => env.spent > 0 || budgetMap.has(env.categoryId))
      .sort((a, b) => {
        if (a.status === 'UNSET' && b.status !== 'UNSET') return 1;
        if (a.status !== 'UNSET' && b.status === 'UNSET') return -1;
        return b.percent - a.percent;
      });

    return items;
  }, [categorySpending, categories, budgets]);

  const totalCategorizedSpend = useMemo(() => {
    return envelopes.reduce((sum, e) => sum + e.spent, 0);
  }, [envelopes]);

  if (envelopes.length === 0) {
    return null;
  }

  return (
    <View style={styles.container}>
      <Text style={[styles.sectionHeader, { color: colors.textPrimary }]}>{COPY.analytics.budgetEnvelopes.title}</Text>

      <View style={styles.envelopesList}>
        {envelopes.map((env) => {
          const isOver = env.status === 'OVER_BUDGET';
          const isNear = env.status === 'NEAR_LIMIT';
          const isUnset = env.status === 'UNSET';

          let statusColor = colors.income;
          let statusBg = colors.incomeBg;
          let statusText = `${env.percent}%`;

          if (isOver) {
            statusColor = colors.expense;
            statusBg = colors.expenseBg;
            statusText = COPY.analytics.budgetEnvelopes.overBy(env.percent - 100);
          } else if (isNear) {
            statusColor = colors.investment;
            statusBg = colors.investmentBg;
            statusText = COPY.analytics.budgetEnvelopes.nearPct(env.percent);
          } else if (isUnset) {
            statusColor = colors.textMuted;
            statusBg = colors.bgApp;
            statusText = COPY.analytics.budgetEnvelopes.unbudgeted;
          }

          return (
            <Pressable
              key={env.categoryId}
              onPress={() => setSelectedEnvelope(env)}
              style={[styles.envelopeCard, { backgroundColor: colors.bgCard, borderColor: colors.border }]}
            >
              {/* Header Row */}
              <View style={styles.cardHeaderRow}>
                <View style={styles.categoryNameRow}>
                  <Text style={[styles.categoryName, { color: colors.textPrimary }]}>{env.categoryName}</Text>
                  <View style={[styles.statusBadge, { backgroundColor: statusBg }]}>
                    {isOver ? (
                      <AlertTriangle size={11} color={statusColor} />
                    ) : isNear ? (
                      <AlertTriangle size={11} color={statusColor} />
                    ) : (
                      <Check size={11} color={statusColor} />
                    )}
                    <Text style={[styles.statusBadgeText, { color: statusColor }]}>
                      {statusText}
                    </Text>
                  </View>
                </View>

                <View style={styles.amountGroup}>
                  <Text style={[styles.spentAmount, { color: colors.textPrimary }]}>
                    {hideBalances
                      ? env.limit > 0
                        ? `${env.percent}%`
                        : `${totalCategorizedSpend > 0 ? Math.round((env.spent / totalCategorizedSpend) * 100) : 0}%`
                      : formatCurrency(env.spent)}
                  </Text>
                  {env.limit > 0 && (
                    <Text style={[styles.limitAmount, { color: colors.textSecondary }]}>
                      {hideBalances ? COPY.analytics.budgetEnvelopes.hiddenLimitSuffix : ` / ${formatCurrency(env.limit)}`}
                    </Text>
                  )}
                  <ChevronRight size={14} color={colors.textMuted} style={{ marginLeft: 4 }} />
                </View>
              </View>

              {/* Progress Bar */}
              {env.limit > 0 && (
                <View style={[styles.progressTrack, { backgroundColor: colors.bgApp }]}>
                  <View
                    style={[
                      styles.progressFill,
                      {
                        width: `${Math.min(100, env.percent)}%`,
                        backgroundColor: statusColor,
                      },
                    ]}
                  />
                </View>
              )}

              {/* Footer text */}
              {env.limit > 0 && (
                <View style={styles.cardFooter}>
                  <Text style={[styles.footerRemainingText, { color: colors.textSecondary }]}>
                    {isOver
                      ? COPY.analytics.budgetEnvelopes.exceededBy(formatCurrency(env.overAmount))
                      : COPY.analytics.budgetEnvelopes.remainingAmt(formatCurrency(env.limit - env.spent))}
                  </Text>
                </View>
              )}
            </Pressable>
          );
        })}
      </View>

      {/* Drill-down CategorySpendDrawer */}
      {selectedEnvelope && (
        <CategorySpendDrawer
          visible={!!selectedEnvelope}
          onClose={() => setSelectedEnvelope(null)}
          categoryId={selectedEnvelope.categoryId}
          categoryName={selectedEnvelope.categoryName}
          totalSpent={selectedEnvelope.spent}
          budgetLimit={selectedEnvelope.limit}
          periodLabel={periodLabel}
          transactions={transactions}
          hideBalances={hideBalances}
          onSelectTransaction={onSelectTransaction}
          onEditTransaction={onEditTransaction}
          onDeleteTransaction={onDeleteTransaction}
        />
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    marginVertical: 10,
  },
  sectionHeader: {
    color: '#f8fafc',
    fontSize: 16,
    fontWeight: '700',
    letterSpacing: -0.3,
    marginBottom: 10,
    paddingHorizontal: 2,
  },
  envelopesList: {
    gap: 8,
  },
  envelopeCard: {
    backgroundColor: '#0f172a',
    borderRadius: 20,
    borderWidth: 1,
    borderColor: '#1e293b',
    padding: 14,
  },
  cardHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  categoryNameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flex: 1,
  },
  categoryName: {
    color: '#f8fafc',
    fontSize: 13,
    fontWeight: '600',
  },
  statusBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 6,
  },
  statusBadgeText: {
    fontSize: 10,
    fontFamily: 'JetBrainsMono-Bold',
  },
  amountGroup: {
    flexDirection: 'row',
    alignItems: 'baseline',
  },
  spentAmount: {
    color: '#ffffff',
    fontSize: 13,
    fontWeight: '700',
    fontFamily: 'JetBrainsMono-Bold',
  },
  limitAmount: {
    color: '#64748b',
    fontSize: 11,
    fontFamily: 'JetBrainsMono-Bold',
    marginLeft: 3,
  },
  progressTrack: {
    height: 5,
    borderRadius: 2.5,
    backgroundColor: '#020617',
    overflow: 'hidden',
    marginTop: 10,
    marginBottom: 6,
  },
  progressFill: {
    height: '100%',
    borderRadius: 2.5,
  },
  cardFooter: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  footerRemainingText: {
    color: '#94a3b8',
    fontSize: 10,
    fontFamily: 'JetBrainsMono-Bold',
  },
});
