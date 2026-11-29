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
import { commonDrawerStyles } from '../ui/DrawerShell';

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
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);

  useEffect(() => {
    if (visible && targetAccount) {
      if (targetAccount.isBalanceCalibrated && targetAccount.currentBalance !== undefined) {
        setBalanceInput((targetAccount.currentBalance / 100).toFixed(2).replace(/\.00$/, ''));
      } else {
        setBalanceInput('');
      }
      setNotes('');
      setError('');
      setIsSubmitting(false);
      setShowDeleteConfirm(false);
      setIsDeleting(false);
    }
  }, [visible, targetAccount]);

  const isDefaultAccount = (acc?: Account | null) => {
    if (!acc) return false;
    const t = acc.type?.toUpperCase() || '';
    return t === 'CASH' || acc.id === 'acc_cash' || acc.name?.toLowerCase().trim() === 'cash wallet';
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
      return { label: 'Credit Card', bg: 'bg-purple-500/15', border: 'border-purple-500/30', text: 'text-purple-400' };
    }
    if (t === 'WALLET' || t === 'CASH') {
      return { label: 'Cash Wallet', bg: 'bg-emerald-500/15', border: 'border-emerald-500/30', text: 'text-emerald-400' };
    }
    return { label: 'Bank Account', bg: 'bg-sky-500/15', border: 'border-sky-500/30', text: 'text-sky-400' };
  };

  const handleSave = async () => {
    if (!targetAccount) {
      setError('No account selected');
      return;
    }
    if (!balanceInput.trim() && balanceInput.trim() !== '0') {
      setError('Please enter your actual balance');
      return;
    }

    const paise = parseKeypadToPaise(balanceInput);
    if (isNaN(paise) || paise < 0) {
      setError('Please enter a valid non-negative amount');
      return;
    }

    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
    setIsSubmitting(true);
    try {
      await onReconcile(
        targetAccount.id,
        paise,
        notes.trim().slice(0, 256) || 'Manual balance calibration'
      );
      onClose();
    } catch {
      setError('Failed to update balance. Please try again.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleTrackingOnly = async () => {
    if (!targetAccount || !onSetTrackingOnly) return;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    setIsSubmitting(true);
    try {
      await onSetTrackingOnly(targetAccount.id);
      onClose();
    } catch {
      setError('Failed to update tracking mode.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDelete = async () => {
    if (!targetAccount || isDefaultAccount(targetAccount) || !onDeleteAccount) return;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
    setIsDeleting(true);
    try {
      await onDeleteAccount(targetAccount.id);
      onClose();
    } catch {
      setError('Failed to delete account. Please try again.');
    } finally {
      setIsDeleting(false);
    }
  };

  return (
    <Modal visible={visible} animationType="slide" transparent onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} />
        <View style={[styles.sheetContainer, { backgroundColor: colors.bgCard, borderColor: colors.border }]}>
          {/* Pull Handle */}
          <View style={{ backgroundColor: colors.borderSubtle }} className="w-10 h-1 rounded-full mx-auto my-3" />

          {/* Header */}
          <View style={{ borderBottomColor: colors.borderDivider }} className="px-6 py-4 border-b">
            <Text style={{ color: colors.textPrimary }} className="text-lg font-bold font-sans">
              Calibrate Account Balance
            </Text>
            <Text style={{ color: colors.textSecondary }} className="text-xs font-sans mt-0.5">
              100% Private • Direct on-device ledger adjustment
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
                      {targetAccount.isBalanceCalibrated ? 'Calibrated' : 'Spend Only'}
                    </Text>
                  </View>
                </View>

                {/* Current Recorded Balance row */}
                <View
                  style={{ borderTopColor: colors.borderDivider }}
                  className="pt-3 border-t flex-row items-center justify-between"
                >
                  <Text style={{ color: colors.textSecondary }} className="text-xs font-sans">
                    Current App Ledger:
                  </Text>
                  <Text style={{ color: colors.textPrimary }} className="text-sm font-bold font-mono">
                    {targetAccount.isBalanceCalibrated === false
                      ? 'Spend Only (No Balance)'
                      : formatCurrency(targetAccount.currentBalance)}
                  </Text>
                </View>
              </View>
            )}

            {/* Actual Balance Input Section */}
            <View className="gap-y-2">
              <Text style={{ color: colors.textPrimary }} className="text-xs font-semibold font-sans">
                Actual Bank Balance Now (₹) <Text className="text-rose-500">*</Text>
              </Text>

              <View
                style={{
                  backgroundColor: colors.bgApp,
                  borderColor: error ? '#f43f5e' : colors.border,
                }}
                className="h-14 w-full rounded-2xl border px-4 flex-row items-center"
              >
                <Text style={{ color: colors.primary }} className="text-xl font-bold font-mono mr-2">
                  ₹
                </Text>
                <TextInput
                  value={balanceInput}
                  onChangeText={(t) => {
                    setBalanceInput(t);
                    if (error) setError('');
                  }}
                  keyboardType="numeric"
                  placeholder="0.00"
                  placeholderTextColor={colors.textMuted}
                  style={[
                    {
                      color: colors.textPrimary,
                      flex: 1,
                    },
                    Platform.select({ web: { outlineStyle: 'none' } as any }),
                  ]}
                  className="h-full text-lg font-mono font-bold outline-none"
                />
              </View>

              {error ? (
                <Text className="text-rose-500 text-xs font-sans mt-0.5">{error}</Text>
              ) : (
                <Text style={{ color: colors.textMuted }} className="text-[11px] font-sans leading-4 mt-0.5">
                  Check your bank app and enter your actual balance. Future transactions will adjust from this baseline.
                </Text>
              )}
            </View>

            {/* Calibration Note Section */}
            <View className="gap-y-2">
              <View className="flex-row items-center justify-between">
                <Text style={{ color: colors.textSecondary }} className="text-xs font-medium font-sans">
                  Calibration Note (Optional)
                </Text>
                <Text style={{ color: colors.textMuted }} className="text-[10px] font-mono">
                  {notes.length}/256
                </Text>
              </View>
              <TextInput
                value={notes}
                onChangeText={(t) => setNotes(t.slice(0, 256))}
                maxLength={256}
                placeholder="e.g. Starting baseline, salary credit..."
                placeholderTextColor={colors.textMuted}
                style={[
                  {
                    backgroundColor: colors.bgApp,
                    borderColor: colors.border,
                    color: colors.textPrimary,
                  },
                  Platform.select({ web: { outlineStyle: 'none' } as any }),
                ]}
                className="h-12 w-full rounded-2xl border px-4 text-xs font-sans outline-none"
              />
            </View>

            {/* Action Buttons */}
            <View className="gap-y-3 pt-1">
              <Pressable
                onPress={handleSave}
                disabled={isSubmitting}
                accessibilityRole="button"
                accessibilityLabel="Save & Calibrate Balance"
                style={{ backgroundColor: colors.primary }}
                className="h-12 w-full items-center justify-center rounded-2xl shadow-md active:scale-[0.98] flex-row gap-x-2"
              >
                <Check size={18} color="#ffffff" />
                <Text className="text-sm font-bold text-white font-sans">
                  {isSubmitting ? 'Calibrating...' : 'Save & Calibrate Balance'}
                </Text>
              </Pressable>

              {onSetTrackingOnly && (
                <Pressable
                  onPress={handleTrackingOnly}
                  disabled={isSubmitting}
                  accessibilityRole="button"
                  accessibilityLabel="Track Expenses Only"
                  style={{
                    backgroundColor: colors.bgCardSubtle,
                    borderColor: colors.border,
                  }}
                  className="h-11 w-full items-center justify-center rounded-2xl border active:scale-[0.98]"
                >
                  <Text style={{ color: colors.textSecondary }} className="text-xs font-semibold font-sans">
                    Track Expenses Only (No Initial Balance)
                  </Text>
                </Pressable>
              )}
            </View>

            {/* Delete Account Function inside this tab */}
            {targetAccount && onDeleteAccount && !isDefaultAccount(targetAccount) && (
              <View style={{ borderTopColor: colors.borderDivider }} className="pt-4 mt-2">
                {!showDeleteConfirm ? (
                  <Pressable
                    onPress={() => {
                      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
                      setShowDeleteConfirm(true);
                    }}
                    accessibilityRole="button"
                    accessibilityLabel="Delete Account"
                    style={{
                      backgroundColor: isDark ? 'rgba(244, 63, 94, 0.08)' : '#fff1f2',
                      borderColor: isDark ? 'rgba(244, 63, 94, 0.25)' : '#fecdd3',
                    }}
                    className="h-12 rounded-2xl border flex-row items-center justify-center gap-x-2 active:opacity-75"
                  >
                    <Trash2 size={16} color="#f43f5e" />
                    <Text className="text-rose-500 font-bold font-sans text-xs">
                      Delete Account
                    </Text>
                  </Pressable>
                ) : (
                  <View
                    style={{
                      backgroundColor: isDark ? 'rgba(244, 63, 94, 0.12)' : '#fff1f2',
                      borderColor: isDark ? 'rgba(244, 63, 94, 0.35)' : '#fda4af',
                    }}
                    className="p-4 rounded-2xl border gap-y-3"
                  >
                    <View className="flex-row items-center gap-x-2.5">
                      <View className="size-8 rounded-xl bg-rose-500/20 items-center justify-center">
                        <AlertCircle size={18} color="#f43f5e" />
                      </View>
                      <View className="flex-1">
                        <Text style={{ color: colors.textPrimary }} className="text-xs font-bold font-sans">
                          Delete "{targetAccount.name}"?
                        </Text>
                        <Text style={{ color: colors.textSecondary }} className="text-[11px] font-sans mt-0.5">
                          Transactions linked to this account will remain in your history.
                        </Text>
                      </View>
                    </View>

                    <View className="flex-row gap-x-2.5 pt-1">
                      <Pressable
                        onPress={() => setShowDeleteConfirm(false)}
                        disabled={isDeleting}
                        style={{ backgroundColor: colors.bgCard, borderColor: colors.border }}
                        className="flex-1 h-10 rounded-xl border items-center justify-center active:scale-95"
                      >
                        <Text style={{ color: colors.textSecondary }} className="text-xs font-semibold font-sans">
                          Cancel
                        </Text>
                      </Pressable>

                      <Pressable
                        onPress={handleDelete}
                        disabled={isDeleting}
                        style={{ backgroundColor: '#f43f5e' }}
                        className="flex-1 h-10 rounded-xl items-center justify-center active:scale-95"
                      >
                        <Text className="text-white text-xs font-bold font-sans">
                          {isDeleting ? 'Deleting...' : 'Yes, Delete'}
                        </Text>
                      </Pressable>
                    </View>
                  </View>
                )}
              </View>
            )}

            {targetAccount && isDefaultAccount(targetAccount) && (
              <View className="pt-2 pb-1 items-center">
                <Text style={{ color: colors.textMuted }} className="text-[11px] font-sans">
                  Primary cash wallet cannot be deleted
                </Text>
              </View>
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
    maxHeight: '88%',
    flexDirection: 'column',
  },
});
