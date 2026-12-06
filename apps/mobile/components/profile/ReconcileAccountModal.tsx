import React, { useState, useEffect, useMemo } from 'react';
import {
  View,
  Text,
  Modal,
  Pressable,
  TextInput,
  ScrollView,
  StyleSheet,
  Platform,
} from 'react-native';
import * as Haptics from 'expo-haptics';
import {
  Check,
  SlidersHorizontal,
  Landmark,
  CreditCard,
  Wallet,
  Trash2,
  AlertCircle,
} from '../icons';
import { Account, IntegerMoney } from '@/domain/models/types';
import { parseKeypadToPaise, formatCurrency } from '@/domain/engine/moneyUtils';
import { useTheme } from '../../context/ThemeContext';
import { useToast } from '../../context/ToastContext';
import { commonDrawerStyles } from '../ui/DrawerShell';
import { ActionButton } from '../ui/ActionButton';
import { ConfirmDeleteCard } from '../common/ConfirmDeleteModal';
import { useFormDirtyState, useGuardedMutation } from '@/hooks/useGuardedMutation';
import { COPY } from '@/constants/copy';

interface ReconcileAccountModalProps {
  visible: boolean;
  onClose: () => void;
  account?: Account | null;
  accounts?: Account[];
  preselectedAccountId?: string;
  onReconcile: (accountId: string, newBalancePaise: IntegerMoney, notes?: string) => Promise<void> | void;
  onSetTrackingOnly?: (accountId: string) => Promise<void> | void;
  onDeleteAccount?: (accountId: string) => Promise<void> | void;
}

