import React, { useState, useMemo, useEffect } from 'react';
import {
  View,
  Text,
  Pressable,
  ScrollView,
  TextInput,
  ActivityIndicator,
  Platform,
  Share,
} from 'react-native';
import * as Haptics from 'expo-haptics';
import {
  CheckCircle2,
  Users,
  Plus,
  Copy,
  ArrowLeftRight,
  Pencil,
  Check,
  Building2,
} from '../icons';
import { DrawerShell } from '../ui/DrawerShell';
import { DrawerHeader } from '../ui/DrawerHeader';
import { Account, SplitContact, Transaction } from '@/domain/models/types';
import { formatCurrency } from '@/domain/engine/moneyUtils';
import { formatDateDDMMYYYY } from '@/domain/engine/dateUtils';
import {
  ContactLedgerSummary,
  computeContactLedgers,
  formatLedgerShareSummary,
  getRemainingSplitAmount,
  getTransactionPeerSplits,
} from '@/domain/engine/splitUtils';
import { SettleContactPayload } from '@/services/contracts/IFinanceRepository';
import { useTheme } from '../../context/ThemeContext';
import { usePrivacy } from '../../context/PrivacyContext';

interface SplitsLedgerDrawerProps {
  visible: boolean;
  onClose: () => void;
  transactions: Transaction[];
  contacts: SplitContact[];
  accounts: Account[];
  initialContactId?: string | null;
  onSettle: (payload: SettleContactPayload) => Promise<void>;
  onAddContact: (name: string) => Promise<SplitContact | null>;
  onRenameContact: (id: string, name: string) => Promise<void>;
  onSelectTransaction?: (tx: Transaction) => void;
}

