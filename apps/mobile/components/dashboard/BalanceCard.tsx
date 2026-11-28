import React from 'react';
import { View, Text, StyleSheet, Platform } from 'react-native';
import { ArrowDownLeft, ArrowUpRight } from '../icons';
import { FinanceSummary } from '@/domain/models/types';
import { formatAdaptiveCardCurrency } from '@/domain/engine/moneyUtils';

interface BalanceCardProps {
  summary?: FinanceSummary | { totalBalance: number; monthlyIncome: number; monthlySpent: number } | null;
  totalBalancePaise?: number;
  monthlyIncomePaise?: number;
  monthlyExpensesPaise?: number;
  hideBalances: boolean;
}

export const BalanceCard: React.FC<BalanceCardProps> = ({
  summary,
  totalBalancePaise,
  monthlyIncomePaise,
  monthlyExpensesPaise,
  hideBalances,
}) => {
  const total = totalBalancePaise !== undefined ? totalBalancePaise : (summary?.totalBalance ?? 14285000);
  const income = monthlyIncomePaise !== undefined ? monthlyIncomePaise : (summary?.monthlyIncome ?? 8500000);
  const spent = monthlyExpensesPaise !== undefined ? monthlyExpensesPaise : (summary?.monthlySpent ?? 3215000);

  const totalFormatted = formatAdaptiveCardCurrency(total, false);
  const incomeFormatted = formatAdaptiveCardCurrency(income, true);
  const spentFormatted = formatAdaptiveCardCurrency(spent, true);

  return (
    <View style={styles.outerContainer}>
      {/* Outer gradient-like border shell */}
      <View style={styles.borderShell}>
        {/* Inner Glass Card Container */}
        <View style={styles.cardInner}>
          {/* Ambient Glows */}
          <View style={styles.violetGlow} />
          <View style={styles.emeraldGlow} />

          {/* Top Hairline Specular Reflection */}
          <View style={styles.specularHairline} />

          {/* Header Label */}
          <Text style={styles.headerLabel}>TOTAL BALANCE</Text>

          {/* Hero Balance Amount */}
          <View style={styles.heroRow}>
            <Text
              style={[
                styles.heroAmount,
                totalFormatted.length > 14 && styles.heroAmountSmaller,
              ]}
              numberOfLines={1}
            >
              {hideBalances ? '₹ ••••••' : totalFormatted}
            </Text>
          </View>

          {/* Dual Cash Flow Cards */}
          <View style={styles.cashFlowGrid}>
            {/* 1. Income Card */}
            <View style={styles.incomeCard}>
              <View style={styles.subCardHeader}>
                <Text style={styles.incomeLabel}>Income</Text>
                <View style={styles.incomeIconBadge}>
                  <ArrowDownLeft size={15} color="#34d399" />
                </View>
              </View>
              <Text
                style={[
                  styles.incomeAmount,
                  incomeFormatted.length > 11 && styles.subCardAmountSmaller,
                ]}
                numberOfLines={1}
              >
                {hideBalances ? '••••••' : incomeFormatted}
              </Text>
            </View>

            {/* 2. Spent Card */}
            <View style={styles.spentCard}>
              <View style={styles.subCardHeader}>
                <Text style={styles.spentLabel}>Spent</Text>
                <View style={styles.spentIconBadge}>
                  <ArrowUpRight size={15} color="#fb7185" />
                </View>
              </View>
              <Text
                style={[
                  styles.spentAmount,
                  spentFormatted.length > 11 && styles.subCardAmountSmaller,
                ]}
                numberOfLines={1}
              >
                {hideBalances ? '••••••' : spentFormatted}
              </Text>
            </View>
          </View>
        </View>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  outerContainer: {
    marginHorizontal: 16,
    marginVertical: 10,
  },
  borderShell: {
    padding: 1.5,
    borderRadius: 32,
    backgroundColor: 'rgba(139, 92, 246, 0.45)',
    ...Platform.select({
      ios: {
        shadowColor: '#4c1d95',
        shadowOffset: { width: 0, height: 8 },
        shadowOpacity: 0.25,
        shadowRadius: 16,
      },
      android: {
        elevation: 8,
      },
      web: {
        boxShadow: '0 8px 16px rgba(76, 29, 149, 0.25)',
      },
    }),
  },
  cardInner: {
    borderRadius: 30.5,
    backgroundColor: '#11121d',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.08)',
    padding: 22,
    overflow: 'hidden',
    position: 'relative',
  },
  violetGlow: {
    position: 'absolute',
    top: -40,
    left: -40,
    width: 140,
    height: 140,
    borderRadius: 70,
    backgroundColor: 'rgba(124, 58, 237, 0.16)',
  },
  emeraldGlow: {
    position: 'absolute',
    bottom: -40,
    right: -40,
    width: 140,
    height: 140,
    borderRadius: 70,
    backgroundColor: 'rgba(16, 185, 129, 0.12)',
  },
  specularHairline: {
    position: 'absolute',
    top: 0,
    left: 28,
    right: 28,
    height: 1,
    backgroundColor: 'rgba(255, 255, 255, 0.18)',
  },
  headerLabel: {
    fontSize: 11,
    fontWeight: '700',
    color: '#94a3b8',
    textTransform: 'uppercase',
    letterSpacing: 1.4,
    marginBottom: 6,
  },
  heroRow: {
    marginBottom: 20,
    marginTop: 2,
  },
  heroAmount: {
    fontSize: 34,
    fontWeight: '800',
    fontFamily: 'JetBrainsMono-Bold',
    color: '#ffffff',
    letterSpacing: -0.8,
  },
  heroAmountSmaller: {
    fontSize: 28,
  },
  cashFlowGrid: {
    flexDirection: 'row',
    gap: 12,
  },
  incomeCard: {
    flex: 1,
    borderRadius: 20,
    backgroundColor: 'rgba(18, 40, 32, 0.92)',
    borderWidth: 1,
    borderColor: 'rgba(26, 67, 54, 0.85)',
    padding: 13,
    justifyContent: 'space-between',
    minHeight: 88,
  },
  spentCard: {
    flex: 1,
    borderRadius: 20,
    backgroundColor: 'rgba(40, 21, 30, 0.92)',
    borderWidth: 1,
    borderColor: 'rgba(69, 31, 46, 0.85)',
    padding: 13,
    justifyContent: 'space-between',
    minHeight: 88,
  },
  subCardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 8,
  },
  incomeLabel: {
    fontSize: 12,
    fontWeight: '600',
    color: '#34d399',
  },
  spentLabel: {
    fontSize: 12,
    fontWeight: '600',
    color: '#fca5a5',
  },
  incomeIconBadge: {
    width: 26,
    height: 26,
    borderRadius: 13,
    backgroundColor: '#1b4337',
    alignItems: 'center',
    justifyContent: 'center',
  },
  spentIconBadge: {
    width: 26,
    height: 26,
    borderRadius: 13,
    backgroundColor: '#3f1c29',
    alignItems: 'center',
    justifyContent: 'center',
  },
  incomeAmount: {
    fontSize: 17,
    fontWeight: '800',
    fontFamily: 'JetBrainsMono-Bold',
    color: '#34d399',
    letterSpacing: -0.4,
  },
  spentAmount: {
    fontSize: 17,
    fontWeight: '800',
    fontFamily: 'JetBrainsMono-Bold',
    color: '#fca5a5',
    letterSpacing: -0.4,
  },
  subCardAmountSmaller: {
    fontSize: 14,
  },
});
