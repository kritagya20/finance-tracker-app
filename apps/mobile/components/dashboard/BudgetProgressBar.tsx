import React from 'react';
import { View, Text, StyleSheet, Platform } from 'react-native';
import { TrendingUp } from '../icons';
import { FinanceSummary, Transaction } from '@/domain/models/types';
import { formatAdaptiveCardCurrency } from '@/domain/engine/moneyUtils';
import { getEffectiveExpenseAmount } from '@/domain/engine/splitUtils';
import { useTheme } from '../../context/ThemeContext';
import { COPY } from '@/constants/copy';

interface BudgetProgressBarProps {
  summary?: FinanceSummary | { monthlySpent: number; monthlyIncome: number; monthlyBudgetLimit?: number } | null;
  transactions?: Transaction[];
  hideBalances: boolean;
  spentPaise?: number;
  limitPaise?: number;
}

export const BudgetProgressBar: React.FC<BudgetProgressBarProps> = ({
  summary,
  transactions = [],
  hideBalances,
  spentPaise,
  limitPaise,
}) => {
  const { colors, isDark } = useTheme();
  const now = new Date();
  const currentYear = now.getFullYear();
  const currentMonth = now.getMonth();
  const currentDay = Math.max(1, now.getDate());
  const daysInMonth = new Date(currentYear, currentMonth + 1, 0).getDate();

  // Days elapsed percentage
  const monthProgressPercent = Math.min(100, Math.round((currentDay / daysInMonth) * 100));

  // Current month spent calculation
  const monthlySpent =
    spentPaise !== undefined
      ? spentPaise
      : summary?.monthlySpent ??
        (() => {
          let sum = 0;
          for (const t of transactions) {
            if (t.type !== 'EXPENSE') continue;
            const d = new Date(t.date);
            if (d.getFullYear() === currentYear && d.getMonth() === currentMonth) {
              sum += getEffectiveExpenseAmount(t);
            }
          }
          return sum;
        })();

  const monthlyIncome = limitPaise !== undefined ? limitPaise : summary?.monthlyIncome || 0;
  const benchmarkTarget = monthlyIncome > 0 ? monthlyIncome : (summary?.monthlyBudgetLimit || 0);
  const spentPercent = benchmarkTarget > 0 ? Math.min(100, Math.round((monthlySpent / benchmarkTarget) * 100)) : 0;

  // Daily pace calculation (ceiled to whole rupees without decimal points per design system rules)
  const dailyPaceRupees = Math.ceil(monthlySpent / (100 * currentDay));
  const dailyPacePaise = dailyPaceRupees * 100;
  const isPacingHealthy = spentPercent <= monthProgressPercent;
  const dailyBurnPct = currentDay > 0 ? (spentPercent / currentDay) : 0;

  const formattedPace = hideBalances
    ? `${dailyBurnPct.toFixed(1)}%/d`
    : `${formatAdaptiveCardCurrency(dailyPacePaise, true, undefined, true)}/d`;

  const formattedSpent = hideBalances
    ? `${spentPercent}%`
    : formatAdaptiveCardCurrency(monthlySpent, true, undefined, true);

  return (
    <View style={[styles.card, { backgroundColor: colors.bgCard, borderColor: colors.border }]}>
      {/* Header with Title & Compact Status Badge */}
      <View style={styles.headerRow}>
        <View style={styles.titleWithIcon}>
          <View style={[styles.iconCircle, { backgroundColor: colors.primaryBg, borderColor: colors.primaryBorder }]}>
            <TrendingUp size={16} color={colors.primary} />
          </View>
          <View style={styles.titleCol}>
            <Text style={[styles.titleText, { color: colors.textPrimary }]}>{COPY.dashboard.budgetProgress.title}</Text>
            <Text style={[styles.subtitleText, { color: colors.textSecondary }]}>{COPY.dashboard.budgetProgress.subtitle}</Text>
          </View>
        </View>

        <View
          style={[
            styles.badge,
            isPacingHealthy
              ? [styles.healthyBadge, !isDark && { backgroundColor: '#dcfce7', borderColor: '#86efac' }]
              : [styles.highBadge, !isDark && { backgroundColor: '#fef3c7', borderColor: '#fde68a' }],
          ]}
        >
          <Text
            style={[
              styles.badgeText,
              isPacingHealthy
                ? [styles.healthyBadgeText, !isDark && { color: '#16a34a' }]
                : [styles.highBadgeText, !isDark && { color: '#d97706' }],
            ]}
          >
            {isPacingHealthy ? COPY.dashboard.budgetProgress.onTrackBadge : COPY.dashboard.budgetProgress.pacingHighBadge}
          </Text>
        </View>
      </View>

      {/* Key Velocity Metrics Grid */}
      <View style={[styles.metricsGrid, { borderTopColor: colors.borderDivider }]}>
        <View style={[styles.metricBox, { backgroundColor: colors.bgCardSubtle, borderColor: colors.border }]}>
          <Text style={[styles.metricLabel, { color: colors.textSecondary }]}>{COPY.dashboard.budgetProgress.dailyPaceLabel}</Text>
          <Text style={[styles.metricValue, { color: colors.textPrimary }]} numberOfLines={1}>
            {formattedPace}
          </Text>
        </View>
        <View style={[styles.metricBox, { backgroundColor: colors.bgCardSubtle, borderColor: colors.border }]}>
          <Text style={[styles.metricLabel, { color: colors.textSecondary }]}>{COPY.dashboard.budgetProgress.monthOutflowLabel}</Text>
          <Text style={[styles.metricValue, { color: colors.textPrimary }]} numberOfLines={1}>
            {formattedSpent}
          </Text>
        </View>
      </View>

      {/* Dual Progress Bars */}
      <View style={styles.progressBarsContainer}>
        {/* Row 1: Month Elapsed Progress Bar */}
        <View style={styles.progressBarRow}>
          <View style={styles.progressInfoRow}>
            <Text style={[styles.progressLabel, { color: colors.textSecondary }]}>
              {COPY.dashboard.budgetProgress.dayProgress(currentDay, daysInMonth)}
            </Text>
            <Text style={[styles.progressValue, { color: colors.textPrimary }]}>
              {COPY.dashboard.budgetProgress.elapsedPct(monthProgressPercent)}
            </Text>
          </View>
          <View style={[styles.progressTrack, { backgroundColor: colors.borderSubtle }]}>
            <View
              style={[
                styles.progressFill,
                { width: `${monthProgressPercent}%`, backgroundColor: '#7c3aed' },
              ]}
            />
          </View>
        </View>

        {/* Row 2: Cash Burn Progress Bar */}
        <View style={styles.progressBarRow}>
          <View style={styles.progressInfoRow}>
            <Text style={[styles.progressLabel, { color: colors.textSecondary }]}>{COPY.dashboard.budgetProgress.cashBurnLabel}</Text>
            <Text style={[styles.progressValue, { color: colors.textPrimary }]}>
              {COPY.dashboard.budgetProgress.benchmarkPct(spentPercent)}
            </Text>
          </View>
          <View style={[styles.progressTrack, { backgroundColor: colors.borderSubtle }]}>
            <View
              style={[
                styles.progressFill,
                {
                  width: `${Math.max(4, spentPercent)}%`,
                  backgroundColor: isPacingHealthy ? '#10b981' : '#f59e0b',
                },
              ]}
            />
          </View>
        </View>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  card: {
    marginHorizontal: 16,
    marginVertical: 10,
    padding: 18,
    borderRadius: 24,
    backgroundColor: '#0f172a',
    borderWidth: 1,
    borderColor: '#1e293b',
    ...Platform.select({
      ios: {
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.15,
        shadowRadius: 4,
      },
      android: {
        elevation: 2,
      },
      web: {
        boxShadow: '0 2px 4px rgba(0, 0, 0, 0.15)',
      },
    }),
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  titleWithIcon: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    flex: 1,
    marginRight: 8,
  },
  iconCircle: {
    width: 32,
    height: 32,
    borderRadius: 10,
    backgroundColor: 'rgba(139, 92, 246, 0.15)',
    borderWidth: 1,
    borderColor: 'rgba(139, 92, 246, 0.25)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  titleCol: {
    justifyContent: 'center',
  },
  titleText: {
    fontSize: 16,
    fontWeight: '700',
    color: '#f8fafc',
    letterSpacing: -0.3,
  },
  subtitleText: {
    fontSize: 11,
    color: '#94a3b8',
    marginTop: 1,
  },
  badge: {
    paddingHorizontal: 9,
    paddingVertical: 3.5,
    borderRadius: 12,
    borderWidth: 1,
  },
  healthyBadge: {
    backgroundColor: 'rgba(16, 185, 129, 0.1)',
    borderColor: 'rgba(16, 185, 129, 0.3)',
  },
  highBadge: {
    backgroundColor: 'rgba(245, 158, 11, 0.1)',
    borderColor: 'rgba(245, 158, 11, 0.3)',
  },
  badgeText: {
    fontSize: 11,
    fontWeight: '700',
    fontFamily: 'JetBrainsMono-Bold',
  },
  healthyBadgeText: {
    color: '#34d399',
  },
  highBadgeText: {
    color: '#fbbf24',
  },
  metricsGrid: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 14,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: 'rgba(30, 41, 59, 0.7)',
  },
  metricBox: {
    flex: 1,
    padding: 10,
    borderRadius: 12,
    backgroundColor: 'rgba(15, 23, 42, 0.6)',
    borderWidth: 1,
    borderColor: 'rgba(30, 41, 59, 0.7)',
  },
  metricLabel: {
    fontSize: 11,
    fontWeight: '500',
    color: '#94a3b8',
  },
  metricValue: {
    fontSize: 13,
    fontWeight: '700',
    fontFamily: 'JetBrainsMono-Bold',
    color: '#f8fafc',
    marginTop: 2,
  },
  progressBarsContainer: {
    marginTop: 14,
    gap: 12,
  },
  progressBarRow: {
    gap: 6,
  },
  progressInfoRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  progressLabel: {
    fontSize: 11,
    fontWeight: '500',
    color: '#94a3b8',
  },
  progressValue: {
    fontSize: 11,
    fontWeight: '700',
    fontFamily: 'JetBrainsMono-Bold',
    color: '#f8fafc',
  },
  progressTrack: {
    height: 8,
    width: '100%',
    borderRadius: 4,
    backgroundColor: '#1e293b',
    overflow: 'hidden',
  },
  progressFill: {
    height: '100%',
    borderRadius: 4,
  },
});
