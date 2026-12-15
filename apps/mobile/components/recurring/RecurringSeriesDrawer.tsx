import React, { useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import * as Haptics from 'expo-haptics';
import {
  ChevronRight,
  Pencil,
  Repeat,
  Sparkles,
  Trash2,
  TrendingDown,
  TrendingUp,
} from '../icons';
import { DrawerShell } from '../ui/DrawerShell';
import { DrawerHeader } from '../ui/DrawerHeader';
import { ConfirmDeleteModal } from '../common/ConfirmDeleteModal';
import {
  Account,
  Category,
  RecurringSeriesDetail,
  RecurringSeriesWithStats,
  Transaction,
} from '@/domain/models/types';
import { formatCurrency } from '@/domain/engine/moneyUtils';
import { formatDateDDMMYYYY } from '@/domain/engine/dateUtils';
import {
  computeEntryBaselineDiff,
  computeMonthOverMonthDiff,
} from '@/domain/engine/recurringUtils';
import { getEffectiveExpenseAmount } from '@/domain/engine/splitUtils';
import { useTheme } from '@/context/ThemeContext';
import { useToast } from '@/context/ToastContext';
import { useGuardedMutation } from '@/hooks/useGuardedMutation';
import { COPY } from '@/constants/copy';

export interface RecurringSeriesDrawerProps {
  visible: boolean;
  detail: RecurringSeriesDetail | null;
  loading?: boolean;
  categories: Category[];
  accounts: Account[];
  hideBalances?: boolean;
  showBack?: boolean;
  onBack?: () => void;
  onClose: () => void;
  onSelectTransaction: (tx: Transaction) => void;
  onBackfill: (seriesId: string, options?: { idempotencyKey?: string }) => Promise<void>;
  onEditRule?: (series: RecurringSeriesWithStats) => void;
  onDeleteSeries?: (seriesId: string) => Promise<void>;
}

export const RecurringSeriesDrawer: React.FC<RecurringSeriesDrawerProps> = ({
  visible,
  detail,
  loading = false,
  hideBalances = false,
  showBack = false,
  onBack,
  onClose,
  onSelectTransaction,
  onBackfill,
  onEditRule,
  onDeleteSeries,
}) => {
  const { colors, isDark } = useTheme();
  const toast = useToast();

  const [showDeleteModal, setShowDeleteModal] = useState(false);

  const series = detail?.series;
  const transactions = detail?.transactions || [];
  const mom = series
    ? computeMonthOverMonthDiff(series.thisMonthAmount, series.prevMonthAmount)
    : null;

  const maskOrFmt = (paise: number) =>
    hideBalances ? COPY.common.privacy.maskedAmount : formatCurrency(paise, 'INR', 'auto');

  const { execute: runBackfill, isSubmitting: isBackfilling } = useGuardedMutation(
    async ({ idempotencyKey }) => {
      if (!series) return;
      try {
        await onBackfill(series.id, { idempotencyKey });
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
      } catch (err: any) {
        toast.error(err?.message || COPY.recurring.seriesDrawer.toasts.linkFailed, COPY.recurring.screen.scopeTitle);
      }
    },
    { idempotent: true, payloadSignature: series?.id || '' }
  );

  const { execute: runDelete, isSubmitting: isDeleting } = useGuardedMutation(async () => {
    if (!series || !onDeleteSeries) return;
    try {
      await onDeleteSeries(series.id);
      setShowDeleteModal(false);
      toast.success(COPY.recurring.seriesDrawer.toasts.deleted(series.title), COPY.recurring.screen.scopeTitle);
      onClose();
    } catch (err: any) {
      toast.error(err?.message || COPY.recurring.seriesDrawer.toasts.deleteFailed, COPY.recurring.screen.scopeTitle);
    }
  });

  const handleBackfillPress = () => {
    void runBackfill();
  };

  const handleDeleteConfirm = () => {
    void runDelete();
  };

  const subtitle = series
    ? COPY.recurring.seriesDrawer.headerSubtitle(series.allTimeCount, maskOrFmt(series.averageAmount))
    : undefined;

  return (
    <DrawerShell
      visible={visible}
      onClose={onClose}
      height="82%"
      header={
        <DrawerHeader
          title={series?.title || COPY.recurring.seriesDrawer.titleFallback}
          subtitle={subtitle}
          showBack={showBack}
          onBack={onBack}
          onClose={onClose}
          action={
            series ? (
              <View className="flex-row items-center gap-x-2">
                {onEditRule ? (
                  <Pressable
                    onPress={() => onEditRule(series)}
                    style={{ backgroundColor: colors.bgCardSubtle, borderColor: colors.border }}
                    className="size-8 rounded-full border items-center justify-center active:opacity-75"
                    accessibilityRole="button"
                    accessibilityLabel={COPY.recurring.seriesDrawer.editRuleA11y}
                  >
                    <Pencil size={13} color={colors.textSecondary} />
                  </Pressable>
                ) : null}
                {onDeleteSeries ? (
                  <Pressable
                    onPress={() => setShowDeleteModal(true)}
                    style={{
                      backgroundColor: isDark ? 'rgba(244, 63, 94, 0.14)' : '#fff1f2',
                      borderColor: isDark ? 'rgba(244, 63, 94, 0.3)' : '#fecdd3',
                    }}
                    className="size-8 rounded-full border items-center justify-center active:opacity-75"
                    accessibilityRole="button"
                    accessibilityLabel={COPY.recurring.seriesDrawer.deleteSeriesA11y}
                  >
                    <Trash2 size={13} color="#fb7185" />
                  </Pressable>
                ) : null}
              </View>
            ) : undefined
          }
        />
      }
    >
      {loading || !series ? (
        <View className="py-16 items-center justify-center">
          <ActivityIndicator size="small" color={colors.primaryLight} />
        </View>
      ) : (
        <View className="gap-y-4 pb-4">
          {/* Compact Two-Column Cumulative Card */}
          <View
            style={{ backgroundColor: colors.bgCardSubtle, borderColor: colors.border }}
            className="p-4 rounded-2xl border flex-row items-center justify-between"
          >
            <View>
              <Text
                style={{ color: colors.textMuted, fontFamily: 'Inter-Medium' }}
                className="text-[11px] uppercase tracking-wider"
              >
                {COPY.recurring.seriesDrawer.thisMonthLabel}
              </Text>
              <View className="flex-row items-center gap-x-2 mt-0.5">
                <Text
                  style={{ color: colors.textPrimary, fontFamily: 'JetBrainsMono-Bold' }}
                  className="text-2xl"
                >
                  {maskOrFmt(series.thisMonthAmount)}
                </Text>
                {series.prevMonthAmount > 0 && mom && !hideBalances ? (
                  <View className="flex-row items-center gap-x-0.5">
                    {mom.direction === 'up' ? (
                      <TrendingUp size={11} color={colors.expense} />
                    ) : mom.direction === 'down' ? (
                      <TrendingDown size={11} color={colors.income} />
                    ) : null}
                    <Text
                      style={{
                        color:
                          mom.direction === 'up'
                            ? colors.expense
                            : mom.direction === 'down'
                            ? colors.income
                            : colors.textMuted,
                        fontFamily: 'JetBrainsMono-Medium',
                      }}
                      className="text-[11px]"
                    >
                      {mom.deltaPaise >= 0 ? '+' : '−'}
                      {formatCurrency(mom.absDeltaPaise, 'INR', 'auto')}
                    </Text>
                  </View>
                ) : null}
              </View>
            </View>

            <View className="items-end">
              <Text
                style={{ color: colors.textMuted, fontFamily: 'Inter-Medium' }}
                className="text-[11px] uppercase tracking-wider"
              >
                {series.referenceAmount && series.referenceAmount > 0
                  ? COPY.recurring.seriesDrawer.basePrefix(maskOrFmt(series.referenceAmount))
                  : COPY.recurring.seriesDrawer.allTimeLabel}
              </Text>
              <Text
                style={{ color: colors.primaryLight, fontFamily: 'JetBrainsMono-Bold' }}
                className="text-base mt-1"
              >
                {maskOrFmt(series.allTimeAmount)}
              </Text>
            </View>
          </View>

          {/* Subtle Unlinked Keyword Backfill Pill */}
          {detail && detail.unlinkedMatchCount > 0 ? (
            <Pressable
              onPress={handleBackfillPress}
              disabled={isBackfilling}
              style={{
                backgroundColor: colors.primaryBg,
                borderColor: colors.primaryBorder,
              }}
              className="rounded-xl border px-3.5 py-2.5 flex-row items-center justify-between active:opacity-80"
            >
              <View className="flex-row items-center gap-x-2 flex-1 mr-2">
                <Sparkles size={13} color={colors.primaryLight} />
                <Text style={{ color: colors.textPrimary, fontFamily: 'Inter-SemiBold' }} className="text-xs">
                  {COPY.recurring.seriesDrawer.backfillBanner(
                    detail.unlinkedMatchCount,
                    maskOrFmt(detail.unlinkedMatchTotal)
                  )}
                </Text>
              </View>
              {isBackfilling ? (
                <ActivityIndicator size="small" color={colors.primaryLight} />
              ) : (
                <Text style={{ color: colors.primaryLight, fontFamily: 'Inter-Bold' }} className="text-xs">
                  {COPY.recurring.seriesDrawer.linkCta}
                </Text>
              )}
            </Pressable>
          ) : null}

          {/* Flat Entries Feed */}
          {transactions.length === 0 ? (
            <View className="py-10 items-center gap-y-2">
              <Repeat size={22} color={colors.textMuted} />
              <Text style={{ color: colors.textMuted, fontFamily: 'Inter-Medium' }} className="text-xs">
                {COPY.recurring.seriesDrawer.empty}
              </Text>
            </View>
          ) : (
            <View>
              {transactions.map((tx) => {
                const effectiveAmt =
                  tx.type === 'EXPENSE' ? getEffectiveExpenseAmount(tx) : tx.amount;
                const diff = computeEntryBaselineDiff(effectiveAmt, series.referenceAmount);
                return (
                  <Pressable
                    key={tx.id}
                    onPress={() => {
                      Haptics.selectionAsync().catch(() => {});
                      onSelectTransaction(tx);
                    }}
                    style={({ pressed }) => [
                      styles.entryRow,
                      {
                        borderBottomColor: colors.borderDivider,
                        opacity: pressed ? 0.75 : 1,
                      },
                    ]}
                  >
                    <View className="flex-1 mr-3">
                      <Text
                        numberOfLines={1}
                        style={{ color: colors.textPrimary, fontFamily: 'Inter-SemiBold' }}
                        className="text-sm"
                      >
                        {tx.merchantName}
                      </Text>
                      <Text
                        style={{ color: colors.textMuted, fontFamily: 'JetBrainsMono-Medium' }}
                        className="text-[11px] mt-0.5"
                      >
                        {formatDateDDMMYYYY(tx.date)}
                      </Text>
                    </View>

                    <View className="items-end">
                      <View className="flex-row items-center gap-x-1">
                        <Text
                          style={{
                            color: tx.type === 'INCOME' ? colors.income : colors.textPrimary,
                            fontFamily: 'JetBrainsMono-Bold',
                          }}
                          className="text-sm"
                        >
                          {maskOrFmt(effectiveAmt)}
                        </Text>
                        <ChevronRight size={12} color={colors.textMuted} />
                      </View>

                      {diff.hasReference && diff.relation !== 'equal' && !hideBalances ? (
                        <Text
                          style={{
                            color: diff.relation === 'higher' ? colors.expense : colors.income,
                            fontFamily: 'JetBrainsMono-Medium',
                          }}
                          className="text-[10px] mt-0.5"
                        >
                          {diff.relation === 'higher' ? '+' : '−'}
                          {formatCurrency(diff.absDeltaPaise, 'INR', 'auto')}
                        </Text>
                      ) : null}
                    </View>
                  </Pressable>
                );
              })}
            </View>
          )}
        </View>
      )}

      <ConfirmDeleteModal
        visible={showDeleteModal}
        title={COPY.recurring.seriesDrawer.deleteModal.title(series?.title)}
        description={COPY.recurring.seriesDrawer.deleteModal.description}
        confirmLabel={COPY.recurring.seriesDrawer.deleteModal.confirmLabel}
        isLoading={isDeleting}
        onCancel={() => setShowDeleteModal(false)}
        onConfirm={handleDeleteConfirm}
      />
    </DrawerShell>
  );
};

const styles = StyleSheet.create({
  entryRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
});
