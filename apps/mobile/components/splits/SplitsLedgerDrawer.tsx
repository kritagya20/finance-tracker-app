import React, { useState, useMemo, useEffect, useRef } from 'react';
import {
  View,
  Text,
  Pressable,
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
  Users,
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
import { useReferenceData } from '../../context/ReferenceDataContext';
import { useToast } from '../../context/ToastContext';
import { useFormDirtyState, useGuardedMutation } from '@/hooks/useGuardedMutation';
import { COPY } from '@/constants/copy';

interface SplitsLedgerDrawerProps {
  visible: boolean;
  onClose: () => void;
  transactions: Transaction[];
  contacts: SplitContact[];
  accounts: Account[];
  initialContactId?: string | null;
  onSettle: (
    payload: SettleContactPayload,
    options?: { idempotencyKey?: string }
  ) => Promise<void>;
  onAddContact: (
    name: string,
    options?: { idempotencyKey?: string }
  ) => Promise<SplitContact | null>;
  onRenameContact: (id: string, name: string) => Promise<void>;
  onSelectTransaction?: (tx: Transaction, contactId?: string) => void;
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
  const { getOptions } = useReferenceData();
  const toast = useToast();
  const ledgerTabs = getOptions('splits_ledger_tab');

  const ledgers = useMemo(() => {
    const computed = computeContactLedgers(transactions, contacts);
    return [...computed].sort((a, b) => {
      const aOpen = a.unsettledCount > 0 ? 1 : 0;
      const bOpen = b.unsettledCount > 0 ? 1 : 0;
      if (aOpen !== bOpen) return bOpen - aOpen;
      const diff = Math.abs(b.netBalance) - Math.abs(a.netBalance);
      if (diff !== 0) return diff;
      return a.contact.name.localeCompare(b.contact.name);
    });
  }, [transactions, contacts]);

  const [viewMode, setViewMode] = useState<'LIST' | 'DETAIL'>('LIST');
  const [selectedContactId, setSelectedContactId] = useState<string>('');
  const [activeTab, setActiveTab] = useState<'OPEN' | 'HISTORY'>('OPEN');
  const [isSettlingMode, setIsSettlingMode] = useState(false);
  const [settleAmountStr, setSettleAmountStr] = useState('');
  const [settleAccountId, setSettleAccountId] = useState('');

  const [isAddingContact, setIsAddingContact] = useState(false);
  const [newContactName, setNewContactName] = useState('');
  const [isRenaming, setIsRenaming] = useState(false);
  const [renameText, setRenameText] = useState('');

  const wasVisibleRef = useRef(false);

  // Initialize to listing screen (or targeted contact) only when drawer opens
  useEffect(() => {
    const justOpened = visible && !wasVisibleRef.current;
    wasVisibleRef.current = visible;

    if (!visible) {
      setViewMode('LIST');
      setSelectedContactId('');
      setActiveTab('OPEN');
      setIsSettlingMode(false);
      setIsAddingContact(false);
      setIsRenaming(false);
      return;
    }

    if (justOpened) {
      if (initialContactId && ledgers.some((l) => l.contact.id === initialContactId)) {
        setSelectedContactId(initialContactId);
        setViewMode('DETAIL');
      } else {
        setSelectedContactId('');
        setViewMode('LIST');
      }
    }
  }, [visible, initialContactId, ledgers]);

  useEffect(() => {
    if (!visible) return;
    const activeAcc = accounts.filter((a) => a.isActive);
    if (!settleAccountId && activeAcc.length > 0) {
      setSettleAccountId(activeAcc[0].id);
    }
  }, [visible, accounts, settleAccountId]);

  const activeLedger: ContactLedgerSummary | undefined = useMemo(
    () => ledgers.find((l) => l.contact.id === selectedContactId),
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

  const handleOpenContact = (contactId: string) => {
    Haptics.selectionAsync().catch(() => {});
    setSelectedContactId(contactId);
    setActiveTab('OPEN');
    setIsSettlingMode(false);
    setIsRenaming(false);
    setIsAddingContact(false);
    setViewMode('DETAIL');
  };

  const handleBackToList = () => {
    Haptics.selectionAsync().catch(() => {});
    setViewMode('LIST');
    setIsSettlingMode(false);
    setIsRenaming(false);
  };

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
  const isSettleValid =
    Boolean(activeLedger) &&
    (activeLedger?.netBalance === 0 || settleAmountPaise > 0);

  const settleSignature = `${activeLedger?.contact.id || ''}:${settleAmountPaise}:${settleAccountId || activeAccounts[0]?.id || ''}`;
  const { execute: runSettle, isSubmitting: isSubmittingSettle } = useGuardedMutation(
    async ({ idempotencyKey }) => {
      if (!activeLedger || !isSettleValid) return;
      const targetAccountId = settleAccountId || activeAccounts[0]?.id;
      if (!targetAccountId) return;

      await onSettle(
        {
          contactId: activeLedger.contact.id,
          amountPaise: settleAmountPaise,
          accountId: targetAccountId,
        },
        { idempotencyKey }
      );
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
      setIsSettlingMode(false);
    },
    { idempotent: true, payloadSignature: settleSignature }
  );

  const canConfirmSettle = !isSubmittingSettle && isSettleValid;

  const { execute: runAddContact, isSubmitting: isAddingContactSubmitting } = useGuardedMutation(
    async ({ idempotencyKey }) => {
      const trimmed = newContactName.trim();
      if (!trimmed) return;
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
      const created = await onAddContact(trimmed, { idempotencyKey });
      setNewContactName('');
      setIsAddingContact(false);
      if (created && viewMode === 'DETAIL') {
        setSelectedContactId(created.id);
      }
    },
    { idempotent: true, payloadSignature: newContactName.trim() }
  );

  const renameBaseline = useMemo(
    () => ({ name: activeLedger?.contact.name || '' }),
    [activeLedger?.contact.name]
  );
  const renameCurrent = useMemo(() => ({ name: renameText }), [renameText]);
  const { isDirty: isRenameDirty } = useFormDirtyState(renameBaseline, renameCurrent);

  const { execute: runRenameContact, isSubmitting: isRenamingSubmitting } = useGuardedMutation(
    async () => {
      if (!activeLedger) return;
      const trimmed = renameText.trim();
      if (!trimmed) return;
      Haptics.selectionAsync().catch(() => {});
      await onRenameContact(activeLedger.contact.id, trimmed);
      setIsRenaming(false);
    },
    {
      isDirty: isRenameDirty,
      onNoChanges: () => {
        toast.info('No changes to save');
        setIsRenaming(false);
      },
    }
  );

  const handleConfirmSettle = () => {
    void runSettle();
  };

  const handleSaveNewContact = () => {
    void runAddContact();
  };

  const handleSaveRename = () => {
    void runRenameContact();
  };

  const totalOpenPositive = ledgers.reduce(
    (sum, l) => sum + (l.netBalance > 0 ? l.netBalance : 0),
    0
  );
  const totalOpenNegative = ledgers.reduce(
    (sum, l) => sum + (l.netBalance < 0 ? Math.abs(l.netBalance) : 0),
    0
  );

  const listSubtitle = useMemo(() => {
    if (totalOpenPositive > 0 && totalOpenNegative > 0) {
      return hideBalances
        ? COPY.splits.ledger.listSubtitle.hiddenBoth
        : COPY.splits.ledger.listSubtitle.both(
            formatCurrency(totalOpenPositive, 'INR', 'auto'),
            formatCurrency(totalOpenNegative, 'INR', 'auto')
          );
    }
    if (totalOpenPositive > 0) {
      return COPY.splits.ledger.listSubtitle.owedOnly(
        hideBalances ? COPY.common.privacy.maskedAmount : formatCurrency(totalOpenPositive, 'INR', 'auto')
      );
    }
    if (totalOpenNegative > 0) {
      return COPY.splits.ledger.listSubtitle.youOweOnly(
        hideBalances ? COPY.common.privacy.maskedAmount : formatCurrency(totalOpenNegative, 'INR', 'auto')
      );
    }
    return COPY.splits.ledger.listSubtitle.allSettled(ledgers.length);
  }, [totalOpenPositive, totalOpenNegative, hideBalances, ledgers.length]);

  const detailSubtitle = useMemo(() => {
    if (!activeLedger) return '';
    if (activeLedger.unsettledCount === 0) return COPY.splits.ledger.allSplitsSettled;
    const status =
      activeLedger.netBalance > 0
        ? COPY.splits.ledger.owesYouStatus
        : activeLedger.netBalance < 0
        ? COPY.splits.ledger.youOweStatus
        : COPY.splits.ledger.twoWayBalancedStatus;
    return COPY.splits.ledger.rowStatus.openWithStatus(activeLedger.unsettledCount, status);
  }, [activeLedger]);

  const isDetailView = viewMode === 'DETAIL' && Boolean(activeLedger);
  const historyCount = activeLedger
    ? activeLedger.settlementHistory.length + activeLedger.settledTransactions.length
    : 0;

  const formatBalanceText = (amountPaise: number) => {
    if (hideBalances) return COPY.common.privacy.maskedAmount;
    if (amountPaise === 0) return formatCurrency(0, 'INR', 'auto');
    return `${amountPaise > 0 ? '+' : '−'}${formatCurrency(Math.abs(amountPaise), 'INR', 'auto')}`;
  };

  const detailFooter =
    isDetailView && activeLedger && activeLedger.unsettledCount > 0 ? (
      isSettlingMode ? (
        <View className="flex-row gap-x-2.5">
          <Pressable
            onPress={() => setIsSettlingMode(false)}
            disabled={isSubmittingSettle}
            style={{ backgroundColor: colors.bgCardSubtle, borderColor: colors.border }}
            className="flex-1 h-11 rounded-xl border items-center justify-center active:opacity-80"
          >
            <Text style={{ color: colors.textSecondary }} className="text-xs font-semibold font-sans">
              {COPY.common.actions.cancel}
            </Text>
          </Pressable>
          <Pressable
            onPress={handleConfirmSettle}
            disabled={!canConfirmSettle}
            style={{
              backgroundColor: colors.primary,
              opacity: canConfirmSettle ? 1 : 0.45,
            }}
            className="flex-[2] h-11 rounded-xl items-center justify-center active:scale-[0.98]"
          >
            {isSubmittingSettle ? (
              <ActivityIndicator color="#ffffff" size="small" />
            ) : (
              <Text className="text-white text-xs font-bold font-sans">
                {COPY.splits.ledger.confirmSettlementCta}
              </Text>
            )}
          </Pressable>
        </View>
      ) : (
        <Pressable
          onPress={openSettleForm}
          style={{ backgroundColor: colors.primary }}
          className="h-12 rounded-2xl flex-row items-center justify-center gap-x-2 active:scale-[0.98]"
        >
          <CheckCircle2 size={16} color="#ffffff" />
          <Text className="text-white text-sm font-bold font-sans">
            {activeLedger.netBalance === 0
              ? COPY.splits.ledger.crossCancelCta
              : COPY.splits.ledger.settleUpCta}
          </Text>
        </Pressable>
      )
    ) : undefined;

  const listFooter = !isDetailView ? (
    isAddingContact ? (
      <View className="flex-row gap-x-2.5">
        <Pressable
          onPress={() => {
            setIsAddingContact(false);
            setNewContactName('');
          }}
          style={{ backgroundColor: colors.bgCardSubtle, borderColor: colors.border }}
          className="flex-1 h-11 rounded-xl border items-center justify-center active:opacity-80"
        >
          <Text style={{ color: colors.textSecondary }} className="text-xs font-semibold font-sans">
            {COPY.common.actions.cancel}
          </Text>
        </Pressable>
        <Pressable
          onPress={handleSaveNewContact}
          disabled={!newContactName.trim() || isAddingContactSubmitting}
          style={{
            backgroundColor: colors.primary,
            opacity: newContactName.trim() && !isAddingContactSubmitting ? 1 : 0.45,
          }}
          className="flex-[2] h-11 rounded-xl items-center justify-center active:scale-[0.98]"
        >
          {isAddingContactSubmitting ? (
            <ActivityIndicator color="#ffffff" size="small" />
          ) : (
            <Text className="text-white text-xs font-bold font-sans">{COPY.splits.ledger.savePersonCta}</Text>
          )}
        </Pressable>
      </View>
    ) : (
      <Pressable
        onPress={() => {
          Haptics.selectionAsync().catch(() => {});
          setIsAddingContact(true);
        }}
        style={{ backgroundColor: colors.primary }}
        className="h-12 rounded-2xl flex-row items-center justify-center gap-x-2 active:scale-[0.98]"
        accessibilityRole="button"
        accessibilityLabel={COPY.splits.ledger.addPersonA11y}
      >
        <Plus size={16} color="#ffffff" />
        <Text className="text-white text-sm font-bold font-sans">{COPY.splits.ledger.addPersonCta}</Text>
      </Pressable>
    )
  ) : undefined;

  const drawerFooter = isDetailView ? detailFooter : listFooter;

  return (
    <DrawerShell
      visible={visible}
      onClose={onClose}
      onRequestClose={() => {
        if (isSettlingMode) {
          setIsSettlingMode(false);
        } else if (isDetailView) {
          handleBackToList();
        } else if (isAddingContact) {
          setIsAddingContact(false);
          setNewContactName('');
        } else {
          onClose();
        }
      }}
      height="82%"
      header={
        isDetailView && activeLedger ? (
          <DrawerHeader
            title={activeLedger.contact.name}
            subtitle={detailSubtitle}
            onClose={onClose}
            showBack
            onBack={handleBackToList}
            action={
              <Pressable
                onPress={() => {
                  setRenameText(activeLedger.contact.name);
                  setIsRenaming((prev) => !prev);
                }}
                style={{ backgroundColor: colors.bgCardSubtle, borderColor: colors.border }}
                className="size-8 rounded-full border items-center justify-center active:opacity-75"
                accessibilityRole="button"
                accessibilityLabel={COPY.splits.ledger.renameA11y(activeLedger.contact.name)}
              >
                <Pencil size={13} color={colors.textSecondary} />
              </Pressable>
            }
          />
        ) : (
          <DrawerHeader
            title={COPY.splits.ledger.title}
            subtitle={listSubtitle}
            onClose={onClose}
          />
        )
      }
      footer={drawerFooter}
    >
      {!isDetailView ? (
        /* ======================== LISTING VIEW ======================== */
        <View className="gap-y-4">
          {isAddingContact && (
            <TextInput
              value={newContactName}
              onChangeText={setNewContactName}
              placeholder={COPY.splits.ledger.addPersonPlaceholder}
              placeholderTextColor={colors.textMuted}
              autoComplete="off"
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
              className="px-3.5 rounded-xl border"
            />
          )}

          {ledgers.length === 0 ? (
            <View
              style={{ backgroundColor: colors.bgCardSubtle, borderColor: colors.border }}
              className="items-center py-10 px-5 rounded-2xl border"
            >
              <View
                style={{ backgroundColor: colors.primaryBg, borderColor: colors.primaryBorder }}
                className="size-11 rounded-full border items-center justify-center mb-3"
              >
                <Users size={20} color={colors.primaryLight} />
              </View>
              <Text style={{ color: colors.textPrimary }} className="text-sm font-bold font-sans">
                {COPY.splits.ledger.emptyTitle}
              </Text>
              <Text style={{ color: colors.textSecondary }} className="text-xs font-sans text-center mt-1 leading-relaxed">
                {COPY.splits.ledger.emptyDescription}
              </Text>
            </View>
          ) : (
            <View
              style={{ backgroundColor: colors.bgCardSubtle, borderColor: colors.border }}
              className="rounded-2xl border overflow-hidden"
            >
              {ledgers.map((l, index) => {
                const avatarColor = getAvatarColor(l.contact.name);
                const statusText =
                  l.unsettledCount === 0
                    ? COPY.splits.ledger.settledLabel
                    : COPY.splits.ledger.rowStatus.openWithStatus(
                        l.unsettledCount,
                        l.netBalance > 0
                          ? COPY.splits.ledger.owesYouStatus
                          : l.netBalance < 0
                          ? COPY.splits.ledger.youOweStatus
                          : COPY.splits.ledger.balancedStatus
                      );
                const balanceColor =
                  l.netBalance > 0
                    ? colors.income
                    : l.netBalance < 0
                    ? colors.expense
                    : colors.textMuted;

                return (
                  <Pressable
                    key={l.contact.id}
                    onPress={() => handleOpenContact(l.contact.id)}
                    style={({ pressed }) => [
                      {
                        borderBottomColor: colors.borderDivider,
                        borderBottomWidth: index === ledgers.length - 1 ? 0 : 1,
                        backgroundColor: pressed
                          ? isDark
                            ? 'rgba(255, 255, 255, 0.04)'
                            : 'rgba(0, 0, 0, 0.03)'
                          : 'transparent',
                      },
                    ]}
                    className="px-4 py-3.5 flex-row items-center justify-between"
                    accessibilityRole="button"
                    accessibilityLabel={COPY.splits.ledger.openSplitsA11y(l.contact.name)}
                  >
                    <View className="flex-row items-center gap-x-3 flex-1 min-w-0 mr-3">
                      <View
                        style={{ backgroundColor: avatarColor }}
                        className="size-10 rounded-full items-center justify-center"
                      >
                        <Text className="text-white text-xs font-bold font-sans">
                          {getParticipantInitials(l.contact.name)}
                        </Text>
                      </View>
                      <View className="flex-1 min-w-0">
                        <Text
                          style={{ color: colors.textPrimary }}
                          className="text-sm font-semibold font-sans"
                          numberOfLines={1}
                        >
                          {l.contact.name}
                        </Text>
                        <Text
                          style={{ color: colors.textSecondary }}
                          className="text-xs font-sans mt-0.5"
                          numberOfLines={1}
                        >
                          {statusText}
                        </Text>
                      </View>
                    </View>

                    <View className="flex-row items-center gap-x-2">
                      <Text
                        style={{ color: balanceColor }}
                        className="text-sm font-bold font-mono"
                      >
                        {formatBalanceText(l.netBalance)}
                      </Text>
                      <ChevronRight size={16} color={colors.textMuted} />
                    </View>
                  </Pressable>
                );
              })}
            </View>
          )}
        </View>
      ) : activeLedger ? (
        /* ======================== INDIVIDUAL DETAIL VIEW ======================== */
        <View className="gap-y-4">
          {isRenaming && (
            <View className="flex-row items-center gap-x-2">
              <TextInput
                value={renameText}
                onChangeText={setRenameText}
                autoComplete="off"
                returnKeyType="done"
                onSubmitEditing={handleSaveRename}
                autoFocus
                style={[
                  {
                    backgroundColor: colors.bgInput,
                    borderColor: colors.border,
                    color: colors.textPrimary,
                    height: 40,
                  },
                  Platform.select({ web: { outlineStyle: 'none' } as any }),
                ]}
                className="flex-1 px-3 rounded-xl border text-xs font-semibold font-sans"
              />
              <Pressable
                onPress={handleSaveRename}
                disabled={isRenamingSubmitting}
                style={{
                  backgroundColor: colors.primary,
                  height: 40,
                  width: 40,
                  opacity: isRenamingSubmitting ? 0.65 : 1,
                }}
                className="rounded-xl items-center justify-center"
              >
                {isRenamingSubmitting ? (
                  <ActivityIndicator size="small" color="#ffffff" />
                ) : (
                  <Check size={15} color="#ffffff" />
                )}
              </Pressable>
              <Pressable
                onPress={() => setIsRenaming(false)}
                style={{
                  backgroundColor: colors.bgCardSubtle,
                  borderColor: colors.border,
                  height: 40,
                  width: 40,
                }}
                className="rounded-xl border items-center justify-center"
              >
                <X size={15} color={colors.textSecondary} />
              </Pressable>
            </View>
          )}

          {/* Compact Net Balance Summary Card (mirrors analytics detail drawers) */}
          <View
            style={{ backgroundColor: colors.bgCardSubtle, borderColor: colors.border }}
            className="p-4 rounded-2xl border flex-row items-center justify-between"
          >
            <View>
              <Text
                style={{ color: colors.textSecondary }}
                className="text-[11px] font-sans font-medium uppercase tracking-wider"
              >
                {activeLedger.netBalance > 0
                  ? COPY.splits.ledger.summaryLabels.owesYou
                  : activeLedger.netBalance < 0
                  ? COPY.splits.ledger.summaryLabels.youOwe
                  : COPY.splits.ledger.summaryLabels.netBalance}
              </Text>
              <Text
                style={{
                  color:
                    activeLedger.netBalance > 0
                      ? colors.income
                      : activeLedger.netBalance < 0
                      ? colors.expense
                      : colors.textPrimary,
                }}
                className="font-mono text-2xl font-bold mt-0.5"
              >
                {formatBalanceText(activeLedger.netBalance)}
              </Text>
            </View>

            {activeLedger.owedToYouOpen > 0 && activeLedger.youOweOpen > 0 ? (
              <View className="items-end gap-y-0.5">
                <Text style={{ color: colors.income }} className="text-xs font-mono font-semibold">
                  {COPY.splits.ledger.rowStatus.owedToYouLine(
                    hideBalances ? COPY.common.privacy.maskedShort : formatCurrency(activeLedger.owedToYouOpen, 'INR', 'auto')
                  )}
                </Text>
                <Text style={{ color: colors.expense }} className="text-xs font-mono font-semibold">
                  {COPY.splits.ledger.rowStatus.youOweLine(
                    hideBalances ? COPY.common.privacy.maskedShort : formatCurrency(activeLedger.youOweOpen, 'INR', 'auto')
                  )}
                </Text>
              </View>
            ) : (
              <View
                style={{
                  backgroundColor:
                    activeLedger.unsettledCount === 0 ? colors.incomeBg : colors.primaryBg,
                  borderColor:
                    activeLedger.unsettledCount === 0 ? colors.incomeBorder : colors.primaryBorder,
                }}
                className="px-3 py-1 rounded-full border"
              >
                <Text
                  style={{
                    color:
                      activeLedger.unsettledCount === 0 ? colors.income : colors.primaryLight,
                  }}
                  className="text-xs font-mono font-semibold"
                >
                  {activeLedger.unsettledCount === 0
                    ? COPY.splits.ledger.settledCheck
                    : COPY.splits.ledger.rowStatus.openCount(activeLedger.unsettledCount)}
                </Text>
              </View>
            )}
          </View>

          {/* Compact Settlement Form */}
          {isSettlingMode && (
            <View
              style={{
                backgroundColor: isDark ? 'rgba(139, 92, 246, 0.08)' : '#faf5ff',
                borderColor: colors.primaryBorder,
              }}
              className="p-4 rounded-2xl border gap-y-3"
            >
              <Text style={{ color: colors.textPrimary }} className="text-xs font-bold font-sans">
                {activeLedger.netBalance >= 0
                  ? COPY.splits.ledger.receiveFromHeader(activeLedger.contact.name)
                  : COPY.splits.ledger.payToHeader(activeLedger.contact.name)}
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
                  autoComplete="off"
                  style={[
                    { color: colors.textPrimary, flex: 1 },
                    Platform.select({ web: { outlineStyle: 'none' } as any }),
                  ]}
                  className="text-sm font-mono font-bold"
                />
              </View>

              {settleAmountPaise > 0 && activeAccounts.length > 0 && (
                <View>
                  <Text style={{ color: colors.textSecondary }} className="text-[11px] font-medium font-sans mb-1.5">
                    {activeLedger.netBalance >= 0 ? COPY.splits.ledger.intoAccount : COPY.splits.ledger.fromAccount}
                  </Text>
                  <View
                    style={{ backgroundColor: colors.bgCard, borderColor: colors.border }}
                    className="rounded-xl border overflow-hidden"
                  >
                    {activeAccounts.map((acc, idx) => {
                      const selected = settleAccountId === acc.id;
                      return (
                        <Pressable
                          key={acc.id}
                          onPress={() => setSettleAccountId(acc.id)}
                          style={{
                            borderBottomColor: colors.borderDivider,
                            borderBottomWidth: idx === activeAccounts.length - 1 ? 0 : 1,
                            backgroundColor: selected ? colors.primaryBg : 'transparent',
                          }}
                          className="px-3 py-2.5 flex-row items-center justify-between"
                        >
                          <Text
                            style={{ color: selected ? colors.primaryLight : colors.textPrimary }}
                            className="text-xs font-semibold font-sans"
                          >
                            {acc.name}
                          </Text>
                          {selected && <Check size={14} color={colors.primaryLight} />}
                        </Pressable>
                      );
                    })}
                  </View>
                </View>
              )}
            </View>
          )}

          {/* Segmented Tabs: Open vs Settled */}
          <SegmentedTabs
            size="sm"
            showIcons={false}
            activeTab={activeTab}
            onTabChange={(key) => setActiveTab(key as 'OPEN' | 'HISTORY')}
            tabs={ledgerTabs.map((t) => ({
              key: t.value,
              label: t.value === 'OPEN' ? COPY.splits.ledger.openTabFallback : t.label,
              badge: t.value === 'OPEN' ? activeLedger.unsettledCount : historyCount,
            }))}
          />

          {/* Open / Settled Records */}
          {activeTab === 'OPEN' ? (
            activeLedger.unsettledTransactions.length === 0 ? (
              <View
                style={{ backgroundColor: colors.bgCardSubtle, borderColor: colors.border }}
                className="items-center py-8 px-5 rounded-2xl border"
              >
                <CheckCircle2 size={24} color={colors.income} />
                <Text style={{ color: colors.textPrimary }} className="text-sm font-bold font-sans mt-2.5">
                  {COPY.splits.ledger.openEmptyTitle}
                </Text>
                <Text style={{ color: colors.textSecondary }} className="text-xs font-sans text-center mt-1">
                  {COPY.splits.ledger.openEmptyDesc(activeLedger.contact.name)}
                </Text>
              </View>
            ) : (
              <View
                style={{ backgroundColor: colors.bgCardSubtle, borderColor: colors.border }}
                className="rounded-2xl border overflow-hidden"
              >
                {activeLedger.unsettledTransactions.map((tx, index) => {
                  const split = getTransactionPeerSplits(tx).find(
                    (s) => s.contactId === activeLedger.contact.id
                  );
                  if (!split) return null;
                  const rem = getRemainingSplitAmount(tx, activeLedger.contact.id);
                  const isYouOwe = split.direction === 'YOU_OWE';
                  const isPartial = split.status === 'PARTIAL' && split.settledAmount > 0;
                  const myShare = getEffectiveExpenseAmount(tx);
                  const isLast = index === activeLedger.unsettledTransactions.length - 1;

                  const subParts = [
                    formatDateDDMMYYYY(tx.date),
                    isYouOwe
                      ? COPY.splits.ledger.openItem.paidBy(
                          activeLedger.contact.name,
                          hideBalances ? COPY.common.privacy.maskedShort : formatCurrency(tx.amount, tx.currency, 'auto')
                        )
                      : COPY.splits.ledger.openItem.bill(
                          hideBalances ? COPY.common.privacy.maskedShort : formatCurrency(tx.amount, tx.currency, 'auto')
                        ),
                  ];
                  if (!isYouOwe && myShare > 0) {
                    subParts.push(
                      COPY.splits.ledger.openItem.yourShare(
                        hideBalances ? COPY.common.privacy.maskedShort : formatCurrency(myShare, tx.currency, 'auto')
                      )
                    );
                  }
                  if (isPartial && !hideBalances) {
                    subParts.push(
                      COPY.splits.ledger.openItem.paidAmt(formatCurrency(split.settledAmount, tx.currency, 'auto'))
                    );
                  }

                  return (
                    <Pressable
                      key={tx.id}
                      onPress={() => onSelectTransaction?.(tx, activeLedger.contact.id)}
                      style={({ pressed }) => [
                        {
                          borderBottomColor: colors.borderDivider,
                          borderBottomWidth: isLast ? 0 : 1,
                          backgroundColor: pressed
                            ? isDark
                              ? 'rgba(255, 255, 255, 0.04)'
                              : 'rgba(0, 0, 0, 0.03)'
                            : 'transparent',
                        },
                      ]}
                      className="px-4 py-3.5 flex-row items-center gap-x-3"
                    >
                      <View
                        style={{
                          backgroundColor: isYouOwe ? colors.expenseBg : colors.incomeBg,
                          borderColor: isYouOwe ? colors.expenseBorder : colors.incomeBorder,
                        }}
                        className="size-9 rounded-xl border items-center justify-center"
                      >
                        {isYouOwe ? (
                          <ArrowUpRight size={15} color={colors.expense} />
                        ) : (
                          <ArrowDownLeft size={15} color={colors.income} />
                        )}
                      </View>

                      <View className="flex-1 min-w-0">
                        <Text
                          style={{ color: colors.textPrimary }}
                          className="text-sm font-semibold font-sans"
                          numberOfLines={1}
                        >
                          {tx.merchantName}
                        </Text>
                        <Text
                          style={{ color: colors.textSecondary }}
                          className="text-xs font-sans mt-0.5"
                          numberOfLines={1}
                        >
                          {subParts.join(' • ')}
                        </Text>
                      </View>

                      <View className="flex-row items-center gap-x-1.5">
                        <Text
                          style={{ color: isYouOwe ? colors.expense : colors.income }}
                          className="text-sm font-bold font-mono"
                        >
                          {hideBalances
                            ? COPY.common.privacy.maskedShort
                            : `${isYouOwe ? '−' : '+'}${formatCurrency(rem, tx.currency, 'auto')}`}
                        </Text>
                        {onSelectTransaction && (
                          <ChevronRight size={15} color={colors.textMuted} />
                        )}
                      </View>
                    </Pressable>
                  );
                })}
              </View>
            )
          ) : historyCount === 0 ? (
            <View
              style={{ backgroundColor: colors.bgCardSubtle, borderColor: colors.border }}
              className="items-center py-8 px-5 rounded-2xl border"
            >
              <ArrowLeftRight size={22} color={colors.textMuted} />
              <Text style={{ color: colors.textPrimary }} className="text-sm font-bold font-sans mt-2.5">
                {COPY.splits.ledger.historyEmptyTitle}
              </Text>
              <Text style={{ color: colors.textSecondary }} className="text-xs font-sans text-center mt-1">
                {COPY.splits.ledger.historyEmptyDesc(activeLedger.contact.name)}
              </Text>
            </View>
          ) : (
            <View
              style={{ backgroundColor: colors.bgCardSubtle, borderColor: colors.border }}
              className="rounded-2xl border overflow-hidden"
            >
              {[
                ...activeLedger.settlementHistory.map((tx) => ({ kind: 'SETTLEMENT' as const, tx })),
                ...activeLedger.settledTransactions.map((tx) => ({ kind: 'SPLIT' as const, tx })),
              ].map((entry, idx, arr) => {
                const { tx, kind } = entry;
                const isLast = idx === arr.length - 1;
                const split =
                  kind === 'SPLIT'
                    ? getTransactionPeerSplits(tx).find((s) => s.contactId === activeLedger.contact.id)
                    : undefined;
                const displayAmt = kind === 'SETTLEMENT' ? tx.amount : split?.owedAmount || 0;
                const accountName = kind === 'SETTLEMENT' ? accountNameById.get(tx.accountId) : null;

                return (
                  <Pressable
                    key={tx.id}
                    onPress={() => onSelectTransaction?.(tx, activeLedger.contact.id)}
                    style={({ pressed }) => [
                      {
                        borderBottomColor: colors.borderDivider,
                        borderBottomWidth: isLast ? 0 : 1,
                        backgroundColor: pressed
                          ? isDark
                            ? 'rgba(255, 255, 255, 0.04)'
                            : 'rgba(0, 0, 0, 0.03)'
                          : 'transparent',
                      },
                    ]}
                    className="px-4 py-3.5 flex-row items-center gap-x-3"
                  >
                    <View
                      style={{ backgroundColor: colors.incomeBg, borderColor: colors.incomeBorder }}
                      className="size-9 rounded-xl border items-center justify-center"
                    >
                      {kind === 'SETTLEMENT' ? (
                        <ArrowLeftRight size={15} color={colors.income} />
                      ) : (
                        <CheckCircle2 size={15} color={colors.income} />
                      )}
                    </View>
                    <View className="flex-1 min-w-0">
                      <Text
                        style={{ color: colors.textPrimary }}
                        className="text-sm font-semibold font-sans"
                        numberOfLines={1}
                      >
                        {tx.merchantName}
                      </Text>
                      <Text style={{ color: colors.textSecondary }} className="text-xs font-sans mt-0.5" numberOfLines={1}>
                        {formatDateDDMMYYYY(tx.date)}
                        {accountName
                          ? ` • ${accountName}`
                          : kind === 'SPLIT'
                          ? COPY.splits.ledger.billPrefix(
                              hideBalances ? COPY.common.privacy.maskedShort : formatCurrency(tx.amount, tx.currency, 'auto')
                            )
                          : COPY.splits.ledger.settlementSuffix}
                      </Text>
                    </View>
                    <View className="flex-row items-center gap-x-1.5">
                      <Text
                        style={{ color: kind === 'SETTLEMENT' ? colors.income : colors.textPrimary }}
                        className="text-sm font-bold font-mono"
                      >
                        {hideBalances ? COPY.common.privacy.maskedShort : formatCurrency(displayAmt, tx.currency, 'auto')}
                      </Text>
                      {onSelectTransaction && (
                        <ChevronRight size={15} color={colors.textMuted} />
                      )}
                    </View>
                  </Pressable>
                );
              })}
            </View>
          )}
        </View>
      ) : null}
    </DrawerShell>
  );
};
