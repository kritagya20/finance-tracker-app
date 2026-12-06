import React, { useMemo } from 'react';
import { View, Text, Pressable, StyleSheet } from 'react-native';
import { Store, Wallet, ChevronRight } from '../icons';
import { IntegerMoney } from '@/domain/models/types';
import { formatAdaptiveCardCurrency } from '@/domain/engine/moneyUtils';
import { useTheme } from '../../context/ThemeContext';
import { COPY } from '@/constants/copy';

export interface MerchantSpendItem {
  name: string;
  amount: IntegerMoney;
  transactionCount: number;
}

interface TopMerchantsCardProps {
  title?: string;
  isIncome?: boolean;
  merchants?: MerchantSpendItem[];
  hideBalances?: boolean;
  onSelectMerchant?: (name: string) => void;
}

export const TopMerchantsCard: React.FC<TopMerchantsCardProps> = ({
  title,
  isIncome = false,
  merchants = [],
  hideBalances = false,
  onSelectMerchant,
}) => {
  const { colors, isDark } = useTheme();
  const displayTitle =
    title || (isIncome ? COPY.analytics.topMerchants.incomeTitle : COPY.analytics.topMerchants.expenseTitle);
  const HeaderIcon = isIncome ? Wallet : Store;

  const totalMerchantAmount = useMemo(() => {
    return merchants.reduce((sum, m) => sum + m.amount, 0);
  }, [merchants]);

  if (!merchants || merchants.length === 0) {
    return (
      <View style={[styles.cardContainer, { backgroundColor: colors.bgCard, borderColor: colors.border }]}>
        <View style={styles.cardHeader}>
          <View style={styles.headerTitleRow}>
            <View
              style={[
                styles.headerIconWrapper,
                { backgroundColor: isIncome ? colors.incomeBg : colors.primaryBg },
              ]}
            >
              <HeaderIcon size={16} color={isIncome ? colors.income : (colors.primaryLight || colors.primary)} />
            </View>
            <Text style={[styles.cardTitle, { color: colors.textPrimary }]}>{displayTitle}</Text>
          </View>
        </View>
        <Text style={[styles.emptyText, { color: colors.textSecondary }]}>
          {isIncome
            ? COPY.analytics.topMerchants.emptyIncome
            : COPY.analytics.topMerchants.emptyExpense}
        </Text>
      </View>
    );
  }

  return (
    <View style={[styles.cardContainer, { backgroundColor: colors.bgCard, borderColor: colors.border }]}>
      {/* Header */}
      <View style={styles.cardHeader}>
        <View style={styles.headerTitleRow}>
          <View
            style={[
              styles.headerIconWrapper,
              { backgroundColor: isIncome ? colors.incomeBg : colors.primaryBg },
            ]}
          >
            <HeaderIcon size={16} color={isIncome ? colors.income : (colors.primaryLight || colors.primary)} />
          </View>
          <Text style={[styles.cardTitle, { color: colors.textPrimary }]}>{displayTitle}</Text>
        </View>
        {merchants.length >= 2 ? (
          <Text style={[styles.badgeText, { backgroundColor: colors.bgApp, borderColor: colors.border, color: colors.textSecondary }]}>
            {COPY.analytics.topMerchants.topBadge(merchants.length)}
          </Text>
        ) : null}
      </View>

      {/* Ranked Merchants / Sources List */}
      <View style={[styles.listContainer, { backgroundColor: colors.bgApp, borderColor: colors.border }]}>
        {merchants.map((m, idx) => {
          const rank = idx + 1;
          const isLast = idx === merchants.length - 1;

          return (
            <Pressable
              key={m.name + idx}
              onPress={() => onSelectMerchant?.(m.name)}
              style={[
                styles.merchantRow,
                { borderBottomColor: colors.borderDivider },
                isLast && { borderBottomWidth: 0 },
              ]}
            >
              {/* Rank Pill + Merchant Info */}
              <View style={styles.merchantLeft}>
                <View
                  style={[
                    styles.rankPill,
                    isIncome
                      ? rank === 1
                        ? [styles.rankPillIncome1, !isDark && { backgroundColor: 'rgba(16, 185, 129, 0.12)', borderColor: 'rgba(16, 185, 129, 0.3)' }]
                        : [styles.rankPillIncomeOther, !isDark && { backgroundColor: colors.bgCardSubtle, borderColor: colors.border }]
                      : rank === 1
                      ? [styles.rankPillExpense1, !isDark && { backgroundColor: 'rgba(124, 58, 237, 0.12)', borderColor: 'rgba(124, 58, 237, 0.3)' }]
                      : [styles.rankPillExpenseOther, !isDark && { backgroundColor: colors.bgCardSubtle, borderColor: colors.border }],
                  ]}
                >
                  <Text
                    style={[
                      styles.rankText,
                      {
                        color: isIncome
                          ? rank === 1 ? (isDark ? '#34d399' : '#059669') : colors.textSecondary
                          : rank === 1 ? (isDark ? '#a78bfa' : colors.primary) : colors.textSecondary,
                      },
                    ]}
                  >
                    {rank}
                  </Text>
                </View>

                <View style={styles.merchantTextGroup}>
                  <Text style={[styles.merchantName, { color: colors.textPrimary }]} numberOfLines={1}>
                    {m.name}
                  </Text>
                  <Text style={[styles.merchantCount, { color: colors.textSecondary }]}>
                    {COPY.analytics.topMerchants.transactionCount(m.transactionCount)}
                  </Text>
                </View>
              </View>

              {/* Amount + Chevron */}
              <View style={styles.merchantRight}>
                <Text
                  style={[
                    styles.merchantAmount,
                    { color: isIncome ? colors.income : colors.textPrimary },
                  ]}
                >
                  {isIncome ? '+ ' : ''}
                  {hideBalances ? `${totalMerchantAmount > 0 ? Math.round((m.amount / totalMerchantAmount) * 100) : 0}%` : formatAdaptiveCardCurrency(m.amount, true, undefined, true)}
                </Text>
                <ChevronRight size={14} color={colors.textMuted} />
              </View>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  cardContainer: {
    backgroundColor: 'rgba(15, 23, 42, 0.75)',
    borderRadius: 24,
    borderWidth: 1,
    borderColor: 'rgba(30, 41, 59, 0.7)',
    padding: 18,
    marginVertical: 8,
  },
  cardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  headerTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  headerIconWrapper: {
    width: 32,
    height: 32,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cardTitle: {
    color: '#f8fafc',
    fontSize: 15,
    fontWeight: '700',
    letterSpacing: -0.3,
  },
  badgeText: {
    color: '#94a3b8',
    fontSize: 11,
    fontFamily: 'JetBrainsMono-Bold',
    backgroundColor: '#020617',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#1e293b',
  },
  emptyText: {
    color: '#64748b',
    fontSize: 12,
    textAlign: 'center',
    marginVertical: 16,
  },
  listContainer: {
    backgroundColor: 'rgba(2, 6, 23, 0.45)',
    borderRadius: 18,
    borderWidth: 1,
    borderColor: 'rgba(30, 41, 59, 0.6)',
    overflow: 'hidden',
  },
  merchantRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 12,
    paddingVertical: 10,
    position: 'relative',
    overflow: 'hidden',
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(30, 41, 59, 0.45)',
  },
  merchantLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    flex: 1,
    marginRight: 8,
  },
  rankPill: {
    width: 26,
    height: 26,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
  },
  rankPillExpense1: {
    backgroundColor: 'rgba(139, 92, 246, 0.2)',
    borderColor: 'rgba(139, 92, 246, 0.4)',
  },
  rankPillExpenseOther: {
    backgroundColor: 'rgba(30, 41, 59, 0.8)',
    borderColor: '#334155',
  },
  rankPillIncome1: {
    backgroundColor: 'rgba(16, 185, 129, 0.2)',
    borderColor: 'rgba(16, 185, 129, 0.4)',
  },
  rankPillIncomeOther: {
    backgroundColor: 'rgba(30, 41, 59, 0.8)',
    borderColor: '#334155',
  },
  rankText: {
    fontSize: 11,
    fontFamily: 'JetBrainsMono-Bold',
  },
  merchantTextGroup: {
    flex: 1,
  },
  merchantName: {
    color: '#f8fafc',
    fontSize: 13,
    fontWeight: '600',
  },
  merchantCount: {
    color: '#64748b',
    fontSize: 10,
    marginTop: 1,
  },
  merchantRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  merchantAmount: {
    fontSize: 13,
    fontWeight: '700',
    fontFamily: 'JetBrainsMono-Bold',
  },
});
