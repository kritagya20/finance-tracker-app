import React, { useState, useEffect, useMemo } from 'react';
import { View, Text, Modal, Pressable, ScrollView, StyleSheet, Platform, ActivityIndicator } from 'react-native';
import * as Haptics from 'expo-haptics';
import { X, Pencil, Trash2, Tag, Building2, Calendar, FileText, Users, CheckCircle2, ArrowLeft } from '../icons';
import { Transaction, Category, Account, SplitContact } from '@/domain/models/types';
import { formatDateTimeDDMMYYYY } from '@/domain/engine/dateUtils';
import { getCategoryById } from '@/domain/engine/categories';
import {
  buildEqualPeerSplit,
  buildMultiPeerSplitPayload,
  computeContactLedgers,
  findSuggestedSettlementMatch,
  getEffectiveExpenseAmount,
  getRemainingSplitAmount,
  getTransactionPeerSplits,
} from '@/domain/engine/splitUtils';
import { FinanceService } from '@/services/FinanceService';
import {
  SplitExpenseSheetContent,
  SplitConfiguration,
  recomputeSplitAllocations,
  splitConfigurationFromTransaction,
} from '../splits/SplitExpenseDrawer';
import { useTheme } from '../../context/ThemeContext';
import { usePrivacy } from '../../context/PrivacyContext';

interface TransactionDetailDrawerProps {
  visible: boolean;
  transaction: Transaction | null;
  categories?: Category[];
  accounts?: Account[];
  onClose: () => void;
  showBack?: boolean;
  onBack?: () => void;
  onEdit?: (transaction: Transaction) => void;
  onDelete?: (id: string) => void;
  onTransactionUpdated?: (updated?: Transaction) => void;
  onOpenSplitsLedger?: (contactId: string) => void;
}

