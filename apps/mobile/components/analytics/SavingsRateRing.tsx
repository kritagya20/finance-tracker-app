import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import Svg, { Circle, G } from 'react-native-svg';
import { TrendingUp, TrendingDown, Info } from '../icons';
import { IntegerMoney } from '@/domain/models/types';
import { formatAdaptiveCardCurrency, formatCurrency } from '@/domain/engine/moneyUtils';
import { useTheme } from '../../context/ThemeContext';

interface SavingsRateRingProps {
  totalIncome: IntegerMoney;
  totalExpense: IntegerMoney;
  pendingReceivables?: IntegerMoney;
  savingsTargetPercent?: number | null;
  previousPeriodRate?: number | null;
  hideBalances?: boolean;
}

export const SavingsRateRing: React.FC<SavingsRateRingProps> = ({
  totalIncome,
  totalExpense,
  pendingReceivables = 0,
  savingsTargetPercent = 20,
  previousPeriodRate,
  hideBalances = false,
}) => {
  const { colors, isDark } = useTheme();
  const hasIncome = totalIncome > 0;

  if (!hasIncome) {
    return (
      <View style={[styles.cardContainer, { backgroundColor: colors.bgCard, borderColor: colors.border }]}>
        <View style={styles.emptyContainer}>
          <View style={[styles.emptyIconCircle, { backgroundColor: colors.primaryBg }]}>
            <Info size={20} color={colors.primaryLight || colors.primary} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={[styles.emptyTitle, { color: colors.textPrimary }]}>Savings Rate</Text>
            <Text style={[styles.emptySubtitle, { color: colors.textSecondary }]}>
              Log income transactions for this period to see how much of your earnings you retained.
            </Text>
          </View>
        </View>
      </View>
    );
  }

  const netSaved = totalIncome - totalExpense;
  const isNetNegative = netSaved < 0;
  const actualCashRetained = netSaved - pendingReceivables;
  const actualCashPct = hasIncome ? Math.round((actualCashRetained / totalIncome) * 100) : 0;

  const rawRate = (netSaved / totalIncome) * 100;
  const savingsRate = Math.round(rawRate);
  const ringRate = Math.max(0, Math.min(100, savingsRate));

  const size = 104;
  const strokeWidth = 8.5;
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const strokeDashoffset = circumference - (ringRate / 100) * circumference;

  const targetPct = savingsTargetPercent || 20;
  const targetAngle = (targetPct / 100) * 360 - 90;
  const targetRad = (targetAngle * Math.PI) / 180;
  const targetMarkerX = size / 2 + radius * Math.cos(targetRad);
  const targetMarkerY = size / 2 + radius * Math.sin(targetRad);

  let ringStrokeColor = colors.primary;
  if (isNetNegative) {
    ringStrokeColor = colors.expense;
  } else if (savingsRate >= targetPct) {
    ringStrokeColor = colors.income;
  }

  const hasTrend = previousPeriodRate !== null && previousPeriodRate !== undefined;
  const trendDiff = hasTrend ? savingsRate - (previousPeriodRate as number) : 0;
  const isImproving = trendDiff >= 0;

  const spentPct = hasIncome ? Math.round((totalExpense / totalIncome) * 100) : 0;

  const formattedSaved = hideBalances
    ? `${savingsRate}%`
    : formatAdaptiveCardCurrency(Math.abs(netSaved), true, undefined, true);
  const formattedIncome = hideBalances
    ? '100%'
    : formatAdaptiveCardCurrency(totalIncome, true, undefined, true);
  const formattedExpense = hideBalances
    ? `${spentPct}%`
    : formatAdaptiveCardCurrency(totalExpense, true, undefined, true);

  return (
    <View style={[styles.cardContainer, { backgroundColor: colors.bgCard, borderColor: colors.border }]}>
      {/* Header */}
      <View style={styles.cardHeader}>
        <View style={styles.headerTitleRow}>
          <View style={[styles.headerIconWrapper, { backgroundColor: colors.incomeBg }]}>
            <TrendingUp size={16} color={colors.income} />
          </View>
          <Text style={[styles.cardTitle, { color: colors.textPrimary }]}>Savings Rate</Text>
        </View>
        <Text
          style={[
            styles.targetBadge,
            {
              backgroundColor: colors.bgApp,
              borderColor: colors.border,
              color: colors.textSecondary,
            },
          ]}
        >
          Target: {targetPct}%
        </Text>
      </View>

      <View style={styles.bodyRow}>
        {/* SVG Progress Ring */}
        <View style={styles.ringWrapper}>
          <Svg width={size} height={size}>
            <G rotation="-90" origin={`${size / 2}, ${size / 2}`}>
              {/* Background Track */}
              <Circle
                cx={size / 2}
                cy={size / 2}
                r={radius}
                stroke={colors.border}
                strokeWidth={strokeWidth}
                fill="none"
              />
              {/* Progress Arc */}
              <Circle
                cx={size / 2}
                cy={size / 2}
                r={radius}
                stroke={ringStrokeColor}
                strokeWidth={strokeWidth}
                strokeDasharray={`${circumference} ${circumference}`}
                strokeDashoffset={strokeDashoffset}
                strokeLinecap="round"
                fill="none"
              />
            </G>
            {/* Target Marker Dot */}
            <Circle
              cx={targetMarkerX}
              cy={targetMarkerY}
              r={3.5}
              fill="#ffffff"
              stroke={colors.bgCard}
              strokeWidth={1.5}
            />
          </Svg>

          {/* Center Percentage Display */}
          <View style={styles.ringCenterText}>
            <Text style={[styles.ringPercentText, { color: ringStrokeColor }]}>
              {savingsRate}%
            </Text>
            <Text style={[styles.ringSubText, { color: colors.textSecondary }]}>RETAINED</Text>
          </View>
        </View>

        {/* Right Details Block: Clean, Structured & Useful */}
        <View style={styles.detailsBlock}>
          <View style={[styles.detailCard, { backgroundColor: colors.bgApp, borderColor: colors.border }]}>
            {/* Net Amount Header with Trend Pill */}
            <View style={styles.detailCardHeader}>
              <Text style={[styles.detailLabel, { color: colors.textSecondary }]}>
                {isNetNegative ? 'NET DEFICIT' : 'NET RETAINED'}
              </Text>

              {hasTrend && (
                <View
                  style={[
                    styles.trendPill,
                    {
                      backgroundColor: isImproving ? 'rgba(16, 185, 129, 0.12)' : 'rgba(244, 63, 94, 0.12)',
                      borderColor: isImproving ? 'rgba(16, 185, 129, 0.25)' : 'rgba(244, 63, 94, 0.25)',
                    },
                  ]}
                >
                  {isImproving ? (
                    <TrendingUp size={10} color={colors.income} />
                  ) : (
                    <TrendingDown size={10} color={colors.expense} />
                  )}
                  <Text
                    style={[
                      styles.trendText,
                      { color: isImproving ? colors.income : colors.expense },
                    ]}
                  >
                    {trendDiff > 0 ? `+${trendDiff}%` : `${trendDiff}%`}
                  </Text>
                </View>
              )}
            </View>

            {/* Big Net Retained Amount */}
            <Text
              style={[
                styles.detailValue,
                { color: isNetNegative ? colors.expense : colors.income },
              ]}
              numberOfLines={1}
            >
              {isNetNegative ? '-' : '+'}{formattedSaved}
            </Text>

            {/* Income & Expense Breakdown Row */}
            <View style={[styles.flowSplitRow, { borderTopColor: colors.borderDivider || colors.border }]}>
              {/* Inflow */}
              <View style={styles.flowSplitCol}>
                <View style={styles.flowDotRow}>
                  <View style={[styles.miniDot, { backgroundColor: '#10b981' }]} />
                  <Text style={[styles.flowLabel, { color: colors.textMuted }]}>INCOME</Text>
                </View>
                <Text style={[styles.flowValue, { color: colors.textPrimary }]} numberOfLines={1}>
                  {formattedIncome}
                </Text>
              </View>

              <View style={[styles.flowDivider, { backgroundColor: colors.borderDivider || colors.border }]} />

              {/* Outflow */}
              <View style={styles.flowSplitCol}>
                <View style={styles.flowDotRow}>
                  <View style={[styles.miniDot, { backgroundColor: '#f43f5e' }]} />
                  <Text style={[styles.flowLabel, { color: colors.textMuted }]}>SPENT</Text>
                </View>
                <Text style={[styles.flowValue, { color: colors.textPrimary }]} numberOfLines={1}>
                  {formattedExpense}
                </Text>
              </View>
            </View>
          </View>
        </View>
      </View>

      {pendingReceivables > 0 && (
        <View
          style={[
            styles.receivablesBanner,
            {
              backgroundColor: isDark ? 'rgba(139, 92, 246, 0.1)' : '#f5f3ff',
              borderColor: isDark ? 'rgba(167, 139, 250, 0.25)' : '#ddd6fe',
            },
          ]}
        >
          <Text style={[styles.receivablesText, { color: isDark ? '#c4b5fd' : '#6d28d9' }]}>
            {hideBalances
              ? `Pending split receivables • Actual cash retained: ${actualCashPct}%`
              : `${formatCurrency(pendingReceivables, 'INR', 'auto')} pending from splits  •  Cash in hand: ${
                  actualCashRetained >= 0 ? '+' : '-'
                }${formatCurrency(Math.abs(actualCashRetained), 'INR', 'auto')}`}
          </Text>
        </View>
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  cardContainer: {
    backgroundColor: '#0f172a',
    borderRadius: 24,
    borderWidth: 1,
    borderColor: '#1e293b',
    padding: 18,
    marginVertical: 8,
  },
  cardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 14,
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
    backgroundColor: 'rgba(16, 185, 129, 0.15)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  cardTitle: {
    color: '#f8fafc',
    fontSize: 15,
    fontWeight: '700',
    letterSpacing: -0.3,
  },
  targetBadge: {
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
  bodyRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 16,
  },
  ringWrapper: {
    position: 'relative',
    width: 104,
    height: 104,
    alignItems: 'center',
    justifyContent: 'center',
  },
  ringCenterText: {
    position: 'absolute',
    alignItems: 'center',
    justifyContent: 'center',
  },
  ringPercentText: {
    fontSize: 22,
    fontWeight: '700',
    fontFamily: 'JetBrainsMono-Bold',
  },
  ringSubText: {
    color: '#64748b',
    fontSize: 8,
    fontWeight: '700',
    letterSpacing: 0.6,
    marginTop: 1,
  },
  detailsBlock: {
    flex: 1,
  },
  detailCard: {
    backgroundColor: '#020617',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#1e293b',
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  detailCardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 2,
  },
  detailLabel: {
    color: '#64748b',
    fontSize: 9,
    fontWeight: '700',
    fontFamily: 'Inter-SemiBold',
    letterSpacing: 0.6,
  },
  trendPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 6,
    borderWidth: 1,
  },
  trendText: {
    fontSize: 10,
    fontFamily: 'JetBrainsMono-Bold',
    fontWeight: '700',
  },
  detailValue: {
    fontSize: 18,
    fontWeight: '700',
    fontFamily: 'JetBrainsMono-Bold',
    marginBottom: 8,
  },
  flowSplitRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: 8,
    borderTopWidth: 1,
  },
  flowSplitCol: {
    flex: 1,
  },
  flowDotRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    marginBottom: 2,
  },
  miniDot: {
    width: 5,
    height: 5,
    borderRadius: 2.5,
  },
  flowLabel: {
    fontSize: 9,
    fontWeight: '600',
    fontFamily: 'Inter-SemiBold',
    letterSpacing: 0.5,
  },
  flowValue: {
    fontSize: 12,
    fontWeight: '700',
    fontFamily: 'JetBrainsMono-Bold',
  },
  flowDivider: {
    width: 1,
    height: 22,
    marginHorizontal: 8,
  },
  emptyContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 10,
  },
  emptyIconCircle: {
    width: 40,
    height: 40,
    borderRadius: 14,
    backgroundColor: 'rgba(139, 92, 246, 0.15)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyTitle: {
    color: '#ffffff',
    fontSize: 14,
    fontWeight: '600',
  },
  emptySubtitle: {
    color: '#94a3b8',
    fontSize: 12,
    marginTop: 2,
    lineHeight: 16,
  },
  receivablesBanner: {
    marginTop: 12,
    paddingHorizontal: 11,
    paddingVertical: 7,
    borderRadius: 10,
    borderWidth: 1,
  },
  receivablesText: {
    fontSize: 11,
    fontWeight: '600',
    fontFamily: 'Inter-SemiBold',
  },
});
