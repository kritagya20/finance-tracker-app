import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  Modal,
  Pressable,
  TextInput,
  ScrollView,
  StyleSheet,
  Platform,
  TouchableOpacity,
} from 'react-native';
import * as Haptics from 'expo-haptics';
import {
  ShieldCheck,
  Check,
  SlidersHorizontal,
  Landmark,
  CreditCard,
  Wallet,
  Sparkles,
  Info,
} from '../icons';
import { Account, IntegerMoney } from '@/domain/models/types';
import { parseKeypadToPaise, formatCurrency } from '@/domain/engine/moneyUtils';
import { useTheme } from '../../context/ThemeContext';
import { commonDrawerStyles } from '../ui/DrawerShell';

interface ReconcileAccountModalProps {
  visible: boolean;
  onClose: () => void;
  accounts: Account[];
  preselectedAccountId?: string;
  onReconcile: (accountId: string, newBalancePaise: IntegerMoney, notes?: string) => Promise<void> | void;
  onSetTrackingOnly?: (accountId: string) => Promise<void> | void;
}

export const ReconcileAccountModal: React.FC<ReconcileAccountModalProps> = ({
  visible,
  onClose,
  accounts,
  preselectedAccountId,
  onReconcile,
  onSetTrackingOnly,
}) => {
  const { colors, isDark } = useTheme();

  const activeAccounts = accounts.filter((a) => a.isActive);
  const [selectedAccountId, setSelectedAccountId] = useState<string>(
    preselectedAccountId || activeAccounts[0]?.id || ''
  );
  const [balanceInput, setBalanceInput] = useState('');
  const [notes, setNotes] = useState('');
  const [error, setError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    if (visible) {
      const initialId = preselectedAccountId || activeAccounts[0]?.id || '';
      setSelectedAccountId(initialId);
      const acc = activeAccounts.find((a) => a.id === initialId);
      if (acc && acc.isBalanceCalibrated && acc.currentBalance > 0) {
        setBalanceInput((acc.currentBalance / 100).toFixed(2).replace(/\.00$/, ''));
      } else {
        setBalanceInput('');
      }
      setNotes('');
      setError('');
      setIsSubmitting(false);
    }
  }, [visible, preselectedAccountId, accounts]);

  const selectedAccount = activeAccounts.find((a) => a.id === selectedAccountId);

  const handleSelectAccount = (id: string) => {
    Haptics.selectionAsync().catch(() => {});
    setSelectedAccountId(id);
    const acc = activeAccounts.find((a) => a.id === id);
    if (acc && acc.isBalanceCalibrated && acc.currentBalance > 0) {
      setBalanceInput((acc.currentBalance / 100).toFixed(2).replace(/\.00$/, ''));
    } else {
      setBalanceInput('');
    }
  };

  const handleSave = async () => {
    if (!selectedAccountId) {
      setError('Please select an account');
      return;
    }
    if (!balanceInput.trim() && balanceInput.trim() !== '0') {
      setError('Please enter your current balance');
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
        selectedAccountId,
        paise,
        notes.trim() || 'Manual balance calibration'
      );
      onClose();
    } catch {
      setError('Failed to update balance. Please try again.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleTrackingOnly = async () => {
    if (!selectedAccountId || !onSetTrackingOnly) return;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    setIsSubmitting(true);
    try {
      await onSetTrackingOnly(selectedAccountId);
      onClose();
    } catch {
      setError('Failed to update mode.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const getAccountIcon = (type: string) => {
    const t = type?.toUpperCase() || '';
    if (t === 'CREDIT' || t === 'CREDIT_CARD') {
      return <CreditCard size={18} color="#a855f7" />;
    }
    if (t === 'WALLET' || t === 'CASH') {
      return <Wallet size={18} color="#34d399" />;
    }
    return <Landmark size={18} color="#38bdf8" />;
  };

  return (
    <Modal visible={visible} animationType="slide" transparent onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} />
        <View style={[styles.sheetContainer, { backgroundColor: colors.bgCard, borderColor: colors.border }]}>
          {/* Pull Handle */}
          <View style={{ backgroundColor: colors.borderSubtle }} className="w-9 h-1 rounded-full mx-auto my-2.5" />

          {/* Header */}
          <View style={{ borderBottomColor: colors.borderDivider }} className="px-5 py-3.5 border-b flex-row items-center justify-between">
            <View>
              <Text style={{ color: colors.textPrimary }} className="text-lg font-bold font-sans">
                Calibrate Account Balance
              </Text>
              <Text style={{ color: colors.textSecondary }} className="text-xs font-sans mt-0.5">
                Align with your bank without sharing credentials
              </Text>
            </View>
            <View className="size-8 rounded-full bg-emerald-500/10 border border-emerald-500/20 items-center justify-center">
              <ShieldCheck size={18} color="#10b981" />
            </View>
          </View>

          <ScrollView className="flex-1 p-5 gap-y-4" showsVerticalScrollIndicator={false}>
            {/* Privacy Assurance Banner */}
            <View
              style={{
                backgroundColor: isDark ? 'rgba(16, 185, 129, 0.08)' : '#f0fdf4',
                borderColor: isDark ? 'rgba(16, 185, 129, 0.25)' : '#bbf7d0',
              }}
              className="p-3.5 rounded-2xl border flex-row items-start gap-x-2.5"
            >
              <ShieldCheck size={18} color="#10b981" className="mt-0.5" />
              <View className="flex-1">
                <Text style={{ color: isDark ? '#34d399' : '#15803d' }} className="text-xs font-bold font-sans">
                  100% Private & Local
                </Text>
                <Text style={{ color: isDark ? '#a7f3d0' : '#166534' }} className="text-[11px] font-sans mt-0.5 leading-4">
                  This app never connects to your bank or cloud aggregators. Calibrating aligns your on-device ledger with your actual bank balance in 2 seconds.
                </Text>
              </View>
            </View>

            {/* Account Selector (if multiple) */}
            {activeAccounts.length > 1 && (
              <View className="gap-y-1.5">
                <Text style={{ color: colors.textSecondary }} className="text-xs font-medium font-sans">
                  Select Account
                </Text>
                <ScrollView
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  contentContainerStyle={{ gap: 8, paddingBottom: 4 }}
                >
                  {activeAccounts.map((acc) => {
                    const isSelected = acc.id === selectedAccountId;
                    return (
                      <Pressable
                        key={acc.id}
                        onPress={() => handleSelectAccount(acc.id)}
                        style={[
                          {
                            backgroundColor: isSelected
                              ? 'rgba(124, 58, 237, 0.15)'
                              : colors.bgApp,
                            borderColor: isSelected ? colors.primary : colors.border,
                          },
                        ]}
                        className="py-2.5 px-3.5 rounded-2xl border flex-row items-center gap-x-2 active:scale-95"
                      >
                        {getAccountIcon(acc.type)}
                        <View>
                          <Text
                            style={{
                              color: isSelected ? colors.primaryLight : colors.textPrimary,
                            }}
                            className="text-xs font-semibold font-sans"
                            numberOfLines={1}
                          >
                            {acc.name}
                          </Text>
                          <Text style={{ color: colors.textSecondary }} className="text-[10px] font-mono">
                            {acc.isBalanceCalibrated
                              ? formatCurrency(acc.currentBalance)
                              : 'Uncalibrated'}
                          </Text>
                        </View>
                      </Pressable>
                    );
                  })}
                </ScrollView>
              </View>
            )}

            {/* Active Account Banner */}
            {selectedAccount && (
              <View
                style={{ backgroundColor: colors.bgCardSubtle, borderColor: colors.border }}
                className="p-3 rounded-2xl border flex-row items-center justify-between"
              >
                <View className="flex-row items-center gap-x-2.5">
                  <View className="size-8 rounded-xl bg-violet-500/10 items-center justify-center">
                    {getAccountIcon(selectedAccount.type)}
                  </View>
                  <View>
                    <Text style={{ color: colors.textPrimary }} className="text-xs font-bold font-sans">
                      {selectedAccount.name}
                    </Text>
                    <Text style={{ color: colors.textSecondary }} className="text-[10px] font-sans">
                      Current in app:{' '}
                      <Text className="font-mono font-semibold">
                        {selectedAccount.isBalanceCalibrated
                          ? formatCurrency(selectedAccount.currentBalance)
                          : 'Tracking Spend Only'}
                      </Text>
                    </Text>
                  </View>
                </View>

                <View
                  style={{
                    backgroundColor: selectedAccount.isBalanceCalibrated
                      ? 'rgba(16, 185, 129, 0.12)'
                      : 'rgba(245, 158, 11, 0.12)',
                    borderColor: selectedAccount.isBalanceCalibrated
                      ? 'rgba(16, 185, 129, 0.3)'
                      : 'rgba(245, 158, 11, 0.3)',
                  }}
                  className="px-2 py-0.5 rounded-md border"
                >
                  <Text
                    style={{
                      color: selectedAccount.isBalanceCalibrated ? '#10b981' : '#f59e0b',
                    }}
                    className="text-[10px] font-bold font-sans"
                  >
                    {selectedAccount.isBalanceCalibrated ? 'Calibrated' : 'Spend Only'}
                  </Text>
                </View>
              </View>
            )}

            {/* Actual Balance Input */}
            <View className="gap-y-1.5">
              <Text style={{ color: colors.textSecondary }} className="text-xs font-medium font-sans">
                Actual Bank Balance Now (₹) <Text className="text-rose-500">*</Text>
              </Text>
              <TextInput
                value={balanceInput}
                onChangeText={(t) => {
                  setBalanceInput(t);
                  if (error) setError('');
                }}
                keyboardType="numeric"
                placeholder="e.g. 45200.00"
                placeholderTextColor={colors.textMuted}
                style={[
                  {
                    backgroundColor: colors.bgApp,
                    borderColor: error ? '#f43f5e' : colors.border,
                    color: colors.textPrimary,
                  },
                  Platform.select({ web: { outlineStyle: 'none' } as any }),
                ]}
                className="h-14 w-full rounded-2xl border px-4 text-lg font-mono font-bold outline-none"
              />
              {error ? <Text className="text-rose-500 text-xs mt-0.5">{error}</Text> : null}
              <Text style={{ color: colors.textMuted }} className="text-[11px] font-sans mt-0.5">
                Check your bank app once and enter the amount. All future debits and credits will adjust from this baseline.
              </Text>
            </View>

            {/* Optional Notes */}
            <View className="gap-y-1.5">
              <Text style={{ color: colors.textSecondary }} className="text-xs font-medium font-sans">
                Calibration Note (Optional)
              </Text>
              <TextInput
                value={notes}
                onChangeText={setNotes}
                placeholder="e.g. After salary credit & rent payment"
                placeholderTextColor={colors.textMuted}
                style={[
                  {
                    backgroundColor: colors.bgApp,
                    borderColor: colors.border,
                    color: colors.textPrimary,
                  },
                  Platform.select({ web: { outlineStyle: 'none' } as any }),
                ]}
                className="h-11 w-full rounded-2xl border px-4 text-xs font-sans outline-none"
              />
            </View>

            {/* Action Buttons */}
            <View className="pt-2 gap-y-2.5 pb-6">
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
    maxHeight: '85%',
    flexDirection: 'column',
  },
});
