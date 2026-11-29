import React from 'react';
import { View, Text, StyleSheet, Platform } from 'react-native';
import { ArrowDownLeft, ArrowUpRight } from '../icons';
import { FinanceSummary } from '@/domain/models/types';
import { formatAdaptiveCardCurrency } from '@/domain/engine/moneyUtils';
import { useTheme } from '../../context/ThemeContext';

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
  const { colors, isDark } = useTheme();

  const total = totalBalancePaise !== undefined ? totalBalancePaise : (summary?.totalBalance ?? 14285000);
  const income = monthlyIncomePaise !== undefined ? monthlyIncomePaise : (summary?.monthlyIncome ?? 8500000);
  const spent = monthlyExpensesPaise !== undefined ? monthlyExpensesPaise : (summary?.monthlySpent ?? 3215000);

  const totalFormatted = formatAdaptiveCardCurrency(total, false);
  const incomeFormatted = formatAdaptiveCardCurrency(income, true);
  const spentFormatted = formatAdaptiveCardCurrency(spent, true);
  const spentRatio = income > 0 ? Math.round((spent / income) * 100) : 0;

  return (
    <View style={styles.outerContainer}>
      {/* Outer border shell */}
      <View
        style={[
          styles.borderShell,
          isDark
            ? { backgroundColor: 'rgba(139, 92, 246, 0.45)' }
            : {
                backgroundColor: 'rgba(139, 92, 246, 0.18)',
                shadowColor: '#7c3aed',
                shadowOpacity: 0.12,
              },
        ]}
      >
        {/* Inner Card Container */}
        <View
          style={[
            styles.cardInner,
            isDark
              ? { backgroundColor: '#11121d', borderColor: 'rgba(255, 255, 255, 0.08)' }
              : { backgroundColor: colors.bgCard, borderColor: colors.border },
          ]}
        >
          {/* Ambient Glows (dark mode accent) */}
          {isDark ? (
            <>
              <View style={styles.violetGlow} />
              <View style={styles.emeraldGlow} />
              <View style={styles.specularHairline} />
            </>
          ) : (
            <View
              style={{
                position: 'absolute',
                top: 0,
                left: 0,
                right: 0,
                height: 3,
                backgroundColor: '#7c3aed',
                opacity: 0.8,
              }}
            />
          )}

          {/* Header Label */}
          <Text
            style={[
              styles.headerLabel,
              { color: isDark ? '#94a3b8' : colors.textSecondary },
            ]}
          >
            TOTAL BALANCE
          </Text>

          {/* Hero Balance Amount */}
          <View style={styles.heroRow}>
            <Text
              style={[
                styles.heroAmount,
                { color: isDark ? '#ffffff' : colors.textPrimary },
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
            <View
              style={[
                styles.incomeCard,
                isDark
                  ? {
                      backgroundColor: 'rgba(18, 40, 32, 0.92)',
                      borderColor: 'rgba(26, 67, 54, 0.85)',
                    }
                  : {
                      backgroundColor: '#f0fdf4',
                      borderColor: '#bbf7d0',
                    },
              ]}
            >
              <View style={styles.subCardHeader}>
                <Text
                  style={[
                    styles.incomeLabel,
                    { color: isDark ? '#34d399' : '#16a34a' },
                  ]}
                >
                  Income
                </Text>
                <View
                  style={[
                    styles.incomeIconBadge,
                    {
                      backgroundColor: isDark ? '#1b4337' : '#dcfce7',
                    },
                  ]}
                >
                  <ArrowDownLeft size={15} color={isDark ? '#34d399' : '#16a34a'} />
                </View>
              </View>
              <Text
                style={[
                  styles.incomeAmount,
                  { color: isDark ? '#34d399' : '#15803d' },
                  incomeFormatted.length > 11 && styles.subCardAmountSmaller,
                ]}
                numberOfLines={1}
              >
                {hideBalances ? '100%' : incomeFormatted}
              </Text>
            </View>

            {/* 2. Spent Card */}
            <View
              style={[
                styles.spentCard,
                isDark
                  ? {
                      backgroundColor: 'rgba(40, 21, 30, 0.92)',
                      borderColor: 'rgba(69, 31, 46, 0.85)',
                    }
                  : {
                      backgroundColor: '#fff1f2',
                      borderColor: '#fecdd3',
                    },
              ]}
            >
              <View style={styles.subCardHeader}>
                <Text
                  style={[
                    styles.spentLabel,
                    { color: isDark ? '#fca5a5' : '#e11d48' },
                  ]}
                >
                  Spent
                </Text>
                <View
                  style={[
                    styles.spentIconBadge,
                    {
                      backgroundColor: isDark ? '#3f1c29' : '#ffe4e6',
                    },
                  ]}
                >
                  <ArrowUpRight size={15} color={isDark ? '#fb7185' : '#e11d48'} />
                </View>
              </View>
              <Text
                style={[
                  styles.spentAmount,
                  { color: isDark ? '#fca5a5' : '#be123c' },
                  spentFormatted.length > 11 && styles.subCardAmountSmaller,
                ]}
                numberOfLines={1}
              >
                {hideBalances ? `${spentRatio}%` : spentFormatted}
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