export const TransactionDetailDrawer: React.FC<TransactionDetailDrawerProps> = ({
  visible,
  transaction,
  categories = [],
  accounts = [],
  onClose,
  showBack,
  onBack,
  onEdit,
  onDelete,
  onTransactionUpdated,
  onOpenSplitsLedger,
}) => {
  const { colors, isDark } = useTheme();
  const { hideBalances } = usePrivacy();
  const [contacts, setContacts] = useState<SplitContact[]>([]);
  const [allTransactions, setAllTransactions] = useState<Transaction[]>([]);
  const [isApplyingSplit, setIsApplyingSplit] = useState(false);
  const [splitError, setSplitError] = useState<string | null>(null);
  const [localTx, setLocalTx] = useState<Transaction | null>(transaction);
  const [isSplitMode, setIsSplitMode] = useState(false);
  const [sheetHeight, setSheetHeight] = useState<number | undefined>(undefined);
  const contactsRef = React.useRef<SplitContact[]>(contacts);
  contactsRef.current = contacts;

  useEffect(() => {
    setLocalTx(transaction);
    setIsSplitMode(false);
    setSplitError(null);
  }, [transaction]);

  useEffect(() => {
    let mounted = true;
    if (visible && transaction) {
      const repo = FinanceService.getRepo();
      Promise.all([repo.getSplitContacts(), repo.getTransactions()])
        .then(([c, txs]) => {
          if (mounted) {
            setContacts(c);
            setAllTransactions(txs);
          }
        })
        .catch(() => { });
    }
    return () => {
      mounted = false;
    };
  }, [visible, transaction?.id]);

  const activeTx = localTx || transaction;

  const primaryContact: SplitContact = useMemo(
    () =>
      contacts.find((c) => c.isDefaultFlatmate) ||
      contacts[0] || {
        id: 'contact_flatmate',
        name: 'Flatmate',
        isDefaultFlatmate: true,
        createdAt: Date.now(),
      },
    [contacts]
  );

  const settlementSuggestion = useMemo(() => {
    if (!activeTx || activeTx.type !== 'INCOME' || activeTx.isSettlement) return null;
    const ledgers = computeContactLedgers(allTransactions, contacts);
    return findSuggestedSettlementMatch(activeTx, ledgers);
  }, [activeTx, allTransactions, contacts]);

  if (!activeTx) return null;

  const isIncome = activeTx.type === 'INCOME';
  const activeSplits = getTransactionPeerSplits(activeTx);
  const effectiveShare =
    activeTx.type === 'EXPENSE' && !activeTx.isSettlement
      ? getEffectiveExpenseAmount(activeTx)
      : activeTx.amount;

  const handleApplyMultiSplit = async (config: SplitConfiguration) => {
    if (isApplyingSplit) return;
    setSplitError(null);
    setIsApplyingSplit(true);
    try {
      const repo = FinanceService.getRepo();
      const currentContacts = contactsRef.current;
      const allocations = recomputeSplitAllocations(config, activeTx.amount);
      const built = buildMultiPeerSplitPayload({
        totalAmountPaise: activeTx.amount,
        contacts: currentContacts,
        allocationsByParticipantPaise: allocations,
        paidById: config.paidById,
      });
      const updated = await repo.updateTransaction(activeTx.id, {
        personalShareAmount: built.personalShareAmount,
        paidByContactId: built.paidByContactId,
        peerSplit: built.peerSplit,
        peerSplits: built.peerSplits,
      });
      setLocalTx(updated);
      setIsSplitMode(false);
      onTransactionUpdated?.(updated);
    } catch (err: any) {
      const msg = err?.message || 'Unable to save split. Please try again.';
      setSplitError(msg);
      throw err;
    } finally {
      setIsApplyingSplit(false);
    }
  };

  const handleClearMultiSplit = async () => {
    if (isApplyingSplit) return;
    setSplitError(null);
    setIsApplyingSplit(true);
    try {
      const repo = FinanceService.getRepo();
      const updated = await repo.updateTransaction(activeTx.id, {
        personalShareAmount: undefined,
        paidByContactId: undefined,
        peerSplit: undefined,
        peerSplits: [],
      });
      setLocalTx(updated);
      setIsSplitMode(false);
      onTransactionUpdated?.(updated);
    } catch (err: any) {
      const msg = err?.message || 'Unable to remove split. Please try again.';
      setSplitError(msg);
      throw err;
    } finally {
      setIsApplyingSplit(false);
    }
  };

  const handleQuickHalfSplit = async () => {
    if (isApplyingSplit) return;
    setSplitError(null);
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => { });
    setIsApplyingSplit(true);
    try {
      const repo = FinanceService.getRepo();
      let targetContact = primaryContact;
      if (targetContact.id === 'contact_flatmate') {
        const created = await repo.addSplitContact({
          name: 'Flatmate',
          isDefaultFlatmate: true,
        });
        const nextContacts = [...contactsRef.current, created];
        contactsRef.current = nextContacts;
        setContacts(nextContacts);
        targetContact = created;
      }
      const built = buildEqualPeerSplit(activeTx.amount, targetContact, false);
      const updated = await repo.updateTransaction(activeTx.id, {
        personalShareAmount: built.personalShareAmount,
        peerSplit: built.peerSplit,
        peerSplits: [built.peerSplit],
      });
      setLocalTx(updated);
      onTransactionUpdated?.(updated);
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => { });
    } catch (err: any) {
      setSplitError(err?.message || 'Unable to apply 50/50 split. Please try again.');
    } finally {
      setIsApplyingSplit(false);
    }
  };

  const handleLinkSettlement = async () => {
    if (!settlementSuggestion || isApplyingSplit) return;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => { });
    setIsApplyingSplit(true);
    try {
      const repo = FinanceService.getRepo();
      const res = await repo.settleContactBalance({
        contactId: settlementSuggestion.contactId,
        amountPaise: activeTx.amount,
        accountId: activeTx.accountId,
        existingTransactionId: activeTx.id,
      });
      if (res.settlementTransaction) {
        setLocalTx(res.settlementTransaction);
      }
      onTransactionUpdated?.(res.settlementTransaction || undefined);
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => { });
    } finally {
      setIsApplyingSplit(false);
    }
  };

  const formatRupees = (paise: number) => {
    return `₹${(paise / 100).toLocaleString('en-IN', {
      minimumFractionDigits: 2,
    })}`;
  };

  const getCategoryName = () => {
    const matched = categories.find((c) => c.id === activeTx.categoryId);
    if (matched) return matched.name;
    const fromDomain = getCategoryById(activeTx.categoryId);
    if (fromDomain && fromDomain.name && fromDomain.id !== 'cat_other') return fromDomain.name;
    // Fallback format from id e.g. cat_fuel -> Fuel & Transport
    const raw = activeTx.categoryId || '';
    if (raw.toLowerCase().includes('fuel')) return 'Fuel & Transport';
    if (raw.toLowerCase().includes('food') || raw.toLowerCase().includes('dining')) return 'Food & Dining';
    if (raw.toLowerCase().includes('groc')) return 'Groceries';
    if (raw.toLowerCase().includes('shop')) return 'Shopping';
    if (raw.toLowerCase().includes('sal')) return 'Salary';
    return raw.replace(/^cat_/, '').replace(/_/g, ' ').replace(/\b\w/g, (l) => l.toUpperCase()) || 'General';
  };

  const getAccountName = () => {
    if (activeTx.paidByContactId) {
      return `Paid by ${activeTx.peerSplit?.contactName || 'Flatmate'}`;
    }
    const matched = accounts.find((a) => a.id === activeTx.accountId);
    if (matched) return matched.name;
    // Fallback format from id e.g. acc_hdfc -> HDFC Bank
    const raw = activeTx.accountId || '';
    if (raw.toLowerCase().includes('hdfc')) return 'HDFC Bank';
    if (raw.toLowerCase().includes('icici')) return 'ICICI Bank';
    if (raw.toLowerCase().includes('sbi')) return 'State Bank of India';
    if (raw.toLowerCase().includes('axis')) return 'Axis Bank';
    return raw.replace(/^acc_/, '').replace(/_/g, ' ').toUpperCase() || 'Primary Account';
  };

  const getDestinationAccountName = () => {
    if (!activeTx.destinationAccountId) return null;
    const matched = accounts.find((a) => a.id === activeTx.destinationAccountId);
    if (matched) return matched.name;
    const raw = activeTx.destinationAccountId || '';
    if (raw.toLowerCase().includes('hdfc')) return 'HDFC Bank';
    if (raw.toLowerCase().includes('icici')) return 'ICICI Bank';
    if (raw.toLowerCase().includes('sbi')) return 'State Bank of India';
    if (raw.toLowerCase().includes('axis')) return 'Axis Bank';
    return raw.replace(/^acc_/, '').replace(/_/g, ' ').toUpperCase() || 'Target Account';
  };

  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      onRequestClose={() => {
        if (isSplitMode) {
          setIsSplitMode(false);
        } else if (showBack && onBack) {
          onBack();
        } else {
          onClose();
        }
      }}
    >
      <View style={styles.backdrop}>
        {/* Backdrop dismissal */}
        <Pressable
          style={StyleSheet.absoluteFill}
          onPress={() => {
            if (isSplitMode) {
              setIsSplitMode(false);
            } else {
              onClose();
            }
          }}
        />

        {/* Sheet Container */}
        <View
          onLayout={(e) => {
            const h = Math.round(e.nativeEvent.layout.height);
            if (!isSplitMode && h > 0 && h !== sheetHeight) {
              setSheetHeight(h);
            }
          }}
          style={[
            styles.sheetContainer,
            { backgroundColor: colors.bgCard, borderColor: colors.border },
            isSplitMode && sheetHeight ? { height: sheetHeight } : undefined,
          ]}
        >
          {isSplitMode ? (
            <SplitExpenseSheetContent
              totalAmountPaise={activeTx.amount}
              merchantName={activeTx.merchantName}
              contacts={contacts}
              initialConfig={splitConfigurationFromTransaction(activeTx)}
              onApply={handleApplyMultiSplit}
              onClearSplit={handleClearMultiSplit}
              onCancel={() => setIsSplitMode(false)}
              onAddContact={async (name) => {
                try {
                  const repo = FinanceService.getRepo();
                  const created = await repo.addSplitContact({
                    name,
                    isDefaultFlatmate: contactsRef.current.length === 0,
                  });
                  const nextContacts = [...contactsRef.current, created];
                  contactsRef.current = nextContacts;
                  setContacts(nextContacts);
                  return created;
                } catch {
                  return null;
                }
              }}
            />
          ) : (
            <>
              {/* Pull Handle */}
              <View style={{ backgroundColor: colors.borderSubtle }} className="w-9 h-1 rounded-full mx-auto mb-4" />

              {/* Clean Title Bar (with contextual Back icon when opened from another drawer) */}
              <View style={{ borderBottomColor: colors.borderDivider }} className="pb-4 border-b flex-row items-center gap-x-2.5">
                {showBack && onBack ? (
                  <Pressable
                    onPress={() => {
                      Haptics.selectionAsync().catch(() => {});
                      onBack();
                    }}
                    style={{ backgroundColor: colors.bgCardSubtle, borderColor: colors.border }}
                    className="size-8 rounded-full border items-center justify-center active:opacity-75"
                    accessibilityRole="button"
                    accessibilityLabel="Back to previous drawer"
                  >
                    <ArrowLeft size={16} color={colors.textPrimary} />
                  </Pressable>
                ) : null}
                <Text style={{ color: colors.textPrimary }} className="text-lg font-bold font-sans">
                  Transaction Details
                </Text>
              </View>

              <ScrollView showsVerticalScrollIndicator={false} className="my-4">
                {/* Amount Summary Card */}
                <View style={[styles.amountCard, { backgroundColor: colors.bgCardSubtle, borderColor: colors.border }]}>
                  <View style={styles.amountLeftCol}>
                    <Text style={[styles.amountLabelText, { color: colors.textPrimary }]}>
                      {activeTx.isSettlement
                        ? 'Settlement'
                        : activeTx.isRefund
                          ? 'Refund'
                          : isIncome
                            ? 'Income'
                            : activeTx.type === 'TRANSFER'
                              ? 'Transfer'
                              : 'Expense'}
                    </Text>
                    {activeSplits.length > 0 && (
                      <Text style={{ color: colors.textSecondary }} className="text-[11px] font-sans mt-0.5">
                        Your share ({formatRupees(activeTx.amount)} total)
                      </Text>
                    )}
                    {!activeTx.isRefund && (activeTx.refundedAmount || 0) > 0 && (
                      <Text style={{ color: colors.income }} className="text-[11px] font-sans mt-0.5">
                        Refunded {formatRupees(activeTx.refundedAmount || 0)} • Gross {formatRupees(activeTx.amount)}
                      </Text>
                    )}
                  </View>
                  <View style={styles.amountRightCol}>
                    <Text
                      style={[
                        styles.amountValueText,
                        isIncome
                          ? styles.amountIncomeText
                          : activeTx.type === 'TRANSFER'
                            ? { color: colors.primaryLight }
                            : { color: colors.textPrimary },
                      ]}
                    >
                      {hideBalances
                        ? '••••••'
                        : activeTx.type === 'TRANSFER'
                          ? formatRupees(activeTx.amount)
                          : `${isIncome ? '+' : '-'}${formatRupees(effectiveShare)}`}
                    </Text>
                    <Text style={[styles.amountMerchantText, { color: colors.textSecondary }]} numberOfLines={1}>
                      {activeTx.merchantName}
                    </Text>
                  </View>
                </View>

                {/* Peer Split Breakdown OR 1-Tap Quick Split Action */}
                {activeSplits.length > 0 ? (
                  <View
                    style={{
                      backgroundColor: colors.bgCardSubtle,
                      borderColor: activeSplits.every((s) => s.status === 'SETTLED')
                        ? colors.incomeBorder
                        : colors.primaryBorder,
                    }}
                    className="p-4 rounded-2xl border mb-4"
                  >
                    <View className="flex-row items-center justify-between mb-2">
                      <View className="flex-row items-center gap-x-2 flex-1 mr-2">
                        <Users size={15} color={colors.primaryLight} />
                        <Text style={{ color: colors.textPrimary }} className="text-xs font-bold font-sans" numberOfLines={1}>
                          Split with {activeSplits.map((s) => s.contactName).join(', ')}
                        </Text>
                      </View>
                      <Pressable
                        onPress={() => setIsSplitMode(true)}
                        style={{ backgroundColor: colors.bgCard, borderColor: colors.border }}
                        className="px-2.5 py-1 rounded-full border"
                      >
                        <Text style={{ color: colors.primaryLight }} className="text-[10px] font-bold font-sans">
                          Edit Split
                        </Text>
                      </Pressable>
                    </View>

                    <View className="flex-row justify-between py-1">
                      <Text style={{ color: colors.textSecondary }} className="text-xs font-sans">
                        Total Paid ({activeTx.paidByContactId ? activeSplits[0]?.contactName : getAccountName()})
                      </Text>
                      <Text style={{ color: colors.textPrimary }} className="text-xs font-mono font-semibold">
                        {hideBalances ? '••••' : formatRupees(activeTx.amount)}
                      </Text>
                    </View>

                    <View className="flex-row justify-between py-1">
                      <Text style={{ color: colors.textSecondary }} className="text-xs font-sans">
                        Your Share
                      </Text>
                      <Text style={{ color: colors.textPrimary }} className="text-xs font-mono font-semibold">
                        {hideBalances ? '••••' : formatRupees(effectiveShare)}
                      </Text>
                    </View>

                    {activeSplits.map((split) => (
                      <View key={split.contactId} className="flex-row justify-between items-center py-1">
                        <Text style={{ color: colors.textSecondary }} className="text-xs font-sans">
                          {split.direction === 'YOU_OWE'
                            ? `You Owe ${split.contactName}`
                            : `${split.contactName} Owes You`}
                        </Text>
                        <View className="flex-row items-center gap-x-1.5">
                          <Text
                            style={{
                              color:
                                split.status === 'SETTLED'
                                  ? colors.income
                                  : split.direction === 'YOU_OWE'
                                    ? colors.expense
                                    : colors.investment,
                            }}
                            className="text-xs font-mono font-bold"
                          >
                            {hideBalances
                              ? '••••'
                              : split.status === 'SETTLED'
                                ? formatRupees(split.owedAmount)
                                : formatRupees(getRemainingSplitAmount(activeTx, split.contactId))}
                          </Text>
                          <View
                            style={{
                              backgroundColor:
                                split.status === 'SETTLED' ? colors.incomeBg : colors.investmentBg,
                            }}
                            className="px-1.5 py-0.5 rounded"
                          >
                            <Text
                              style={{
                                color: split.status === 'SETTLED' ? colors.income : colors.investment,
                              }}
                              className="text-[9px] font-bold font-mono"
                            >
                              {split.status}
                            </Text>
                          </View>
                        </View>
                      </View>
                    ))}

                    {onOpenSplitsLedger && (
                      <Pressable
                        onPress={() => {
                          const cid = activeSplits[0].contactId;
                          onClose();
                          onOpenSplitsLedger(cid);
                        }}
                        style={{ backgroundColor: colors.bgCard, borderColor: colors.border }}
                        className="mt-2.5 py-2 rounded-xl border items-center"
                      >
                        <Text style={{ color: colors.primaryLight }} className="text-xs font-semibold font-sans">
                          Open Split Ledger →
                        </Text>
                      </Pressable>
                    )}
                  </View>
                ) : activeTx.type === 'EXPENSE' && !activeTx.isSettlement ? (
                  <View
                    style={{
                      backgroundColor: colors.primaryBg,
                      borderColor: colors.primaryBorder,
                    }}
                    className="p-3.5 rounded-2xl border mb-4 gap-y-2.5"
                  >
                    <View className="flex-row items-center gap-x-2.5">
                      <Users size={16} color={colors.primaryLight} />
                      <View className="flex-1">
                        <Text style={{ color: colors.textPrimary }} className="text-xs font-bold font-sans">
                          Shared Expense?
                        </Text>
                        <Text style={{ color: colors.textSecondary }} className="text-[11px] font-sans mt-0.5">
                          Split 50/50 with {primaryContact.name} or customize by amount, %, or pie shares.
                        </Text>
                      </View>
                    </View>
                    <View className="flex-row gap-x-2">
                      <Pressable
                        onPress={handleQuickHalfSplit}
                        disabled={isApplyingSplit}
                        style={{ backgroundColor: colors.primary }}
                        className="flex-1 py-2 rounded-xl items-center justify-center active:opacity-85"
                      >
                        {isApplyingSplit ? (
                          <ActivityIndicator size="small" color="#ffffff" />
                        ) : (
                          <Text className="text-white text-xs font-bold font-sans">
                            Quick 50/50 · {primaryContact.name}
                          </Text>
                        )}
                      </Pressable>
                      <Pressable
                        onPress={() => {
                          setSplitError(null);
                          setIsSplitMode(true);
                        }}
                        style={{ backgroundColor: colors.bgCard, borderColor: colors.border }}
                        className="px-3.5 py-2 rounded-xl border items-center justify-center active:opacity-80"
                      >
                        <Text style={{ color: colors.primaryLight }} className="text-xs font-bold font-sans">
                          Customize
                        </Text>
                      </Pressable>
                    </View>
                    {splitError ? (
                      <Text style={{ color: colors.expense }} className="text-[11px] font-semibold font-sans">
                        {splitError}
                      </Text>
                    ) : null}
                  </View>
                ) : null}

                {/* Smart SMS Settlement Match for Unlinked Incoming Credits */}
                {settlementSuggestion && (
                  <Pressable
                    onPress={handleLinkSettlement}
                    disabled={isApplyingSplit}
                    style={{
                      backgroundColor: colors.incomeBg,
                      borderColor: colors.incomeBorder,
                    }}
                    className="p-3.5 rounded-2xl border mb-4 flex-row items-center justify-between active:opacity-80"
                  >
                    <View className="flex-row items-center gap-x-2.5 flex-1 mr-2">
                      <CheckCircle2 size={17} color={colors.income} />
                      <View className="flex-1">
                        <Text style={{ color: colors.textPrimary }} className="text-xs font-bold font-sans">
                          Settlement from {settlementSuggestion.contactName}?
                        </Text>
                        <Text style={{ color: colors.textSecondary }} className="text-[11px] font-sans mt-0.5">
                          Open balance is {formatRupees(settlementSuggestion.netBalance)}. Link & exclude from Income.
                        </Text>
                      </View>
                    </View>
                    {isApplyingSplit ? (
                      <ActivityIndicator size="small" color={colors.income} />
                    ) : (
                      <View style={{ backgroundColor: colors.income }} className="px-3 py-1.5 rounded-xl">
                        <Text className="text-white text-xs font-bold font-sans">Mark Settled</Text>
                      </View>
                    )}
                  </Pressable>
                )}

                {/* Metadata Rows */}
                <View style={[styles.metadataCard, { backgroundColor: colors.bgCardSubtle, borderColor: colors.border }]}>
                  {activeTx.type === 'TRANSFER' ? (
                    <>
                      <View style={[styles.metadataRow, { borderBottomColor: colors.borderDivider }]}>
                        <View style={styles.metadataLabelGroup}>
                          <Building2 size={16} color={colors.textSecondary} />
                          <Text style={[styles.metadataLabelText, { color: colors.textSecondary }]}>From Account</Text>
                        </View>
                        <Text style={[styles.metadataValueText, { color: colors.textPrimary }]} numberOfLines={1}>
                          {getAccountName()}
                        </Text>
                      </View>

                      <View style={[styles.metadataRow, { borderBottomColor: colors.borderDivider }]}>
                        <View style={styles.metadataLabelGroup}>
                          <Building2 size={16} color={colors.textSecondary} />
                          <Text style={[styles.metadataLabelText, { color: colors.textSecondary }]}>To Account</Text>
                        </View>
                        <Text style={[styles.metadataValueText, { color: colors.textPrimary }]} numberOfLines={1}>
                          {getDestinationAccountName() || 'Destination Account'}
                        </Text>
                      </View>
                    </>
                  ) : (
                    <>
                      <View style={[styles.metadataRow, { borderBottomColor: colors.borderDivider }]}>
                        <View style={styles.metadataLabelGroup}>
                          <Tag size={16} color={colors.textSecondary} />
                          <Text style={[styles.metadataLabelText, { color: colors.textSecondary }]}>Category</Text>
                        </View>
                        <Text style={[styles.metadataValueText, { color: colors.textPrimary }]} numberOfLines={1}>
                          {getCategoryName()}
                        </Text>
                      </View>

                      <View style={[styles.metadataRow, { borderBottomColor: colors.borderDivider }]}>
                        <View style={styles.metadataLabelGroup}>
                          <Building2 size={16} color={colors.textSecondary} />
                          <Text style={[styles.metadataLabelText, { color: colors.textSecondary }]}>Account</Text>
                        </View>
                        <Text style={[styles.metadataValueText, { color: colors.textPrimary }]} numberOfLines={1}>
                          {getAccountName()}
                        </Text>
                      </View>
                    </>
                  )}

                  <View style={[styles.metadataRow, { borderBottomColor: colors.borderDivider }, !activeTx.notes && { borderBottomWidth: 0 }]}>
                    <View style={styles.metadataLabelGroup}>
                      <Calendar size={16} color={colors.textSecondary} />
                      <Text style={[styles.metadataLabelText, { color: colors.textSecondary }]}>Timestamp</Text>
                    </View>
                    {/* Date display format invariant: DD-MM-YYYY, hh:mm A in font-mono */}
                    <Text style={[styles.metadataValueMono, { color: colors.textPrimary }]}>
                      {formatDateTimeDDMMYYYY(activeTx.date)}
                    </Text>
                  </View>

                  {activeTx.notes ? (
                    <View
                      style={[
                        styles.metadataRow,
                        {
                          borderBottomWidth: 0,
                          alignItems: 'flex-start',
                          paddingVertical: 12,
                        },
                      ]}
                    >
                      <View style={[styles.metadataLabelGroup, { paddingTop: 2 }]}>
                        <FileText size={16} color={colors.textSecondary} />
                        <Text style={[styles.metadataLabelText, { color: colors.textSecondary }]}>Notes</Text>
                      </View>
                      <View style={{ flex: 1, paddingLeft: 24, alignItems: 'flex-end' }}>
                        <Text
                          style={[
                            styles.metadataValueText,
                            {
                              color: colors.textPrimary,
                              textAlign: 'left',
                              maxWidth: '100%',
                              lineHeight: 20,
                            },
                            Platform.select({
                              web: { wordBreak: 'break-word', overflowWrap: 'anywhere' } as any,
                            }),
                          ]}
                          selectable
                        >
                          {activeTx.notes}
                        </Text>
                      </View>
                    </View>
                  ) : null}
                </View>

                {/* Stepper Timeline & Audit Trail (Mathematically Centered Rail) */}
                <View style={[styles.timelineCard, { backgroundColor: colors.bgCardSubtle, borderColor: colors.border }]}>
                  <Text style={[styles.timelineTitle, { color: colors.textSecondary }]}>
                    Timeline & Audit Trail
                  </Text>

                  <View style={styles.timelineContainer}>
                    {/* Top active state: Current State */}
                    <View style={styles.timelineItem}>
                      <View style={styles.timelineRail}>
                        <View style={[styles.timelineLine, { backgroundColor: isDark ? '#475569' : '#cbd5e1' }]} />
                        <View style={styles.timelineDotActive} />
                      </View>
                      <View style={styles.timelineContent}>
                        <Text style={[styles.timelineStateTitle, { color: colors.textPrimary }]}>
                          Current State
                        </Text>
                        <Text style={[styles.timelineStateTime, { color: colors.textSecondary }]}>
                          {formatDateTimeDDMMYYYY(activeTx.updatedAt || activeTx.createdAt)}
                        </Text>
                      </View>
                    </View>

                    {/* Audit & Refund History Entries */}
                    {activeTx.editHistory &&
                      [...activeTx.editHistory]
                        .sort((a, b) => b.timestamp - a.timestamp)
                        .map((entry, idx) => (
                          <View key={`${entry.timestamp}-${idx}`} style={styles.timelineItem}>
                            <View style={styles.timelineRail}>
                              <View style={[styles.timelineLine, { backgroundColor: isDark ? '#475569' : '#cbd5e1' }]} />
                              <View style={[styles.timelineDotPast, { backgroundColor: colors.primaryLight }]} />
                            </View>
                            <View style={styles.timelineContent}>
                              <Text style={[styles.timelineStatePastTitle, { color: colors.textPrimary }]}>
                                {entry.summary}
                              </Text>
                              <Text style={[styles.timelineStatePastTime, { color: colors.textMuted }]}>
                                {formatDateTimeDDMMYYYY(entry.timestamp)}
                              </Text>
                            </View>
                          </View>
                        ))}

                    {/* Created state */}
                    <View style={[styles.timelineItem, { minHeight: 0 }]}>
                      <View style={styles.timelineRail}>
                        <View style={styles.timelineDotPast} />
                      </View>
                      <View style={styles.timelineContent}>
                        <Text style={[styles.timelineStatePastTitle, { color: colors.textSecondary }]}>
                          Created via {activeTx.source}
                        </Text>
                        <Text style={[styles.timelineStatePastTime, { color: colors.textMuted }]}>
                          {formatDateTimeDDMMYYYY(activeTx.createdAt)}
                        </Text>
                      </View>
                    </View>
                  </View>
                </View>
              </ScrollView>

              {/* Action CTAs */}
              <View className="flex-row gap-x-3 pt-2">
                <Pressable
                  onPress={() => {
                    onClose();
                    if (onEdit) onEdit(activeTx);
                  }}
                  style={{ backgroundColor: colors.bgCardSubtle, borderColor: colors.borderSubtle }}
                  className="flex-1 h-12 rounded-xl border flex-row items-center justify-center gap-x-2 active:scale-[0.98]"
                >
                  <Pencil size={16} color={colors.primaryLight} />
                  <Text style={{ color: colors.textPrimary }} className="font-semibold font-sans text-sm">
                    Edit
                  </Text>
                </Pressable>

                <Pressable
                  onPress={() => {
                    onClose();
                    if (onDelete) onDelete(activeTx.id);
                  }}
                  className="h-12 px-5 rounded-xl bg-rose-500/10 border border-rose-500/30 flex-row items-center justify-center gap-x-2 active:scale-[0.98]"
                >
                  <Trash2 size={16} color="#fb7185" />
                  <Text className="text-rose-400 font-semibold font-sans text-sm">
                    Delete
                  </Text>
                </Pressable>
              </View>
            </>
          )}
        </View>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.75)',
    justifyContent: 'flex-end',
    alignItems: 'center',
    width: '100%',
  },
  sheetContainer: {
    width: '100%',
    maxWidth: 500,
    alignSelf: 'center',
    backgroundColor: '#0f172a', // Slate-900
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    borderTopWidth: 1,
    borderLeftWidth: 1,
    borderRightWidth: 1,
    borderColor: '#1e293b', // Slate-800
    padding: 20,
    maxHeight: '85%',
    ...Platform.select({
      ios: {
        shadowColor: '#000000',
        shadowOffset: { width: 0, height: -10 },
        shadowOpacity: 0.5,
        shadowRadius: 20,
      },
      android: {
        elevation: 24,
      },
      web: {
        boxShadow: '0 -10px 20px rgba(0, 0, 0, 0.5)',
      },
    }),
  },
  amountCard: {
    backgroundColor: '#020617', // Slate-950
    borderRadius: 18,
    borderWidth: 1,
    borderColor: '#1e293b', // Slate-800
    paddingHorizontal: 16,
    paddingVertical: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 16,
  },
  amountLeftCol: {
    justifyContent: 'center',
  },
  amountLabelText: {
    fontSize: 20,
    fontFamily: 'JetBrainsMono-Bold',
    fontWeight: '700',
    letterSpacing: -0.3,
  },
  amountRightCol: {
    alignItems: 'flex-end',
    justifyContent: 'center',
  },
  amountValueText: {
    fontSize: 20,
    fontFamily: 'JetBrainsMono-Bold',
    fontWeight: '700',
    letterSpacing: -0.3,
    textAlign: 'right',
  },
  amountExpenseText: {
    color: '#ffffff',
  },
  amountIncomeText: {
    color: '#34d399',
  },
  amountMerchantText: {
    fontSize: 12,
    fontFamily: 'Inter-Medium',
    fontWeight: '500',
    color: '#64748b',
    marginTop: 2,
    textAlign: 'right',
  },
  metadataCard: {
    backgroundColor: '#020617',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#1e293b',
    paddingHorizontal: 16,
    paddingVertical: 4,
    marginBottom: 16,
  },
  metadataRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(30, 41, 59, 0.6)',
  },
  metadataLabelGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  metadataLabelText: {
    fontSize: 13,
    color: '#94a3b8',
    fontFamily: 'Inter-Medium',
  },
  metadataValueText: {
    fontSize: 13,
    fontWeight: '600',
    color: '#f8fafc',
    fontFamily: 'Inter-SemiBold',
    maxWidth: '55%',
    textAlign: 'right',
  },
  metadataValueMono: {
    fontSize: 12,
    fontWeight: '600',
    color: '#e2e8f0',
    fontFamily: 'JetBrainsMono-Medium',
  },
  timelineCard: {
    backgroundColor: 'rgba(2, 6, 23, 0.6)',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#1e293b',
    padding: 16,
    marginBottom: 20,
  },
  timelineTitle: {
    fontSize: 11,
    fontFamily: 'Inter-SemiBold',
    fontWeight: '600',
    color: '#94a3b8',
    textTransform: 'uppercase',
    letterSpacing: 0.8,
    marginBottom: 14,
  },
  timelineContainer: {
    paddingLeft: 4,
  },
  timelineItem: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    minHeight: 46,
  },
  timelineRail: {
    width: 24,
    alignItems: 'center',
    height: '100%',
    position: 'relative',
  },
  timelineLine: {
    position: 'absolute',
    top: 8,
    bottom: -8,
    left: 11,
    width: 2,
    zIndex: 1,
  },
  timelineDotActive: {
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: '#8b5cf6',
    zIndex: 2,
    marginTop: 3,
  },
  timelineDotPast: {
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: '#64748b',
    zIndex: 2,
    marginTop: 3,
  },
  timelineContent: {
    flex: 1,
    paddingLeft: 12,
    paddingBottom: 12,
  },
  timelineStateTitle: {
    fontSize: 12,
    fontFamily: 'Inter-Bold',
    fontWeight: '700',
    color: '#ffffff',
  },
  timelineStateTime: {
    fontSize: 11,
    fontFamily: 'JetBrainsMono-Regular',
    color: '#94a3b8',
    marginTop: 2,
  },
  timelineStatePastTitle: {
    fontSize: 12,
    fontFamily: 'Inter-SemiBold',
    fontWeight: '600',
    color: '#cbd5e1',
  },
  timelineStatePastTime: {
    fontSize: 11,
    fontFamily: 'JetBrainsMono-Regular',
    color: '#64748b',
    marginTop: 2,
  },
});
