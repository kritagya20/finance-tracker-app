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
  targetNeedsPct?: number;
  targetWantsPct?: number;
  targetSavingsPct?: number;
}

export const NeedsWantsCapsule: React.FC<NeedsWantsCapsuleProps> = ({
  needsAmount = 0,
  wantsAmount = 0,
  savingsAmount = 0,
  totalSpending = 0,
  hideBalances = false,
  targetNeedsPct = 50,
  targetWantsPct = 30,
  targetSavingsPct = 20,
}) => {
  const { colors, isDark } = useTheme();
  const totalAllocated = needsAmount + wantsAmount + savingsAmount;

  if (totalAllocated === 0 && totalSpending === 0) {
    return null;
  }

  const denominator = totalAllocated > 0 ? totalAllocated : totalSpending;
  const rawNeedsPct = denominator > 0 ? (needsAmount / denominator) * 100 : 0;
  const rawWantsPct = denominator > 0 ? (wantsAmount / denominator) * 100 : 0;

  let needsPct = Math.round(rawNeedsPct);
  let wantsPct = Math.round(rawWantsPct);
  let savingsPct = Math.max(0, 100 - needsPct - wantsPct);

  if (needsPct + wantsPct > 100) {
    if (needsPct > wantsPct) {
      needsPct = 100 - wantsPct;
    } else {
      wantsPct = 100 - needsPct;
    }
    savingsPct = 0;
  }

  // Set benchmark targets from user baseline (or standard 50 / 30 / 20 default)
  const setNeedsAmount = Math.round(denominator * (targetNeedsPct / 100));
  const setWantsAmount = Math.round(denominator * (targetWantsPct / 100));
  const setSavingsAmount = Math.round(denominator * (targetSavingsPct / 100));

  // Currency differences (Actual vs Set Target)
  const needsDiff = needsAmount - setNeedsAmount;
  const wantsDiff = wantsAmount - setWantsAmount;
  const savingsDiff = savingsAmount - setSavingsAmount;

  // Percentage differences (Actual vs Set Target)
  const needsPctDiff = needsPct - targetNeedsPct;
  const wantsPctDiff = wantsPct - targetWantsPct;
  const savingsPctDiff = savingsPct - targetSavingsPct;

  // Category Theme Colors (Adaptive for light/dark)
  const needsColor = isDark ? '#38bdf8' : '#0284c7';
  const wantsColor = isDark ? '#a78bfa' : '#7c3aed';
  const savingsColor = isDark ? '#34d399' : '#059669';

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

      {/* Dual Comparative Progress Tracks: Set Target vs Actual */}
      <View style={[styles.dualTrackContainer, { backgroundColor: colors.bgApp, borderColor: colors.border }]}>
        {/* Track 1 Label: Above Top Bar */}
        <View style={styles.trackHeaderRow}>
          <Text style={[styles.trackLabel, { color: colors.textSecondary }]}>SET TARGET</Text>
          <Text style={[styles.trackBadge, { fontFamily: 'JetBrainsMono-Bold' }]}>
            <Text style={{ color: needsColor }}>{targetNeedsPct}%</Text>
            <Text style={{ color: colors.textMuted }}> • </Text>
            <Text style={{ color: wantsColor }}>{targetWantsPct}%</Text>
            <Text style={{ color: colors.textMuted }}> • </Text>
            <Text style={{ color: savingsColor }}>{targetSavingsPct}%</Text>
          </Text>
        </View>

        {/* Top Bar Track: Faded reference/benchmark bar */}
        <View style={[styles.targetBarTrack, { backgroundColor: colors.bgCardSubtle, borderColor: colors.borderSubtle || colors.border }]}>
          <View style={[styles.barSegment, { width: `${targetNeedsPct}%`, backgroundColor: '#0ea5e9', opacity: isDark ? 0.28 : 0.22 }]} />
          <View style={[styles.barSegment, { width: `${targetWantsPct}%`, backgroundColor: '#8b5cf6', opacity: isDark ? 0.28 : 0.22 }]} />
          <View style={[styles.barSegment, { width: `${targetSavingsPct}%`, backgroundColor: '#10b981', opacity: isDark ? 0.28 : 0.22 }]} />
        </View>

        {/* Bottom Bar Track: Top corners straight, bottom corners rounded */}
        <View style={[styles.actualBarTrack, { backgroundColor: colors.bgCardSubtle, borderColor: colors.border }]}>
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

        {/* Track 2 Label: Below Bottom Bar */}
        <View style={[styles.trackHeaderRow, { marginTop: 6, marginBottom: 0 }]}>
          <Text style={[styles.trackLabel, { color: colors.textPrimary, fontFamily: 'Inter-Bold' }]}>
            ACTUAL ALLOCATION
          </Text>
          <Text style={[styles.trackBadge, { fontFamily: 'JetBrainsMono-Bold' }]}>
            <Text style={{ color: needsColor }}>{needsPct}%</Text>
            <Text style={{ color: colors.textMuted }}> • </Text>
            <Text style={{ color: wantsColor }}>{wantsPct}%</Text>
            <Text style={{ color: colors.textMuted }}> • </Text>
            <Text style={{ color: savingsColor }}>{savingsPct}%</Text>
          </Text>
        </View>
      </View>

      {/* 3 Allocation Grouped Columns: Actual Value vs Set Target */}
      <View style={[styles.allocContainer, { backgroundColor: colors.bgApp, borderColor: colors.border }]}>
        {/* Needs Col */}
        <View style={styles.allocCol}>
          <View style={styles.allocHeaderRow}>
            <View style={[styles.dot, { backgroundColor: needsColor }]} />
            <Text style={[styles.allocName, { color: colors.textSecondary }]}>Needs</Text>
          </View>
          <Text style={[styles.allocAmount, { color: colors.textPrimary }]} numberOfLines={1}>
            {hideBalances ? `${needsPct}%` : formatAdaptiveCardCurrency(needsAmount, true, undefined, true)}
          </Text>
          <Text style={[styles.targetRefText, { color: colors.textMuted, opacity: 0.65 }]} numberOfLines={1}>
            {hideBalances ? `Target ${targetNeedsPct}%` : `Set ${formatAdaptiveCardCurrency(setNeedsAmount, true, undefined, true)}`}
          </Text>
          <View style={styles.allocFooter}>
            <View
              style={[
                styles.deltaBadge,
                needsPctDiff > 0 ? styles.deltaBadgeWarn : styles.deltaBadgeGood,
              ]}
            >
              <Text
                style={[
                  styles.deltaBadgeText,
                  { color: needsPctDiff > 0 ? '#f59e0b' : '#34d399' },
                ]}
                numberOfLines={1}
              >
                {hideBalances
                  ? (needsPctDiff > 0 ? `+${needsPctDiff}%` : needsPctDiff < 0 ? `${needsPctDiff}%` : '0%')
                  : needsDiff === 0
                  ? '₹0'
                  : needsDiff > 0
                  ? `+${formatAdaptiveCardCurrency(needsDiff, true, undefined, true)}`
                  : `-${formatAdaptiveCardCurrency(Math.abs(needsDiff), true, undefined, true)}`}
              </Text>
            </View>
          </View>
        </View>

        <View style={[styles.allocDivider, { backgroundColor: colors.border }]} />

        {/* Wants Col */}
        <View style={styles.allocCol}>
          <View style={styles.allocHeaderRow}>
            <View style={[styles.dot, { backgroundColor: wantsColor }]} />
            <Text style={[styles.allocName, { color: colors.textSecondary }]}>Wants</Text>
          </View>
          <Text style={[styles.allocAmount, { color: colors.textPrimary }]} numberOfLines={1}>
            {hideBalances ? `${wantsPct}%` : formatAdaptiveCardCurrency(wantsAmount, true, undefined, true)}
          </Text>
          <Text style={[styles.targetRefText, { color: colors.textMuted, opacity: 0.65 }]} numberOfLines={1}>
            {hideBalances ? `Target ${targetWantsPct}%` : `Set ${formatAdaptiveCardCurrency(setWantsAmount, true, undefined, true)}`}
          </Text>
          <View style={styles.allocFooter}>
            <View
              style={[
                styles.deltaBadge,
                wantsPctDiff > 0 ? styles.deltaBadgeDanger : styles.deltaBadgeGood,
              ]}
            >
              <Text
                style={[
                  styles.deltaBadgeText,
                  { color: wantsPctDiff > 0 ? '#f43f5e' : '#34d399' },
                ]}
                numberOfLines={1}
              >
                {hideBalances
                  ? (wantsPctDiff > 0 ? `+${wantsPctDiff}%` : wantsPctDiff < 0 ? `${wantsPctDiff}%` : '0%')
                  : wantsDiff === 0
                  ? '₹0'
                  : wantsDiff > 0
                  ? `+${formatAdaptiveCardCurrency(wantsDiff, true, undefined, true)}`
                  : `-${formatAdaptiveCardCurrency(Math.abs(wantsDiff), true, undefined, true)}`}
              </Text>
            </View>
          </View>
        </View>

        <View style={[styles.allocDivider, { backgroundColor: colors.border }]} />

        {/* Savings Col */}
        <View style={styles.allocCol}>
          <View style={styles.allocHeaderRow}>
            <View style={[styles.dot, { backgroundColor: savingsColor }]} />
            <Text style={[styles.allocName, { color: colors.textSecondary }]}>Savings</Text>
          </View>
          <Text style={[styles.allocAmount, { color: colors.textPrimary }]} numberOfLines={1}>
            {hideBalances ? `${savingsPct}%` : formatAdaptiveCardCurrency(savingsAmount, true, undefined, true)}
          </Text>
          <Text style={[styles.targetRefText, { color: colors.textMuted, opacity: 0.65 }]} numberOfLines={1}>
            {hideBalances ? `Target ${targetSavingsPct}%` : `Set ${formatAdaptiveCardCurrency(setSavingsAmount, true, undefined, true)}`}
          </Text>
          <View style={styles.allocFooter}>
            <View
              style={[
                styles.deltaBadge,
                savingsPctDiff >= 0 ? styles.deltaBadgeGood : styles.deltaBadgeWarn,
              ]}
            >
              <Text
                style={[
                  styles.deltaBadgeText,
                  { color: savingsPctDiff >= 0 ? '#34d399' : '#f59e0b' },
                ]}
                numberOfLines={1}
              >
                {hideBalances
                  ? (savingsPctDiff > 0 ? `+${savingsPctDiff}%` : savingsPctDiff < 0 ? `${savingsPctDiff}%` : '0%')
                  : savingsDiff === 0
                  ? '₹0'
                  : savingsDiff > 0
                  ? `+${formatAdaptiveCardCurrency(savingsDiff, true, undefined, true)}`
                  : `-${formatAdaptiveCardCurrency(Math.abs(savingsDiff), true, undefined, true)}`}
              </Text>
            </View>
          </View>
        </View>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  cardContainer: {
    backgroundColor: 'transparent',
    borderRadius: 24,
    borderWidth: 1,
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
    fontSize: 15,
    fontFamily: 'Inter-Bold',
    fontWeight: '700',
    letterSpacing: -0.3,
  },
  dualTrackContainer: {
    borderRadius: 16,
    borderWidth: 1,
    padding: 12,
    marginBottom: 12,
  },
  trackHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 6,
  },
  trackLabel: {
    fontSize: 10,
    fontFamily: 'Inter-SemiBold',
    fontWeight: '600',
    letterSpacing: 0.5,
  },
  trackBadge: {
    fontSize: 10,
    fontFamily: 'JetBrainsMono-Regular',
  },
  targetBarTrack: {
    height: 14,
    borderTopLeftRadius: 8,
    borderTopRightRadius: 8,
    borderBottomLeftRadius: 0,
    borderBottomRightRadius: 0,
    flexDirection: 'row',
    overflow: 'hidden',
    borderWidth: 1,
  },
  actualBarTrack: {
    height: 14,
    marginTop: 2,
    borderTopLeftRadius: 0,
    borderTopRightRadius: 0,
    borderBottomLeftRadius: 8,
    borderBottomRightRadius: 8,
    flexDirection: 'row',
    overflow: 'hidden',
    borderWidth: 1,
  },
  barSegment: {
    height: '100%',
  },
  allocContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 18,
    borderWidth: 1,
    paddingVertical: 12,
    paddingHorizontal: 10,
    marginBottom: 0,
  },
  allocCol: {
    flex: 1,
    alignItems: 'center',
  },
  allocDivider: {
    width: 1,
    height: 56,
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
    fontSize: 11,
    fontFamily: 'Inter-SemiBold',
    fontWeight: '600',
  },
  allocAmount: {
    fontSize: 13,
    fontFamily: 'JetBrainsMono-Bold',
    fontWeight: '700',
    marginVertical: 2,
  },
  targetRefText: {
    fontSize: 10,
    fontFamily: 'JetBrainsMono-Regular',
    marginTop: 1,
    marginBottom: 4,
  },
  allocFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 2,
  },
  deltaBadge: {
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 6,
    borderWidth: 1,
  },
  deltaBadgeWarn: {
    backgroundColor: 'rgba(245, 158, 11, 0.12)',
    borderColor: 'rgba(245, 158, 11, 0.3)',
  },
  deltaBadgeGood: {
    backgroundColor: 'rgba(16, 185, 129, 0.12)',
    borderColor: 'rgba(16, 185, 129, 0.3)',
  },
  deltaBadgeDanger: {
    backgroundColor: 'rgba(244, 63, 94, 0.12)',
    borderColor: 'rgba(244, 63, 94, 0.3)',
  },
  deltaBadgeText: {
    fontSize: 9,
    fontFamily: 'JetBrainsMono-Bold',
    fontWeight: '700',
  },
});
