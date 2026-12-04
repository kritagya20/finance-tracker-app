import React, { useState, useMemo, useEffect } from 'react';
import {
  View,
  Text,
  Pressable,
  ScrollView,
  TextInput,
  ActivityIndicator,
  Platform,
} from 'react-native';
import * as Haptics from 'expo-haptics';
import {
  CheckCircle2,
  Plus,
  ArrowLeftRight,
  ArrowDownLeft,
  ArrowUpRight,
  ChevronRight,
  Pencil,
  Check,
  X,
  Building2,
} from '../icons';
import { DrawerShell } from '../ui/DrawerShell';
import { DrawerHeader } from '../ui/DrawerHeader';
import { SegmentedTabs } from '../ui/SegmentedTabs';
import { getAvatarColor } from '../common/TransactionItem';
import { Account, SplitContact, Transaction } from '@/domain/models/types';
import { formatCurrency } from '@/domain/engine/moneyUtils';
import { formatDateDDMMYYYY } from '@/domain/engine/dateUtils';
import {
  ContactLedgerSummary,
  computeContactLedgers,
  getEffectiveExpenseAmount,
  getParticipantInitials,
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

    const activeAcc = accounts.filter((a) => a.isActive);
    if (!settleAccountId && activeAcc.length > 0) {
      setSettleAccountId(activeAcc[0].id);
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

  const accountNameById = useMemo(() => {
    const map = new Map<string, string>();
    accounts.forEach((a) => map.set(a.id, a.name));
    return map;
  }, [accounts]);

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

  const settleAmountPaise = Math.max(
    0,
    Math.round((parseFloat(settleAmountStr) || 0) * 100)
  );
  const canConfirmSettle =
    !isSubmittingSettle &&
    Boolean(activeLedger) &&
    (activeLedger?.netBalance === 0 || settleAmountPaise > 0);

  const handleConfirmSettle = async () => {
    if (!activeLedger || !canConfirmSettle) return;
    const targetAccountId = settleAccountId || activeAccounts[0]?.id;
    if (!targetAccountId && Math.abs(activeLedger.netBalance) > 0) return;

    setIsSubmittingSettle(true);
    try {
      await onSettle({
        contactId: activeLedger.contact.id,
        amountPaise: settleAmountPaise,
        accountId: targetAccountId || 'acc_hdfc',
      });
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
      setIsSettlingMode(false);
    } finally {
      setIsSubmittingSettle(false);
    }
  };

  const handleSaveNewContact = async () => {
    const trimmed = newContactName.trim();
    if (!trimmed) return;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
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
    Haptics.selectionAsync().catch(() => {});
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

  const headerSubtitle = useMemo(() => {
    if (totalOpenPositive > 0 && totalOpenNegative > 0) {
      return hideBalances
        ? 'Owed ••••••  •  You owe ••••••'
        : `Owed ${formatCurrency(totalOpenPositive, 'INR', 'auto')}  •  You owe ${formatCurrency(totalOpenNegative, 'INR', 'auto')}`;
    }
    if (totalOpenPositive > 0) {
      return `Total owed to you: ${
        hideBalances ? '••••••' : formatCurrency(totalOpenPositive, 'INR', 'auto')
      }`;
    }
    if (totalOpenNegative > 0) {
      return `Total you owe: ${
        hideBalances ? '••••••' : formatCurrency(totalOpenNegative, 'INR', 'auto')
      }`;
    }
    return 'All shared balances are settled';
  }, [totalOpenPositive, totalOpenNegative, hideBalances]);

  const activeName = activeLedger?.contact.name || '';
  const activeAvatarColor = getAvatarColor(activeName);
  const historyCount = activeLedger
    ? activeLedger.settlementHistory.length + activeLedger.settledTransactions.length
    : 0;

  return (
    <DrawerShell
      visible={visible}
      onClose={onClose}
      height="84%"
      header={
        <DrawerHeader
          title="Shared Splits & Settle Up"
          subtitle={headerSubtitle}
          onClose={onClose}
        />
      }
    >
      <View className="my-1">
        {/* Horizontal Contact Switcher */}
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={{ gap: 8, paddingVertical: 2 }}
          className="mb-4"
        >
          {ledgers.map((l) => {
            const isSelected = activeLedger?.contact.id === l.contact.id;
            const avatarColor = getAvatarColor(l.contact.name);
            const hasBalance = l.unsettledCount > 0 && l.netBalance !== 0;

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
                  height: 38,
                }}
                className="pl-1.5 pr-3 rounded-full border flex-row items-center gap-x-2 active:opacity-80"
              >
                <View
                  style={{ backgroundColor: avatarColor }}
                  className="size-6 rounded-full items-center justify-center"
                >
                  <Text className="text-white text-[10px] font-bold font-sans">
                    {getParticipantInitials(l.contact.name)}
                  </Text>
                </View>

                <Text
                  style={{ color: isSelected ? colors.primaryLight : colors.textPrimary }}
                  className="text-xs font-semibold font-sans"
                >
                  {l.contact.name}
                </Text>

                {hasBalance && (
                  <Text
                    style={{
                      color: l.netBalance > 0 ? colors.income : colors.expense,
                    }}
                    className="text-[11px] font-mono font-bold"
                  >
                    {hideBalances
                      ? '••'
                      : `${l.netBalance > 0 ? '+' : '−'}${formatCurrency(
                          Math.abs(l.netBalance),
                          'INR',
                          'auto'
                        )}`}
                  </Text>
                )}
              </Pressable>
            );
          })}

          <Pressable
            onPress={() => {
              Haptics.selectionAsync().catch(() => {});
              setIsAddingContact((prev) => !prev);
            }}
            style={{
              backgroundColor: colors.bgCardSubtle,
              borderColor: colors.border,
              height: 38,
            }}
            className="px-3.5 rounded-full border border-dashed flex-row items-center gap-x-1.5 active:opacity-80"
          >
            <Plus size={13} color={colors.primaryLight} />
            <Text style={{ color: colors.primaryLight }} className="text-xs font-semibold font-sans">
              Add person
            </Text>
          </Pressable>
        </ScrollView>

        {/* Inline Add Person Input */}
        {isAddingContact && (
          <View className="flex-row items-center gap-x-2 mb-4">
            <TextInput
              value={newContactName}
              onChangeText={setNewContactName}
              placeholder="Enter flatmate or friend name..."
              placeholderTextColor={colors.textMuted}
              returnKeyType="done"
              onSubmitEditing={handleSaveNewContact}
              autoFocus
              style={[
                {
                  backgroundColor: colors.bgInput,
                  borderColor: colors.border,
                  color: colors.textPrimary,
                  height: 44,
                  fontSize: 13,
                  fontFamily: 'Inter-Medium',
                },
                Platform.select({ web: { outlineStyle: 'none' } as any }),
              ]}
              className="flex-1 px-3.5 rounded-xl border"
            />
            <Pressable
              onPress={handleSaveNewContact}
              style={{ backgroundColor: colors.primary, height: 44 }}
              className="px-4 rounded-xl items-center justify-center active:opacity-90"
            >
              <Text className="text-white text-xs font-bold font-sans">Save</Text>
            </Pressable>
            <Pressable
              onPress={() => {
                setIsAddingContact(false);
                setNewContactName('');
              }}
              style={{
                backgroundColor: colors.bgCardSubtle,
                borderColor: colors.border,
                height: 44,
                width: 44,
              }}
              className="rounded-xl border items-center justify-center"
            >
              <X size={16} color={colors.textSecondary} />
            </Pressable>
          </View>
        )}

        {activeLedger ? (
          <>
            {/* Active Contact Summary Card */}
            <View
              style={{
                backgroundColor: colors.bgCardSubtle,
                borderColor: colors.border,
              }}
              className="p-4 rounded-2xl border mb-4"
            >
              {/* Card Header: Avatar + Name + Open Status */}
              <View className="flex-row items-center justify-between mb-3">
                {isRenaming ? (
                  <View className="flex-row items-center gap-x-2 flex-1 mr-2">
                    <TextInput
                      value={renameText}
                      onChangeText={setRenameText}
                      returnKeyType="done"
                      onSubmitEditing={handleSaveRename}
                      autoFocus
                      style={[
                        {
                          backgroundColor: colors.bgInput,
                          borderColor: colors.border,
                          color: colors.textPrimary,
                          height: 36,
                        },
                        Platform.select({ web: { outlineStyle: 'none' } as any }),
                      ]}
                      className="flex-1 px-3 rounded-lg border text-xs font-semibold font-sans"
                    />
                    <Pressable
                      onPress={handleSaveRename}
                      style={{ backgroundColor: colors.primary, height: 36, width: 36 }}
                      className="rounded-lg items-center justify-center"
                    >
                      <Check size={14} color="#ffffff" />
                    </Pressable>
                    <Pressable
                      onPress={() => setIsRenaming(false)}
                      style={{
                        backgroundColor: colors.bgCard,
                        borderColor: colors.border,
                        height: 36,
                        width: 36,
                      }}
                      className="rounded-lg border items-center justify-center"
                    >
                      <X size={14} color={colors.textSecondary} />
                    </Pressable>
                  </View>
                ) : (
                  <Pressable
                    onPress={() => {
                      setRenameText(activeLedger.contact.name);
                      setIsRenaming(true);
                    }}
                    className="flex-row items-center gap-x-2.5 flex-1 mr-2 active:opacity-80"
                  >
                    <View
                      style={{ backgroundColor: activeAvatarColor }}
                      className="size-10 rounded-full items-center justify-center"
                    >
                      <Text className="text-white text-xs font-bold font-sans">
                        {getParticipantInitials(activeLedger.contact.name)}
                      </Text>
                    </View>
                    <View className="flex-1">
                      <View className="flex-row items-center gap-x-1.5">
                        <Text
                          style={{ color: colors.textPrimary }}
                          className="text-base font-bold font-sans"
                          numberOfLines={1}
                        >
                          {activeLedger.contact.name}
                        </Text>
                        <Pencil size={11} color={colors.textMuted} />
                      </View>
                      <Text style={{ color: colors.textSecondary }} className="text-xs font-sans">
                        {activeLedger.netBalance > 0
                          ? `Owes you net balance`
                          : activeLedger.netBalance < 0
                          ? `You owe net balance`
                          : activeLedger.unsettledCount > 0
                          ? 'Two-way splits offset cleanly'
                          : 'All expenses settled'}
                      </Text>
                    </View>
                  </Pressable>
                )}

                <View
                  style={{
                    backgroundColor:
                      activeLedger.unsettledCount === 0 ? colors.incomeBg : colors.primaryBg,
                    borderColor:
                      activeLedger.unsettledCount === 0 ? colors.incomeBorder : colors.primaryBorder,
                  }}
                  className="px-2.5 py-1 rounded-full border"
                >
                  <Text
                    style={{
                      color:
                        activeLedger.unsettledCount === 0
                          ? colors.income
                          : colors.primaryLight,
                    }}
                    className="text-[11px] font-bold font-mono"
                  >
                    {activeLedger.unsettledCount === 0
                      ? 'Settled ✓'
                      : `${activeLedger.unsettledCount} open`}
                  </Text>
                </View>
              </View>

              {/* Hero Balance */}
              <Text
                style={{
                  color:
                    activeLedger.netBalance > 0
                      ? colors.income
                      : activeLedger.netBalance < 0
                      ? colors.expense
                      : colors.textPrimary,
                }}
                className="text-3xl font-bold font-mono tracking-tight"
              >
                {hideBalances
                  ? '••••••'
                  : activeLedger.netBalance === 0
                  ? formatCurrency(0, 'INR', 'auto')
                  : `${activeLedger.netBalance > 0 ? '+' : '−'}${formatCurrency(
                      Math.abs(activeLedger.netBalance),
                      'INR',
                      'auto'
                    )}`}
              </Text>

              {/* Two-Way Ledger Breakdown Strip */}
              {activeLedger.unsettledCount > 0 && (
                <View
                  style={{ backgroundColor: colors.bgCard, borderColor: colors.border }}
                  className="mt-3 rounded-xl border flex-row items-center"
                >
                  <View className="flex-1 px-3 py-2.5">
                    <Text style={{ color: colors.textMuted }} className="text-[10px] font-semibold font-sans uppercase tracking-wider">
                      They owe you
                    </Text>
                    <Text style={{ color: colors.income }} className="text-sm font-bold font-mono mt-0.5">
                      {hideBalances ? '••••' : formatCurrency(activeLedger.owedToYouOpen, 'INR', 'auto')}
                    </Text>
                  </View>

                  <View
                    style={{ backgroundColor: colors.borderDivider, width: 1, height: '65%' }}
                  />

                  <View className="flex-1 px-3 py-2.5">
                    <Text style={{ color: colors.textMuted }} className="text-[10px] font-semibold font-sans uppercase tracking-wider">
                      You owe
                    </Text>
                    <Text
                      style={{ color: activeLedger.youOweOpen > 0 ? colors.expense : colors.textSecondary }}
                      className="text-sm font-bold font-mono mt-0.5"
                    >
                      {hideBalances ? '••••' : formatCurrency(activeLedger.youOweOpen, 'INR', 'auto')}
                    </Text>
                  </View>
                </View>
              )}

              {/* Settle Up Action */}
              {activeLedger.unsettledCount > 0 && (
                <Pressable
                  onPress={openSettleForm}
                  style={{ backgroundColor: colors.primary }}
                  className="h-11 rounded-xl flex-row items-center justify-center gap-x-1.5 mt-3.5 active:scale-[0.98]"
                >
                  <CheckCircle2 size={15} color="#ffffff" />
                  <Text className="text-white text-xs font-bold font-sans">
                    {activeLedger.netBalance === 0 ? 'Cross-Cancel ₹0' : 'Settle Up'}
                  </Text>
                </Pressable>
              )}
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
                  <Text style={{ color: colors.textPrimary }} className="text-xs font-bold font-sans flex-1 mr-2">
                    {activeLedger.netBalance >= 0
                      ? `Receive Settlement from ${activeLedger.contact.name}`
                      : `Pay Settlement to ${activeLedger.contact.name}`}
                  </Text>
                  <Pressable onPress={() => setIsSettlingMode(false)} className="active:opacity-70">
                    <Text style={{ color: colors.textMuted }} className="text-xs font-semibold font-sans">
                      Cancel
                    </Text>
                  </Pressable>
                </View>

                <View>
                  <Text style={{ color: colors.textSecondary }} className="text-[11px] font-medium font-sans mb-1.5">
                    Settlement Amount (full or partial)
                  </Text>
                  <View
                    style={{ backgroundColor: colors.bgInput, borderColor: colors.border, height: 44 }}
                    className="flex-row items-center px-3.5 rounded-xl border"
                  >
                    <Text style={{ color: colors.textMuted }} className="text-sm font-mono font-bold mr-1.5">
                      ₹
                    </Text>
                    <TextInput
                      value={settleAmountStr}
                      onChangeText={(t) => setSettleAmountStr(t.replace(/[^0-9.]/g, ''))}
                      selectTextOnFocus
                      keyboardType="decimal-pad"
                      style={[
                        { color: colors.textPrimary, flex: 1 },
                        Platform.select({ web: { outlineStyle: 'none' } as any }),
                      ]}
                      className="text-sm font-mono font-bold"
                    />
                  </View>
                </View>

                {settleAmountPaise > 0 && activeAccounts.length > 0 && (
                  <View>
                    <Text style={{ color: colors.textSecondary }} className="text-[11px] font-medium font-sans mb-1.5">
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
                              className="text-xs font-medium font-sans"
                            >
                              {acc.name}
                            </Text>
                          </Pressable>
                        );
                      })}
                    </View>
                  </View>
                )}

                <Text style={{ color: colors.textMuted }} className="text-[11px] font-sans leading-relaxed">
                  Marks oldest open splits as settled first (FIFO) and adjusts account balance without skewing spend analytics.
                </Text>

                <Pressable
                  onPress={handleConfirmSettle}
                  disabled={!canConfirmSettle}
                  style={{
                    backgroundColor: colors.primary,
                    opacity: canConfirmSettle ? 1 : 0.45,
                  }}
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

            {/* Native App Segmented Tabs: Open vs Settled */}
            <View className="mb-3.5">
              <SegmentedTabs
                size="sm"
                showIcons={false}
                activeTab={activeTab}
                onTabChange={(key) => setActiveTab(key as 'OPEN' | 'HISTORY')}
                tabs={[
                  { key: 'OPEN', label: 'Open Splits', badge: activeLedger.unsettledCount },
                  { key: 'HISTORY', label: 'Settled', badge: historyCount },
                ]}
              />
            </View>

            {/* Open Splits / Settled History Feed */}
            {activeTab === 'OPEN' ? (
              activeLedger.unsettledTransactions.length === 0 ? (
                <View
                  style={{ backgroundColor: colors.bgCardSubtle, borderColor: colors.border }}
                  className="items-center py-8 px-5 rounded-2xl border"
                >
                  <View
                    style={{ backgroundColor: colors.incomeBg, borderColor: colors.incomeBorder }}
                    className="size-11 rounded-full border items-center justify-center mb-3"
                  >
                    <CheckCircle2 size={22} color={colors.income} />
                  </View>
                  <Text style={{ color: colors.textPrimary }} className="text-sm font-bold font-sans">
                    Zero Pending Splits
                  </Text>
                  <Text style={{ color: colors.textSecondary }} className="text-xs font-sans text-center mt-1 leading-relaxed">
                    All expenses with {activeLedger.contact.name} are settled. Tap Split Expense when adding or viewing any expense to track shared bills here.
                  </Text>
                </View>
              ) : (
                <View className="gap-y-2.5 pb-4">
                  {activeLedger.unsettledTransactions.map((tx) => {
                    const split = getTransactionPeerSplits(tx).find(
                      (s) => s.contactId === activeLedger.contact.id
                    );
                    if (!split) return null;
                    const rem = getRemainingSplitAmount(tx, activeLedger.contact.id);
                    const isYouOwe = split.direction === 'YOU_OWE';
                    const isPartial = split.status === 'PARTIAL' && split.settledAmount > 0;
                    const settledPct =
                      split.owedAmount > 0
                        ? Math.min(100, Math.round((split.settledAmount / split.owedAmount) * 100))
                        : 0;
                    const myShare = getEffectiveExpenseAmount(tx);

                    return (
                      <Pressable
                        key={tx.id}
                        onPress={() => onSelectTransaction?.(tx)}
                        style={{ backgroundColor: colors.bgCardSubtle, borderColor: colors.border }}
                        className="p-3.5 rounded-2xl border flex-row items-center gap-x-3 active:opacity-80"
                      >
                        <View
                          style={{
                            backgroundColor: isYouOwe ? colors.expenseBg : colors.incomeBg,
                            borderColor: isYouOwe ? colors.expenseBorder : colors.incomeBorder,
                          }}
                          className="size-10 rounded-xl border items-center justify-center"
                        >
                          {isYouOwe ? (
                            <ArrowUpRight size={17} color={colors.expense} />
                          ) : (
                            <ArrowDownLeft size={17} color={colors.income} />
                          )}
                        </View>

                        <View className="flex-1 min-w-0">
                          <View className="flex-row items-center gap-x-1.5">
                            <Text
                              style={{ color: colors.textPrimary }}
                              className="text-sm font-semibold font-sans shrink"
                              numberOfLines={1}
                            >
                              {tx.merchantName}
                            </Text>
                            {isPartial && (
                              <View
                                style={{ backgroundColor: colors.primaryBg }}
                                className="px-1.5 py-0.5 rounded"
                              >
                                <Text style={{ color: colors.primaryLight }} className="text-[9px] font-bold font-mono">
                                  PARTIAL
                                </Text>
                              </View>
                            )}
                          </View>

                          <Text style={{ color: colors.textSecondary }} className="text-[11px] font-sans mt-0.5" numberOfLines={1}>
                            {formatDateDDMMYYYY(tx.date)} •{' '}
                            {isYouOwe
                              ? `${activeLedger.contact.name} paid ${
                                  hideBalances ? '••••' : formatCurrency(tx.amount, tx.currency, 'auto')
                                }`
                              : `Paid ${
                                  hideBalances ? '••••' : formatCurrency(tx.amount, tx.currency, 'auto')
                                } • Your share ${
                                  hideBalances ? '••••' : formatCurrency(myShare, tx.currency, 'auto')
                                }`}
                          </Text>

                          {isPartial && (
                            <View className="mt-1.5">
                              <View
                                style={{ backgroundColor: colors.borderDivider, height: 3 }}
                                className="w-full rounded-full overflow-hidden"
                              >
                                <View
                                  style={{
                                    backgroundColor: colors.income,
                                    width: `${settledPct}%`,
                                    height: 3,
                                  }}
                                />
                              </View>
                              <Text style={{ color: colors.textMuted }} className="text-[10px] font-mono mt-0.5">
                                {hideBalances
                                  ? 'Partially settled'
                                  : `${formatCurrency(split.settledAmount, tx.currency, 'auto')} of ${formatCurrency(
                                      split.owedAmount,
                                      tx.currency,
                                      'auto'
                                    )} settled`}
                              </Text>
                            </View>
                          )}
                        </View>

                        <View className="flex-row items-center gap-x-1.5">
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
                              {isYouOwe ? 'You owe' : 'Owes you'}
                            </Text>
                          </View>
                          {onSelectTransaction && (
                            <ChevronRight size={14} color={colors.textMuted} />
                          )}
                        </View>
                      </Pressable>
                    );
                  })}
                </View>
              )
            ) : (
              <View className="gap-y-2.5 pb-4">
                {activeLedger.settlementHistory.map((tx) => {
                  const accountName = accountNameById.get(tx.accountId);
                  return (
                    <Pressable
                      key={tx.id}
                      onPress={() => onSelectTransaction?.(tx)}
                      style={{ backgroundColor: colors.incomeBg, borderColor: colors.incomeBorder }}
                      className="p-3.5 rounded-2xl border flex-row items-center gap-x-3 active:opacity-80"
                    >
                      <View
                        style={{ backgroundColor: colors.bgCard, borderColor: colors.incomeBorder }}
                        className="size-10 rounded-xl border items-center justify-center"
                      >
                        <ArrowLeftRight size={16} color={colors.income} />
                      </View>
                      <View className="flex-1 min-w-0">
                        <Text
                          style={{ color: colors.textPrimary }}
                          className="text-sm font-semibold font-sans"
                          numberOfLines={1}
                        >
                          {tx.merchantName}
                        </Text>
                        <Text style={{ color: colors.textSecondary }} className="text-[11px] font-sans mt-0.5">
                          {formatDateDDMMYYYY(tx.date)}
                          {accountName ? ` • ${accountName}` : ' • Settlement'}
                        </Text>
                      </View>
                      <View className="items-end">
                        <Text style={{ color: colors.income }} className="text-sm font-bold font-mono">
                          {hideBalances ? '••••' : formatCurrency(tx.amount, tx.currency, 'auto')}
                        </Text>
                        <Text style={{ color: colors.income }} className="text-[10px] font-semibold font-sans mt-0.5">
                          Settled ✓
                        </Text>
                      </View>
                    </Pressable>
                  );
                })}

                {activeLedger.settledTransactions.map((tx) => {
                  const split = getTransactionPeerSplits(tx).find(
                    (s) => s.contactId === activeLedger.contact.id
                  );
                  return (
                    <Pressable
                      key={tx.id}
                      onPress={() => onSelectTransaction?.(tx)}
                      style={{ backgroundColor: colors.bgCardSubtle, borderColor: colors.border }}
                      className="p-3.5 rounded-2xl border flex-row items-center gap-x-3 active:opacity-80"
                    >
                      <View
                        style={{ backgroundColor: colors.bgCard, borderColor: colors.border }}
                        className="size-10 rounded-xl border items-center justify-center"
                      >
                        <CheckCircle2 size={16} color={colors.income} />
                      </View>
                      <View className="flex-1 min-w-0">
                        <Text
                          style={{ color: colors.textPrimary }}
                          className="text-sm font-semibold font-sans"
                          numberOfLines={1}
                        >
                          {tx.merchantName}
                        </Text>
                        <Text style={{ color: colors.textSecondary }} className="text-[11px] font-sans mt-0.5">
                          {formatDateDDMMYYYY(tx.date)} • Bill{' '}
                          {hideBalances ? '••••' : formatCurrency(tx.amount, tx.currency, 'auto')}
                        </Text>
                      </View>
                      <View className="flex-row items-center gap-x-1.5">
                        <View className="items-end">
                          <Text style={{ color: colors.textPrimary }} className="text-xs font-mono font-bold">
                            {hideBalances
                              ? '••••'
                              : formatCurrency(split?.owedAmount || 0, tx.currency, 'auto')}
                          </Text>
                          <Text style={{ color: colors.income }} className="text-[10px] font-semibold font-sans mt-0.5">
                            Settled ✓
                          </Text>
                        </View>
                        {onSelectTransaction && (
                          <ChevronRight size={14} color={colors.textMuted} />
                        )}
                      </View>
                    </Pressable>
                  );
                })}

                {historyCount === 0 && (
                  <View
                    style={{ backgroundColor: colors.bgCardSubtle, borderColor: colors.border }}
                    className="items-center py-8 px-5 rounded-2xl border"
                  >
                    <View
                      style={{ backgroundColor: colors.bgCard, borderColor: colors.border }}
                      className="size-11 rounded-full border items-center justify-center mb-3"
                    >
                      <ArrowLeftRight size={20} color={colors.textMuted} />
                    </View>
                    <Text style={{ color: colors.textPrimary }} className="text-sm font-bold font-sans">
                      No Settled History Yet
                    </Text>
                    <Text style={{ color: colors.textSecondary }} className="text-xs font-sans text-center mt-1 leading-relaxed">
                      Completed settlements and paid-off bills with {activeLedger.contact.name} will appear here.
                    </Text>
                  </View>
                )}
              </View>
            )}
          </>
        ) : null}
      </View>
    </DrawerShell>
  );
};
