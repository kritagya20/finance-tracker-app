import React from 'react';
import { View, Text, Pressable, StyleSheet } from 'react-native';
import { SlidersHorizontal, TrendingUp, AlertCircle } from '../icons';
import { useTheme } from '../../context/ThemeContext';

interface SpendingPaceCardProps {
  monthlyBudget: number;
  monthToDateSpending: number;
  remainingDays: number;
  totalDaysInPeriod: number;
  hideBalances?: boolean;
  timeframeLabel?: string;
  onConfigureBudget?: () => void;
}

export const SpendingPaceCard: React.FC<SpendingPaceCardProps> = ({
  monthlyBudget,
  monthToDateSpending,
  remainingDays,
  totalDaysInPeriod,
  hideBalances,
  timeframeLabel = 'This Month',
  onConfigureBudget,
}) => {
  const { colors } = useTheme();
  const remainingBudget = Math.max(0, monthlyBudget - monthToDateSpending);
  const dailySafeToSpendPaise = remainingDays > 0 ? Math.round(remainingBudget / remainingDays) : 0;

  // Pace Calculation
  const elapsedDays = Math.max(1, totalDaysInPeriod - remainingDays);
  const expectedPaceSpending = (monthlyBudget / totalDaysInPeriod) * elapsedDays;
  const isAhead = monthToDateSpending <= expectedPaceSpending;

  return (
    <View
      style={[
        styles.cardContainer,
        { backgroundColor: colors.bgCard, borderColor: colors.border },
      ]}
    >
      <View style={styles.headerRow}>
        <View style={styles.headerTitleRow}>
          <View style={[styles.iconWrapper, { backgroundColor: colors.primaryBg, borderColor: colors.primaryBorder }]}>
            <TrendingUp size={16} color={colors.primaryLight || colors.primary} />
          </View>
          <View style={styles.titleCol}>
            <Text style={[styles.titleText, { color: colors.textPrimary }]}>
              Daily Safe-to-Spend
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

      {/* Main Hero Pace Gauge Amount */}
      <View style={styles.amountContainer}>
        <Text style={[styles.amountLabel, { color: colors.textSecondary }]}>
          Recommended Daily Limit
        </Text>
        <Text style={[styles.amountValue, { color: colors.income }]}>
          {hideBalances ? '₹ ••••••' : `₹${(dailySafeToSpendPaise / 100).toLocaleString('en-IN', { maximumFractionDigits: 0 })}`}
        </Text>
        <Text style={[styles.amountSubtext, { color: colors.textSecondary }]}>
          for the next {remainingDays} days
        </Text>
      </View>

      {/* Pace Status Banner */}
      <View
        style={[
          styles.statusBanner,
          {
            backgroundColor: isAhead ? colors.incomeBg : colors.investmentBg,
            borderColor: isAhead ? colors.incomeBorder : colors.investmentBorder,
          },
        ]}
      >
        <AlertCircle size={15} color={isAhead ? colors.income : colors.investment} />
        <Text
          style={[
            styles.statusBannerText,
            { color: isAhead ? colors.income : colors.investment },
          ]}
        >
          {isAhead
            ? 'Great job! Your spending velocity is within budget limits.'
            : 'Spending pace is higher than target. Adjust daily limit.'}
        </Text>
      </View>

      {/* Footer Metrics */}
      <View style={[styles.footerRow, { borderTopColor: colors.borderDivider || colors.border }]}>
        <View>
          <Text style={[styles.metricLabel, { color: colors.textSecondary }]}>Total Budget</Text>
          <Text style={[styles.metricValue, { color: colors.textPrimary }]}>
            {hideBalances ? '₹ •••' : `₹${(monthlyBudget / 100).toLocaleString('en-IN')}`}
          </Text>
        </View>

        <View style={styles.metricRightCol}>
          <Text style={[styles.metricLabel, { color: colors.textSecondary }]}>Spent to Date</Text>
          <Text style={[styles.metricValue, { color: colors.expense }]}>
            {hideBalances ? '₹ •••' : `₹${(monthToDateSpending / 100).toLocaleString('en-IN')}`}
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
    marginBottom: 12,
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
  amountContainer: {
    alignItems: 'center',
    paddingVertical: 10,
  },
  amountLabel: {
    fontSize: 11,
    fontFamily: 'Inter-Medium',
    textTransform: 'uppercase',
    letterSpacing: 0.6,
    marginBottom: 4,
  },
  amountValue: {
    fontFamily: 'JetBrainsMono-Bold',
    fontSize: 30,
    fontWeight: '700',
    letterSpacing: -0.5,
  },
  amountSubtext: {
    fontSize: 12,
    fontFamily: 'JetBrainsMono-Regular',
    marginTop: 4,
  },
  statusBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    padding: 12,
    borderRadius: 14,
    borderWidth: 1,
    marginTop: 10,
  },
  statusBannerText: {
    fontSize: 12,
    fontFamily: 'Inter-Medium',
    flex: 1,
    lineHeight: 16,
  },
  footerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderTopWidth: 1,
    marginTop: 12,
    paddingTop: 12,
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
