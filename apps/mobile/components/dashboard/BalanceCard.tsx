import React, { useState } from 'react';
import { View, Text, StyleSheet, Platform, Pressable, ScrollView } from 'react-native';
import * as Haptics from 'expo-haptics';
import { ArrowDownLeft, ArrowUpRight, ChevronRight, SlidersHorizontal, Sparkles } from '../icons';
import { FinanceSummary } from '@/domain/models/types';
import { formatAdaptiveCardCurrency, formatCurrency } from '@/domain/engine/moneyUtils';
import { useTheme } from '../../context/ThemeContext';

interface BalanceCardProps {
  summary?: (FinanceSummary & { isBalanceCalibrated?: boolean }) | {
    totalBalance: number;
    monthlyIncome: number;
    monthlySpent: number;
    isBalanceCalibrated?: boolean;
    totalOwedToYou?: number;
    totalYouOwe?: number;
    totalCreditCardDues?: number;
  } | null;
  totalBalancePaise?: number;
  monthlyIncomePaise?: number;
  monthlyExpensesPaise?: number;
  hideBalances: boolean;
  onCalibratePress?: () => void;
  onSplitsPress?: () => void;
}

export const BalanceCard: React.FC<BalanceCardProps> = ({
  summary,
  totalBalancePaise,
  monthlyIncomePaise,
  monthlyExpensesPaise,
  hideBalances,
  onCalibratePress,
  onSplitsPress,
}) => {
  const { colors, isDark } = useTheme();

  // If the summary explicitly says balances are uncalibrated, default to spend view
  const isCalibrated = summary?.isBalanceCalibrated !== false;
  const [activeTab, setActiveTab] = useState<'spend' | 'balance'>(isCalibrated ? 'balance' : 'spend');

  const total = totalBalancePaise !== undefined ? totalBalancePaise : (summary?.totalBalance ?? 14285000);
  const income = monthlyIncomePaise !== undefined ? monthlyIncomePaise : (summary?.monthlyIncome ?? 8500000);
  const spent = monthlyExpensesPaise !== undefined ? monthlyExpensesPaise : (summary?.monthlySpent ?? 3215000);
  const owedToYou = summary?.totalOwedToYou ?? 0;
  const youOwe = summary?.totalYouOwe ?? 0;
  const cardDues = summary?.totalCreditCardDues ?? 0;

  // True spendable cash: never counts uncollected money owed *to* you, and holds back card + peer dues.
  const safeAvailableBalance = Math.max(0, total - youOwe - cardDues);
  const hasDuesHeldBack = youOwe > 0 || cardDues > 0;
  const hasBalancePills = owedToYou > 0 || hasDuesHeldBack;
  const netSavings = Math.max(0, income - spent);

  const safeAvailableFormatted = formatAdaptiveCardCurrency(safeAvailableBalance, false);
  const bankCompact = formatCurrency(total, 'INR', 'auto');
  const owedToYouCompact = formatCurrency(owedToYou, 'INR', 'auto');
  const youOweCompact = formatCurrency(youOwe, 'INR', 'auto');
  const cardDuesCompact = formatCurrency(cardDues, 'INR', 'auto');
  const incomeFormatted = formatAdaptiveCardCurrency(income, true);
  const spentFormatted = formatAdaptiveCardCurrency(spent, false);
  const netSavingsFormatted = formatAdaptiveCardCurrency(netSavings, true);
  const spentRatio = income > 0 ? Math.round((spent / income) * 100) : 0;

  const handleTabSwitch = (tab: 'spend' | 'balance') => {
    Haptics.selectionAsync().catch(() => {});
    setActiveTab(tab);
  };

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

          {/* Top Header Row with View Pill Switcher */}
          <View style={styles.topHeaderRow}>
            <Text
              style={[
                styles.headerLabel,
                { color: isDark ? '#94a3b8' : colors.textSecondary },
              ]}
              numberOfLines={1}
            >
              {activeTab === 'spend'
                ? 'MONTHLY OUTFLOW'
                : hasDuesHeldBack && isCalibrated
                ? 'SAFE AVAILABLE CASH'
                : 'AVAILABLE IN BANK'}
            </Text>

            {/* Spend vs Balance Mode Pill */}
            <View
              style={[
                styles.pillSwitcher,
                {
                  backgroundColor: isDark ? 'rgba(255, 255, 255, 0.06)' : colors.bgApp,
                  borderColor: isDark ? 'rgba(255, 255, 255, 0.1)' : colors.border,
                },
              ]}
            >
              <Pressable
                onPress={() => handleTabSwitch('spend')}
                style={[
                  styles.pillBtn,
                  activeTab === 'spend' && [
                    styles.pillBtnActive,
                    { backgroundColor: isDark ? '#7c3aed' : '#8b5cf6' },
                  ],
                ]}
                hitSlop={4}
              >
                <Text
                  style={[
                    styles.pillBtnText,
                    activeTab === 'spend'
                      ? styles.pillBtnTextActive
                      : { color: isDark ? '#94a3b8' : colors.textSecondary },
                  ]}
                >
                  Spend
                </Text>
              </Pressable>

              <Pressable
                onPress={() => handleTabSwitch('balance')}
                style={[
                  styles.pillBtn,
                  activeTab === 'balance' && [
                    styles.pillBtnActive,
                    { backgroundColor: isDark ? '#7c3aed' : '#8b5cf6' },
                  ],
                ]}
                hitSlop={4}
              >
                <Text
                  style={[
                    styles.pillBtnText,
                    activeTab === 'balance'
                      ? styles.pillBtnTextActive
                      : { color: isDark ? '#94a3b8' : colors.textSecondary },
                  ]}
                >
                  Balance
                </Text>
              </Pressable>
            </View>
          </View>

          {/* Hero Section */}
          {activeTab === 'spend' ? (
            /* --- SPEND MODE HERO --- */
            <View style={styles.heroRow}>
              <Text
                style={[
                  styles.heroAmount,
                  { color: isDark ? '#ffffff' : colors.textPrimary },
                  spentFormatted.length > 14 && styles.heroAmountSmaller,
                ]}
                numberOfLines={1}
              >
                {hideBalances ? '₹ ••••••' : spentFormatted}
              </Text>
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                style={styles.metaRow}
                contentContainerStyle={styles.metaRowContent}
              >
                <View style={styles.badgeSuccess}>
                  <Text style={styles.badgeSuccessText}>
                    {hideBalances ? 'Spend Pacing' : `${spentRatio}% of Income Used`}
                  </Text>
                </View>

                {owedToYou > 0 && (
                  <Pressable
                    onPress={onSplitsPress}
                    style={[
                      styles.splitMetaPill,
                      {
                        backgroundColor: isDark ? 'rgba(139, 92, 246, 0.14)' : '#f5f3ff',
                        borderColor: isDark ? 'rgba(167, 139, 250, 0.28)' : '#ddd6fe',
                      },
                    ]}
                    hitSlop={4}
                  >
                    <Text
                      style={[
                        styles.splitMetaPillText,
                        { color: isDark ? '#c4b5fd' : '#6d28d9' },
                      ]}
                    >
                      {hideBalances ? '+•••• owed to you' : `+${owedToYouCompact} owed to you`}
                    </Text>
                  </Pressable>
                )}
              </ScrollView>
            </View>
          ) : isCalibrated ? (
            /* --- CALIBRATED SAFE AVAILABLE BALANCE HERO --- */
            <View style={styles.heroRow}>
              <Text
                style={[
                  styles.heroAmount,
                  { color: isDark ? '#ffffff' : colors.textPrimary },
                  safeAvailableFormatted.length > 14 && styles.heroAmountSmaller,
                ]}
                numberOfLines={1}
              >
                {hideBalances ? '₹ ••••••' : safeAvailableFormatted}
              </Text>

              {hasBalancePills && (
                <ScrollView
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  style={styles.metaRow}
                  contentContainerStyle={styles.metaRowContent}
                >
                  {hasDuesHeldBack && (
                    <View
                      style={[
                        styles.splitMetaPill,
                        {
                          backgroundColor: isDark ? 'rgba(255, 255, 255, 0.06)' : colors.bgApp,
                          borderColor: isDark ? 'rgba(255, 255, 255, 0.12)' : colors.border,
                        },
                      ]}
                    >
                      <Text
                        style={[
                          styles.splitMetaPillText,
                          { color: isDark ? '#cbd5e1' : colors.textSecondary },
                        ]}
                      >
                        {hideBalances ? 'Bank ••••' : `Bank ${bankCompact}`}
                      </Text>
                    </View>
                  )}

                  {cardDues > 0 && (
                    <View
                      style={[
                        styles.splitMetaPill,
                        {
                          backgroundColor: isDark ? 'rgba(245, 158, 11, 0.14)' : '#fffbeb',
                          borderColor: isDark ? 'rgba(251, 191, 36, 0.28)' : '#fde68a',
                        },
                      ]}
                    >
                      <Text
                        style={[
                          styles.splitMetaPillText,
                          { color: isDark ? '#fcd34d' : '#b45309' },
                        ]}
                      >
                        {hideBalances ? '−•••• card' : `−${cardDuesCompact} card dues`}
                      </Text>
                    </View>
                  )}

                  {youOwe > 0 && (
                    <View
                      style={[
                        styles.splitMetaPill,
                        {
                          backgroundColor: isDark ? 'rgba(244, 63, 94, 0.14)' : '#fff1f2',
                          borderColor: isDark ? 'rgba(251, 113, 133, 0.28)' : '#fecdd3',
                        },
                      ]}
                    >
                      <Text
                        style={[
                          styles.splitMetaPillText,
                          { color: isDark ? '#fda4af' : '#e11d48' },
                        ]}
                      >
                        {hideBalances ? '−•••• owed' : `−${youOweCompact} you owe`}
                      </Text>
                    </View>
                  )}

                  {owedToYou > 0 && (
                    <Pressable
                      onPress={onSplitsPress}
                      style={[
                        styles.splitMetaPill,
                        {
                          backgroundColor: isDark ? 'rgba(139, 92, 246, 0.14)' : '#f5f3ff',
                          borderColor: isDark ? 'rgba(167, 139, 250, 0.28)' : '#ddd6fe',
                        },
                      ]}
                      hitSlop={4}
                    >
                      <Text
                        style={[
                          styles.splitMetaPillText,
                          { color: isDark ? '#c4b5fd' : '#6d28d9' },
                        ]}
                      >
                        {hideBalances ? '+•••• pending' : `+${owedToYouCompact} pending back`}
                      </Text>
                      {onSplitsPress && (
                        <ChevronRight size={11} color={isDark ? '#c4b5fd' : '#6d28d9'} />
                      )}
                    </Pressable>
                  )}
                </ScrollView>
              )}
            </View>
          ) : (
            /* --- UNCALIBRATED BALANCE HERO --- */
            <View style={styles.heroRow}>
              <View style={styles.uncalibratedContainer}>
                <View style={styles.uncalibratedTextCol}>
                  <Text
                    style={[styles.uncalibratedTitle, { color: isDark ? '#ffffff' : colors.textPrimary }]}
                    numberOfLines={1}
                  >
                    Tracking Outflows Only
                  </Text>
                  <Text
                    style={[styles.uncalibratedSubtitle, { color: isDark ? '#94a3b8' : colors.textSecondary }]}
                    numberOfLines={2}
                  >
                    Initial balance not set. Connect-free & private.
                  </Text>
                </View>

                {onCalibratePress && (
                  <Pressable
                    onPress={() => {
                      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
                      onCalibratePress();
                    }}
                    style={styles.calibrateCtaBtn}
                    hitSlop={6}
                  >
                    <SlidersHorizontal size={14} color="#ffffff" />
                    <Text style={styles.calibrateCtaBtnText}>Calibrate</Text>
                  </Pressable>
                )}
              </View>
            </View>
          )}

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
                  numberOfLines={1}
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

            {/* 2. Right Sub-Card: In Spend mode show Net Savings, in Balance mode show Spent */}
            {activeTab === 'spend' ? (
              <View
                style={[
                  styles.spentCard,
                  isDark
                    ? {
                        backgroundColor: 'rgba(28, 25, 45, 0.92)',
                        borderColor: 'rgba(76, 29, 149, 0.6)',
                      }
                    : {
                        backgroundColor: '#f5f3ff',
                        borderColor: '#ddd6fe',
                      },
                ]}
              >
                <View style={styles.subCardHeader}>
                  <Text
                    style={[
                      styles.spentLabel,
                      { color: isDark ? '#c084fc' : '#7c3aed' },
                    ]}
                    numberOfLines={1}
                  >
                    Net Savings
                  </Text>
                  <View
                    style={[
                      styles.spentIconBadge,
                      {
                        backgroundColor: isDark ? '#3b1d54' : '#ede9fe',
                      },
                    ]}
                  >
                    <Sparkles size={14} color={isDark ? '#c084fc' : '#7c3aed'} />
                  </View>
                </View>
                <Text
                  style={[
                    styles.spentAmount,
                    { color: isDark ? '#c084fc' : '#6d28d9' },
                    netSavingsFormatted.length > 11 && styles.subCardAmountSmaller,
                  ]}
                  numberOfLines={1}
                >
                  {hideBalances ? `${Math.max(0, 100 - spentRatio)}%` : netSavingsFormatted}
                </Text>
              </View>
            ) : (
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
                    numberOfLines={1}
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
            )}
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
  topHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    minHeight: 26,
    marginBottom: 6,
  },
  headerLabel: {
    flex: 1,
    marginRight: 8,
    fontSize: 11,
    fontWeight: '700',
    color: '#94a3b8',
    textTransform: 'uppercase',
    letterSpacing: 1.4,
  },
  pillSwitcher: {
    flexDirection: 'row',
    borderRadius: 16,
    borderWidth: 1,
    padding: 2,
    gap: 2,
  },
  pillBtn: {
    paddingHorizontal: 10,
    paddingVertical: 3,
    borderRadius: 12,
  },
  pillBtnActive: {
    shadowColor: '#000',
    shadowOpacity: 0.15,
    shadowOffset: { width: 0, height: 1 },
    shadowRadius: 2,
    elevation: 2,
  },
  pillBtnText: {
    fontSize: 10.5,
    fontWeight: '700',
    fontFamily: 'Inter-SemiBold',
  },
  pillBtnTextActive: {
    color: '#ffffff',
  },
  heroRow: {
    height: 76,
    marginBottom: 18,
    marginTop: 4,
  },
  heroAmount: {
    height: 44,
    lineHeight: 44,
    fontSize: 34,
    fontWeight: '800',
    fontFamily: 'JetBrainsMono-Bold',
    color: '#ffffff',
    letterSpacing: -0.8,
    textAlignVertical: 'center',
    includeFontPadding: false,
  },
  heroAmountSmaller: {
    fontSize: 26,
  },
  metaRow: {
    marginTop: 6,
    height: 26,
    flexGrow: 0,
  },
  metaRowContent: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  badgeSuccess: {
    backgroundColor: 'rgba(16, 185, 129, 0.15)',
    borderColor: 'rgba(16, 185, 129, 0.3)',
    borderWidth: 1,
    paddingHorizontal: 9,
    paddingVertical: 3,
    borderRadius: 8,
  },
  badgeSuccessText: {
    color: '#34d399',
    fontSize: 11,
    fontWeight: '700',
    fontFamily: 'Inter-SemiBold',
  },
  metaCaption: {
    fontSize: 11,
    fontWeight: '500',
  },
  splitMetaPill: {
    borderWidth: 1,
    paddingHorizontal: 9,
    paddingVertical: 3,
    borderRadius: 8,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
  },
  splitMetaPillText: {
    fontSize: 11,
    fontWeight: '700',
    fontFamily: 'Inter-SemiBold',
  },
  uncalibratedContainer: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  uncalibratedTextCol: {
    flex: 1,
    marginRight: 10,
  },
  uncalibratedTitle: {
    fontSize: 20,
    lineHeight: 24,
    fontWeight: '800',
    fontFamily: 'Inter-Bold',
  },
  uncalibratedSubtitle: {
    fontSize: 12,
    lineHeight: 16,
    marginTop: 2,
  },
  calibrateCtaBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#7c3aed',
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: 14,
    shadowColor: '#7c3aed',
    shadowOpacity: 0.35,
    shadowRadius: 6,
    elevation: 4,
  },
  calibrateCtaBtnText: {
    color: '#ffffff',
    fontSize: 12,
    fontWeight: '700',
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
    lineHeight: 22,
    fontWeight: '800',
    fontFamily: 'JetBrainsMono-Bold',
    color: '#34d399',
    letterSpacing: -0.4,
    includeFontPadding: false,
  },
  spentAmount: {
    fontSize: 17,
    lineHeight: 22,
    fontWeight: '800',
    fontFamily: 'JetBrainsMono-Bold',
    color: '#fca5a5',
    letterSpacing: -0.4,
    includeFontPadding: false,
  },
  subCardAmountSmaller: {
    fontSize: 14,
  },
});
