import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { PieChart } from '../icons';
import { IntegerMoney } from '@/domain/models/types';
import { formatCurrency } from '@/domain/engine/moneyUtils';
import { useTheme } from '../../context/ThemeContext';
import { COPY } from '@/constants/copy';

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

const formatWholeCurrency = (amountPaise: IntegerMoney) =>
  formatCurrency(Math.round(amountPaise / 100) * 100, undefined, false);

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

  const setNeedsAmount = Math.round(denominator * (targetNeedsPct / 100));
  const setWantsAmount = Math.round(denominator * (targetWantsPct / 100));
  const setSavingsAmount = Math.round(denominator * (targetSavingsPct / 100));

  const needsDiff = needsAmount - setNeedsAmount;
  const wantsDiff = wantsAmount - setWantsAmount;
  const savingsDiff = savingsAmount - setSavingsAmount;

  const needsColor = isDark ? '#38bdf8' : '#0284c7';
  const wantsColor = isDark ? '#a78bfa' : '#7c3aed';
  const savingsColor = isDark ? '#34d399' : '#059669';
  const goodColor = isDark ? '#34d399' : '#059669';
  const warnColor = isDark ? '#fbbf24' : '#b45309';
  const overColor = isDark ? '#fb7185' : '#e11d48';

  const rows = [
    {
      key: 'needs',
      label: COPY.analytics.needsWants.needsLabel,
      dotColor: needsColor,
      actualAmount: needsAmount,
      actualPct: needsPct,
      targetAmount: setNeedsAmount,
      targetPct: targetNeedsPct,
      targetWord: COPY.analytics.needsWants.targetWord,
      barColor: needsDiff > 0 ? warnColor : needsColor,
      verdictText: hideBalances
        ? needsPct <= targetNeedsPct
          ? COPY.analytics.needsWants.pctUnder(targetNeedsPct - needsPct)
          : COPY.analytics.needsWants.pctOver(needsPct - targetNeedsPct)
        : needsDiff <= 0
        ? COPY.analytics.needsWants.amtLeft(formatWholeCurrency(Math.abs(needsDiff)))
        : COPY.analytics.needsWants.amtOver(formatWholeCurrency(needsDiff)),
      verdictColor: needsDiff <= 0 ? goodColor : warnColor,
    },
    {
      key: 'wants',
      label: COPY.analytics.needsWants.wantsLabel,
      dotColor: wantsColor,
      actualAmount: wantsAmount,
      actualPct: wantsPct,
      targetAmount: setWantsAmount,
      targetPct: targetWantsPct,
      targetWord: COPY.analytics.needsWants.limitWord,
      barColor: wantsDiff > 0 ? overColor : wantsColor,
      verdictText: hideBalances
        ? wantsPct <= targetWantsPct
          ? COPY.analytics.needsWants.pctLeft(targetWantsPct - wantsPct)
          : COPY.analytics.needsWants.pctOver(wantsPct - targetWantsPct)
        : wantsDiff <= 0
        ? COPY.analytics.needsWants.amtLeft(formatWholeCurrency(Math.abs(wantsDiff)))
        : COPY.analytics.needsWants.amtOver(formatWholeCurrency(wantsDiff)),
      verdictColor: wantsDiff <= 0 ? goodColor : overColor,
    },
    {
      key: 'savings',
      label: COPY.analytics.needsWants.savingsLabel,
      dotColor: savingsColor,
      actualAmount: savingsAmount,
      actualPct: savingsPct,
      targetAmount: setSavingsAmount,
      targetPct: targetSavingsPct,
      targetWord: COPY.analytics.needsWants.goalWord,
      barColor: savingsDiff >= 0 ? savingsColor : warnColor,
      verdictText: hideBalances
        ? savingsPct >= targetSavingsPct
          ? COPY.analytics.needsWants.goalMetCheck
          : COPY.analytics.needsWants.pctShort(targetSavingsPct - savingsPct)
        : savingsDiff >= 0
        ? COPY.analytics.needsWants.goalMetPlus(formatWholeCurrency(savingsDiff))
        : COPY.analytics.needsWants.amtShort(formatWholeCurrency(Math.abs(savingsDiff))),
      verdictColor: savingsDiff >= 0 ? goodColor : warnColor,
    },
  ];

  return (
    <View style={[styles.cardContainer, { backgroundColor: colors.bgCard, borderColor: colors.border }]}>
      {/* Header */}
      <View style={styles.cardHeader}>
        <View style={styles.headerTitleRow}>
          <View style={[styles.headerIconWrapper, { backgroundColor: colors.incomeBg }]}>
            <PieChart size={16} color={colors.income} />
          </View>
          <Text style={[styles.cardTitle, { color: colors.textPrimary }]}>
            {COPY.analytics.needsWants.title}
          </Text>
        </View>
        <Text style={[styles.goalSummaryText, { color: colors.textMuted }]}>
          {targetNeedsPct}/{targetWantsPct}/{targetSavingsPct}
        </Text>
      </View>

      {/* 3 Anchored Progress Rows (Zero cross-alignment math) */}
      <View style={[styles.rowsCard, { backgroundColor: colors.bgApp, borderColor: colors.border }]}>
        {rows.map((row, idx) => {
          const fillPct =
            row.targetPct > 0
              ? Math.min(100, Math.max(row.actualPct > 0 ? 4 : 0, Math.round((row.actualPct / row.targetPct) * 100)))
              : 0;
          const isLast = idx === rows.length - 1;

          return (
            <View
              key={row.key}
              style={[
                styles.bucketRow,
                !isLast && { borderBottomWidth: 1, borderBottomColor: colors.borderDivider || colors.border },
              ]}
            >
              {/* Top Line: Name + Actual Share | Actual Rupee Amount */}
              <View style={styles.rowTop}>
                <View style={styles.rowNameGroup}>
                  <View style={[styles.dot, { backgroundColor: row.dotColor }]} />
                  <Text style={[styles.rowName, { color: colors.textPrimary }]}>{row.label}</Text>
                  <Text style={[styles.rowShare, { color: colors.textSecondary }]}>
                    {row.actualPct}%
                  </Text>
                </View>
                <Text style={[styles.rowAmount, { color: colors.textPrimary }]}>
                  {hideBalances ? `${row.actualPct}%` : formatWholeCurrency(row.actualAmount)}
                </Text>
              </View>

              {/* Single Anchored Track */}
              <View style={[styles.barTrack, { backgroundColor: colors.bgCardSubtle }]}>
                <View
                  style={[
                    styles.barFill,
                    { width: `${fillPct}%`, backgroundColor: row.barColor },
                  ]}
                />
              </View>

              {/* Bottom Caption: Target Reference | Plain-English Verdict */}
              <View style={styles.rowBottom}>
                <Text style={[styles.targetCaption, { color: colors.textMuted }]}>
                  {hideBalances
                    ? `${row.targetWord}: ${row.targetPct}%`
                    : `${row.targetWord} ${formatWholeCurrency(row.targetAmount)} (${row.targetPct}%)`}
                </Text>
                <Text style={[styles.verdictText, { color: row.verdictColor }]}>
                  {row.verdictText}
                </Text>
              </View>
            </View>
          );
        })}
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
  goalSummaryText: {
    fontSize: 11,
    fontFamily: 'JetBrainsMono-Medium',
  },
  rowsCard: {
    borderRadius: 18,
    borderWidth: 1,
    overflow: 'hidden',
  },
  bucketRow: {
    paddingHorizontal: 14,
    paddingVertical: 12,
    gap: 7,
  },
  rowTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  rowNameGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
  },
  dot: {
    width: 7,
    height: 7,
    borderRadius: 3.5,
  },
  rowName: {
    fontSize: 13.5,
    fontFamily: 'Inter-SemiBold',
    fontWeight: '600',
  },
  rowShare: {
    fontSize: 12,
    fontFamily: 'JetBrainsMono-Medium',
  },
  rowAmount: {
    fontSize: 14,
    fontFamily: 'JetBrainsMono-Bold',
    fontWeight: '700',
  },
  barTrack: {
    height: 7,
    borderRadius: 999,
    overflow: 'hidden',
    width: '100%',
  },
  barFill: {
    height: '100%',
    borderRadius: 999,
  },
  rowBottom: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  targetCaption: {
    fontSize: 11,
    fontFamily: 'Inter-Regular',
  },
  verdictText: {
    fontSize: 11.5,
    fontFamily: 'Inter-SemiBold',
    fontWeight: '600',
  },
});