export const ReconcileAccountModal: React.FC<ReconcileAccountModalProps> = ({
  visible,
  onClose,
  account,
  accounts,
  preselectedAccountId,
  onReconcile,
  onSetTrackingOnly,
  onDeleteAccount,
}) => {
  const { colors, isDark } = useTheme();
  const toast = useToast();

  const targetAccount = useMemo(() => {
    if (account) return account;
    if (preselectedAccountId && accounts) {
      const found = accounts.find((a) => a.id === preselectedAccountId);
      if (found) return found;
    }
    if (accounts && accounts.length > 0) {
      return accounts.find((a) => a.isActive && !a.isBalanceCalibrated) || accounts[0];
    }
    return null;
  }, [account, accounts, preselectedAccountId]);

  const [balanceInput, setBalanceInput] = useState('');
  const [notes, setNotes] = useState('');
  const [error, setError] = useState('');
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);

  useEffect(() => {
    if (visible && targetAccount) {
      if (targetAccount.isBalanceCalibrated && targetAccount.currentBalance !== undefined) {
        setBalanceInput((targetAccount.currentBalance / 100).toFixed(2).replace(/\.00$/, ''));
      } else {
        setBalanceInput('');
      }
      setNotes('');
      setError('');
      setShowDeleteConfirm(false);
    }
  }, [visible, targetAccount]);

  const isDefaultAccount = (acc?: Account | null) => {
    if (!acc) return false;
    const t = acc.type?.toUpperCase() || '';
    return t === 'CASH';
  };

  const getAccountIcon = (type?: string) => {
    const t = type?.toUpperCase() || '';
    if (t === 'CREDIT' || t === 'CREDIT_CARD') {
      return (
        <View className="size-11 rounded-2xl bg-purple-500/15 border border-purple-500/30 items-center justify-center">
          <CreditCard size={20} color="#a855f7" />
        </View>
      );
    }
    if (t === 'WALLET' || t === 'CASH') {
      return (
        <View className="size-11 rounded-2xl bg-emerald-500/15 border border-emerald-500/30 items-center justify-center">
          <Wallet size={20} color="#34d399" />
        </View>
      );
    }
    return (
      <View className="size-11 rounded-2xl bg-sky-500/15 border border-sky-500/30 items-center justify-center">
        <Landmark size={20} color="#38bdf8" />
      </View>
    );
  };

  const getBadgeInfo = (type?: string) => {
    const t = type?.toUpperCase() || '';
    if (t === 'CREDIT' || t === 'CREDIT_CARD') {
      return { label: COPY.profile.reconcileAccountModal.badges.card, bg: 'bg-purple-500/15', border: 'border-purple-500/30', text: 'text-purple-400' };
    }
    if (t === 'WALLET' || t === 'CASH') {
      return { label: COPY.profile.reconcileAccountModal.badges.wallet, bg: 'bg-emerald-500/15', border: 'border-emerald-500/30', text: 'text-emerald-400' };
    }
    return { label: COPY.profile.reconcileAccountModal.badges.bank, bg: 'bg-sky-500/15', border: 'border-sky-500/30', text: 'text-sky-400' };
  };

  const baselineSnapshot = useMemo(
    () => ({
      calibrated: Boolean(targetAccount?.isBalanceCalibrated),
      balancePaise: targetAccount?.isBalanceCalibrated
        ? (targetAccount?.currentBalance ?? 0)
        : -1,
      notes: '',
    }),
    [targetAccount?.id, targetAccount?.isBalanceCalibrated, targetAccount?.currentBalance]
  );

  const currentSnapshot = useMemo(
    () => ({
      calibrated: true,
      balancePaise: parseKeypadToPaise(balanceInput),
      notes,
    }),
    [balanceInput, notes]
  );

  const { isDirty } = useFormDirtyState(baselineSnapshot, currentSnapshot);

  const { execute: runSave, isSubmitting: isSavingBalance } = useGuardedMutation(
    async () => {
      if (!targetAccount) {
        setError(COPY.profile.reconcileAccountModal.validation.noAccount);
        return;
      }
      if (!balanceInput.trim() && balanceInput.trim() !== '0') {
        setError(COPY.profile.reconcileAccountModal.validation.emptyBalance);
        return;
      }

      const paise = parseKeypadToPaise(balanceInput);
      if (isNaN(paise) || paise < 0) {
        setError(COPY.profile.reconcileAccountModal.validation.negativeBalance);
        return;
      }

      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
      try {
        await onReconcile(
          targetAccount.id,
          paise,
          notes.trim().slice(0, 256) || COPY.profile.reconcileAccountModal.defaultNote
        );
        onClose();
      } catch {
        setError(COPY.profile.reconcileAccountModal.validation.updateBalanceFailed);
      }
    },
    {
      isDirty: targetAccount ? isDirty : true,
      onNoChanges: () => {
        toast.info('No changes to save');
        onClose();
      },
    }
  );

  const { execute: runTrackingOnly, isSubmitting: isUpdatingMode } = useGuardedMutation(
    async () => {
      if (!targetAccount || !onSetTrackingOnly) return;
      if (targetAccount.isBalanceCalibrated === false) {
        toast.info('Account is already in tracking-only mode');
        onClose();
        return;
      }
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
      try {
        await onSetTrackingOnly(targetAccount.id);
        onClose();
      } catch {
        setError(COPY.profile.reconcileAccountModal.validation.updateModeFailed);
      }
    }
  );

  const { execute: runDelete, isSubmitting: isDeleting } = useGuardedMutation(async () => {
    if (!targetAccount || isDefaultAccount(targetAccount) || !onDeleteAccount) return;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
    try {
      await onDeleteAccount(targetAccount.id);
      onClose();
    } catch {
      setError(COPY.profile.reconcileAccountModal.validation.deleteFailed);
    }
  });

  const isBusy = isSavingBalance || isUpdatingMode || isDeleting;

  return (
    <Modal
      visible={visible}
      animationType={showDeleteConfirm ? 'fade' : 'slide'}
      transparent
      presentationStyle="overFullScreen"
      statusBarTranslucent
      onRequestClose={() => {
        if (isBusy) return;
        if (showDeleteConfirm) {
          setShowDeleteConfirm(false);
        } else {
          onClose();
        }
      }}
    >
      {showDeleteConfirm && targetAccount ? (
        <View style={styles.confirmBackdrop}>
          <Pressable
            style={StyleSheet.absoluteFill}
            onPress={() => {
              if (!isDeleting) setShowDeleteConfirm(false);
            }}
          />
          <ConfirmDeleteCard
            title={COPY.profile.reconcileAccountModal.deleteModal.title(targetAccount.name)}
            description={COPY.profile.reconcileAccountModal.deleteModal.description}
            confirmLabel={COPY.profile.reconcileAccountModal.deleteModal.confirmLabel}
            isLoading={isDeleting}
            onCancel={() => {
              if (!isDeleting) setShowDeleteConfirm(false);
            }}
            onConfirm={() => runDelete()}
          />
        </View>
      ) : (
      <View style={styles.backdrop}>
        <Pressable
          style={StyleSheet.absoluteFill}
          onPress={() => {
            if (!isBusy) onClose();
          }}
        />
        <View style={[styles.sheetContainer, { backgroundColor: colors.bgCard, borderColor: colors.border }]}>
          {/* Pull Handle */}
          <View style={{ backgroundColor: colors.borderSubtle }} className="w-10 h-1 rounded-full mx-auto my-3" />

          {/* Header */}
          <View style={{ borderBottomColor: colors.borderDivider }} className="px-6 py-4 border-b">
            <Text style={{ color: colors.textPrimary }} className="text-lg font-bold font-sans">
              {COPY.profile.reconcileAccountModal.title}
            </Text>
            <Text style={{ color: colors.textSecondary }} className="text-xs font-sans mt-0.5">
              {COPY.profile.reconcileAccountModal.subtitle}
            </Text>
          </View>

          <ScrollView
            className="flex-1 px-6 py-5"
            contentContainerStyle={{ gap: 20, paddingBottom: 36 }}
            showsVerticalScrollIndicator={false}
            keyboardShouldPersistTaps="handled"
          >
            {/* Specific Account Card */}
            {targetAccount && (
              <View
                style={{ backgroundColor: colors.bgCardSubtle, borderColor: colors.border }}
                className="p-4 rounded-3xl border"
              >
                <View className="flex-row items-center justify-between mb-3.5">
                  <View className="flex-row items-center gap-x-3 flex-1 mr-2">
                    {getAccountIcon(targetAccount.type)}
                    <View className="flex-1">
                      <Text style={{ color: colors.textPrimary }} className="text-base font-bold font-sans capitalize" numberOfLines={1}>
                        {targetAccount.name}
                      </Text>
                      <Text style={{ color: colors.textSecondary }} className="text-xs font-mono mt-0.5">
                        {targetAccount.maskNumber ? `•••• ${targetAccount.maskNumber}  •  ` : ''}
                        {getBadgeInfo(targetAccount.type).label}
                      </Text>
                    </View>
                  </View>

                  <View
                    style={{
                      backgroundColor: targetAccount.isBalanceCalibrated
                        ? 'rgba(16, 185, 129, 0.12)'
                        : 'rgba(245, 158, 11, 0.12)',
                      borderColor: targetAccount.isBalanceCalibrated
                        ? 'rgba(16, 185, 129, 0.3)'
                        : 'rgba(245, 158, 11, 0.3)',
                    }}
                    className="px-2.5 py-1 rounded-full border"
                  >
                    <Text
                      style={{
                        color: targetAccount.isBalanceCalibrated ? '#10b981' : '#f59e0b',
                      }}
                      className="text-[10px] font-bold font-sans"
                    >
                      {targetAccount.isBalanceCalibrated
                        ? COPY.profile.reconcileAccountModal.calibratedBadge
                        : COPY.profile.reconcileAccountModal.spendOnlyBadge}
                    </Text>
                  </View>
                </View>

                {/* Current Recorded Balance row */}
                <View
                  style={{ borderTopColor: colors.borderDivider }}
                  className="pt-3 border-t flex-row items-center justify-between"
                >
                  <Text style={{ color: colors.textSecondary }} className="text-xs font-sans">
                    {COPY.profile.reconcileAccountModal.currentLedgerLabel}
                  </Text>
                  <Text style={{ color: colors.textPrimary }} className="text-sm font-bold font-mono">
                    {targetAccount.isBalanceCalibrated === false
                      ? COPY.profile.reconcileAccountModal.spendOnlyLedgerValue
                      : formatCurrency(targetAccount.currentBalance)}
                  </Text>
                </View>
              </View>
            )}

            {/* Actual Balance Input Section */}
            <View className="gap-y-2">
              <Text style={{ color: colors.textPrimary }} className="text-xs font-semibold font-sans">
                {COPY.profile.reconcileAccountModal.actualBalanceLabel} <Text className="text-rose-500">*</Text>
              </Text>

              <View
                style={{
                  backgroundColor: colors.bgApp,
                  borderColor: error ? '#f43f5e' : colors.border,
                }}
                className="h-14 w-full rounded-2xl border px-4 flex-row items-center"
              >
                <Text style={{ color: colors.primary }} className="text-xl font-bold font-mono mr-2">
                  {COPY.profile.reconcileAccountModal.currencyPrefix}
                </Text>
                <TextInput
                  value={balanceInput}
                  onChangeText={(t) => {
                    setBalanceInput(t);
                    if (error) setError('');
                  }}
                  keyboardType="numeric"
                  autoComplete="off"
                  placeholder={COPY.profile.reconcileAccountModal.balancePlaceholder}
                  placeholderTextColor={colors.textMuted}
                  style={[
                    {
                      color: colors.textPrimary,
                      flex: 1,
                    },
                    Platform.select({ web: { outlineStyle: 'none' } as any }),
                  ]}
                  className="h-full text-lg font-mono font-bold outline-none input-bg-app"
                />
              </View>

              {error ? (
                <Text className="text-rose-500 text-xs font-sans mt-0.5">{error}</Text>
              ) : (
                <Text style={{ color: colors.textMuted }} className="text-[11px] font-sans leading-4 mt-0.5">
                  {COPY.profile.reconcileAccountModal.balanceHelper}
                </Text>
              )}
            </View>

            {/* Calibration Note Section */}
            <View className="gap-y-2">
              <View className="flex-row items-center justify-between">
                <Text style={{ color: colors.textSecondary }} className="text-xs font-medium font-sans">
                  {COPY.profile.reconcileAccountModal.noteLabel}
                </Text>
                <Text style={{ color: colors.textMuted }} className="text-[10px] font-mono">
                  {notes.length}/256
                </Text>
              </View>
              <TextInput
                value={notes}
                onChangeText={(t) => setNotes(t.slice(0, 256))}
                maxLength={256}
                autoComplete="off"
                placeholder={COPY.profile.reconcileAccountModal.notePlaceholder}
                placeholderTextColor={colors.textMuted}
                style={[
                  {
                    backgroundColor: colors.bgApp,
                    borderColor: colors.border,
                    color: colors.textPrimary,
                  },
                  Platform.select({ web: { outlineStyle: 'none' } as any }),
                ]}
                className="h-12 w-full rounded-2xl border px-4 text-xs font-sans outline-none input-bg-app"
              />
            </View>

            {/* Action Buttons */}
            <View className="gap-y-3 pt-1">
              <ActionButton
                onPress={() => runSave()}
                isLoading={isSavingBalance}
                disabled={isBusy}
                label={COPY.profile.reconcileAccountModal.saveCta}
                loadingLabel={COPY.profile.reconcileAccountModal.savingCta}
                accessibilityLabel={COPY.profile.reconcileAccountModal.saveCta}
                leftIcon={<Check size={18} color="#ffffff" />}
                style={{ borderRadius: 16 }}
              />

              {onSetTrackingOnly && (
                <ActionButton
                  onPress={() => runTrackingOnly()}
                  isLoading={isUpdatingMode}
                  disabled={isBusy}
                  variant="secondary"
                  label={COPY.profile.reconcileAccountModal.trackOnlyCta}
                  accessibilityLabel={COPY.profile.reconcileAccountModal.trackOnlyA11y}
                  style={{ height: 44, borderRadius: 16 }}
                  textStyle={{ fontSize: 12, fontWeight: '600', color: colors.textSecondary }}
                />
              )}
            </View>

            {/* Delete Account Trigger */}
            {targetAccount && onDeleteAccount && !isDefaultAccount(targetAccount) && (
              <View style={{ borderTopColor: colors.borderDivider }} className="pt-4 mt-2">
                <Pressable
                  onPress={() => {
                    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
                    setShowDeleteConfirm(true);
                  }}
                  accessibilityRole="button"
                  accessibilityLabel={COPY.profile.reconcileAccountModal.deleteCta}
                  style={{
                    backgroundColor: isDark ? 'rgba(244, 63, 94, 0.08)' : '#fff1f2',
                    borderColor: isDark ? 'rgba(244, 63, 94, 0.25)' : '#fecdd3',
                  }}
                  className="h-12 rounded-2xl border flex-row items-center justify-center gap-x-2 active:opacity-75"
                >
                  <Trash2 size={16} color="#f43f5e" />
                  <Text className="text-rose-500 font-bold font-sans text-xs">
                    {COPY.profile.reconcileAccountModal.deleteCta}
                  </Text>
                </Pressable>
              </View>
            )}

            {targetAccount && isDefaultAccount(targetAccount) && (
              <View className="pt-2 pb-1 items-center">
                <Text style={{ color: colors.textMuted }} className="text-[11px] font-sans">
                  {COPY.profile.reconcileAccountModal.primaryCashNotice}
                </Text>
              </View>
            )}
          </ScrollView>
        </View>
      </View>
      )}
    </Modal>
  );
};

const styles = StyleSheet.create({
  backdrop: commonDrawerStyles.backdrop,
  confirmBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.78)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 16,
    zIndex: 9999,
    elevation: 24,
  },
  sheetContainer: {
    ...commonDrawerStyles.sheetContainer,
    maxHeight: '88%',
    flexDirection: 'column',
  },
});
