import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import Svg, { Circle, G } from 'react-native-svg';
import { TrendingUp, TrendingDown, Info } from '../icons';
import { IntegerMoney } from '@/domain/models/types';
import { formatCurrency } from '@/domain/engine/moneyUtils';
import { useTheme } from '../../context/ThemeContext';
import { COPY } from '@/constants/copy';

interface SavingsRateRingProps {
  totalIncome: IntegerMoney;
  totalExpense: IntegerMoney;
  pendingReceivables?: IntegerMoney;
  savingsTargetPercent?: number | null;
  previousPeriodRate?: number | null;
  hideBalances?: boolean;
}

const formatWholeCurrency = (amountPaise: IntegerMoney) =>
  formatCurrency(Math.round(amountPaise / 100) * 100, undefined, false);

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
            <Text style={[styles.emptyTitle, { color: colors.textPrimary }]}>{COPY.analytics.savingsRate.title}</Text>
            <Text style={[styles.emptySubtitle, { color: colors.textSecondary }]}>
              {COPY.analytics.savingsRate.emptySubtitle}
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

  const size = 94;
  const strokeWidth = 8.5;
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const strokeDashoffset = circumference - (ringRate / 100) * circumference;

  const targetPct = savingsTargetPercent || 20;
  const targetAngle = (targetPct / 100) * 360 - 90;
  const targetRad = (targetAngle * Math.PI) / 180;
  const targetMarkerX = size / 2 + radius * Math.cos(targetRad);
  const targetMarkerY = size / 2 + radius * Math.sin(targetRad);

  const isOnTrack = !isNetNegative && savingsRate >= targetPct;
  const ringStrokeColor = isNetNegative
    ? colors.expense
    : isOnTrack
    ? colors.income
    : colors.primary;

  const statusTextColor = isNetNegative
    ? colors.expense
    : isOnTrack
    ? (isDark ? '#34d399' : '#059669')
    : (isDark ? '#fbbf24' : '#b45309');
  const statusBgColor = isNetNegative
    ? colors.expenseBg
    : isOnTrack
    ? colors.incomeBg
    : 'rgba(245, 158, 11, 0.12)';
  const statusBorderColor = isNetNegative
    ? colors.expenseBorder
    : isOnTrack
    ? colors.incomeBorder
    : 'rgba(245, 158, 11, 0.3)';
  const statusLabel = isNetNegative
    ? COPY.analytics.savingsRate.deficitBadge
    : isOnTrack
    ? COPY.analytics.savingsRate.onTrackBadge(targetPct)
    : COPY.analytics.savingsRate.goalBadge(targetPct);

  const hasTrend = previousPeriodRate !== null && previousPeriodRate !== undefined;
  const trendDiff = hasTrend ? savingsRate - (previousPeriodRate as number) : 0;
  const isImproving = trendDiff >= 0;

  const spentPct = hasIncome ? Math.round((totalExpense / totalIncome) * 100) : 0;
  const formattedSaved = hideBalances
    ? `${Math.abs(savingsRate)}%`
    : formatWholeCurrency(Math.abs(netSaved));
  const formattedIncome = hideBalances ? '100%' : formatWholeCurrency(totalIncome);
  const formattedExpense = hideBalances ? `${spentPct}%` : formatWholeCurrency(totalExpense);

  return (
    <View style={[styles.cardContainer, { backgroundColor: colors.bgCard, borderColor: colors.border }]}>
      {/* Header: Title + Single Outcome Status Badge */}
      <View style={styles.cardHeader}>
        <View style={styles.headerTitleRow}>
          <View style={[styles.headerIconWrapper, { backgroundColor: colors.incomeBg }]}>
            <TrendingUp size={16} color={colors.income} />
          </View>
          <Text style={[styles.cardTitle, { color: colors.textPrimary }]}>{COPY.analytics.savingsRate.title}</Text>
        </View>
        <View
          style={[
            styles.statusPill,
            { backgroundColor: statusBgColor, borderColor: statusBorderColor },
          ]}
        >
          <Text style={[styles.statusPillText, { color: statusTextColor }]}>{statusLabel}</Text>
        </View>
      </View>

      {/* Main Row: Ring + Single Headline & Formula Line */}
      <View style={styles.bodyRow}>
        <View style={styles.ringWrapper}>
          <Svg width={size} height={size}>
            <G rotation="-90" origin={`${size / 2}, ${size / 2}`}>
              <Circle
                cx={size / 2}
                cy={size / 2}
                r={radius}
                stroke={colors.border}
                strokeWidth={strokeWidth}
                fill="none"
              />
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
            <Circle
              cx={targetMarkerX}
              cy={targetMarkerY}
              r={3.5}
              fill="#ffffff"
              stroke={colors.bgCard}
              strokeWidth={1.5}
            />
          </Svg>

          <View style={styles.ringCenterText}>
            <Text style={[styles.ringPercentText, { color: ringStrokeColor }]}>
              {savingsRate}%
            </Text>
            <Text style={[styles.ringSubText, { color: colors.textSecondary }]}>{COPY.analytics.savingsRate.savedRingLabel}</Text>
          </View>
        </View>

        <View style={styles.summaryRow}>
          <View style={styles.netSavedCol}>
            <Text style={[styles.summaryKicker, { color: colors.textSecondary }]}>
              {isNetNegative ? COPY.analytics.savingsRate.netDeficit : COPY.analytics.savingsRate.netSaved}
            </Text>
            <Text
              style={[
                styles.summaryHeadline,
                { color: isNetNegative ? colors.expense : statusTextColor },
              ]}
              numberOfLines={1}
              adjustsFontSizeToFit
            >
              {isNetNegative ? `-${formattedSaved}` : `+${formattedSaved}`}
            </Text>
          </View>

          <View style={styles.breakdownCol}>
            <Text style={[styles.formulaLine, { color: colors.textSecondary }]} numberOfLines={1}>
              {COPY.analytics.savingsRate.incomeLabel}{' '}
              <Text style={{ color: colors.textPrimary, fontFamily: 'JetBrainsMono-Bold' }}>
                {formattedIncome}
              </Text>
            </Text>
            <Text style={[styles.formulaLine, { color: colors.textSecondary }]} numberOfLines={1}>
              {COPY.analytics.savingsRate.spentLabel}{' '}
              <Text style={{ color: colors.textPrimary, fontFamily: 'JetBrainsMono-Bold' }}>
                {formattedExpense}
              </Text>
            </Text>
          </View>
        </View>
      </View>

      {hasTrend && (
        <View style={styles.trendRow}>
          {isImproving ? (
            <TrendingUp size={12} color={statusTextColor} />
          ) : (
            <TrendingDown size={12} color={colors.expense} />
          )}
          <Text style={[styles.trendCaption, { color: colors.textSecondary }]}>
            {COPY.analytics.savingsRate.trendVsLast(trendDiff > 0 ? `+${trendDiff}%` : `${trendDiff}%`)}
          </Text>
        </View>
      )}

      {/* Split Receivables Context Banner */}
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
              ? COPY.analytics.savingsRate.pendingSplitsTitle
              : COPY.analytics.savingsRate.paidOnFriendsSplits(formatWholeCurrency(pendingReceivables))}
          </Text>
          <Text style={[styles.receivablesText, { color: isDark ? '#c4b5fd' : '#6d28d9', textAlign: 'right' }]}>
            {hideBalances
              ? COPY.analytics.savingsRate.cashInBankPct(actualCashPct)
              : COPY.analytics.savingsRate.cashInBankAmt(
                  `${actualCashRetained >= 0 ? '+' : '-'}${formatWholeCurrency(Math.abs(actualCashRetained))}`
                )}
          </Text>
        </View>
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  cardContainer: {
    borderRadius: 24,
    borderWidth: 1,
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
    alignItems: 'center',
    justifyContent: 'center',
  },
  cardTitle: {
    fontSize: 15,
    fontWeight: '700',
    letterSpacing: -0.3,
  },
  statusPill: {
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 999,
    borderWidth: 1,
  },
  statusPillText: {
    fontSize: 11,
    fontFamily: 'Inter-SemiBold',
    fontWeight: '600',
  },
  bodyRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 16,
  },
  ringWrapper: {
    position: 'relative',
    width: 94,
    height: 94,
    alignItems: 'center',
    justifyContent: 'center',
  },
  ringCenterText: {
    position: 'absolute',
    alignItems: 'center',
    justifyContent: 'center',
  },
  ringPercentText: {
    fontSize: 21,
    fontWeight: '700',
    fontFamily: 'JetBrainsMono-Bold',
  },
  ringSubText: {
    fontSize: 8,
    fontWeight: '700',
    letterSpacing: 0.6,
    marginTop: 1,
  },
  summaryRow: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  netSavedCol: {
    flexShrink: 1,
    gap: 2,
  },
  breakdownCol: {
    alignItems: 'flex-end',
    justifyContent: 'center',
    gap: 4,
  },
  summaryKicker: {
    fontSize: 11,
    fontFamily: 'Inter-Medium',
  },
  summaryHeadline: {
    fontSize: 22,
    fontWeight: '700',
    fontFamily: 'JetBrainsMono-Bold',
    letterSpacing: -0.4,
  },
  formulaLine: {
    fontSize: 12,
    fontFamily: 'Inter-Regular',
    lineHeight: 17,
    textAlign: 'right',
  },
  trendRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    marginTop: 12,
  },
  trendCaption: {
    fontSize: 11,
    fontFamily: 'Inter-Medium',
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
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyTitle: {
    fontSize: 14,
    fontWeight: '600',
  },
  emptySubtitle: {
    fontSize: 12,
    marginTop: 2,
    lineHeight: 16,
  },
  receivablesBanner: {
    marginTop: 14,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 12,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: 8,
  },
  receivablesText: {
    fontSize: 11.5,
    fontWeight: '600',
    fontFamily: 'Inter-SemiBold',
    lineHeight: 16,
  },
});