export const SplitsLedgerDrawer: React.FC<SplitsLedgerDrawerProps> = ({
  visible,
  onClose,
  transactions,
  contacts,
  accounts,
  initialContactId,
  onSettle,
  onAddContact,
  onRenameContact,
  onSelectTransaction,
}) => {
  const { colors, isDark } = useTheme();
  const { hideBalances } = usePrivacy();

  const ledgers = useMemo(
    () => computeContactLedgers(transactions, contacts),
    [transactions, contacts]
  );

  const [selectedContactId, setSelectedContactId] = useState<string>('');
  const [activeTab, setActiveTab] = useState<'OPEN' | 'HISTORY'>('OPEN');
  const [isSettlingMode, setIsSettlingMode] = useState(false);
  const [settleAmountStr, setSettleAmountStr] = useState('');
  const [settleAccountId, setSettleAccountId] = useState('');
  const [isSubmittingSettle, setIsSubmittingSettle] = useState(false);
  const [copiedFeedback, setCopiedFeedback] = useState(false);

  const [isAddingContact, setIsAddingContact] = useState(false);
  const [newContactName, setNewContactName] = useState('');
  const [isRenaming, setIsRenaming] = useState(false);
  const [renameText, setRenameText] = useState('');

  // Select default contact when drawer opens
  useEffect(() => {
    if (!visible) {
      setIsSettlingMode(false);
      setIsAddingContact(false);
      setIsRenaming(false);
      setCopiedFeedback(false);
      return;
    }

    if (initialContactId && ledgers.some((l) => l.contact.id === initialContactId)) {
      setSelectedContactId(initialContactId);
    } else if (
      !selectedContactId ||
      !ledgers.some((l) => l.contact.id === selectedContactId)
    ) {
      if (ledgers.length > 0) {
        setSelectedContactId(ledgers[0].contact.id);
      }
    }

    const activeAccounts = accounts.filter((a) => a.isActive);
    if (!settleAccountId && activeAccounts.length > 0) {
      setSettleAccountId(activeAccounts[0].id);
    }
  }, [visible, initialContactId, ledgers, accounts]);

  const activeLedger: ContactLedgerSummary | undefined = useMemo(
    () => ledgers.find((l) => l.contact.id === selectedContactId) || ledgers[0],
    [ledgers, selectedContactId]
  );

  const activeAccounts = useMemo(
    () => accounts.filter((a) => a.isActive),
    [accounts]
  );

  const openSettleForm = () => {
    if (!activeLedger) return;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    const absNet = Math.abs(activeLedger.netBalance);
    setSettleAmountStr(absNet > 0 ? (absNet / 100).toString() : '0');
    if (!settleAccountId && activeAccounts.length > 0) {
      setSettleAccountId(activeAccounts[0].id);
    }
    setIsSettlingMode(true);
  };

  const handleConfirmSettle = async () => {
    if (!activeLedger || isSubmittingSettle) return;
    const targetAccountId = settleAccountId || activeAccounts[0]?.id;
    if (!targetAccountId && Math.abs(activeLedger.netBalance) > 0) return;

    const amountPaise = Math.max(0, Math.round((parseFloat(settleAmountStr) || 0) * 100));
    setIsSubmittingSettle(true);
    try {
      await onSettle({
        contactId: activeLedger.contact.id,
        amountPaise,
        accountId: targetAccountId || 'acc_hdfc',
      });
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
      setIsSettlingMode(false);
    } finally {
      setIsSubmittingSettle(false);
    }
  };

  const handleShareSummary = async () => {
    if (!activeLedger) return;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    const summary = formatLedgerShareSummary(activeLedger);
    if (Platform.OS === 'web') {
      try {
        if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
          await navigator.clipboard.writeText(summary);
          setCopiedFeedback(true);
          setTimeout(() => setCopiedFeedback(false), 2200);
          return;
        }
      } catch {}
    }
    try {
      await Share.share({ message: summary });
    } catch {}
  };

  const handleSaveNewContact = async () => {
    const trimmed = newContactName.trim();
    if (!trimmed) return;
    const created = await onAddContact(trimmed);
    setNewContactName('');
    setIsAddingContact(false);
    if (created) {
      setSelectedContactId(created.id);
    }
  };

  const handleSaveRename = async () => {
    if (!activeLedger) return;
    const trimmed = renameText.trim();
    if (!trimmed) return;
    await onRenameContact(activeLedger.contact.id, trimmed);
    setIsRenaming(false);
  };

  const totalOpenPositive = ledgers.reduce(
    (sum, l) => sum + (l.netBalance > 0 ? l.netBalance : 0),
    0
  );
  const totalOpenNegative = ledgers.reduce(
    (sum, l) => sum + (l.netBalance < 0 ? Math.abs(l.netBalance) : 0),
    0
  );

  return (
    <DrawerShell
      visible={visible}
      onClose={onClose}
      header={
        <DrawerHeader
          title="Shared Splits & Settle Up"
          subtitle={
            totalOpenPositive > 0
              ? `Owed to you: ${hideBalances ? '••••••' : formatCurrency(totalOpenPositive, 'INR', 'auto')}`
              : totalOpenNegative > 0
              ? `You owe: ${hideBalances ? '••••••' : formatCurrency(totalOpenNegative, 'INR', 'auto')}`
              : 'All shared balances settled'
          }
          onClose={onClose}
        />
      }
    >
      <ScrollView showsVerticalScrollIndicator={false} className="my-2">
        {/* Contact Switcher Row */}
        <View className="flex-row flex-wrap items-center gap-2 mb-4">
          {ledgers.map((l) => {
            const isSelected = activeLedger?.contact.id === l.contact.id;
            return (
              <Pressable
                key={l.contact.id}
                onPress={() => {
                  Haptics.selectionAsync().catch(() => {});
                  setSelectedContactId(l.contact.id);
                  setIsSettlingMode(false);
                  setIsRenaming(false);
                }}
                style={{
                  backgroundColor: isSelected ? colors.primaryBg : colors.bgCardSubtle,
                  borderColor: isSelected ? colors.primaryBorder : colors.border,
                }}
                className="px-3 py-1.5 rounded-full border flex-row items-center gap-x-1.5"
              >
                <Users size={12} color={isSelected ? colors.primaryLight : colors.textSecondary} />
                <Text
                  style={{ color: isSelected ? colors.primaryLight : colors.textPrimary }}
                  className="text-xs font-semibold font-sans"
                >
                  {l.contact.name}
                </Text>
                {l.unsettledCount > 0 && (
                  <View
                    style={{
                      backgroundColor:
                        l.netBalance >= 0 ? colors.incomeBg : colors.expenseBg,
                    }}
                    className="px-1.5 py-0.5 rounded-full"
                  >
                    <Text
                      style={{
                        color: l.netBalance >= 0 ? colors.income : colors.expense,
                      }}
                      className="text-[10px] font-mono font-bold"
                    >
                      {hideBalances
                        ? '•'
                        : formatCurrency(Math.abs(l.netBalance), 'INR', 'auto')}
                    </Text>
                  </View>
                )}
              </Pressable>
            );
          })}

          {!isAddingContact ? (
            <Pressable
              onPress={() => setIsAddingContact(true)}
              style={{ backgroundColor: colors.bgCardSubtle, borderColor: colors.border }}
              className="px-2.5 py-1.5 rounded-full border border-dashed flex-row items-center gap-x-1"
            >
              <Plus size={12} color={colors.textSecondary} />
              <Text style={{ color: colors.textSecondary }} className="text-xs font-medium font-sans">
                Add
              </Text>
            </Pressable>
          ) : (
            <View className="flex-row items-center gap-x-2 w-full mt-1">
              <TextInput
                value={newContactName}
                onChangeText={setNewContactName}
                placeholder="Flatmate / Friend name"
                placeholderTextColor={colors.textMuted}
                autoFocus
                style={[
                  {
                    backgroundColor: colors.bgInput,
                    borderColor: colors.border,
                    color: colors.textPrimary,
                  },
                  Platform.select({ web: { outlineStyle: 'none' } as any }),
                ]}
                className="flex-1 px-3 py-2 rounded-xl border text-xs font-sans"
              />
              <Pressable
                onPress={handleSaveNewContact}
                style={{ backgroundColor: colors.primary }}
                className="px-3.5 py-2 rounded-xl"
              >
                <Text className="text-white text-xs font-semibold font-sans">Save</Text>
              </Pressable>
            </View>
          )}
        </View>

        {activeLedger ? (
          <>
            {/* Active Contact Net Balance Card */}
            <View
              style={{
                backgroundColor: colors.bgCardSubtle,
                borderColor:
                  activeLedger.netBalance > 0
                    ? colors.incomeBorder
                    : activeLedger.netBalance < 0
                    ? colors.expenseBorder
                    : colors.border,
              }}
              className="p-4 rounded-2xl border mb-4"
            >
              <View className="flex-row items-center justify-between mb-1.5">
                {isRenaming ? (
                  <View className="flex-row items-center gap-x-2 flex-1 mr-2">
                    <TextInput
                      value={renameText}
                      onChangeText={setRenameText}
                      autoFocus
                      style={[
                        {
                          backgroundColor: colors.bgInput,
                          borderColor: colors.border,
                          color: colors.textPrimary,
                        },
                        Platform.select({ web: { outlineStyle: 'none' } as any }),
                      ]}
                      className="flex-1 px-2.5 py-1 rounded-lg border text-xs font-semibold font-sans"
                    />
                    <Pressable
                      onPress={handleSaveRename}
                      style={{ backgroundColor: colors.primary }}
                      className="px-2.5 py-1 rounded-lg"
                    >
                      <Check size={14} color="#ffffff" />
                    </Pressable>
                  </View>
                ) : (
                  <Pressable
                    onPress={() => {
                      setRenameText(activeLedger.contact.name);
                      setIsRenaming(true);
                    }}
                    className="flex-row items-center gap-x-1.5"
                  >
                    <Text style={{ color: colors.textSecondary }} className="text-xs font-semibold font-sans">
                      {activeLedger.netBalance > 0
                        ? `${activeLedger.contact.name} owes you`
                        : activeLedger.netBalance < 0
                        ? `You owe ${activeLedger.contact.name}`
                        : `Settled with ${activeLedger.contact.name}`}
                    </Text>
                    <Pencil size={11} color={colors.textMuted} />
                  </Pressable>
                )}

                <View
                  style={{
                    backgroundColor:
                      activeLedger.unsettledCount === 0 ? colors.incomeBg : colors.primaryBg,
                  }}
                  className="px-2.5 py-0.5 rounded-full"
                >
                  <Text
                    style={{
                      color:
                        activeLedger.unsettledCount === 0
                          ? colors.income
                          : colors.primaryLight,
                    }}
                    className="text-[10px] font-bold font-mono"
                  >
                    {activeLedger.unsettledCount === 0
                      ? 'ALL SETTLED'
                      : `${activeLedger.unsettledCount} OPEN`}
                  </Text>
                </View>
              </View>

              <Text
                style={{
                  color:
                    activeLedger.netBalance > 0
                      ? colors.income
                      : activeLedger.netBalance < 0
                      ? colors.expense
                      : colors.textPrimary,
                }}
                className="text-2xl font-bold font-mono mb-1"
              >
                {hideBalances
                  ? '••••••'
                  : formatCurrency(Math.abs(activeLedger.netBalance), 'INR', 'auto')}
              </Text>

              {(activeLedger.owedToYouOpen > 0 && activeLedger.youOweOpen > 0) && (
                <Text style={{ color: colors.textSecondary }} className="text-[11px] font-sans mb-2">
                  They owe {formatCurrency(activeLedger.owedToYouOpen, 'INR', 'auto')} − You owe{' '}
                  {formatCurrency(activeLedger.youOweOpen, 'INR', 'auto')}
                </Text>
              )}

              {/* Actions */}
              <View className="flex-row gap-x-2.5 mt-3">
                <Pressable
                  onPress={handleShareSummary}
                  style={{ backgroundColor: colors.bgCard, borderColor: colors.border }}
                  className="flex-1 h-10 rounded-xl border flex-row items-center justify-center gap-x-1.5 active:opacity-80"
                >
                  <Copy size={14} color={colors.textSecondary} />
                  <Text style={{ color: colors.textPrimary }} className="text-xs font-semibold font-sans">
                    {copiedFeedback ? 'Copied Summary ✓' : 'Share Summary'}
                  </Text>
                </Pressable>

                {activeLedger.unsettledCount > 0 && (
                  <Pressable
                    onPress={openSettleForm}
                    style={{ backgroundColor: colors.primary }}
                    className="flex-1 h-10 rounded-xl flex-row items-center justify-center gap-x-1.5 active:scale-[0.98]"
                  >
                    <CheckCircle2 size={14} color="#ffffff" />
                    <Text className="text-white text-xs font-bold font-sans">
                      {activeLedger.netBalance === 0 ? 'Cross-Cancel ₹0' : 'Settle Up'}
                    </Text>
                  </Pressable>
                )}
              </View>
            </View>

            {/* Inline Settle Up Confirmation Panel */}
            {isSettlingMode && (
              <View
                style={{
                  backgroundColor: isDark ? 'rgba(139, 92, 246, 0.08)' : '#faf5ff',
                  borderColor: colors.primaryBorder,
                }}
                className="p-4 rounded-2xl border mb-4 gap-y-3"
              >
                <View className="flex-row items-center justify-between">
                  <Text style={{ color: colors.textPrimary }} className="text-xs font-bold font-sans">
                    {activeLedger.netBalance >= 0
                      ? `Record Settlement Received from ${activeLedger.contact.name}`
                      : `Record Payment Made to ${activeLedger.contact.name}`}
                  </Text>
                  <Pressable onPress={() => setIsSettlingMode(false)}>
                    <Text style={{ color: colors.textMuted }} className="text-xs font-semibold">
                      Cancel
                    </Text>
                  </Pressable>
                </View>

                <View>
                  <Text style={{ color: colors.textSecondary }} className="text-[11px] font-medium mb-1">
                    Settlement Amount (₹) — full or partial
                  </Text>
                  <TextInput
                    value={settleAmountStr}
                    onChangeText={(t) => setSettleAmountStr(t.replace(/[^0-9.]/g, ''))}
                    keyboardType="decimal-pad"
                    style={[
                      {
                        backgroundColor: colors.bgInput,
                        borderColor: colors.border,
                        color: colors.textPrimary,
                      },
                      Platform.select({ web: { outlineStyle: 'none' } as any }),
                    ]}
                    className="px-3.5 py-2.5 rounded-xl border text-sm font-mono font-bold"
                  />
                </View>

                {parseFloat(settleAmountStr) > 0 && activeAccounts.length > 0 && (
                  <View>
                    <Text style={{ color: colors.textSecondary }} className="text-[11px] font-medium mb-1.5">
                      {activeLedger.netBalance >= 0 ? 'Deposited Into Account' : 'Paid From Account'}
                    </Text>
                    <View className="flex-row flex-wrap gap-1.5">
                      {activeAccounts.map((acc) => {
                        const selected = settleAccountId === acc.id;
                        return (
                          <Pressable
                            key={acc.id}
                            onPress={() => setSettleAccountId(acc.id)}
                            style={{
                              backgroundColor: selected ? colors.primaryBg : colors.bgCard,
                              borderColor: selected ? colors.primaryBorder : colors.border,
                            }}
                            className="px-3 py-1.5 rounded-xl border flex-row items-center gap-x-1.5"
                          >
                            <Building2 size={12} color={selected ? colors.primaryLight : colors.textSecondary} />
                            <Text
                              style={{ color: selected ? colors.primaryLight : colors.textPrimary }}
                              className="text-xs font-medium"
                            >
                              {acc.name}
                            </Text>
                          </Pressable>
                        );
                      })}
                    </View>
                  </View>
                )}

                <Text style={{ color: colors.textMuted }} className="text-[10px] font-sans leading-relaxed">
                  Updates your bank balance accurately while keeping monthly Income & Expense analytics untouched.
                </Text>

                <Pressable
                  onPress={handleConfirmSettle}
                  disabled={isSubmittingSettle}
                  style={{ backgroundColor: colors.primary }}
                  className="h-11 rounded-xl items-center justify-center active:scale-[0.98]"
                >
                  {isSubmittingSettle ? (
                    <ActivityIndicator color="#ffffff" size="small" />
                  ) : (
                    <Text className="text-white text-xs font-bold font-sans">
                      Confirm Settlement
                    </Text>
                  )}
                </Pressable>
              </View>
            )}

            {/* Segmented Tab: Open vs History */}
            <View
              style={{ backgroundColor: colors.bgCardSubtle, borderColor: colors.border }}
              className="flex-row p-1 rounded-xl border mb-3"
            >
              <Pressable
                onPress={() => setActiveTab('OPEN')}
                style={{
                  backgroundColor: activeTab === 'OPEN' ? colors.bgCard : 'transparent',
                }}
                className="flex-1 py-2 rounded-lg items-center"
              >
                <Text
                  style={{ color: activeTab === 'OPEN' ? colors.textPrimary : colors.textSecondary }}
                  className="text-xs font-semibold font-sans"
                >
                  Open Splits ({activeLedger.unsettledCount})
                </Text>
              </Pressable>
              <Pressable
                onPress={() => setActiveTab('HISTORY')}
                style={{
                  backgroundColor: activeTab === 'HISTORY' ? colors.bgCard : 'transparent',
                }}
                className="flex-1 py-2 rounded-lg items-center"
              >
                <Text
                  style={{ color: activeTab === 'HISTORY' ? colors.textPrimary : colors.textSecondary }}
                  className="text-xs font-semibold font-sans"
                >
                  Settled ({activeLedger.settlementHistory.length + activeLedger.settledTransactions.length})
                </Text>
              </Pressable>
            </View>

            {/* Feed */}
            {activeTab === 'OPEN' ? (
              activeLedger.unsettledTransactions.length === 0 ? (
                <View className="items-center py-8 px-4">
                  <CheckCircle2 size={32} color={colors.income} />
                  <Text style={{ color: colors.textPrimary }} className="text-sm font-bold font-sans mt-2.5">
                    Zero Pending Splits
                  </Text>
                  <Text style={{ color: colors.textSecondary }} className="text-xs font-sans text-center mt-1">
                    Split any existing SMS or manual transaction using 1-tap "50/50" in transaction details.
                  </Text>
                </View>
              ) : (
                <View className="gap-y-2 pb-4">
                  {activeLedger.unsettledTransactions.map((tx) => {
                    const split = getTransactionPeerSplits(tx).find(
                      (s) => s.contactId === activeLedger.contact.id
                    );
                    if (!split) return null;
                    const rem = getRemainingSplitAmount(tx, activeLedger.contact.id);
                    const isYouOwe = split.direction === 'YOU_OWE';
                    return (
                      <Pressable
                        key={tx.id}
                        onPress={() => onSelectTransaction?.(tx)}
                        style={{ backgroundColor: colors.bgCardSubtle, borderColor: colors.border }}
                        className="p-3.5 rounded-2xl border flex-row items-center justify-between active:opacity-80"
                      >
                        <View className="flex-1 mr-3">
                          <Text style={{ color: colors.textPrimary }} className="text-sm font-semibold font-sans" numberOfLines={1}>
                            {tx.merchantName}
                          </Text>
                          <Text style={{ color: colors.textSecondary }} className="text-[11px] font-sans mt-0.5">
                            {formatDateDDMMYYYY(tx.date)} •{' '}
                            {isYouOwe
                              ? `${activeLedger.contact.name} paid ${formatCurrency(tx.amount, tx.currency, 'auto')}`
                              : `Paid ${formatCurrency(tx.amount, tx.currency, 'auto')}`}
                          </Text>
                        </View>
                        <View className="items-end">
                          <Text
                            style={{ color: isYouOwe ? colors.expense : colors.income }}
                            className="text-sm font-bold font-mono"
                          >
                            {hideBalances
                              ? '••••'
                              : `${isYouOwe ? '−' : '+'}${formatCurrency(rem, tx.currency, 'auto')}`}
                          </Text>
                          <Text style={{ color: colors.textMuted }} className="text-[10px] font-sans mt-0.5">
                            {split.status === 'PARTIAL' ? 'Partially settled' : isYouOwe ? 'you owe' : 'owes you'}
                          </Text>
                        </View>
                      </Pressable>
                    );
                  })}
                </View>
              )
            ) : (
              <View className="gap-y-2 pb-4">
                {activeLedger.settlementHistory.map((tx) => (
                  <Pressable
                    key={tx.id}
                    onPress={() => onSelectTransaction?.(tx)}
                    style={{ backgroundColor: colors.incomeBg, borderColor: colors.incomeBorder }}
                    className="p-3.5 rounded-2xl border flex-row items-center justify-between active:opacity-80"
                  >
                    <View className="flex-row items-center gap-x-2.5 flex-1 mr-2">
                      <ArrowLeftRight size={15} color={colors.income} />
                      <View className="flex-1">
                        <Text style={{ color: colors.textPrimary }} className="text-xs font-bold font-sans" numberOfLines={1}>
                          {tx.merchantName}
                        </Text>
                        <Text style={{ color: colors.textSecondary }} className="text-[11px] font-sans mt-0.5">
                          Settlement • {formatDateDDMMYYYY(tx.date)}
                        </Text>
                      </View>
                    </View>
                    <Text style={{ color: colors.income }} className="text-sm font-bold font-mono">
                      {hideBalances ? '••••' : formatCurrency(tx.amount, tx.currency, 'auto')}
                    </Text>
                  </Pressable>
                ))}

                {activeLedger.settledTransactions.map((tx) => {
                  const split = getTransactionPeerSplits(tx).find(
                    (s) => s.contactId === activeLedger.contact.id
                  );
                  return (
                    <Pressable
                      key={tx.id}
                      onPress={() => onSelectTransaction?.(tx)}
                      style={{ backgroundColor: colors.bgCardSubtle, borderColor: colors.border }}
                      className="p-3.5 rounded-2xl border flex-row items-center justify-between active:opacity-80"
                    >
                      <View className="flex-1 mr-3">
                        <Text style={{ color: colors.textPrimary }} className="text-sm font-semibold font-sans" numberOfLines={1}>
                          {tx.merchantName}
                        </Text>
                        <Text style={{ color: colors.textSecondary }} className="text-[11px] font-sans mt-0.5">
                          {formatDateDDMMYYYY(tx.date)} • Settled ✓
                        </Text>
                      </View>
                      <Text style={{ color: colors.textSecondary }} className="text-xs font-mono font-semibold">
                        {hideBalances
                          ? '••••'
                          : formatCurrency(split?.owedAmount || 0, tx.currency, 'auto')}
                      </Text>
                    </Pressable>
                  );
                })}

                {activeLedger.settlementHistory.length === 0 &&
                  activeLedger.settledTransactions.length === 0 && (
                    <Text style={{ color: colors.textSecondary }} className="text-xs text-center py-8 font-sans">
                      No settled splits yet.
                    </Text>
                  )}
              </View>
            )}
          </>
        ) : null}
      </ScrollView>
    </DrawerShell>
  );
};
