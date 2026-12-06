import React from 'react';
import { View, Text, Modal, Pressable, ScrollView, StyleSheet } from 'react-native';
import { Calendar, ChevronRight, TrendingUp, X } from '../icons';
import { Category, Transaction } from '@/domain/models/types';
import { formatCurrency } from '@/domain/engine/moneyUtils';
import { getEffectiveExpenseAmount } from '@/domain/engine/splitUtils';
import { formatDateDDMMYYYY, toLocalYMD } from '@/domain/engine/dateUtils';
import { useTheme } from '../../context/ThemeContext';
import { usePrivacy } from '../../context/PrivacyContext';
import { commonDrawerStyles } from '../ui/DrawerShell';
import { COPY } from '@/constants/copy';

export interface VelocityDayPoint {
  day: number;
  dateStr: string;
  isoDate?: string;
  cumulative: number;
  daily: number;
}

export interface VelocitySpendDrawerProps {
  visible: boolean;
  onClose: () => void;
  dayPoint: VelocityDayPoint | null;
  transactions: Transaction[];
  categories?: Category[];
  periodStart?: Date;
  onSelectTransaction?: (tx: Transaction) => void;
}

function parseLocalDate(isoOrDateStr: string): Date | null {
  const ymd = toLocalYMD(isoOrDateStr);
  if (!ymd) return null;
  const [y, m, d] = ymd.split('-').map(Number);
  if (!y || !m || !d) return null;
  return new Date(y, m - 1, d);
}

function formatDayMonthShort(date: Date): string {
  return date.toLocaleDateString('en-IN', { day: '2-digit', month: 'short' });
}

