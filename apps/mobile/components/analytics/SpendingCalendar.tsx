import React, { useState, useEffect, useRef } from 'react';
import { View, Text, Pressable, StyleSheet } from 'react-native';
import { Calendar as CalendarIcon, ChevronLeft, ChevronRight } from '../icons';
import { IntegerMoney } from '@/domain/models/types';
import { formatCurrency, formatAdaptiveCardCurrency } from '@/domain/engine/moneyUtils';
import { formatDateDDMMYYYY } from '@/domain/engine/dateUtils';
import { DateSpendDrawer } from './DateSpendDrawer';

interface SpendingCalendarProps {
  year: number;
  month: number; // 0-indexed (0 = Jan, 11 = Dec)
  dailySpending: Map<string, IntegerMoney>;
  hideBalances?: boolean;
  onLongPressDate?: (dateStr: string) => void;
  onPrevMonth?: () => void;
  onNextMonth?: () => void;
}

export const SpendingCalendar: React.FC<SpendingCalendarProps> = ({
  year,
  month,
  dailySpending,
  hideBalances = false,
  onLongPressDate,
  onPrevMonth,
  onNextMonth,
}) => {
  const [selectedDateStr, setSelectedDateStr] = useState<string | null>(null);
  const [carouselIndex, setCarouselIndex] = useState(0);
  const [isPaused, setIsPaused] = useState(false);

  // Calendar Geometry
  const firstDayOfMonth = new Date(year, month, 1);
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const startDayOfWeek = (firstDayOfMonth.getDay() + 6) % 7; // Monday = 0, Sunday = 6

  const today = new Date();
  const isCurrentMonth = today.getFullYear() === year && today.getMonth() === month;
  const currentDay = today.getDate();

  // Compute stats and quartiles for past days
  const pastDaySpends: number[] = [];
  let zeroSpendCount = 0;
  let weekdayTotal = 0;
  let weekdayCount = 0;
  let weekendTotal = 0;
  let weekendCount = 0;

  for (let d = 1; d <= daysInMonth; d++) {
    const isFuture = isCurrentMonth && d > currentDay;
    if (isFuture) continue;

    const dateKey = `${year}-${String(month + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
    const amount = dailySpending.get(dateKey) || 0;

    const dayOfWeek = (startDayOfWeek + d - 1) % 7;
    const isWeekend = dayOfWeek === 5 || dayOfWeek === 6;

    if (amount === 0) {
      zeroSpendCount++;
    } else {
      pastDaySpends.push(amount);
    }

    if (isWeekend) {
      weekendTotal += amount;
      weekendCount++;
    } else {
      weekdayTotal += amount;
      weekdayCount++;
    }
  }

  pastDaySpends.sort((a, b) => a - b);
  const q1 = pastDaySpends.length > 0 ? pastDaySpends[Math.floor(pastDaySpends.length * 0.25)] : 0;
  const q2 = pastDaySpends.length > 0 ? pastDaySpends[Math.floor(pastDaySpends.length * 0.6)] : 0;

  const weekdayRupees = weekdayCount > 0 ? Math.ceil(weekdayTotal / 100 / weekdayCount) : 0;
  const weekendRupees = weekendCount > 0 ? Math.ceil(weekendTotal / 100 / weekendCount) : 0;
  const totalPastDays = weekdayCount + weekendCount;
  const dailyRupees = totalPastDays > 0 ? Math.ceil((weekdayTotal + weekendTotal) / 100 / totalPastDays) : 0;

  const weekdayAvg = weekdayRupees * 100;
  const weekendAvg = weekendRupees * 100;
  const dailyAvg = dailyRupees * 100;

  const WEEKDAYS = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];

  const monthNames = [
    'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
    'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec',
  ];
  const monthLabel = `${monthNames[month]} ${year}`;

  const baseSlides = [
    {
      id: 'daily',
      label: 'Daily Avg',
      color: '#c4b5fd',
      value: hideBalances ? '••••' : formatCurrency(dailyAvg, undefined, false),
    },
    {
      id: 'weekday',
      label: 'Weekday Avg',
      color: '#8b5cf6',
      value: hideBalances ? '••••' : formatCurrency(weekdayAvg, undefined, false),
    },
    {
      id: 'weekend',
      label: 'Weekend Avg',
      color: '#f59e0b',
      value: hideBalances ? '••••' : formatCurrency(weekendAvg, undefined, false),
    },
  ];

  useEffect(() => {
    if (isPaused) return;
    const interval = setInterval(() => {
      setCarouselIndex((prev) => (prev + 1) % baseSlides.length);
    }, 4000);
    return () => clearInterval(interval);
  }, [isPaused, baseSlides.length]);

  const activeSlide = baseSlides[carouselIndex];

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
      return { backgroundColor: 'rgba(15, 23, 42, 0.3)', borderColor: 'rgba(30, 41, 59, 0.3)', opacity: 0.35 };
    }
    if (amount === 0) {
      return { backgroundColor: 'rgba(2, 6, 23, 0.45)', borderColor: 'rgba(30, 41, 59, 0.5)' };
    }
    if (amount <= q1) {
      return { backgroundColor: 'rgba(16, 185, 129, 0.12)', borderColor: 'rgba(16, 185, 129, 0.25)' };
    }
    if (amount <= q2) {
      return { backgroundColor: 'rgba(16, 185, 129, 0.25)', borderColor: 'rgba(16, 185, 129, 0.45)' };
    }
    return { backgroundColor: 'rgba(16, 185, 129, 0.65)', borderColor: '#34d399' };
  };

  return (
    <View
      style={styles.cardContainer}
      onTouchStart={() => setIsPaused(true)}
      onTouchEnd={() => setIsPaused(false)}
    >
      {/* Header with Month Navigation */}
      <View style={styles.cardHeader}>
        <View style={styles.headerTitleRow}>
          <View style={styles.headerIconWrapper}>
            <CalendarIcon size={16} color="#8b5cf6" />
          </View>
          <Text style={styles.cardTitle}>Spending Calendar</Text>
        </View>

        <View style={styles.monthSwitcher}>
          <Pressable onPress={onPrevMonth} style={styles.navArrow} hitSlop={8}>
            <ChevronLeft size={16} color="#94a3b8" />
          </Pressable>
          <Text style={styles.monthLabelText}>{monthLabel}</Text>
          <Pressable onPress={onNextMonth} style={styles.navArrow} hitSlop={8}>
            <ChevronRight size={16} color="#94a3b8" />
          </Pressable>
        </View>
      </View>

      {/* Weekday Headers */}
      <View style={styles.weekdayRow}>
        {WEEKDAYS.map((w, idx) => (
          <View key={`wd-${idx}`} style={styles.weekdayCell}>
            <Text style={styles.weekdayText}>{w}</Text>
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
                  cell.amount > q2 && !cell.isFuture ? styles.dayNumTextHigh : undefined,
                ]}
              >
                {cell.day}
              </Text>
              {cell.amount > 0 && !cell.isFuture && (
                <Text style={styles.cellAmountText} numberOfLines={1}>
                  {hideBalances ? '•' : formatAdaptiveCardCurrency(cell.amount, true, undefined, true).replace('₹', '')}
                </Text>
              )}
            </Pressable>
          );
        })}
      </View>

      {/* 3-Slide Cycling Averages Carousel Footer */}
      <Pressable
        onPress={() => setCarouselIndex((prev) => (prev + 1) % baseSlides.length)}
        style={styles.carouselFooter}
      >
        <View style={styles.carouselInfoLeft}>
          <View style={styles.carouselIndicators}>
            {baseSlides.map((_, idx) => (
              <View
                key={`ind-${idx}`}
                style={[
                  styles.dotIndicator,
                  carouselIndex === idx ? styles.dotIndicatorActive : undefined,
                ]}
              />
            ))}
          </View>
          <Text style={styles.carouselLabel}>{activeSlide.label}</Text>
        </View>

        <Text style={[styles.carouselValue, { color: activeSlide.color }]}>
          {activeSlide.value}
        </Text>
      </Pressable>

      {/* Date Spend Drawer when date cell clicked */}
      {selectedDateStr && (
        <DateSpendDrawer
          visible={!!selectedDateStr}
          onClose={() => setSelectedDateStr(null)}
          dateStr={selectedDateStr}
          transactions={[]}
        />
      )}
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
    fontWeight: '700',
    letterSpacing: -0.3,
  },
  monthSwitcher: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#020617',
    borderRadius: 12,
    paddingHorizontal: 6,
    paddingVertical: 3,
    borderWidth: 1,
    borderColor: '#1e293b',
    gap: 6,
  },
  navArrow: {
    padding: 2,
  },
  monthLabelText: {
    color: '#cbd5e1',
    fontSize: 11,
    fontFamily: 'JetBrainsMono-Bold',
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
    color: '#cbd5e1',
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
  carouselFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#020617',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#1e293b',
    paddingHorizontal: 14,
    paddingVertical: 10,
    marginTop: 10,
  },
  carouselInfoLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  carouselIndicators: {
    flexDirection: 'row',
    gap: 4,
  },
  dotIndicator: {
    width: 5,
    height: 5,
    borderRadius: 2.5,
    backgroundColor: '#334155',
  },
  dotIndicatorActive: {
    backgroundColor: '#8b5cf6',
    width: 12,
  },
  carouselLabel: {
    color: '#94a3b8',
    fontSize: 11,
    fontWeight: '600',
  },
  carouselValue: {
    fontSize: 13,
    fontWeight: '700',
    fontFamily: 'JetBrainsMono-Bold',
  },
});
