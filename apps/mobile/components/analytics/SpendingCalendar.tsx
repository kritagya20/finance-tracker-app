import React, { useState, useRef, useMemo } from 'react';
import { View, Text, Pressable, StyleSheet, PanResponder } from 'react-native';
import * as Haptics from 'expo-haptics';
import {
  Calendar as CalendarIcon,
  ArrowUpRight,
  Sparkles,
  Coffee,
} from '../icons';
import { IntegerMoney, Transaction } from '@/domain/models/types';
import { formatCurrency, formatAdaptiveCardCurrency } from '@/domain/engine/moneyUtils';
import { DateSpendDrawer } from './DateSpendDrawer';
import { COPY } from '@/constants/copy';
import { useTheme } from '../../context/ThemeContext';

interface SpendingCalendarProps {
  year: number;
  month: number; // 0-indexed (0 = Jan, 11 = Dec)
  dailySpending: Map<string, IntegerMoney>;
  hideBalances?: boolean;
  transactions?: Transaction[];
  onSelectTransaction?: (tx: Transaction) => void;
  onLongPressDate?: (dateStr: string) => void;
  onPrevMonth?: () => void;
  onNextMonth?: () => void;
}

export const SpendingCalendar: React.FC<SpendingCalendarProps> = ({
  year,
  month,
  dailySpending,
  hideBalances = false,
  transactions = [],
  onSelectTransaction,
  onLongPressDate,
  onPrevMonth,
  onNextMonth,
}) => {
  const { colors, isDark } = useTheme();
  const [selectedDateStr, setSelectedDateStr] = useState<string | null>(null);

  // Month Geometry
  const firstDayOfMonth = new Date(year, month, 1);
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const startDayOfWeek = (firstDayOfMonth.getDay() + 6) % 7; // Monday = 0, Sunday = 6

  const today = new Date();
  const isCurrentMonth = today.getFullYear() === year && today.getMonth() === month;
  const isPastMonth = today > new Date(year, month + 1, 0);
  const currentDay = today.getDate();
  const elapsedDays = isPastMonth ? daysInMonth : isCurrentMonth ? Math.min(daysInMonth, currentDay) : 1;

  // Compute stats and quartiles for elapsed days in the month
  const {
    pastDaySpends,
    q1,
    q2,
    maxSpendAmount,
    maxSpendDay,
    zeroSpendCount,
    totalMonthExpense,
    longestZeroStreak,
    topSpendDayName,
    topSpendDayAvg,
    topSpendDayShare,
    weekendAvg,
    weekdayAvg,
    weekendPct,
    weekdayPct,
  } = useMemo(() => {
    const spends: number[] = [];
    let zeroCount = 0;
    let activeCount = 0;
    let maxAmt = 0;
    let maxDay: number | null = null;
    let totalExpense = 0;
    let currentStreak = 0;
    let longestStreak = 0;

    // Day of week accumulators: 0 = Sun, 1 = Mon, ..., 6 = Sat
    const dayTotals = [0, 0, 0, 0, 0, 0, 0];
    const dayCounts = [0, 0, 0, 0, 0, 0, 0];
    let weekendTotal = 0;
    let weekendDaysCount = 0;
    let weekdayTotal = 0;
    let weekdayDaysCount = 0;

    for (let d = 1; d <= daysInMonth; d++) {
      const isFuture = isCurrentMonth && d > currentDay;
      if (isFuture) continue;

      const dateObj = new Date(year, month, d);
      const dow = dateObj.getDay();
      const dateKey = `${year}-${String(month + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
      const amount = dailySpending.get(dateKey) || 0;
      totalExpense += amount;

      dayTotals[dow] += amount;
      dayCounts[dow] += 1;

      if (dow === 0 || dow === 6) {
        weekendTotal += amount;
        weekendDaysCount += 1;
      } else {
        weekdayTotal += amount;
        weekdayDaysCount += 1;
      }

      if (amount === 0) {
        zeroCount++;
        currentStreak++;
        if (currentStreak > longestStreak) {
          longestStreak = currentStreak;
        }
      } else {
        activeCount++;
        currentStreak = 0;
        spends.push(amount);
        if (amount > maxAmt) {
          maxAmt = amount;
          maxDay = d;
        }
      }
    }

    spends.sort((a, b) => a - b);
    const firstQuartile = spends.length > 0 ? spends[Math.floor(spends.length * 0.25)] : 0;
    const secondQuartile = spends.length > 0 ? spends[Math.floor(spends.length * 0.6)] : 0;

    // Day of week with highest spending (Weekly Trigger Day)
    const dayNamesPlural = ['Sundays', 'Mondays', 'Tuesdays', 'Wednesdays', 'Thursdays', 'Fridays', 'Saturdays'];
    let maxDayOfWeekIdx = -1;
    let maxDayOfWeekTotal = 0;
    for (let i = 0; i < 7; i++) {
      if (dayTotals[i] > maxDayOfWeekTotal) {
        maxDayOfWeekTotal = dayTotals[i];
        maxDayOfWeekIdx = i;
      }
    }

    const topDayName = maxDayOfWeekIdx !== -1 && maxDayOfWeekTotal > 0 ? dayNamesPlural[maxDayOfWeekIdx] : null;
    const topDayAvg = maxDayOfWeekIdx !== -1 && dayCounts[maxDayOfWeekIdx] > 0
      ? Math.round(maxDayOfWeekTotal / dayCounts[maxDayOfWeekIdx])
      : 0;
    const topDayShare = totalExpense > 0 && maxDayOfWeekTotal > 0
      ? Math.round((maxDayOfWeekTotal / totalExpense) * 100)
      : 0;

    // Weekend vs Weekday analysis
    const wkndAvg = weekendDaysCount > 0 ? Math.round(weekendTotal / weekendDaysCount) : 0;
    const wkdayAvg = weekdayDaysCount > 0 ? Math.round(weekdayTotal / weekdayDaysCount) : 0;
    const wkndPct = totalExpense > 0 ? Math.round((weekendTotal / totalExpense) * 100) : 0;
    const wkdayPct = totalExpense > 0 ? Math.max(0, 100 - wkndPct) : 0;

    return {
      pastDaySpends: spends,
      q1: firstQuartile,
      q2: secondQuartile,
      maxSpendAmount: maxAmt,
      maxSpendDay: maxDay,
      zeroSpendCount: zeroCount,
      totalMonthExpense: totalExpense,
      longestZeroStreak: longestStreak,
      topSpendDayName: topDayName,
      topSpendDayAvg: topDayAvg,
      topSpendDayShare: topDayShare,
      weekendAvg: wkndAvg,
      weekdayAvg: wkdayAvg,
      weekendPct: wkndPct,
      weekdayPct: wkdayPct,
    };
  }, [year, month, daysInMonth, isCurrentMonth, currentDay, dailySpending]);

  const WEEKDAYS = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];

  const monthNames = [
    'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
    'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec',
  ];
  const shortYear = String(year).slice(-2);
  const shortDateLabel = `${monthNames[month]}-${shortYear}`;

  // Horizontal Swipe Gesture Detection for Month Switching
  const panResponder = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => false,
      onMoveShouldSetPanResponder: (_, gestureState) => {
        // Only capture distinct horizontal drags, allowing vertical screen scroll
        return Math.abs(gestureState.dx) > 22 && Math.abs(gestureState.dx) > Math.abs(gestureState.dy) * 1.5;
      },
      onPanResponderRelease: (_, gestureState) => {
        if (gestureState.dx < -40) {
          // Swiped left -> Next Month
          Haptics.selectionAsync().catch(() => {});
          onNextMonth?.();
        } else if (gestureState.dx > 40) {
          // Swiped right -> Previous Month
          Haptics.selectionAsync().catch(() => {});
          onPrevMonth?.();
        }
      },
    })
  ).current;

  // Calendar Days Matrix
  const calendarCells: Array<{ day: number | null; dateKey: string | null; amount: number; isFuture: boolean }> = [];
  for (let i = 0; i < startDayOfWeek; i++) {
    calendarCells.push({ day: null, dateKey: null, amount: 0, isFuture: false });
  }
  for (let d = 1; d <= daysInMonth; d++) {
    const isFuture = isCurrentMonth && d > currentDay;
    const dateKey = `${year}-${String(month + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
    const amount = dailySpending.get(dateKey) || 0;
    calendarCells.push({ day: d, dateKey, amount, isFuture });
  }

  const getCellIntensityStyle = (amount: number, isFuture: boolean) => {
    if (isFuture) {
      return {
        backgroundColor: isDark ? 'rgba(15, 23, 42, 0.2)' : 'rgba(241, 245, 249, 0.35)',
        borderColor: isDark ? 'rgba(30, 41, 59, 0.3)' : 'rgba(226, 232, 240, 0.6)',
        opacity: 0.25,
      };
    }
    if (amount === 0) {
      return {
        backgroundColor: isDark ? 'rgba(2, 6, 23, 0.6)' : (colors.bgCardSubtle || '#f8fafc'),
        borderColor: colors.border,
      };
    }
    if (amount <= q1) {
      return {
        backgroundColor: isDark ? 'rgba(16, 185, 129, 0.15)' : 'rgba(16, 185, 129, 0.15)',
        borderColor: isDark ? 'rgba(16, 185, 129, 0.35)' : 'rgba(16, 185, 129, 0.4)',
      };
    }
    if (amount <= q2) {
      return {
        backgroundColor: isDark ? 'rgba(16, 185, 129, 0.3)' : 'rgba(16, 185, 129, 0.28)',
        borderColor: isDark ? 'rgba(16, 185, 129, 0.5)' : 'rgba(16, 185, 129, 0.5)',
      };
    }
    return {
      backgroundColor: isDark ? 'rgba(16, 185, 129, 0.75)' : '#10b981',
      borderColor: '#10b981',
    };
  };

  return (
    <View style={[styles.cardContainer, { backgroundColor: colors.bgCard, borderColor: colors.border }]} {...panResponder.panHandlers}>
      {/* Header with Title and Short Month Tag (eg: Nov-26) */}
      <View style={styles.cardHeader}>
        <View style={styles.headerTitleRow}>
          <View style={[styles.headerIconWrapper, { backgroundColor: colors.primaryBg }]}>
            <CalendarIcon size={16} color={colors.primaryLight || colors.primary} />
          </View>
          <Text style={[styles.cardTitle, { color: colors.textPrimary }]}>{COPY.analytics.spendingCalendar.title}</Text>
        </View>

        {/* Short format date tag without < and > buttons */}
        <View style={[styles.monthTag, { backgroundColor: colors.bgApp, borderColor: colors.border }]}>
          <Text style={[styles.monthTagText, { color: colors.textSecondary }]}>{shortDateLabel}</Text>
        </View>
      </View>

      {/* Weekday Headers */}
      <View style={styles.weekdayRow}>
        {WEEKDAYS.map((w, idx) => (
          <View key={`wd-${idx}`} style={styles.weekdayCell}>
            <Text style={[styles.weekdayText, { color: colors.textSecondary }]}>{w}</Text>
          </View>
        ))}
      </View>

      {/* 7-Column Calendar Grid */}
      <View style={styles.gridContainer}>
        {calendarCells.map((cell, idx) => {
          if (cell.day === null) {
            return <View key={`empty-${idx}`} style={styles.dayCellEmpty} />;
          }

          const intensityStyle = getCellIntensityStyle(cell.amount, cell.isFuture);
          const isSelected = selectedDateStr === cell.dateKey;

          return (
            <Pressable
              key={cell.dateKey!}
              onPress={() => setSelectedDateStr(isSelected ? null : cell.dateKey)}
              onLongPress={() => {
                if (onLongPressDate) {
                  onLongPressDate(cell.dateKey!);
                } else {
                  setSelectedDateStr(cell.dateKey);
                }
              }}
              style={[
                styles.dayCell,
                intensityStyle,
                isSelected && styles.dayCellSelected,
              ]}
            >
              <Text
                style={[
                  styles.dayNumText,
                  {
                    color: cell.isFuture
                      ? (isDark ? '#475569' : '#94a3b8')
                      : cell.amount > q2
                      ? '#ffffff'
                      : cell.amount > 0
                      ? (isDark ? '#e2e8f0' : '#064e3b')
                      : colors.textPrimary,
                  },
                ]}
              >
                {cell.day}
              </Text>
              {cell.amount > 0 && !cell.isFuture && (
                <Text
                  style={[
                    styles.cellAmountText,
                    {
                      color: cell.amount > q2
                        ? '#ffffff'
                        : isDark
                        ? '#34d399'
                        : '#047857',
                    },
                  ]}
                  numberOfLines={1}
                >
                  {hideBalances ? '•' : formatAdaptiveCardCurrency(cell.amount, true, undefined, true).replace('₹', '')}
                </Text>
              )}
            </Pressable>
          );
        })}
      </View>

      {/* Monthly Data Insights Section (Replaces the bottom carousel) */}
      <View style={[styles.insightsContainer, { borderTopColor: colors.borderDivider || colors.border }]}>
        {/* Row 1: Peak Expense & Zero-Spend Days */}
        <View style={styles.insightsRow}>
          {/* Card 1: Peak Expense with date */}
          <View style={[styles.insightCard, { backgroundColor: colors.bgApp, borderColor: colors.border }]}>
            <View style={styles.insightHeaderRow}>
              <View style={[styles.insightIconDot, { backgroundColor: 'rgba(251, 113, 133, 0.15)' }]}>
                <ArrowUpRight size={12} color="#fb7185" />
              </View>
              <Text style={[styles.insightCardLabel, { color: colors.textSecondary }]}>{COPY.analytics.spendingCalendar.peakExpenseLabel}</Text>
            </View>
            <Text style={[styles.insightCardValue, { color: colors.textPrimary }]}>
              {hideBalances
                ? COPY.common.privacy.maskedAmount
                : maxSpendAmount > 0
                ? formatCurrency(maxSpendAmount, undefined, false)
                : '₹0'}
            </Text>
            <Text style={[styles.insightCardSubtext, { color: colors.textMuted }]} numberOfLines={1}>
              {maxSpendDay
                ? COPY.analytics.spendingCalendar.highestOn(maxSpendDay, monthNames[month])
                : COPY.analytics.spendingCalendar.noSpendLogged}
            </Text>
          </View>

          {/* Card 2: Zero-Spend Days Count */}
          <View style={[styles.insightCard, { backgroundColor: colors.bgApp, borderColor: colors.border }]}>
            <View style={styles.insightHeaderRow}>
              <View style={[styles.insightIconDot, { backgroundColor: 'rgba(52, 211, 153, 0.15)' }]}>
                <Sparkles size={12} color="#34d399" />
              </View>
              <Text style={[styles.insightCardLabel, { color: colors.textSecondary }]}>{COPY.analytics.spendingCalendar.noSpendDaysLabel}</Text>
            </View>
            <Text style={[styles.insightCardValue, { color: '#34d399' }]}>
              {COPY.analytics.spendingCalendar.dayUnit(zeroSpendCount)}
            </Text>
            <Text style={[styles.insightCardSubtext, { color: colors.textMuted }]} numberOfLines={1}>
              {longestZeroStreak > 1
                ? COPY.analytics.spendingCalendar.maxStreak(longestZeroStreak)
                : COPY.analytics.spendingCalendar.cleanDays(zeroSpendCount)}
            </Text>
          </View>
        </View>

        {/* Row 2: Top Spend Day & Weekend vs Weekday Pattern */}
        <View style={styles.insightsRow}>
          {/* Card 3: Top Spend Day of Week */}
          <View style={[styles.insightCard, { backgroundColor: colors.bgApp, borderColor: colors.border }]}>
            <View style={styles.insightHeaderRow}>
              <View style={[styles.insightIconDot, { backgroundColor: 'rgba(167, 139, 250, 0.15)' }]}>
                <CalendarIcon size={12} color="#a78bfa" />
              </View>
              <Text style={[styles.insightCardLabel, { color: colors.textSecondary }]}>{COPY.analytics.spendingCalendar.topSpendDayLabel}</Text>
            </View>
            <Text style={[styles.insightCardValue, { color: colors.textPrimary }]} numberOfLines={1}>
              {topSpendDayName || COPY.analytics.spendingCalendar.none}
            </Text>
            <Text style={[styles.insightCardSubtext, { color: colors.textMuted }]} numberOfLines={1}>
              {topSpendDayName
                ? COPY.analytics.spendingCalendar.shareOfMonthlySpend(topSpendDayShare)
                : COPY.analytics.spendingCalendar.noSpendLogged}
            </Text>
          </View>

          {/* Card 4: Weekend vs Weekday Habit Split */}
          <View style={[styles.insightCard, { backgroundColor: colors.bgApp, borderColor: colors.border }]}>
            <View style={styles.insightHeaderRow}>
              <View style={[styles.insightIconDot, { backgroundColor: 'rgba(56, 189, 248, 0.15)' }]}>
                <Coffee size={12} color="#38bdf8" />
              </View>
              <Text style={[styles.insightCardLabel, { color: colors.textSecondary }]}>{COPY.analytics.spendingCalendar.weekendVsWeekdayLabel}</Text>
            </View>
            <Text style={[styles.insightCardValue, { color: '#38bdf8' }]} numberOfLines={1}>
              {totalMonthExpense === 0
                ? COPY.analytics.spendingCalendar.zeroPctSpent
                : weekendPct >= 50
                ? COPY.analytics.spendingCalendar.weekendPct(weekendPct)
                : COPY.analytics.spendingCalendar.weekdayPct(weekdayPct)}
            </Text>
            <Text style={[styles.insightCardSubtext, { color: colors.textMuted }]} numberOfLines={1}>
              {totalMonthExpense === 0
                ? COPY.analytics.spendingCalendar.noSpendLogged
                : weekendPct >= 50
                ? COPY.analytics.spendingCalendar.heavierWeekends
                : COPY.analytics.spendingCalendar.routineWeekdays}
            </Text>
          </View>
        </View>

        {/* Swipe Hint Footer */}
        <View style={styles.swipeHintRow}>
          <Text style={[styles.swipeHintText, { color: colors.textMuted }]}>
            {COPY.analytics.spendingCalendar.swipeHint}
          </Text>
        </View>
      </View>

      {/* Date Spend Drawer when date cell clicked */}
      {selectedDateStr && (
        <DateSpendDrawer
          visible={!!selectedDateStr}
          onClose={() => setSelectedDateStr(null)}
          dateStr={selectedDateStr}
          transactions={transactions}
          onSelectTransaction={onSelectTransaction}
        />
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
    padding: 16,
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
    backgroundColor: 'rgba(139, 92, 246, 0.15)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  cardTitle: {
    color: '#f8fafc',
    fontSize: 15,
    fontFamily: 'Inter-Bold',
    fontWeight: '700',
    letterSpacing: -0.3,
  },
  monthTag: {
    backgroundColor: '#020617',
    borderRadius: 12,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderWidth: 1,
    borderColor: '#1e293b',
  },
  monthTagText: {
    color: '#cbd5e1',
    fontSize: 12,
    fontFamily: 'JetBrainsMono-Bold',
    fontWeight: '700',
    letterSpacing: 0.2,
  },
  weekdayRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 6,
    paddingHorizontal: 2,
  },
  weekdayCell: {
    width: '13.2%',
    alignItems: 'center',
  },
  weekdayText: {
    color: '#64748b',
    fontSize: 10,
    fontFamily: 'JetBrainsMono-Bold',
  },
  gridContainer: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
  },
  dayCell: {
    width: '13.2%',
    aspectRatio: 1,
    borderRadius: 8,
    borderWidth: 1,
    marginBottom: 6,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 2,
  },
  dayCellEmpty: {
    width: '13.2%',
    aspectRatio: 1,
    marginBottom: 6,
  },
  dayCellSelected: {
    borderColor: '#8b5cf6',
    borderWidth: 2,
  },
  dayNumText: {
    fontSize: 10,
    fontFamily: 'JetBrainsMono-Bold',
  },
  dayNumTextHigh: {
    color: '#ffffff',
    fontWeight: '700',
  },
  cellAmountText: {
    color: '#34d399',
    fontSize: 8,
    fontFamily: 'JetBrainsMono-Bold',
    marginTop: 1,
  },
  insightsContainer: {
    marginTop: 12,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: '#1e293b',
    gap: 8,
  },
  insightsRow: {
    flexDirection: 'row',
    gap: 8,
  },
  insightCard: {
    flex: 1,
    backgroundColor: '#020617',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#1e293b',
    paddingHorizontal: 14,
    paddingVertical: 12,
    justifyContent: 'space-between',
    minHeight: 82,
  },
  insightHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: 6,
  },
  insightIconDot: {
    width: 20,
    height: 20,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  insightCardLabel: {
    color: '#64748b',
    fontSize: 9.5,
    fontFamily: 'Inter-SemiBold',
    fontWeight: '600',
    letterSpacing: 0.5,
  },
  insightCardValue: {
    color: '#f8fafc',
    fontSize: 15,
    fontFamily: 'JetBrainsMono-Bold',
    fontWeight: '700',
    letterSpacing: -0.2,
  },
  insightValueSub: {
    fontSize: 10,
    fontFamily: 'JetBrainsMono-Regular',
    color: '#64748b',
    fontWeight: '400',
  },
  insightCardSubtext: {
    color: '#94a3b8',
    fontSize: 11,
    fontFamily: 'Inter-Regular',
    marginTop: 3,
  },
  swipeHintRow: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingTop: 4,
  },
  swipeHintText: {
    color: '#475569',
    fontSize: 10,
    fontFamily: 'Inter-Medium',
    letterSpacing: 0.2,
  },
});
