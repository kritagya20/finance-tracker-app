import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { PieChart } from '../icons';
import { IntegerMoney } from '@/domain/models/types';
import { formatAdaptiveCardCurrency } from '@/domain/engine/moneyUtils';
import { useTheme } from '../../context/ThemeContext';

interface NeedsWantsCapsuleProps {
  needsAmount?: IntegerMoney;
  wantsAmount?: IntegerMoney;
  savingsAmount?: IntegerMoney;
  totalSpending?: IntegerMoney;
  hideBalances?: boolean;
}

export const NeedsWantsCapsule: React.FC<NeedsWantsCapsuleProps> = ({
  needsAmount = 0,
  wantsAmount = 0,
  savingsAmount = 0,
  totalSpending = 0,
  hideBalances = false,
}) => {
  const { colors, isDark } = useTheme();
  const totalAllocated = needsAmount + wantsAmount + savingsAmount;

  if (totalAllocated === 0 && totalSpending === 0) {
    return null;
  }

  const denominator = totalAllocated > 0 ? totalAllocated : totalSpending;
  const needsPct = denominator > 0 ? Math.round((needsAmount / denominator) * 100) : 0;
  const wantsPct = denominator > 0 ? Math.round((wantsAmount / denominator) * 100) : 0;
  const savingsPct = Math.max(0, 100 - needsPct - wantsPct);

  let verdictTitle = 'Balanced cash allocation across essentials & lifestyle';
  let verdictBenchmark = 'Recommended benchmark: ~50% Needs • ~30% Wants • ~20% Savings';
  let verdictBg = 'rgba(15, 23, 42, 0.6)';
  let verdictBorder = '#1e293b';
  let verdictText = '#cbd5e1';

  if (needsPct > 60) {
    verdictTitle = `Essentials take up ${needsPct}% of your cash allocation`;
    verdictBenchmark = 'Recommended benchmark: ~50% for essential needs';
    verdictBg = 'rgba(245, 158, 11, 0.1)';
    verdictBorder = 'rgba(245, 158, 11, 0.3)';
    verdictText = '#f59e0b';
  } else if (wantsPct > 40) {
    verdictTitle = `Lifestyle spending accounts for ${wantsPct}% of cash flow`;
    verdictBenchmark = 'Recommended benchmark: ~30% for lifestyle & wants';
    verdictBg = 'rgba(244, 63, 94, 0.1)';
    verdictBorder = 'rgba(244, 63, 94, 0.3)';
    verdictText = '#f43f5e';
  } else if (savingsPct >= 20) {
    verdictTitle = `Great savings discipline! Retaining ${savingsPct}%`;
    verdictBenchmark = 'Recommended benchmark: ~20% retained for savings';
    verdictBg = 'rgba(16, 185, 129, 0.1)';
    verdictBorder = 'rgba(16, 185, 129, 0.3)';
    verdictText = '#10b981';
  }

  return (
    <View style={[styles.cardContainer, { backgroundColor: colors.bgCard, borderColor: colors.border }]}>
      {/* Header */}
      <View style={styles.cardHeader}>
        <View style={styles.headerTitleRow}>
          <View style={[styles.headerIconWrapper, { backgroundColor: colors.primaryBg }]}>
            <PieChart size={16} color={colors.primaryLight || colors.primary} />
          </View>
          <Text style={[styles.cardTitle, { color: colors.textPrimary }]}>Needs, Wants & Savings Breakdown</Text>
        </View>
      </View>

      <Text style={[styles.benchmarkText, { color: colors.textSecondary }]}>
        Recommended benchmark: 50% Needs • 30% Wants • 20% Savings
      </Text>

      {/* Segmented Horizontal Pill Bar */}
      <View style={[styles.segmentedBarTrack, { backgroundColor: colors.bgApp }]}>
        {needsPct > 0 && (
          <View
            style={[
              styles.barSegment,
              { width: `${needsPct}%`, backgroundColor: '#0ea5e9' },
            ]}
          />
        )}
        {wantsPct > 0 && (
          <View
            style={[
              styles.barSegment,
              { width: `${wantsPct}%`, backgroundColor: '#8b5cf6' },
            ]}
          />
        )}
        {savingsPct > 0 && (
          <View
            style={[
              styles.barSegment,
              { width: `${savingsPct}%`, backgroundColor: '#10b981' },
            ]}
          />
        )}
      </View>

      {/* 3 Allocation Grouped Columns */}
      <View style={[styles.allocContainer, { backgroundColor: colors.bgApp, borderColor: colors.border }]}>
        {/* Needs Col */}
        <View style={styles.allocCol}>
          <View style={styles.allocHeaderRow}>
            <View style={[styles.dot, { backgroundColor: '#38bdf8' }]} />
            <Text style={[styles.allocName, { color: colors.textSecondary }]}>Needs</Text>
          </View>
          <Text style={[styles.allocAmount, { color: colors.textPrimary }]} numberOfLines={1}>
            {hideBalances ? '••••' : formatAdaptiveCardCurrency(needsAmount, true, undefined, true)}
          </Text>
          <View style={styles.allocFooter}>
            <Text style={[styles.allocPct, { color: '#38bdf8' }]}>{needsPct}%</Text>
            <Text style={[styles.allocTarget, { color: colors.textMuted }]}>Target 50%</Text>
          </View>
        </View>

        <View style={[styles.allocDivider, { backgroundColor: colors.border }]} />

        {/* Wants Col */}
        <View style={styles.allocCol}>
          <View style={styles.allocHeaderRow}>
            <View style={[styles.dot, { backgroundColor: '#a78bfa' }]} />
            <Text style={[styles.allocName, { color: colors.textSecondary }]}>Wants</Text>
          </View>
          <Text style={[styles.allocAmount, { color: colors.textPrimary }]} numberOfLines={1}>
            {hideBalances ? '••••' : formatAdaptiveCardCurrency(wantsAmount, true, undefined, true)}
          </Text>
          <View style={styles.allocFooter}>
            <Text style={[styles.allocPct, { color: '#a78bfa' }]}>{wantsPct}%</Text>
            <Text style={[styles.allocTarget, { color: colors.textMuted }]}>Target 30%</Text>
          </View>
        </View>

        <View style={[styles.allocDivider, { backgroundColor: colors.border }]} />

        {/* Savings Col */}
        <View style={styles.allocCol}>
          <View style={styles.allocHeaderRow}>
            <View style={[styles.dot, { backgroundColor: '#34d399' }]} />
            <Text style={[styles.allocName, { color: colors.textSecondary }]}>Savings</Text>
          </View>
          <Text style={[styles.allocAmount, { color: colors.textPrimary }]} numberOfLines={1}>
            {hideBalances ? '••••' : formatAdaptiveCardCurrency(savingsAmount, true, undefined, true)}
          </Text>
          <View style={styles.allocFooter}>
            <Text style={[styles.allocPct, { color: '#34d399' }]}>{savingsPct}%</Text>
            <Text style={[styles.allocTarget, { color: colors.textMuted }]}>Target 20%</Text>
          </View>
        </View>
      </View>

      {/* Behavioral Verdict Banner */}
      <View style={[styles.verdictBanner, { backgroundColor: verdictBg, borderColor: verdictBorder }]}>
        <Text style={[styles.verdictTitle, { color: verdictText }]}>{verdictTitle}</Text>
        <Text style={styles.verdictSub}>{verdictBenchmark}</Text>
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
    marginBottom: 4,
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
    backgroundColor: 'rgba(139, 92, 246, 0.15)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  cardTitle: {
    color: '#f8fafc',
    fontSize: 15,
    fontWeight: '700',
    letterSpacing: -0.3,
  },
  benchmarkText: {
    color: '#94a3b8',
    fontSize: 11,
    fontFamily: 'JetBrainsMono-Bold',
    marginTop: 4,
    marginBottom: 12,
  },
  segmentedBarTrack: {
    height: 12,
    borderRadius: 6,
    backgroundColor: '#020617',
    flexDirection: 'row',
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: '#1e293b',
    marginBottom: 12,
  },
  barSegment: {
    height: '100%',
  },
  allocContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(2, 6, 23, 0.5)',
    borderRadius: 18,
    borderWidth: 1,
    borderColor: 'rgba(30, 41, 59, 0.7)',
    paddingVertical: 12,
    paddingHorizontal: 10,
    marginBottom: 12,
  },
  allocCol: {
    flex: 1,
    alignItems: 'center',
  },
  allocDivider: {
    width: 1,
    height: 36,
    backgroundColor: 'rgba(30, 41, 59, 0.7)',
  },
  allocHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: 4,
  },
  dot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  allocName: {
    color: '#94a3b8',
    fontSize: 11,
    fontWeight: '600',
  },
  allocAmount: {
    color: '#f8fafc',
    fontSize: 12,
    fontWeight: '700',
    fontFamily: 'JetBrainsMono-Bold',
    marginVertical: 4,
  },
  allocFooter: {
    flexDirection: 'row',
    alignItems: 'baseline',
    justifyContent: 'space-between',
    marginTop: 2,
  },
  allocPct: {
    fontSize: 13,
    fontWeight: '700',
    fontFamily: 'JetBrainsMono-Bold',
  },
  allocTarget: {
    color: '#64748b',
    fontSize: 9,
  },
  verdictBanner: {
    borderRadius: 12,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  verdictTitle: {
    fontSize: 12,
    fontWeight: '600',
  },
  verdictSub: {
    color: '#94a3b8',
    fontSize: 10,
    marginTop: 2,
  },
});
