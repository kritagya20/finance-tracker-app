import React, { useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Platform,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  View,
} from 'react-native';
import * as Haptics from 'expo-haptics';
import { Check, Trash2 } from '../icons';
import { DrawerShell } from '../ui/DrawerShell';
import { DrawerHeader } from '../ui/DrawerHeader';
import { ToggleSwitch } from '../ui/ToggleSwitch';
import { ConfirmDeleteModal } from '../common/ConfirmDeleteModal';
import {
  Account,
  Category,
  RecurringFrequency,
  RecurringSeriesKind,
  RecurringSeriesWithStats,
  TransactionType,
} from '@/domain/models/types';
import {
  CreateRecurringSeriesPayload,
  UpdateRecurringSeriesPayload,
} from '@/services/contracts/IFinanceRepository';
import { useTheme } from '@/context/ThemeContext';
import { useToast } from '@/context/ToastContext';
import { useFormDirtyState, useGuardedMutation } from '@/hooks/useGuardedMutation';
import { COPY } from '@/constants/copy';

export interface RecurringRuleDrawerProps {
  visible: boolean;
  editingSeries?: RecurringSeriesWithStats | null;
  categories: Category[];
  accounts: Account[];
  showBack?: boolean;
  onBack?: () => void;
  onClose: () => void;
  onSave: (
    payload: CreateRecurringSeriesPayload | UpdateRecurringSeriesPayload,
    seriesId?: string,
    options?: { idempotencyKey?: string }
  ) => Promise<void>;
  onDelete?: (seriesId: string) => Promise<void>;
}

const FREQUENCIES: Array<{ id: RecurringFrequency; label: string }> = [
  { id: 'MONTHLY', label: COPY.recurring.ruleDrawer.frequencies.monthly },
  { id: 'WEEKLY', label: COPY.recurring.ruleDrawer.frequencies.weekly },
  { id: 'QUARTERLY', label: COPY.recurring.ruleDrawer.frequencies.quarterly },
  { id: 'YEARLY', label: COPY.recurring.ruleDrawer.frequencies.yearly },
];

