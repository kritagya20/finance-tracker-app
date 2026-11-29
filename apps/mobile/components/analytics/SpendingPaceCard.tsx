import React, { useMemo } from 'react';
import { View, Text, Pressable, StyleSheet } from 'react-native';
import { SlidersHorizontal, ShieldCheck } from '../icons';
import { useTheme } from '../../context/ThemeContext';

export type AnalyticsTimeframe = 'WEEK' | 'MONTH' | 'QUARTER' | 'YEAR';

interface SpendingPaceCardProps {
  monthlyBudget: number;
  monthToDateSpending: number;
  remainingDays: number;
  totalDaysInPeriod: number;
  hideBalances?: boolean;
  timeframeLabel?: string;
  timeframe?: AnalyticsTimeframe;
  periodStart?: Date;
  periodEnd?: Date;
  onConfigureBudget?: () => void;
}

export const SpendingPaceCard: React.FC<SpendingPaceCardProps> = ({
  monthlyBudget,
  monthToDateSpending,
  remainingDays,
  totalDaysInPeriod,
  hideBalances,
  timeframeLabel = 'This Month',
  timeframe,
  periodStart,
  periodEnd,
  onConfigureBudget,
}) => {
  const { colors } = useTheme();

  const isOverBudget = monthToDateSpending > monthlyBudget;
  const remainingBudget = Math.max(0, monthlyBudget - monthToDateSpending);
  const dailySafeToSpendPaise = remainingDays > 0 ? Math.round(remainingBudget / remainingDays) : 0;

  // Pace Calculation
  const elapsedDays = Math.max(1, totalDaysInPeriod - remainingDays);
  const expectedPaceSpending = (monthlyBudget / totalDaysInPeriod) * elapsedDays;
  const isAhead = monthToDateSpending <= expectedPaceSpending;

  // Actual daily average vs budgeted daily pace
  const actualDailyAvgPaise = Math.round(monthToDateSpending / elapsedDays);
  const budgetedDailyPacePaise = totalDaysInPeriod > 0 ? Math.round(monthlyBudget / totalDaysInPeriod) : 0;

  // Percentage for visual pace bar
  const percentBudgetUsed = monthlyBudget > 0 ? Math.min(100, Math.round((monthToDateSpending / monthlyBudget) * 100)) : 0;

  // Percentage metrics for privacy mode
  const actualPacePct = budgetedDailyPacePaise > 0 ? Math.round((actualDailyAvgPaise / budgetedDailyPacePaise) * 100) : 0;
  const unspentPct = Math.max(0, 100 - percentBudgetUsed);
  const dailySafePct = remainingDays > 0 && monthlyBudget > 0 ? Math.max(0, (remainingBudget / monthlyBudget * 100) / remainingDays) : 0;

  // Dynamic budget label based on selected timeframe
  // e.g. "Total Budget for Nov26", "Total Budget for Oct26", "Total Budget for Sep-Dec 26", "Total Budget for 2026"
  const budgetHeading = useMemo(() => {
    if (periodStart && periodEnd && timeframe) {
      const monthNames = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
      const fullYear = periodStart.getFullYear();
      const yy = String(fullYear).slice(-2);

      if (timeframe === 'YEAR') {
        return `Total Budget for ${fullYear}`;
      }
      if (timeframe === 'QUARTER') {
        const sMonth = monthNames[periodStart.getMonth()];
        const eMonth = monthNames[periodEnd.getMonth()];
        return `Total Budget for ${sMonth}-${eMonth} ${yy}`;
      }
      if (timeframe === 'MONTH') {
        const m = monthNames[periodStart.getMonth()];
        return `Total Budget for ${m}${yy}`;
      }
      return `Total Budget for ${timeframeLabel}`;
    }
    return `Total Budget for ${timeframeLabel}`;
  }, [periodStart, periodEnd, timeframe, timeframeLabel]);

  return (
    <View
      style={[
        styles.cardContainer,
        { backgroundColor: colors.bgCard, borderColor: colors.border },
      ]}
    >
      {/* Header */}
      <View style={styles.headerRow}>
        <View style={styles.headerTitleRow}>
          <View style={[styles.iconWrapper, { backgroundColor: colors.primaryBg, borderColor: colors.primaryBorder }]}>
            <ShieldCheck size={16} color={colors.primaryLight || colors.primary} />
          </View>
          <View style={styles.titleCol}>
            <Text style={[styles.titleText, { color: colors.textPrimary }]}>
              Daily Spending Ceiling
            </Text>
            <Text style={[styles.subtitleText, { color: colors.textSecondary }]} numberOfLines={1}>
              {timeframeLabel} Pace Gauge
            </Text>
          </View>
        </View>

        {onConfigureBudget ? (
          <Pressable
            onPress={onConfigureBudget}
            style={[styles.configureBtn, { backgroundColor: colors.bgApp, borderColor: colors.border }]}
            className="active:scale-95"
            hitSlop={6}
          >
            <SlidersHorizontal size={15} color={colors.textSecondary} />
          </Pressable>
        ) : null}
      </View>

      {/* Hero Section: Daily Spend Ceiling */}
      <View style={styles.ceilingHeroContainer}>
        <Text style={[styles.ceilingLabel, { color: colors.textSecondary }]}>
          DAILY SPEND CEILING
        </Text>

        <View style={styles.ceilingAmountRow}>
          <Text style={[styles.ceilingAmount, { color: isOverBudget ? colors.expense : colors.income }]}>
            {hideBalances
              ? `${dailySafePct.toFixed(1)}%`
              : `₹${(dailySafeToSpendPaise / 100).toLocaleString('en-IN', { maximumFractionDigits: 0 })}`}
          </Text>
          <Text style={[styles.perDayText, { color: colors.textSecondary }]}>/ day</Text>
        </View>

        {isOverBudget && (
          <Text style={[styles.ceilingSubtext, { color: colors.expense }]}>
            Budget exhausted
          </Text>
        )}
      </View>

      {/* Pace Comparison Grid: Actual Avg vs Budgeted Pace vs Remaining Buffer */}
      <View style={[styles.paceComparisonCard, { backgroundColor: colors.bgApp, borderColor: colors.border }]}>
        <View style={styles.paceCol}>
          <Text style={[styles.paceColLabel, { color: colors.textMuted }]}>Actual Daily Avg</Text>
          <Text style={[styles.paceColValue, { color: colors.textPrimary }]}>
            {hideBalances ? `${actualPacePct}%` : `₹${(actualDailyAvgPaise / 100).toLocaleString('en-IN', { maximumFractionDigits: 0 })}`}
            <Text style={styles.paceUnitText}>{hideBalances ? ' pace' : '/d'}</Text>
          </Text>
        </View>

        <View style={[styles.paceDivider, { backgroundColor: colors.borderDivider || colors.border }]} />

        <View style={styles.paceCol}>
          <Text style={[styles.paceColLabel, { color: colors.textMuted }]}>Budgeted Pace</Text>
          <Text style={[styles.paceColValue, { color: colors.textSecondary }]}>
            {hideBalances ? '100%' : `₹${(budgetedDailyPacePaise / 100).toLocaleString('en-IN', { maximumFractionDigits: 0 })}`}
            <Text style={styles.paceUnitText}>{hideBalances ? ' base' : '/d'}</Text>
          </Text>
        </View>

        <View style={[styles.paceDivider, { backgroundColor: colors.borderDivider || colors.border }]} />

        <View style={styles.paceCol}>
          <Text style={[styles.paceColLabel, { color: colors.textMuted }]}>Unspent Buffer</Text>
          <Text style={[styles.paceColValue, { color: isOverBudget ? colors.expense : colors.income }]}>
            {hideBalances ? `${unspentPct}%` : `₹${(remainingBudget / 100).toLocaleString('en-IN', { maximumFractionDigits: 0 })}`}
          </Text>
        </View>
      </View>

      {/* Visual Pace Gauge (Progress Track: Budget Used vs Time Passed) */}
      <View style={styles.progressSection}>
        <View style={styles.progressLabelsRow}>
          <Text style={[styles.progressLabel, { color: colors.textSecondary }]}>
            Budget Used: <Text style={{ color: colors.textPrimary, fontWeight: '700' }}>{percentBudgetUsed}%</Text>
          </Text>
          <Text style={[styles.progressLabel, { color: colors.textMuted }]}>
            Day {elapsedDays} of {totalDaysInPeriod}
          </Text>
        </View>
        <View style={[styles.progressBarTrack, { backgroundColor: colors.bgApp, borderColor: colors.border }]}>
          <View
            style={[
              styles.progressBarFill,
              {
                width: `${percentBudgetUsed}%`,
                backgroundColor: isAhead ? colors.income : colors.expense,
              },
            ]}
          />
        </View>
      </View>

      {/* Footer Metrics with Dynamic Period Budget Heading */}
      <View style={[styles.footerRow, { borderTopColor: colors.borderDivider || colors.border }]}>
        <View style={styles.footerLeftCol}>
          <Text style={[styles.metricLabel, { color: colors.textSecondary }]} numberOfLines={1}>
            {budgetHeading}
          </Text>
          <Text style={[styles.metricValue, { color: colors.textPrimary }]}>
            {hideBalances ? '100% Budget' : `₹${(monthlyBudget / 100).toLocaleString('en-IN')}`}
          </Text>
        </View>

        <View style={styles.metricRightCol}>
          <Text style={[styles.metricLabel, { color: colors.textSecondary }]}>Spent to Date</Text>
          <Text style={[styles.metricValue, { color: colors.expense }]}>
            {hideBalances ? `${percentBudgetUsed}%` : `₹${(monthToDateSpending / 100).toLocaleString('en-IN')}`}
          </Text>
        </View>
      </View>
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
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 10,
  },
  headerTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    flex: 1,
    marginRight: 8,
  },
  iconWrapper: {
    width: 32,
    height: 32,
    borderRadius: 10,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  titleCol: {
    flex: 1,
  },
  titleText: {
    fontSize: 14,
    fontFamily: 'Inter-SemiBold',
    fontWeight: '600',
  },
  subtitleText: {
    fontSize: 11,
    fontFamily: 'Inter-Regular',
    marginTop: 1,
  },
  configureBtn: {
    padding: 8,
    borderRadius: 12,
    borderWidth: 1,
  },
  ceilingHeroContainer: {
    alignItems: 'center',
    paddingVertical: 10,
  },
  ceilingLabel: {
    fontSize: 11,
    fontFamily: 'Inter-Medium',
    textTransform: 'uppercase',
    letterSpacing: 0.6,
    marginBottom: 4,
  },
  ceilingAmountRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: 4,
  },
  ceilingAmount: {
    fontFamily: 'JetBrainsMono-Bold',
    fontSize: 32,
    fontWeight: '700',
    letterSpacing: -0.5,
  },
  perDayText: {
    fontSize: 14,
    fontFamily: 'Inter-Medium',
  },
  ceilingSubtext: {
    fontSize: 12,
    fontFamily: 'Inter-Regular',
    marginTop: 4,
    textAlign: 'center',
  },
  paceComparisonCard: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderRadius: 14,
    borderWidth: 1,
    marginTop: 8,
  },
  paceCol: {
    flex: 1,
    alignItems: 'center',
  },
  paceColLabel: {
    fontSize: 10,
    fontFamily: 'Inter-Regular',
    marginBottom: 2,
    textAlign: 'center',
  },
  paceColValue: {
    fontSize: 12,
    fontFamily: 'JetBrainsMono-Bold',
    fontWeight: '700',
  },
  paceUnitText: {
    fontSize: 10,
    fontFamily: 'Inter-Regular',
  },
  paceDivider: {
    width: 1,
    height: 24,
    marginHorizontal: 4,
  },
  progressSection: {
    marginTop: 10,
  },
  progressLabelsRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 5,
  },
  progressLabel: {
    fontSize: 10,
    fontFamily: 'JetBrainsMono-Regular',
  },
  progressBarTrack: {
    height: 6,
    borderRadius: 3,
    borderWidth: 1,
    overflow: 'hidden',
  },
  progressBarFill: {
    height: '100%',
    borderRadius: 3,
  },
  footerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderTopWidth: 1,
    marginTop: 12,
    paddingTop: 12,
  },
  footerLeftCol: {
    flex: 1,
    marginRight: 12,
  },
  metricRightCol: {
    alignItems: 'flex-end',
  },
  metricLabel: {
    fontSize: 11,
    fontFamily: 'Inter-Regular',
  },
  metricValue: {
    fontFamily: 'JetBrainsMono-SemiBold',
    fontSize: 12,
    fontWeight: '600',
    marginTop: 2,
  },
});
