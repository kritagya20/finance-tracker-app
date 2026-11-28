import React from 'react';
import { View, Text, Pressable, StyleSheet } from 'react-native';
import { Store, Wallet, ChevronRight } from '../icons';
import { IntegerMoney } from '@/domain/models/types';
import { formatAdaptiveCardCurrency } from '@/domain/engine/moneyUtils';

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
  const displayTitle = title || (isIncome ? 'Top Income Sources' : 'Top Spending Destinations');
  const HeaderIcon = isIncome ? Wallet : Store;

  if (!merchants || merchants.length === 0) {
    return (
      <View style={styles.cardContainer}>
        <View style={styles.cardHeader}>
          <View style={styles.headerTitleRow}>
            <View
              style={[
                styles.headerIconWrapper,
                { backgroundColor: isIncome ? 'rgba(16, 185, 129, 0.15)' : 'rgba(139, 92, 246, 0.15)' },
              ]}
            >
              <HeaderIcon size={16} color={isIncome ? '#34d399' : '#8b5cf6'} />
            </View>
            <Text style={styles.cardTitle}>{displayTitle}</Text>
          </View>
        </View>
        <Text style={styles.emptyText}>
          {isIncome
            ? 'No income records found for this period.'
            : 'No expense records found for this period.'}
        </Text>
      </View>
    );
  }

  const maxAmount = Math.max(...merchants.map((m) => m.amount), 1);

  return (
    <View style={styles.cardContainer}>
      {/* Header */}
      <View style={styles.cardHeader}>
        <View style={styles.headerTitleRow}>
          <View
            style={[
              styles.headerIconWrapper,
              { backgroundColor: isIncome ? 'rgba(16, 185, 129, 0.15)' : 'rgba(139, 92, 246, 0.15)' },
            ]}
          >
            <HeaderIcon size={16} color={isIncome ? '#34d399' : '#8b5cf6'} />
          </View>
          <Text style={styles.cardTitle}>{displayTitle}</Text>
        </View>
        <Text style={styles.badgeText}>Top {merchants.length}</Text>
      </View>

      {/* Ranked Merchants / Sources List */}
      <View style={styles.listContainer}>
        {merchants.map((m, idx) => {
          const rank = idx + 1;
          const fillWidthPct = Math.min(100, Math.max(4, Math.round((m.amount / maxAmount) * 100)));
          const isLast = idx === merchants.length - 1;

          return (
            <Pressable
              key={m.name + idx}
              onPress={() => onSelectMerchant?.(m.name)}
              style={[styles.merchantRow, isLast && { borderBottomWidth: 0 }]}
            >
              {/* Proportional Volume Fill Bar */}
              <View
                style={[
                  styles.volumeFillBar,
                  {
                    width: `${fillWidthPct}%`,
                    backgroundColor: isIncome ? 'rgba(16, 185, 129, 0.08)' : 'rgba(139, 92, 246, 0.08)',
                  },
                ]}
              />

              {/* Rank Pill + Merchant Info */}
              <View style={styles.merchantLeft}>
                <View
                  style={[
                    styles.rankPill,
                    isIncome
                      ? rank === 1
                        ? styles.rankPillIncome1
                        : styles.rankPillIncomeOther
                      : rank === 1
                      ? styles.rankPillExpense1
                      : styles.rankPillExpenseOther,
                  ]}
                >
                  <Text
                    style={[
                      styles.rankText,
                      { color: isIncome ? '#34d399' : '#a78bfa' },
                    ]}
                  >
                    {rank}
                  </Text>
                </View>

                <View style={styles.merchantTextGroup}>
                  <Text style={styles.merchantName} numberOfLines={1}>
                    {m.name}
                  </Text>
                  <Text style={styles.merchantCount}>
                    {m.transactionCount} {m.transactionCount === 1 ? 'transaction' : 'transactions'}
                  </Text>
                </View>
              </View>

              {/* Amount + Chevron */}
              <View style={styles.merchantRight}>
                <Text
                  style={[
                    styles.merchantAmount,
                    { color: isIncome ? '#34d399' : '#f8fafc' },
                  ]}
                >
                  {isIncome ? '+ ' : ''}
                  {hideBalances ? '••••••' : formatAdaptiveCardCurrency(m.amount, true, undefined, true)}
                </Text>
                <ChevronRight size={14} color="#64748b" />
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
  volumeFillBar: {
    position: 'absolute',
    left: 0,
    top: 0,
    bottom: 0,
    borderRadius: 0,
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