function formatReadableHeaderDate(isoOrDateStr: string): string {
  const parsed = parseLocalDate(isoOrDateStr);
  if (!parsed) return formatDateDDMMYYYY(isoOrDateStr);
  return parsed.toLocaleDateString('en-IN', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

export const VelocitySpendDrawer: React.FC<VelocitySpendDrawerProps> = ({
  visible,
  onClose,
  dayPoint,
  transactions,
  categories,
  periodStart,
  onSelectTransaction,
}) => {
  const { colors } = useTheme();
  const { hideBalances } = usePrivacy();

  const categoryNameMap = React.useMemo(() => {
    const map = new Map<string, string>();
    categories?.forEach((c) => map.set(c.id, c.name));
    return map;
  }, [categories]);

  const dayTxList = React.useMemo(() => {
    if (!visible || !dayPoint) return [];
    const targetYMD = dayPoint.isoDate || toLocalYMD(dayPoint.dateStr);
    if (!targetYMD) return [];
    return transactions.filter(
      (tx) =>
        tx.type === 'EXPENSE' &&
        getEffectiveExpenseAmount(tx) > 0 &&
        toLocalYMD(tx.date) === targetYMD
    );
  }, [visible, dayPoint, transactions]);

  const rawDate = dayPoint ? dayPoint.isoDate || dayPoint.dateStr : '';
  const parsedDayDate = rawDate ? parseLocalDate(rawDate) : null;
  const headerDateLabel = rawDate ? formatReadableHeaderDate(rawDate) : '';
  const shortDayLabel = parsedDayDate ? formatDayMonthShort(parsedDayDate) : rawDate;
  const rangeLabel =
    periodStart && parsedDayDate
      ? `${formatDayMonthShort(periodStart)} – ${shortDayLabel}`
      : COPY.analytics.dailyBurnDrawer.throughDate(shortDayLabel);

  const priorDaysSpend = dayPoint ? Math.max(0, dayPoint.cumulative - dayPoint.daily) : 0;

  return (
    <Modal visible={visible} animationType="slide" transparent onRequestClose={onClose}>
      <View style={[styles.backdrop, { backgroundColor: colors.modalBackdrop }]}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} />
        <View style={[styles.sheetContainer, { backgroundColor: colors.bgCard, borderColor: colors.border }]}>
          {/* Pull Handle */}
          <View style={{ backgroundColor: colors.borderSubtle }} className="w-9 h-1 rounded-full mx-auto my-2.5" />

          {/* Header */}
          <View
            style={{ borderBottomColor: colors.borderDivider }}
            className="px-5 pb-3.5 pt-1 border-b flex-row items-center justify-between"
          >
            <View className="flex-1 mr-3">
              <View className="flex-row items-center gap-x-2">
                <Text style={{ color: colors.textPrimary }} className="text-lg font-bold font-sans">
                  {COPY.analytics.dailyBurnDrawer.title}
                </Text>
                {dayPoint ? (
                  <View
                    style={{
                      backgroundColor: colors.primaryBg,
                      borderColor: colors.primaryBorder,
                    }}
                    className="px-2 py-0.5 rounded-full border"
                  >
                    <Text
                      style={{ color: colors.primaryLight }}
                      className="text-[10px] font-mono font-bold"
                    >
                      {COPY.analytics.dailyBurnDrawer.dayBadge(dayPoint.day)}
                    </Text>
                  </View>
                ) : null}
              </View>
              <Text style={{ color: colors.textSecondary }} className="text-xs font-sans mt-0.5">
                {headerDateLabel}
              </Text>
            </View>

            <Pressable
              onPress={onClose}
              hitSlop={8}
              accessibilityRole="button"
              accessibilityLabel={COPY.analytics.dailyBurnDrawer.closeA11y}
              style={{ backgroundColor: colors.bgCardSubtle, borderColor: colors.border }}
              className="size-8 rounded-full border items-center justify-center active:scale-95"
            >
              <X size={15} color={colors.textSecondary} />
            </Pressable>
          </View>

          {/* Summary Cards + Stacked Period Contribution Bar */}
          {dayPoint && (
            <View style={{ borderBottomColor: colors.borderDivider }} className="p-4 gap-y-3 border-b">
              <View className="flex-row gap-x-3">
                {/* Spent This Day */}
                <View
                  style={{ backgroundColor: colors.bgCardSubtle, borderColor: colors.border }}
                  className="flex-1 p-3.5 rounded-2xl border"
                >
                  <View className="flex-row items-center gap-x-1.5">
                    <Calendar size={12} color="#fb7185" />
                    <Text
                      style={{ color: colors.textSecondary }}
                      className="text-[11px] font-sans font-semibold uppercase tracking-wider"
                      numberOfLines={1}
                    >
                      {COPY.analytics.dailyBurnDrawer.onDayLabel(shortDayLabel)}
                    </Text>
                  </View>
                  <Text className="text-rose-400 font-mono text-xl font-bold mt-1">
                    {hideBalances ? COPY.common.privacy.maskedAmount : formatCurrency(dayPoint.daily)}
                  </Text>
                  <Text style={{ color: colors.textMuted }} className="text-[11px] font-sans mt-1" numberOfLines={1}>
                    {COPY.analytics.dailyBurnDrawer.expenseCount(dayTxList.length)}
                  </Text>
                </View>

                {/* Running Period Total */}
                <View
                  style={{ backgroundColor: colors.bgCardSubtle, borderColor: colors.border }}
                  className="flex-1 p-3.5 rounded-2xl border"
                >
                  <View className="flex-row items-center gap-x-1.5">
                    <TrendingUp size={12} color={colors.primaryLight} />
                    <Text
                      style={{ color: colors.textSecondary }}
                      className="text-[11px] font-sans font-semibold uppercase tracking-wider"
                      numberOfLines={1}
                    >
                      {COPY.analytics.dailyBurnDrawer.runningTotalLabel}
                    </Text>
                  </View>
                  <Text style={{ color: colors.primaryLight }} className="font-mono text-xl font-bold mt-1">
                    {hideBalances ? COPY.common.privacy.maskedAmount : formatCurrency(dayPoint.cumulative)}
                  </Text>
                  <Text style={{ color: colors.textMuted }} className="text-[11px] font-sans mt-1" numberOfLines={1}>
                    {rangeLabel}
                  </Text>
                </View>
              </View>

              {/* Visual Stacked Breakdown Bar (Prior Days vs Selected Day) */}
              {!hideBalances && dayPoint.cumulative > 0 ? (
                <View
                  style={{ backgroundColor: colors.bgApp, borderColor: colors.border }}
                  className="px-3.5 py-2.5 rounded-xl border gap-y-2"
                >
                  <View
                    style={{ backgroundColor: colors.bgCardSubtle }}
                    className="h-2 w-full rounded-full overflow-hidden flex-row"
                  >
                    {priorDaysSpend > 0 ? (
                      <View
                        style={{
                          flex: priorDaysSpend,
                          minWidth: 4,
                          backgroundColor: colors.primary,
                        }}
                        className="h-full"
                      />
                    ) : null}
                    {dayPoint.daily > 0 ? (
                      <View
                        style={{
                          flex: dayPoint.daily,
                          minWidth: 4,
                          backgroundColor: '#fb7185',
                        }}
                        className="h-full"
                      />
                    ) : null}
                  </View>

                  <View className="flex-row items-center justify-between gap-x-2">
                    <View className="flex-row items-center gap-x-1.5 flex-1">
                      <View
                        style={{ backgroundColor: colors.primary }}
                        className="size-2 rounded-full"
                      />
                      <Text
                        style={{ color: colors.textSecondary }}
                        className="text-[11px] font-sans"
                        numberOfLines={1}
                      >
                        {COPY.analytics.dailyBurnDrawer.priorDaysPrefix}
                        <Text style={{ color: colors.textPrimary }} className="font-mono font-semibold">
                          {formatCurrency(priorDaysSpend)}
                        </Text>
                      </Text>
                    </View>

                    <View className="flex-row items-center gap-x-1.5">
                      <View style={{ backgroundColor: '#fb7185' }} className="size-2 rounded-full" />
                      <Text style={{ color: colors.textSecondary }} className="text-[11px] font-sans" numberOfLines={1}>
                        {shortDayLabel}{' '}
                        <Text className="text-rose-400 font-mono font-semibold">
                          {formatCurrency(dayPoint.daily)}
                        </Text>
                      </Text>
                    </View>
                  </View>
                </View>
              ) : null}
            </View>
          )}

          {/* Transactions Feed */}
          <ScrollView className="flex-1" contentContainerStyle={{ padding: 16, gap: 10 }}>
            {dayPoint ? (
              <View className="flex-row items-center justify-between px-1 pb-0.5">
                <Text
                  style={{ color: colors.textMuted }}
                  className="text-[10px] font-sans font-bold uppercase tracking-widest"
                >
                  {COPY.analytics.dailyBurnDrawer.expensesSectionTitle(shortDayLabel)}
                </Text>
                {dayTxList.length > 0 ? (
                  <Text style={{ color: colors.textMuted }} className="text-[11px] font-mono">
                    {COPY.analytics.dailyBurnDrawer.itemCount(dayTxList.length)}
                  </Text>
                ) : null}
              </View>
            ) : null}

            {dayTxList.length === 0 ? (
              <View className="items-center justify-center py-12">
                <TrendingUp size={32} color={colors.textMuted} />
                <Text style={{ color: colors.textSecondary }} className="text-sm font-medium font-sans mt-3">
                  {COPY.analytics.dailyBurnDrawer.emptyState(shortDayLabel)}
                </Text>
              </View>
            ) : (
              dayTxList.map((tx) => (
                <Pressable
                  key={tx.id}
                  onPress={() => onSelectTransaction?.(tx)}
                  style={{ backgroundColor: colors.bgCardSubtle, borderColor: colors.border }}
                  className="px-4 py-3.5 rounded-2xl border flex-row items-center justify-between active:opacity-75"
                >
                  <View className="flex-1 mr-3">
                    <Text style={{ color: colors.textPrimary }} className="font-semibold text-sm font-sans" numberOfLines={1}>
                      {tx.merchantName}
                    </Text>
                    <Text style={{ color: colors.textSecondary }} className="text-xs font-sans mt-0.5" numberOfLines={1}>
                      {categoryNameMap.get(tx.categoryId) || COPY.analytics.dailyBurnDrawer.uncategorized}
                    </Text>
                  </View>
                  <View className="flex-row items-center gap-x-2">
                    <Text style={{ color: colors.textPrimary }} className="font-mono text-sm font-bold">
                      {hideBalances ? COPY.common.privacy.maskedAmount : formatCurrency(getEffectiveExpenseAmount(tx))}
                    </Text>
                    {onSelectTransaction ? <ChevronRight size={14} color={colors.textMuted} /> : null}
                  </View>
                </Pressable>
              ))
            )}
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  backdrop: commonDrawerStyles.backdrop,
  sheetContainer: {
    ...commonDrawerStyles.sheetContainer,
    height: '80%',
    flexDirection: 'column',
  },
});