export const RecurringRuleDrawer: React.FC<RecurringRuleDrawerProps> = ({
  visible,
  editingSeries,
  categories,
  accounts,
  showBack = false,
  onBack,
  onClose,
  onSave,
  onDelete,
}) => {
  const { colors, isDark } = useTheme();
  const toast = useToast();

  const [title, setTitle] = useState('');
  const [seriesKind, setSeriesKind] = useState<RecurringSeriesKind>('TRACKED_GROUP');
  const [txType, setTxType] = useState<TransactionType>('EXPENSE');
  const [defaultCategoryId, setDefaultCategoryId] = useState<string | undefined>(undefined);
  const [defaultAccountId, setDefaultAccountId] = useState<string | undefined>(undefined);
  const [referenceAmountStr, setReferenceAmountStr] = useState('');
  const [keywordsText, setKeywordsText] = useState('');
  const [groupInFeed, setGroupInFeed] = useState(true);
  const [frequency, setFrequency] = useState<RecurringFrequency>('MONTHLY');
  const [dayOfMonthStr, setDayOfMonthStr] = useState('');
  const [remindWhenDue, setRemindWhenDue] = useState(false);
  const [autoBackfill, setAutoBackfill] = useState(true);

  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [titleError, setTitleError] = useState('');
  const [dayError, setDayError] = useState('');

  useEffect(() => {
    if (!visible) return;
    setTitleError('');
    setDayError('');
    if (editingSeries) {
      setTitle(editingSeries.title);
      setSeriesKind(editingSeries.seriesKind);
      setTxType(editingSeries.type || 'EXPENSE');
      setDefaultCategoryId(editingSeries.defaultCategoryId);
      setDefaultAccountId(editingSeries.defaultAccountId);
      setReferenceAmountStr(
        editingSeries.referenceAmount && editingSeries.referenceAmount > 0
          ? String(editingSeries.referenceAmount / 100)
          : ''
      );
      setKeywordsText((editingSeries.matchKeywords || []).join(', '));
      setGroupInFeed(editingSeries.groupInFeed);
      setFrequency(editingSeries.frequency || 'MONTHLY');
      setDayOfMonthStr(editingSeries.dayOfMonth ? String(editingSeries.dayOfMonth) : '');
      setRemindWhenDue(Boolean(editingSeries.remindWhenDue));
      setAutoBackfill(false);
    } else {
      setTitle('');
      setSeriesKind('TRACKED_GROUP');
      setTxType('EXPENSE');
      setDefaultCategoryId(undefined);
      setDefaultAccountId(undefined);
      setReferenceAmountStr('');
      setKeywordsText('');
      setGroupInFeed(true);
      setFrequency('MONTHLY');
      setDayOfMonthStr('');
      setRemindWhenDue(false);
      setAutoBackfill(true);
    }
    setShowDeleteConfirm(false);
  }, [visible, editingSeries]);

  const parsedKeywords = useMemo(() => {
    const seen = new Set<string>();
    const items: string[] = [];
    for (const part of keywordsText.split(',')) {
      const clean = part.trim();
      const lower = clean.toLowerCase();
      if (clean && !seen.has(lower)) {
        seen.add(lower);
        items.push(clean);
      }
    }
    return items;
  }, [keywordsText]);

  const filteredCategories = useMemo(
    () =>
      categories.filter((c) => (txType === 'INCOME' ? Boolean(c.isIncome) : !c.isIncome)),
    [categories, txType]
  );

  const handleKindChange = (nextKind: RecurringSeriesKind) => {
    Haptics.selectionAsync().catch(() => {});
    setSeriesKind(nextKind);
    if (!editingSeries) {
      setGroupInFeed(nextKind === 'TRACKED_GROUP');
    }
  };

  const parsedRefAmount = parseFloat(referenceAmountStr.trim());
  const currentRefPaise =
    Number.isFinite(parsedRefAmount) && parsedRefAmount > 0
      ? Math.round(parsedRefAmount * 100)
      : undefined;

  const baselineSnapshot = useMemo(() => {
    if (!editingSeries) return null;
    return {
      title: editingSeries.title || '',
      seriesKind: editingSeries.seriesKind,
      txType: editingSeries.type || 'EXPENSE',
      defaultCategoryId: editingSeries.defaultCategoryId || '',
      defaultAccountId: editingSeries.defaultAccountId || '',
      referenceAmount: editingSeries.referenceAmount && editingSeries.referenceAmount > 0 ? editingSeries.referenceAmount : 0,
      matchKeywords: editingSeries.matchKeywords || [],
      groupInFeed: editingSeries.groupInFeed,
      frequency: editingSeries.frequency || 'MONTHLY',
      dayOfMonth: editingSeries.dayOfMonth ? String(editingSeries.dayOfMonth) : '',
      remindWhenDue: Boolean(editingSeries.remindWhenDue),
    };
  }, [editingSeries]);

  const currentSnapshot = useMemo(
    () => ({
      title,
      seriesKind,
      txType,
      defaultCategoryId: defaultCategoryId || '',
      defaultAccountId: defaultAccountId || '',
      referenceAmount: currentRefPaise ?? 0,
      matchKeywords: parsedKeywords,
      groupInFeed,
      frequency,
      dayOfMonth: dayOfMonthStr.trim(),
      remindWhenDue,
    }),
    [
      title,
      seriesKind,
      txType,
      defaultCategoryId,
      defaultAccountId,
      currentRefPaise,
      parsedKeywords,
      groupInFeed,
      frequency,
      dayOfMonthStr,
      remindWhenDue,
    ]
  );

  const { isDirty } = useFormDirtyState(baselineSnapshot, currentSnapshot);
  const payloadSignature = useMemo(() => JSON.stringify(currentSnapshot), [currentSnapshot]);

  const { execute: runSubmit, isSubmitting: isSaving } = useGuardedMutation(
    async ({ idempotencyKey }) => {
      const trimmedTitle = title.trim();
      if (!trimmedTitle) {
        setTitleError(COPY.recurring.ruleDrawer.validation.nameRequired);
        return;
      }
      setTitleError('');

      let dayOfMonth: number | undefined;
      if (seriesKind === 'SCHEDULED_BILL' && dayOfMonthStr.trim()) {
        const parsedDay = parseInt(dayOfMonthStr.trim(), 10);
        if (!Number.isFinite(parsedDay) || parsedDay < 1 || parsedDay > 31) {
          setDayError(COPY.recurring.ruleDrawer.validation.dayRange);
          return;
        }
        dayOfMonth = parsedDay;
      }
      setDayError('');

      try {
        if (editingSeries) {
          const updates: UpdateRecurringSeriesPayload = {
            title: trimmedTitle,
            seriesKind,
            type: txType,
            defaultCategoryId: defaultCategoryId ?? null,
            defaultAccountId: defaultAccountId ?? null,
            referenceAmount: currentRefPaise ?? null,
            matchKeywords: parsedKeywords,
            groupInFeed,
            frequency: seriesKind === 'SCHEDULED_BILL' ? frequency : undefined,
            dayOfMonth,
            remindWhenDue: seriesKind === 'SCHEDULED_BILL' ? remindWhenDue : false,
          };
          await onSave(updates, editingSeries.id);
        } else {
          const payload: CreateRecurringSeriesPayload = {
            title: trimmedTitle,
            seriesKind,
            type: txType,
            defaultCategoryId,
            defaultAccountId,
            referenceAmount: currentRefPaise,
            matchKeywords: parsedKeywords,
            groupInFeed,
            frequency: seriesKind === 'SCHEDULED_BILL' ? frequency : undefined,
            dayOfMonth,
            remindWhenDue: seriesKind === 'SCHEDULED_BILL' ? remindWhenDue : false,
            autoBackfill: autoBackfill && parsedKeywords.length > 0,
          };
          await onSave(payload, undefined, { idempotencyKey });
        }
        onClose();
      } catch (err: any) {
        toast.error(err?.message || COPY.recurring.ruleDrawer.toasts.saveFailed, COPY.recurring.screen.scopeTitle);
      }
    },
    {
      idempotent: !editingSeries,
      isDirty: editingSeries ? isDirty : true,
      payloadSignature,
    }
  );

  const { execute: runDelete, isSubmitting: isDeleting } = useGuardedMutation(async () => {
    if (!editingSeries || !onDelete) return;
    try {
      await onDelete(editingSeries.id);
      setShowDeleteConfirm(false);
      toast.success(COPY.recurring.ruleDrawer.toasts.removed(editingSeries.title), COPY.recurring.screen.scopeTitle);
      onClose();
    } catch (err: any) {
      toast.error(err?.message || COPY.recurring.ruleDrawer.toasts.deleteFailed, COPY.recurring.screen.scopeTitle);
    }
  });

  const handleSubmit = () => {
    void runSubmit();
  };

  const handleConfirmDelete = () => {
    void runDelete();
  };

  return (
    <DrawerShell
      visible={visible}
      onClose={onClose}
      height="82%"
      header={
        <DrawerHeader
          title={editingSeries ? COPY.recurring.ruleDrawer.editTitle : COPY.recurring.ruleDrawer.newTitle}
          showBack={showBack}
          onBack={onBack}
          onClose={onClose}
          action={
            editingSeries && onDelete ? (
              <Pressable
                onPress={() => setShowDeleteConfirm(true)}
                style={{
                  backgroundColor: isDark ? 'rgba(244, 63, 94, 0.14)' : '#fff1f2',
                  borderColor: isDark ? 'rgba(244, 63, 94, 0.3)' : '#fecdd3',
                }}
                className="size-8 rounded-full border items-center justify-center active:opacity-75"
                accessibilityRole="button"
                accessibilityLabel={COPY.recurring.ruleDrawer.deleteSeriesA11y}
              >
                <Trash2 size={14} color="#fb7185" />
              </Pressable>
            ) : undefined
          }
        />
      }
      footer={
        <View className="flex-row gap-x-2.5">
          <Pressable
            onPress={onClose}
            disabled={isSaving}
            style={{ backgroundColor: colors.bgCardSubtle, borderColor: colors.border }}
            className="flex-1 h-11 rounded-2xl border items-center justify-center active:opacity-80"
          >
            <Text style={{ color: colors.textSecondary, fontFamily: 'Inter-SemiBold' }} className="text-sm">
              {COPY.common.actions.cancel}
            </Text>
          </Pressable>
          <Pressable
            onPress={handleSubmit}
            disabled={isSaving || !title.trim() || (Boolean(editingSeries) && !isDirty)}
            style={{
              backgroundColor: colors.primary,
              opacity: isSaving || !title.trim() || (Boolean(editingSeries) && !isDirty) ? 0.5 : 1,
            }}
            className="flex-[2] h-11 rounded-2xl flex-row items-center justify-center gap-x-2 active:scale-[0.98]"
          >
            {isSaving ? (
              <ActivityIndicator size="small" color="#ffffff" />
            ) : (
              <>
                <Check size={15} color="#ffffff" />
                <Text style={{ color: '#ffffff', fontFamily: 'Inter-Bold' }} className="text-sm">
                  {editingSeries ? COPY.common.actions.save : COPY.recurring.ruleDrawer.createCta}
                </Text>
              </>
            )}
          </Pressable>
        </View>
      }
    >
      <View className="gap-y-4 pb-3">
        {/* Compact Kind Segmented Toggle */}
        <View
          style={{ backgroundColor: colors.bgApp, borderColor: colors.border }}
          className="flex-row p-1 rounded-2xl border"
        >
          {[
            { id: 'TRACKED_GROUP' as RecurringSeriesKind, label: COPY.recurring.ruleDrawer.kinds.frequent },
            { id: 'SCHEDULED_BILL' as RecurringSeriesKind, label: COPY.recurring.ruleDrawer.kinds.bill },
          ].map((item) => {
            const selected = seriesKind === item.id;
            return (
              <Pressable
                key={item.id}
                onPress={() => handleKindChange(item.id)}
                style={{
                  backgroundColor: selected ? colors.primaryBg : 'transparent',
                  borderColor: selected ? colors.primaryBorder : 'transparent',
                }}
                className="flex-1 py-2.5 rounded-xl border items-center justify-center"
              >
                <Text
                  style={{
                    color: selected ? colors.primaryLight : colors.textSecondary,
                    fontFamily: 'Inter-Bold',
                  }}
                  className="text-xs"
                >
                  {item.label}
                </Text>
              </Pressable>
            );
          })}
        </View>

        {/* Series Title */}
        <View>
          <Text
            style={{ color: colors.textSecondary, fontFamily: 'Inter-SemiBold' }}
            className="text-xs mb-1.5"
          >
            {COPY.recurring.ruleDrawer.fields.nameLabel} <Text style={{ color: '#f43f5e' }}>*</Text>
          </Text>
          <TextInput
            value={title}
            onChangeText={(txt) => {
              setTitle(txt);
              if (titleError) setTitleError('');
            }}
            placeholder={COPY.recurring.ruleDrawer.fields.namePlaceholder}
            placeholderTextColor={colors.textMuted}
            autoComplete="off"
            style={[
              {
                backgroundColor: colors.bgInput,
                borderColor: titleError ? colors.expense : colors.borderSubtle,
                color: colors.textPrimary,
                fontFamily: 'Inter-Medium',
              },
              Platform.OS === 'web' ? ({ outlineStyle: 'none' } as any) : null,
            ]}
            className="h-11 px-3.5 rounded-xl border text-sm"
          />
          {titleError ? (
            <Text style={{ color: colors.expense, fontFamily: 'Inter-Medium' }} className="text-[11px] mt-1">
              {titleError}
            </Text>
          ) : null}
        </View>

        {/* Flow Type + Baseline Amount Row */}
        <View className="flex-row gap-x-2.5">
          <View className="flex-1">
            <Text
              style={{ color: colors.textSecondary, fontFamily: 'Inter-SemiBold' }}
              className="text-xs mb-1.5"
            >
              {COPY.recurring.ruleDrawer.fields.typeLabel}
            </Text>
            <View
              style={{ backgroundColor: colors.bgInput, borderColor: colors.border }}
              className="flex-row p-1 rounded-xl border h-11"
            >
              {(['EXPENSE', 'INCOME'] as TransactionType[]).map((t) => {
                const active = txType === t;
                return (
                  <Pressable
                    key={t}
                    onPress={() => {
                      Haptics.selectionAsync().catch(() => {});
                      setTxType(t);
                    }}
                    style={{
                      backgroundColor: active
                        ? t === 'EXPENSE'
                          ? colors.expenseBg
                          : colors.incomeBg
                        : 'transparent',
                    }}
                    className="flex-1 rounded-lg items-center justify-center"
                  >
                    <Text
                      style={{
                        color: active
                          ? t === 'EXPENSE'
                            ? colors.expense
                            : colors.income
                          : colors.textMuted,
                        fontFamily: 'Inter-Bold',
                      }}
                      className="text-xs"
                    >
                      {t === 'EXPENSE'
                        ? COPY.recurring.ruleDrawer.fields.expense
                        : COPY.recurring.ruleDrawer.fields.income}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </View>

          <View className="flex-1">
            <Text
              style={{ color: colors.textSecondary, fontFamily: 'Inter-SemiBold' }}
              className="text-xs mb-1.5"
            >
              {COPY.recurring.ruleDrawer.fields.baselineLabel}
            </Text>
            <TextInput
              value={referenceAmountStr}
              onChangeText={setReferenceAmountStr}
              keyboardType="decimal-pad"
              autoComplete="off"
              placeholder={COPY.recurring.ruleDrawer.fields.baselinePlaceholder}
              placeholderTextColor={colors.textMuted}
              style={[
                {
                  backgroundColor: colors.bgInput,
                  borderColor: colors.borderSubtle,
                  color: colors.textPrimary,
                  fontFamily: 'JetBrainsMono-Bold',
                },
                Platform.OS === 'web' ? ({ outlineStyle: 'none' } as any) : null,
              ]}
              className="h-11 px-3.5 rounded-xl border text-sm"
            />
          </View>
        </View>

        {/* Auto-Match Keywords */}
        <View>
          <Text
            style={{ color: colors.textSecondary, fontFamily: 'Inter-SemiBold' }}
            className="text-xs mb-1.5"
          >
            {COPY.recurring.ruleDrawer.fields.keywordsLabel}
          </Text>
          <TextInput
            value={keywordsText}
            onChangeText={setKeywordsText}
            placeholder={COPY.recurring.ruleDrawer.fields.keywordsPlaceholder}
            placeholderTextColor={colors.textMuted}
            autoCapitalize="none"
            autoComplete="off"
            style={[
              {
                backgroundColor: colors.bgInput,
                borderColor: colors.borderSubtle,
                color: colors.textPrimary,
                fontFamily: 'Inter-Medium',
              },
              Platform.OS === 'web' ? ({ outlineStyle: 'none' } as any) : null,
            ]}
            className="h-11 px-3.5 rounded-xl border text-sm"
          />
        </View>

        {/* Scheduled Bill Frequency & Day */}
        {seriesKind === 'SCHEDULED_BILL' ? (
          <View className="gap-y-2.5">
            <View className="flex-row items-center justify-between gap-x-2">
              <ScrollView horizontal showsHorizontalScrollIndicator={false}>
                <View className="flex-row gap-x-1.5">
                  {FREQUENCIES.map((f) => {
                    const selected = frequency === f.id;
                    return (
                      <Pressable
                        key={f.id}
                        onPress={() => setFrequency(f.id)}
                        style={{
                          backgroundColor: selected ? colors.primaryBg : colors.bgCardSubtle,
                          borderColor: selected ? colors.primary : colors.border,
                        }}
                        className="px-3 py-2 rounded-xl border"
                      >
                        <Text
                          style={{
                            color: selected ? colors.primaryLight : colors.textSecondary,
                            fontFamily: 'Inter-SemiBold',
                          }}
                          className="text-xs"
                        >
                          {f.label}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>
              </ScrollView>

              <TextInput
                value={dayOfMonthStr}
                onChangeText={(v) => {
                  setDayOfMonthStr(v);
                  if (dayError) setDayError('');
                }}
                keyboardType="number-pad"
                autoComplete="off"
                placeholder={COPY.recurring.ruleDrawer.fields.dayPlaceholder}
                placeholderTextColor={colors.textMuted}
                maxLength={2}
                style={[
                  {
                    backgroundColor: colors.bgInput,
                    borderColor: dayError ? colors.expense : colors.borderSubtle,
                    color: colors.textPrimary,
                    fontFamily: 'JetBrainsMono-Bold',
                    width: 60,
                    textAlign: 'center',
                  },
                  Platform.OS === 'web' ? ({ outlineStyle: 'none' } as any) : null,
                ]}
                className="h-9 rounded-xl border text-xs"
              />
            </View>
            {dayError ? (
              <Text style={{ color: colors.expense, fontFamily: 'Inter-Medium' }} className="text-[11px]">
                {dayError}
              </Text>
            ) : null}
          </View>
        ) : null}

        {/* Default Category Picker */}
        <View>
          <Text
            style={{ color: colors.textSecondary, fontFamily: 'Inter-SemiBold' }}
            className="text-xs mb-1.5"
          >
            {COPY.recurring.ruleDrawer.fields.categoryLabel}
          </Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false}>
            <View className="flex-row gap-x-1.5">
              {filteredCategories.map((cat) => {
                const selected = defaultCategoryId === cat.id;
                return (
                  <Pressable
                    key={cat.id}
                    onPress={() => {
                      Haptics.selectionAsync().catch(() => {});
                      setDefaultCategoryId(selected ? undefined : cat.id);
                    }}
                    style={{
                      backgroundColor: selected ? colors.primaryBg : colors.bgCardSubtle,
                      borderColor: selected ? colors.primary : colors.border,
                    }}
                    className="px-3 py-1.5 rounded-xl border"
                  >
                    <Text
                      style={{
                        color: selected ? colors.primaryLight : colors.textSecondary,
                        fontFamily: 'Inter-SemiBold',
                      }}
                      className="text-xs"
                    >
                      {cat.name}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </ScrollView>
        </View>

        {/* Default Account Picker */}
        {accounts.length > 0 ? (
          <View>
            <Text
              style={{ color: colors.textSecondary, fontFamily: 'Inter-SemiBold' }}
              className="text-xs mb-1.5"
            >
              {COPY.recurring.ruleDrawer.fields.accountLabel}
            </Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false}>
              <View className="flex-row gap-x-1.5">
                {accounts
                  .filter((a) => a.isActive)
                  .map((acc) => {
                    const selected = defaultAccountId === acc.id;
                    return (
                      <Pressable
                        key={acc.id}
                        onPress={() => {
                          Haptics.selectionAsync().catch(() => {});
                          setDefaultAccountId(selected ? undefined : acc.id);
                        }}
                        style={{
                          backgroundColor: selected ? colors.primaryBg : colors.bgCardSubtle,
                          borderColor: selected ? colors.primary : colors.border,
                        }}
                        className="px-3 py-1.5 rounded-xl border"
                      >
                        <Text
                          style={{
                            color: selected ? colors.primaryLight : colors.textSecondary,
                            fontFamily: 'Inter-SemiBold',
                          }}
                          className="text-xs"
                        >
                          {acc.name}
                        </Text>
                      </Pressable>
                    );
                  })}
              </View>
            </ScrollView>
          </View>
        ) : null}

        {/* Clean Single-Line Toggles */}
        <View
          style={{ backgroundColor: colors.bgCardSubtle, borderColor: colors.border }}
          className="rounded-2xl border overflow-hidden"
        >
          <View className="px-3.5 py-2.5 flex-row items-center justify-between">
            <Text style={{ color: colors.textPrimary, fontFamily: 'Inter-SemiBold' }} className="text-xs">
              {COPY.recurring.ruleDrawer.fields.groupMonthlyToggle}
            </Text>
            <ToggleSwitch
              value={groupInFeed}
              onValueChange={setGroupInFeed}
              inactiveTrackColor={colors.borderSubtle}
              inactiveBorderColor={colors.border}
              accessibilityLabel={COPY.recurring.ruleDrawer.fields.groupMonthlyToggle}
            />
          </View>

          {seriesKind === 'SCHEDULED_BILL' ? (
            <View
              style={{ borderTopColor: colors.borderDivider }}
              className="px-3.5 py-2.5 border-t flex-row items-center justify-between"
            >
              <Text style={{ color: colors.textPrimary, fontFamily: 'Inter-SemiBold' }} className="text-xs">
                {COPY.recurring.ruleDrawer.fields.remindDueToggle}
              </Text>
              <ToggleSwitch
                value={remindWhenDue}
                onValueChange={setRemindWhenDue}
                inactiveTrackColor={colors.borderSubtle}
                inactiveBorderColor={colors.border}
                accessibilityLabel={COPY.recurring.ruleDrawer.fields.remindDueToggle}
              />
            </View>
          ) : null}

          {!editingSeries && parsedKeywords.length > 0 ? (
            <View
              style={{ borderTopColor: colors.borderDivider }}
              className="px-3.5 py-2.5 border-t flex-row items-center justify-between"
            >
              <Text style={{ color: colors.textPrimary, fontFamily: 'Inter-SemiBold' }} className="text-xs">
                {COPY.recurring.ruleDrawer.fields.linkHistoryToggle}
              </Text>
              <ToggleSwitch
                value={autoBackfill}
                onValueChange={setAutoBackfill}
                inactiveTrackColor={colors.borderSubtle}
                inactiveBorderColor={colors.border}
                accessibilityLabel={COPY.recurring.ruleDrawer.fields.linkHistoryToggle}
              />
            </View>
          ) : null}
        </View>
      </View>

      <ConfirmDeleteModal
        visible={showDeleteConfirm}
        title={COPY.recurring.ruleDrawer.deleteModal.title(editingSeries?.title)}
        description={COPY.recurring.ruleDrawer.deleteModal.description}
        confirmLabel={COPY.recurring.ruleDrawer.deleteModal.confirmLabel}
        isLoading={isDeleting}
        onCancel={() => setShowDeleteConfirm(false)}
        onConfirm={handleConfirmDelete}
      />
    </DrawerShell>
  );
};
