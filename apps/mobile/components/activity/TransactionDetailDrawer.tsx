import React, { useState, useEffect, useMemo } from 'react';
import { View, Text, Modal, Pressable, ScrollView, StyleSheet, Platform, ActivityIndicator } from 'react-native';
import * as Haptics from 'expo-haptics';
import { X, Pencil, Trash2, Tag, Building2, Calendar, FileText, Users, CheckCircle2, ArrowLeft, Repeat } from '../icons';
import { Transaction, Category, Account, SplitContact, RecurringSeriesWithStats } from '@/domain/models/types';
import { formatDateTimeDDMMYYYY } from '@/domain/engine/dateUtils';
import { formatCurrency } from '@/domain/engine/moneyUtils';
import {
  computeContactLedgers,
  findSuggestedSettlementMatch,
  getEffectiveExpenseAmount,
  getRemainingSplitAmount,
  getTransactionPeerSplits,
} from '@/domain/engine/splitUtils';
import { FinanceService } from '@/services/FinanceService';
import { useTheme } from '../../context/ThemeContext';
import { usePrivacy } from '../../context/PrivacyContext';
import { COPY } from '@/constants/copy';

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
}) => {
  const { colors, isDark } = useTheme();
  const { hideBalances } = usePrivacy();
  const [contacts, setContacts] = useState<SplitContact[]>([]);
  const [recurringSeriesList, setRecurringSeriesList] = useState<RecurringSeriesWithStats[]>([]);
  const [allTransactions, setAllTransactions] = useState<Transaction[]>([]);
  const [isApplyingSplit, setIsApplyingSplit] = useState(false);
  const [localTx, setLocalTx] = useState<Transaction | null>(transaction);

  useEffect(() => {
    setLocalTx(transaction);
  }, [transaction]);

  useEffect(() => {
    let mounted = true;
    if (visible && transaction) {
      const repo = FinanceService.getRepo();
      Promise.all([
        repo.getSplitContacts(),
        repo.getTransactions(),
        repo.getTransactionById(transaction.id).catch(() => null),
        transaction.recurringSeriesId ? repo.getRecurringSeries().catch(() => []) : Promise.resolve([]),
      ])
        .then(([c, txs, freshTx, recList]) => {
          if (mounted) {
            setContacts(c);
            setAllTransactions(txs);
            setRecurringSeriesList(recList || []);
            if (freshTx) {
              setLocalTx(freshTx);
            }
          }
        })
        .catch(() => { });
    }
    return () => {
      mounted = false;
    };
  }, [visible, transaction?.id]);

  const activeTx = localTx || transaction;

  const settlementSuggestion = useMemo(() => {
    if (!activeTx || activeTx.type !== 'INCOME' || activeTx.isSettlement) return null;
    const ledgers = computeContactLedgers(allTransactions, contacts);
    return findSuggestedSettlementMatch(activeTx, ledgers);
  }, [activeTx, allTransactions, contacts]);

  const linkedSeriesTitle = useMemo(() => {
    if (!activeTx?.recurringSeriesId) return null;
    return (
      recurringSeriesList.find((s) => s.id === activeTx.recurringSeriesId)?.title ||
      COPY.activity.transactionDetail.linkedSeriesFallback
    );
  }, [activeTx?.recurringSeriesId, recurringSeriesList]);

  if (!activeTx) return null;

  const isIncome = activeTx.type === 'INCOME';
  const activeSplits = getTransactionPeerSplits(activeTx);
  const effectiveShare =
    activeTx.type === 'EXPENSE' && !activeTx.isSettlement
      ? getEffectiveExpenseAmount(activeTx)
      : activeTx.amount;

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
    return formatCurrency(paise, undefined, true);
  };

  const getCategoryName = () => {
    const matched = categories.find((c) => c.id === activeTx.categoryId);
    return matched?.name || COPY.activity.transactionDetail.uncategorizedFallback;
  };

  const getAccountName = () => {
    if (activeTx.paidByContactId) {
      return COPY.activity.transactionDetail.paidByContact(
        activeTx.peerSplit?.contactName || COPY.activity.transactionDetail.contactFallback
      );
    }
    const matched = accounts.find((a) => a.id === activeTx.accountId);
    return matched?.name || COPY.activity.transactionDetail.accountFallback;
  };

  const getDestinationAccountName = () => {
    if (!activeTx.destinationAccountId) return null;
    const matched = accounts.find((a) => a.id === activeTx.destinationAccountId);
    return matched?.name || COPY.activity.transactionDetail.targetAccountFallback;
  };

  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      onRequestClose={() => {
        if (showBack && onBack) {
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
          onPress={onClose}
        />

        {/* Sheet Container */}
        <View
          style={[
            styles.sheetContainer,
            { backgroundColor: colors.bgCard, borderColor: colors.border },
          ]}
        >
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
                    accessibilityLabel={COPY.activity.transactionDetail.backA11y}
                  >
                    <ArrowLeft size={16} color={colors.textPrimary} />
                  </Pressable>
                ) : null}
                <Text style={{ color: colors.textPrimary }} className="text-lg font-bold font-sans">
                  {COPY.activity.transactionDetail.title}
                </Text>
              </View>

              <ScrollView showsVerticalScrollIndicator={false} className="my-4">
                {/* Amount Summary Card */}
                <View style={[styles.amountCard, { backgroundColor: colors.bgCardSubtle, borderColor: colors.border }]}>
                  <View style={styles.amountLeftCol}>
                    <Text style={[styles.amountLabelText, { color: colors.textPrimary }]}>
                      {activeTx.isSettlement
                        ? COPY.activity.transactionDetail.typeLabels.settlement
                        : activeTx.isRefund
                          ? COPY.activity.transactionDetail.typeLabels.refund
                          : isIncome
                            ? COPY.activity.transactionDetail.typeLabels.income
                            : activeTx.type === 'TRANSFER'
                              ? COPY.activity.transactionDetail.typeLabels.transfer
                              : COPY.activity.transactionDetail.typeLabels.expense}
                    </Text>
                    {activeSplits.length > 0 && (
                      <Text style={{ color: colors.textSecondary }} className="text-[11px] font-sans mt-0.5">
                        {COPY.activity.transactionDetail.shareSubtitle(formatRupees(activeTx.amount))}
                      </Text>
                    )}
                    {!activeTx.isRefund && (activeTx.refundedAmount || 0) > 0 && (
                      <Text style={{ color: colors.income }} className="text-[11px] font-sans mt-0.5">
                        {COPY.activity.transactionDetail.refundedSubtitle(
                          formatRupees(activeTx.refundedAmount || 0),
                          formatRupees(activeTx.amount)
                        )}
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
                        ? COPY.common.privacy.maskedAmount
                        : activeTx.type === 'TRANSFER'
                          ? formatRupees(activeTx.amount)
                          : `${isIncome ? '+' : '-'}${formatRupees(effectiveShare)}`}
                    </Text>
                    <Text style={[styles.amountMerchantText, { color: colors.textSecondary }]} numberOfLines={1}>
                      {activeTx.merchantName}
                    </Text>
                  </View>
                </View>

                {/* Peer Split Breakdown (when transaction is already split) */}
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
                    <View className="flex-row items-center gap-x-2 mb-2">
                      <Users size={15} color={colors.primaryLight} />
                      <Text style={{ color: colors.textPrimary }} className="text-xs font-bold font-sans flex-1" numberOfLines={1}>
                        {COPY.activity.transactionDetail.splitWith(activeSplits.map((s) => s.contactName).join(', '))}
                      </Text>
                    </View>

                    <View className="flex-row justify-between py-1">
                      <Text style={{ color: colors.textSecondary }} className="text-xs font-sans">
                        {COPY.activity.transactionDetail.totalPaidBy(
                          activeTx.paidByContactId ? activeSplits[0]?.contactName : getAccountName()
                        )}
                      </Text>
                      <Text style={{ color: colors.textPrimary }} className="text-xs font-mono font-semibold">
                        {hideBalances ? COPY.common.privacy.maskedShort : formatRupees(activeTx.amount)}
                      </Text>
                    </View>

                    <View className="flex-row justify-between py-1">
                      <Text style={{ color: colors.textSecondary }} className="text-xs font-sans">
                        {COPY.activity.transactionDetail.yourShare}
                      </Text>
                      <Text style={{ color: colors.textPrimary }} className="text-xs font-mono font-semibold">
                        {hideBalances ? COPY.common.privacy.maskedShort : formatRupees(effectiveShare)}
                      </Text>
                    </View>

                    {activeSplits.map((split) => (
                      <View key={split.contactId} className="flex-row justify-between items-center py-1">
                        <Text style={{ color: colors.textSecondary }} className="text-xs font-sans">
                          {split.direction === 'YOU_OWE'
                            ? COPY.activity.transactionDetail.youOwe(split.contactName)
                            : COPY.activity.transactionDetail.owesYou(split.contactName)}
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
                              ? COPY.common.privacy.maskedShort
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
                          {COPY.activity.transactionDetail.settlementSuggestionTitle(settlementSuggestion.contactName)}
                        </Text>
                        <Text style={{ color: colors.textSecondary }} className="text-[11px] font-sans mt-0.5">
                          {COPY.activity.transactionDetail.settlementSuggestionBody(formatRupees(settlementSuggestion.netBalance))}
                        </Text>
                      </View>
                    </View>
                    {isApplyingSplit ? (
                      <ActivityIndicator size="small" color={colors.income} />
                    ) : (
                      <View style={{ backgroundColor: colors.income }} className="px-3 py-1.5 rounded-xl">
                        <Text className="text-white text-xs font-bold font-sans">{COPY.activity.transactionDetail.markSettledCta}</Text>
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
                          <Text style={[styles.metadataLabelText, { color: colors.textSecondary }]}>{COPY.activity.transactionDetail.metadata.fromAccount}</Text>
                        </View>
                        <Text style={[styles.metadataValueText, { color: colors.textPrimary }]} numberOfLines={1}>
                          {getAccountName()}
                        </Text>
                      </View>

                      <View style={[styles.metadataRow, { borderBottomColor: colors.borderDivider }]}>
                        <View style={styles.metadataLabelGroup}>
                          <Building2 size={16} color={colors.textSecondary} />
                          <Text style={[styles.metadataLabelText, { color: colors.textSecondary }]}>{COPY.activity.transactionDetail.metadata.toAccount}</Text>
                        </View>
                        <Text style={[styles.metadataValueText, { color: colors.textPrimary }]} numberOfLines={1}>
                          {getDestinationAccountName() || COPY.activity.transactionDetail.metadata.destinationFallback}
                        </Text>
                      </View>
                    </>
                  ) : (
                    <>
                      <View style={[styles.metadataRow, { borderBottomColor: colors.borderDivider }]}>
                        <View style={styles.metadataLabelGroup}>
                          <Tag size={16} color={colors.textSecondary} />
                          <Text style={[styles.metadataLabelText, { color: colors.textSecondary }]}>{COPY.activity.transactionDetail.metadata.category}</Text>
                        </View>
                        <Text style={[styles.metadataValueText, { color: colors.textPrimary }]} numberOfLines={1}>
                          {getCategoryName()}
                        </Text>
                      </View>

                      <View style={[styles.metadataRow, { borderBottomColor: colors.borderDivider }]}>
                        <View style={styles.metadataLabelGroup}>
                          <Building2 size={16} color={colors.textSecondary} />
                          <Text style={[styles.metadataLabelText, { color: colors.textSecondary }]}>{COPY.activity.transactionDetail.metadata.account}</Text>
                        </View>
                        <Text style={[styles.metadataValueText, { color: colors.textPrimary }]} numberOfLines={1}>
                          {getAccountName()}
                        </Text>
                      </View>
                    </>
                  )}

                  <View style={[styles.metadataRow, { borderBottomColor: colors.borderDivider }, !activeTx.notes && !activeTx.recurringSeriesId && { borderBottomWidth: 0 }]}>
                    <View style={styles.metadataLabelGroup}>
                      <Calendar size={16} color={colors.textSecondary} />
                      <Text style={[styles.metadataLabelText, { color: colors.textSecondary }]}>{COPY.activity.transactionDetail.metadata.timestamp}</Text>
                    </View>
                    {/* Date display format invariant: DD-MM-YYYY, hh:mm A in font-mono */}
                    <Text style={[styles.metadataValueMono, { color: colors.textPrimary }]}>
                      {formatDateTimeDDMMYYYY(activeTx.date)}
                    </Text>
                  </View>

                  {activeTx.recurringSeriesId ? (
                    <View style={[styles.metadataRow, { borderBottomColor: colors.borderDivider }, !activeTx.notes && { borderBottomWidth: 0 }]}>
                      <View style={styles.metadataLabelGroup}>
                        <Repeat size={16} color={colors.textSecondary} />
                        <Text style={[styles.metadataLabelText, { color: colors.textSecondary }]}>{COPY.activity.transactionDetail.metadata.series}</Text>
                      </View>
                      <Text style={[styles.metadataValueText, { color: colors.primaryLight }]} numberOfLines={1}>
                        {linkedSeriesTitle}
                      </Text>
                    </View>
                  ) : null}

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
                        <Text style={[styles.metadataLabelText, { color: colors.textSecondary }]}>{COPY.activity.transactionDetail.metadata.notes}</Text>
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
                    {COPY.activity.transactionDetail.timeline.title}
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
                          {COPY.activity.transactionDetail.timeline.currentState}
                        </Text>
                        <Text style={[styles.timelineStateTime, { color: colors.textSecondary }]}>
                          {formatDateTimeDDMMYYYY(activeTx.updatedAt || activeTx.createdAt)}
                        </Text>
                      </View>
                    </View>

                    {/* Audit & Refund History Entries */}
                    {activeTx.editHistory &&
                      [...activeTx.editHistory]
                        .sort((a, b) => {
                          const timeDiff = b.timestamp - a.timestamp;
                          if (timeDiff !== 0) return timeDiff;
                          return (b.revisionNumber ?? 0) - (a.revisionNumber ?? 0);
                        })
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
                          {COPY.activity.transactionDetail.timeline.createdVia(activeTx.source)}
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
                    {COPY.activity.transactionDetail.actions.edit}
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
                    {COPY.activity.transactionDetail.actions.delete}
                  </Text>
                </Pressable>
              </View>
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
