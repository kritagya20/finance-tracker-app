import React, { useState, useEffect, useMemo } from 'react';
import { View, Text, Modal, Pressable, TextInput, ScrollView, StyleSheet, Platform } from 'react-native';
import * as Haptics from 'expo-haptics';
import { Landmark, Wallet, CreditCard, Users, X, ArrowLeft } from '../icons';
import { Transaction, TransactionType, Account, Category, SplitContact, RecurringSeriesWithStats } from '@/domain/models/types';
import { formatCurrency, parseKeypadToPaise } from '@/domain/engine/moneyUtils';
import {
  buildMultiPeerSplitPayload,
  getTransactionPeerSplits,
  SELF_PARTICIPANT_ID,
} from '@/domain/engine/splitUtils';
import { FinanceService } from '@/services/FinanceService';
import {
  SplitExpenseSheetContent,
  SplitConfiguration,
  recomputeSplitAllocations,
  splitConfigurationFromTransaction,
} from '../splits/SplitExpenseDrawer';
import { Dropdown, DropdownOption } from '../ui/Dropdown';
import { ActionButton } from '../ui/ActionButton';
import { useTheme } from '../../context/ThemeContext';
import { useToast } from '../../context/ToastContext';
import { useReferenceData } from '../../context/ReferenceDataContext';
import { useFormDirtyState, useGuardedMutation } from '@/hooks/useGuardedMutation';
import { COPY } from '@/constants/copy';

interface EditTransactionDrawerProps {
  visible: boolean;
  transaction: Transaction | null;
  onClose: () => void;
  showBack?: boolean;
  onBack?: () => void;
  onSave: (updated: Transaction & { clearRecurringSeries?: boolean }) => Promise<void> | void;
}

export const EditTransactionDrawer: React.FC<EditTransactionDrawerProps> = ({
  visible,
  transaction,
  onClose,
  showBack,
  onBack,
  onSave,
}) => {
  const { colors, isDark } = useTheme();
  const toast = useToast();
  const { getOptions } = useReferenceData();
  const txTypeOptions = getOptions('transaction_type');

  const [type, setType] = useState<TransactionType>('EXPENSE');
  const [merchantName, setMerchantName] = useState('');
  const [amountInput, setAmountInput] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [fromAccountId, setFromAccountId] = useState('');
  const [toAccountId, setToAccountId] = useState('');
  const [notes, setNotes] = useState('');

  const [accounts, setAccounts] = useState<Account[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [splitContacts, setSplitContacts] = useState<SplitContact[]>([]);
  const [recurringSeriesList, setRecurringSeriesList] = useState<RecurringSeriesWithStats[]>([]);
  const [recurringSeriesId, setRecurringSeriesId] = useState<string | undefined>(undefined);
  const [splitConfig, setSplitConfig] = useState<SplitConfiguration | null>(null);
  const [isSplitDrawerOpen, setIsSplitDrawerOpen] = useState(false);
  const [sheetHeight, setSheetHeight] = useState<number | undefined>(undefined);
  const splitContactsRef = React.useRef<SplitContact[]>(splitContacts);
  splitContactsRef.current = splitContacts;

  const [merchantError, setMerchantError] = useState('');
  const [amountError, setAmountError] = useState('');
  const [accountError, setAccountError] = useState('');

  useEffect(() => {
    let isMounted = true;
    if (visible) {
      const loadOptions = async () => {
        try {
          const repo = FinanceService.getRepo();
          const [accs, cats, contacts, recSeries] = await Promise.all([
            repo.getAccounts(),
            repo.getCategories(),
            repo.getSplitContacts(),
            repo.getRecurringSeries().catch(() => []),
          ]);
          if (isMounted) {
            if (accs && accs.length > 0) setAccounts(accs);
            if (cats && cats.length > 0) setCategories(cats);
            if (contacts) setSplitContacts(contacts);
            if (recSeries) setRecurringSeriesList(recSeries);
          }
        } catch {
          // Keep defaults
        }
      };
      loadOptions();
    }
    return () => {
      isMounted = false;
    };
  }, [visible]);

  useEffect(() => {
    if (transaction) {
      setType(transaction.type);
      setMerchantName(transaction.merchantName);
      setAmountInput((transaction.amount / 100).toString());
      setCategoryId(transaction.categoryId || '');
      setFromAccountId(transaction.accountId || '');
      setToAccountId(transaction.destinationAccountId || '');
      setNotes(transaction.notes || '');
      setRecurringSeriesId(transaction.recurringSeriesId);
      setMerchantError('');
      setAmountError('');
      setAccountError('');
      setSplitConfig(splitConfigurationFromTransaction(transaction));
      setIsSplitDrawerOpen(false);
    }
  }, [transaction]);

  const expenseCategories = useMemo(
    () => categories.filter((c) => !c.isIncome && c.name.toLowerCase() !== 'transfer'),
    [categories]
  );

  const incomeCategories = useMemo(
    () => categories.filter((c) => !!c.isIncome && c.name.toLowerCase() !== 'transfer'),
    [categories]
  );

  // Account options formatted for registered payment methods dropdown
  const accountOptions: DropdownOption[] = useMemo(() => {
    return accounts.map((acc) => {
      let icon = <Landmark size={18} color="#38bdf8" />;
      if (acc.type === 'CASH') {
        icon = <Wallet size={18} color="#34d399" />;
      } else if (acc.type === 'CREDIT_CARD') {
        icon = <CreditCard size={18} color="#c084fc" />;
      }
      return {
        label: `${acc.name}${acc.maskNumber ? ` (••${acc.maskNumber})` : ''}`,
        value: acc.id,
        icon,
        subtitle: COPY.activity.transactionForm.fields.accountBalancePrefix(
          formatCurrency(acc.currentBalance)
        ),
      };
    });
  }, [accounts]);

  const currentAmountPaise = parseKeypadToPaise(amountInput);
  const currentSplitPayload = useMemo(() => {
    if (!splitConfig || type !== 'EXPENSE' || currentAmountPaise <= 0) return null;
    const allocations = recomputeSplitAllocations(splitConfig, currentAmountPaise);
    return buildMultiPeerSplitPayload({
      totalAmountPaise: currentAmountPaise,
      contacts: splitContacts,
      allocationsByParticipantPaise: allocations,
      paidById: splitConfig.paidById,
    });
  }, [splitConfig, type, currentAmountPaise, splitContacts]);

  const baselineSnapshot = useMemo(() => {
    if (!transaction) return null;
    return {
      type: transaction.type,
      merchantName: transaction.merchantName || '',
      amountPaise: transaction.amount,
      categoryId: transaction.categoryId || '',
      accountId: transaction.accountId || '',
      destinationAccountId: transaction.destinationAccountId || '',
      notes: transaction.notes || '',
      recurringSeriesId: transaction.recurringSeriesId || '',
      splitConfig: splitConfigurationFromTransaction(transaction) ?? null,
    };
  }, [transaction]);

  const currentSnapshot = useMemo(
    () => ({
      type,
      merchantName,
      amountPaise: currentAmountPaise,
      categoryId,
      accountId: fromAccountId,
      destinationAccountId: type === 'TRANSFER' ? toAccountId : '',
      notes,
      recurringSeriesId: type !== 'TRANSFER' ? recurringSeriesId || '' : '',
      splitConfig: type === 'EXPENSE' ? splitConfig ?? null : null,
    }),
    [
      type,
      merchantName,
      currentAmountPaise,
      categoryId,
      fromAccountId,
      toAccountId,
      notes,
      recurringSeriesId,
      splitConfig,
    ]
  );

  const { isDirty } = useFormDirtyState(baselineSnapshot, currentSnapshot);

  const { execute: runSave, isSubmitting } = useGuardedMutation(
    async () => {
      if (!transaction) return;
      const isMValid = validateMerchant();
      const isAValid = validateAmount();
      const isAccValid = validateAccounts();

      if (!isMValid || !isAValid || !isAccValid) return;

      const amountPaise = parseKeypadToPaise(amountInput);

      const hadPeerSplits = getTransactionPeerSplits(transaction).length > 0;
      let splitUpdates: Partial<Transaction> = {
        personalShareAmount: undefined,
        paidByContactId: undefined,
        peerSplit: undefined,
        peerSplits: hadPeerSplits ? [] : undefined,
      };

      if (type === 'EXPENSE' && splitConfig) {
        const resolvedAllocations = recomputeSplitAllocations(splitConfig, amountPaise);
        const built = buildMultiPeerSplitPayload({
          totalAmountPaise: amountPaise,
          contacts: splitContactsRef.current,
          allocationsByParticipantPaise: resolvedAllocations,
          paidById: splitConfig.paidById,
        });

        const prevList = getTransactionPeerSplits(transaction);
        const nextSplits = built.peerSplits.map((alloc) => {
          const prev = prevList.find(
            (p) => p.contactId === alloc.contactId && p.direction === alloc.direction
          );
          const prevSettled = prev ? Math.min(alloc.owedAmount, prev.settledAmount || 0) : 0;
          const status: 'OPEN' | 'PARTIAL' | 'SETTLED' =
            prevSettled >= alloc.owedAmount
              ? 'SETTLED'
              : prevSettled > 0
                ? 'PARTIAL'
                : 'OPEN';
          return {
            ...alloc,
            settledAmount: prevSettled,
            status,
            settledAt: status === 'SETTLED' ? prev?.settledAt || Date.now() : undefined,
            settlementTxIds: prevSettled > 0 ? prev?.settlementTxIds : undefined,
          };
        });

        splitUpdates = {
          personalShareAmount: built.personalShareAmount,
          paidByContactId: built.paidByContactId,
          peerSplit: nextSplits[0],
          peerSplits: nextSplits,
        };
      }

      const clearRecurringSeries = Boolean(transaction.recurringSeriesId && !recurringSeriesId);
      const updatedTx: Transaction & { clearRecurringSeries?: boolean } = {
        ...transaction,
        merchantName: merchantName.trim(),
        amount: amountPaise,
        type: type,
        categoryId: type === 'TRANSFER' ? resolveTransferCategoryId() : categoryId,
        accountId: fromAccountId,
        destinationAccountId: type === 'TRANSFER' ? toAccountId : undefined,
        recurringSeriesId: type !== 'TRANSFER' ? recurringSeriesId : undefined,
        clearRecurringSeries:
          type === 'TRANSFER' ? Boolean(transaction.recurringSeriesId) : clearRecurringSeries,
        notes: notes.trim().slice(0, 256),
        updatedAt: Date.now(),
        ...splitUpdates,
      };

      await onSave(updatedTx);
      onClose();
    },
    {
      isDirty: baselineSnapshot ? isDirty : true,
      onNoChanges: () => {
        toast.info('No changes to save');
        onClose();
      },
    }
  );

  if (!transaction) return null;

  const resolveTransferCategoryId = () => {
    const match =
      categories.find((c) => c.name.toLowerCase() === 'transfer') ||
      categories.find((c) => c.name.toLowerCase() === 'other');
    return match?.id || transaction.categoryId || categories[0]?.id || '';
  };

  const handleTypeChange = (newType: TransactionType) => {
    setType(newType);
    setMerchantError('');
    setAmountError('');
    setAccountError('');

    if (newType !== 'EXPENSE') {
      setSplitConfig(null);
      setIsSplitDrawerOpen(false);
    }

    if (newType === 'EXPENSE') {
      if (!expenseCategories.some((c) => c.id === categoryId)) {
        setCategoryId(expenseCategories[0]?.id || categories[0]?.id || '');
      }
    } else if (newType === 'INCOME') {
      if (!incomeCategories.some((c) => c.id === categoryId)) {
        setCategoryId(incomeCategories[0]?.id || categories[0]?.id || '');
      }
    } else if (newType === 'TRANSFER') {
      setCategoryId(resolveTransferCategoryId());
      if (fromAccountId === toAccountId && accounts.length > 1) {
        const otherAcc = accounts.find((a) => a.id !== fromAccountId);
        if (otherAcc) setToAccountId(otherAcc.id);
      }
    }
  };

  const validateMerchant = () => {
    if (!merchantName.trim()) {
      setMerchantError(
        type === 'TRANSFER'
          ? COPY.activity.transactionForm.validation.transferDescriptionRequired
          : COPY.activity.transactionForm.validation.merchantRequired
      );
      return false;
    }
    setMerchantError('');
    return true;
  };

  const validateAmount = () => {
    const num = parseFloat(amountInput);
    if (isNaN(num) || num <= 0) {
      setAmountError(COPY.activity.transactionForm.validation.invalidAmount);
      return false;
    }
    setAmountError('');
    return true;
  };

  const validateAccounts = () => {
    if (type === 'TRANSFER') {
      if (!fromAccountId || !toAccountId) {
        setAccountError(COPY.activity.transactionForm.validation.accountsRequired);
        return false;
      }
      if (fromAccountId === toAccountId) {
        setAccountError(COPY.activity.transactionForm.validation.accountsMustDiffer);
        return false;
      }
    }
    setAccountError('');
    return true;
  };

  const handleSave = () => {
    void runSave();
  };

  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      onRequestClose={() => {
        if (isSubmitting) return;
        if (isSplitDrawerOpen) {
          setIsSplitDrawerOpen(false);
        } else if (showBack && onBack) {
          onBack();
        } else {
          onClose();
        }
      }}
    >
      <View style={styles.backdrop}>
        <Pressable
          style={StyleSheet.absoluteFill}
          onPress={() => {
            if (isSubmitting) return;
            if (isSplitDrawerOpen) {
              setIsSplitDrawerOpen(false);
            } else {
              onClose();
            }
          }}
        />

        <View
          onLayout={(e) => {
            const h = Math.round(e.nativeEvent.layout.height);
            if (!isSplitDrawerOpen && h > 0 && h !== sheetHeight) {
              setSheetHeight(h);
            }
          }}
          style={[
            styles.sheetContainer,
            { backgroundColor: colors.bgCard, borderColor: colors.border },
            isSplitDrawerOpen && sheetHeight ? { height: sheetHeight } : undefined,
          ]}
        >
          {isSplitDrawerOpen ? (
            <SplitExpenseSheetContent
              totalAmountPaise={currentAmountPaise}
              merchantName={merchantName}
              contacts={splitContacts}
              initialConfig={splitConfig}
              onApply={(config) => {
                setSplitConfig(config);
                setIsSplitDrawerOpen(false);
              }}
              onClearSplit={() => {
                setSplitConfig(null);
                setIsSplitDrawerOpen(false);
              }}
              onCancel={() => setIsSplitDrawerOpen(false)}
              onAddContact={async (name) => {
                try {
                  const repo = FinanceService.getRepo();
                  const created = await repo.addSplitContact({
                    name,
                    isDefaultFlatmate: splitContactsRef.current.length === 0,
                  });
                  const nextContacts = [...splitContactsRef.current, created];
                  splitContactsRef.current = nextContacts;
                  setSplitContacts(nextContacts);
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

              {/* Clean Title Bar (with contextual Back icon when opened from Transaction Detail drawer) */}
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
                    accessibilityLabel={COPY.activity.transactionForm.backToDetailsA11y}
                  >
                    <ArrowLeft size={16} color={colors.textPrimary} />
                  </Pressable>
                ) : null}
                <Text style={{ color: colors.textPrimary }} className="text-lg font-bold font-sans">
                  {COPY.activity.transactionForm.editTitle}
                </Text>
              </View>

              <ScrollView showsVerticalScrollIndicator={false} className="my-4 gap-y-4">
                {/* Transaction Type Segment Selector */}
                <View style={{ backgroundColor: colors.bgApp, borderColor: colors.border }} className="flex-row p-1 rounded-xl border mb-2">
                  <Pressable
                    onPress={() => handleTypeChange('EXPENSE')}
                    className={`flex-1 py-2.5 rounded-lg items-center active:scale-95 ${type === 'EXPENSE' ? 'bg-rose-500/20 border border-rose-500/40' : ''
                      }`}
                  >
                    <Text
                      className={`text-xs font-sans font-bold ${type === 'EXPENSE' ? 'text-rose-400' : 'text-slate-400'
                        }`}
                    >
                      {COPY.activity.transactionForm.types.expense}
                    </Text>
                  </Pressable>
                  <Pressable
                    onPress={() => handleTypeChange('INCOME')}
                    className={`flex-1 py-2.5 rounded-lg items-center active:scale-95 ${type === 'INCOME' ? 'bg-emerald-500/20 border border-emerald-500/40' : ''
                      }`}
                  >
                    <Text
                      className={`text-xs font-sans font-bold ${type === 'INCOME' ? 'text-emerald-400' : 'text-slate-400'
                        }`}
                    >
                      {COPY.activity.transactionForm.types.income}
                    </Text>
                  </Pressable>
                  <Pressable
                    onPress={() => handleTypeChange('TRANSFER')}
                    className={`flex-1 py-2.5 rounded-lg items-center active:scale-95 ${type === 'TRANSFER' ? 'bg-indigo-500/20 border border-indigo-500/40' : ''
                      }`}
                  >
                    <Text
                      className={`text-xs font-sans font-bold ${type === 'TRANSFER' ? 'text-indigo-400' : 'text-slate-400'
                        }`}
                    >
                      {COPY.activity.transactionForm.types.transfer}
                    </Text>
                  </Pressable>
                </View>

                {/* Merchant / Description */}
                <View className="mb-2">
                  <Text style={{ color: colors.textSecondary }} className="text-xs font-semibold font-sans mb-1.5">
                    {type === 'TRANSFER'
                      ? COPY.activity.transactionForm.fields.transferDescriptionLabel
                      : COPY.activity.transactionForm.fields.merchantDescriptionLabel}
                    <Text className="text-rose-500 ml-0.5" aria-hidden={true}>*</Text>
                  </Text>
                  <TextInput
                    value={merchantName}
                    onChangeText={setMerchantName}
                    onBlur={validateMerchant}
                    placeholder={
                      type === 'TRANSFER'
                        ? COPY.activity.transactionForm.fields.transferPlaceholder
                        : type === 'INCOME'
                          ? COPY.activity.transactionForm.fields.incomePlaceholder
                          : COPY.activity.transactionForm.fields.expensePlaceholder
                    }
                    placeholderTextColor={colors.textMuted}
                    autoComplete="off"
                    style={[
                      { backgroundColor: colors.bgApp, borderColor: colors.border, color: colors.textPrimary },
                      Platform.select({ web: { outlineStyle: 'none' } as any }),
                    ]}
                    className="px-4 py-3 rounded-xl border font-sans text-sm outline-none input-bg-app"
                  />
                  {merchantError.length > 0 && (
                    <Text className="text-rose-400 text-xs font-sans mt-1">
                      {merchantError}
                    </Text>
                  )}
                </View>

                {/* Amount Input with inline Split Expense button */}
                <View className="mb-2">
                  <Text style={{ color: colors.textSecondary }} className="text-xs font-semibold font-sans mb-1.5">
                    {COPY.activity.transactionForm.fields.amountLabel}
                    <Text className="text-rose-500 ml-0.5" aria-hidden={true}>*</Text>
                  </Text>
                  <View
                    style={{ backgroundColor: colors.bgApp, borderColor: colors.border }}
                    className="flex-row items-center rounded-xl border pr-2"
                  >
                    <TextInput
                      value={amountInput}
                      onChangeText={setAmountInput}
                      onBlur={validateAmount}
                      placeholder={COPY.activity.transactionForm.fields.amountPlaceholder}
                      placeholderTextColor={colors.textMuted}
                      keyboardType="decimal-pad"
                      autoComplete="off"
                      style={[
                        { color: colors.textPrimary },
                        Platform.select({ web: { outlineStyle: 'none' } as any }),
                      ]}
                      className="flex-1 px-4 py-3 font-mono text-base font-bold outline-none input-bg-app"
                    />
                    {type === 'EXPENSE' && !transaction.isSettlement && (
                      <Pressable
                        disabled={currentAmountPaise <= 0}
                        onPress={() => {
                          Haptics.selectionAsync().catch(() => { });
                          setIsSplitDrawerOpen(true);
                        }}
                        accessibilityRole="button"
                        accessibilityLabel={COPY.activity.transactionForm.fields.splitExpense}
                        accessibilityState={{ disabled: currentAmountPaise <= 0 }}
                        style={{
                          backgroundColor: splitConfig
                            ? colors.primaryBg
                            : currentAmountPaise > 0
                              ? isDark
                                ? 'rgba(139, 92, 246, 0.16)'
                                : 'rgba(124, 58, 237, 0.08)'
                              : colors.bgCardSubtle,
                          borderColor:
                            splitConfig || currentAmountPaise > 0
                              ? colors.primaryBorder
                              : colors.border,
                          opacity: currentAmountPaise > 0 ? 1 : 0.45,
                        }}
                        className="px-3 py-1.5 rounded-lg border flex-row items-center gap-x-1.5 active:scale-95"
                      >
                        <Users
                          size={13}
                          color={currentAmountPaise > 0 ? colors.primaryLight : colors.textMuted}
                        />
                        <Text
                          style={{
                            color: currentAmountPaise > 0 ? colors.primaryLight : colors.textMuted,
                          }}
                          className="text-xs font-semibold font-sans"
                        >
                          {splitConfig
                            ? COPY.activity.transactionForm.fields.splitCount(splitConfig.checkedIds.length)
                            : COPY.activity.transactionForm.fields.splitExpense}
                        </Text>
                      </Pressable>
                    )}
                  </View>

                  {currentSplitPayload && (
                    <View
                      style={{
                        backgroundColor: currentSplitPayload.paidByContactId
                          ? colors.expenseBg
                          : colors.primaryBg,
                        borderColor: currentSplitPayload.paidByContactId
                          ? colors.expenseBorder
                          : colors.primaryBorder,
                      }}
                      className="mt-2 px-3 py-2 rounded-xl border flex-row items-center justify-between"
                    >
                      <Text style={{ color: colors.textPrimary }} className="text-[11px] font-sans flex-1 mr-2" numberOfLines={1}>
                        {currentSplitPayload.paidByContactId
                          ? COPY.activity.transactionForm.fields.splitPaidBySummary(
                              currentSplitPayload.peerSplits[0]?.contactName || COPY.activity.transactionForm.fields.contactFallback,
                              formatCurrency(currentSplitPayload.personalShareAmount, undefined, 'auto')
                            )
                          : COPY.activity.transactionForm.fields.splitSelfPaidSummary(
                              formatCurrency(currentSplitPayload.personalShareAmount, undefined, 'auto'),
                              currentSplitPayload.peerSplits
                                .map((s) => `${s.contactName} ${formatCurrency(s.owedAmount, undefined, 'auto')}`)
                                .join(', ')
                            )}
                      </Text>
                      <Pressable
                        onPress={() => setSplitConfig(null)}
                        hitSlop={6}
                        accessibilityLabel={COPY.activity.transactionForm.fields.clearSplitA11y}
                      >
                        <X size={13} color={colors.textSecondary} />
                      </Pressable>
                    </View>
                  )}

                  {amountError.length > 0 && (
                    <Text className="text-rose-400 text-xs font-sans mt-1">
                      {amountError}
                    </Text>
                  )}
                </View>

                {/* Category Selector Grid - ONLY for EXPENSE and INCOME */}
                {type !== 'TRANSFER' && (
                  <View className="mb-2">
                    <Text style={{ color: colors.textSecondary }} className="text-xs font-semibold font-sans mb-1.5">
                      {COPY.activity.transactionForm.fields.categoryLabel}
                      <Text className="text-rose-500 ml-0.5" aria-hidden={true}>*</Text>
                    </Text>
                    <ScrollView horizontal showsHorizontalScrollIndicator={false} className="flex-row">
                      {(type === 'EXPENSE' ? expenseCategories : incomeCategories).map((cat) => {
                        const isSelected = categoryId === cat.id;
                        return (
                          <Pressable
                            key={cat.id}
                            onPress={() => setCategoryId(cat.id)}
                            style={[
                              {
                                backgroundColor: isSelected
                                  ? type === 'INCOME'
                                    ? 'rgba(16, 185, 129, 0.2)'
                                    : 'rgba(124, 58, 237, 0.2)'
                                  : colors.bgApp,
                                borderColor: isSelected
                                  ? type === 'INCOME'
                                    ? '#10b981'
                                    : colors.primary
                                  : colors.border,
                              },
                            ]}
                            className="mr-2 px-3.5 py-2 rounded-xl border active:scale-95"
                          >
                            <Text
                              style={{
                                color: isSelected
                                  ? type === 'INCOME'
                                    ? '#34d399'
                                    : colors.primaryLight
                                  : colors.textSecondary,
                              }}
                              className="text-xs font-sans font-medium"
                            >
                              {cat.name}
                            </Text>
                          </Pressable>
                        );
                      })}
                    </ScrollView>
                  </View>
                )}

                {/* Registered Payment Methods / Accounts Section */}
                {type === 'TRANSFER' ? (
                  /* DUAL DROPDOWNS: FROM BANK AND TO BANK (SELF-TRANSFER) */
                  <View className="gap-y-3 mb-2">
                    {/* From Bank Dropdown */}
                    <View>
                      <Text style={{ color: colors.textSecondary }} className="text-xs font-semibold font-sans mb-1.5">
                        {COPY.activity.transactionForm.fields.fromAccountLabel}
                        <Text className="text-rose-500 ml-0.5" aria-hidden={true}>*</Text>
                      </Text>
                      <Dropdown
                        label={COPY.activity.transactionForm.fields.fromAccountPlaceholder}
                        options={accountOptions}
                        selectedValue={fromAccountId}
                        onSelect={(val) => {
                          setFromAccountId(val);
                          setAccountError('');
                        }}
                        variant="form"
                        inline={true}
                      />
                    </View>

                    {/* To Bank Dropdown */}
                    <View>
                      <Text style={{ color: colors.textSecondary }} className="text-xs font-semibold font-sans mb-1.5">
                        {COPY.activity.transactionForm.fields.toAccountLabel}
                        <Text className="text-rose-500 ml-0.5" aria-hidden={true}>*</Text>
                      </Text>
                      <Dropdown
                        label={COPY.activity.transactionForm.fields.toAccountPlaceholder}
                        options={accountOptions}
                        selectedValue={toAccountId}
                        onSelect={(val) => {
                          setToAccountId(val);
                          setAccountError('');
                        }}
                        variant="form"
                        inline={true}
                      />
                    </View>

                    {accountError.length > 0 && (
                      <Text className="text-rose-400 text-xs font-sans mt-0.5">
                        {accountError}
                      </Text>
                    )}
                  </View>
                ) : (
                  /* SINGLE PAYMENT ACCOUNT DROPDOWN FOR EXPENSE / INCOME */
                  !(splitConfig && splitConfig.paidById !== SELF_PARTICIPANT_ID) ? (
                    <View className="mb-2">
                      <Text style={{ color: colors.textSecondary }} className="text-xs font-semibold font-sans mb-1.5">
                        {COPY.activity.transactionForm.fields.paymentAccountLabel}
                        <Text className="text-rose-500 ml-0.5" aria-hidden={true}>*</Text>
                      </Text>
                      <Dropdown
                        label={COPY.activity.transactionForm.fields.paymentAccountPlaceholder}
                        options={accountOptions}
                        selectedValue={fromAccountId}
                        onSelect={(val) => setFromAccountId(val)}
                        variant="form"
                        inline={true}
                      />
                    </View>
                  ) : null
                )}

                {/* Notes Field */}
                <View className="mb-2">
                  <View className="flex-row items-center justify-between mb-1.5">
                    <Text style={{ color: colors.textSecondary }} className="text-xs font-semibold font-sans">
                      {COPY.activity.transactionForm.fields.notesLabel}
                    </Text>
                    <Text style={{ color: colors.textMuted }} className="text-[10px] font-mono">
                      {notes.length}/256
                    </Text>
                  </View>
                  <TextInput
                    value={notes}
                    onChangeText={(t) => setNotes(t.slice(0, 256))}
                    maxLength={256}
                    placeholder={COPY.activity.transactionForm.fields.notesPlaceholder}
                    placeholderTextColor={colors.textMuted}
                    multiline
                    numberOfLines={2}
                    textAlignVertical="top"
                    autoComplete="off"
                    style={[
                      {
                        backgroundColor: colors.bgApp,
                        borderColor: colors.border,
                        color: colors.textPrimary,
                        minHeight: 64,
                        textAlignVertical: 'top',
                      },
                      Platform.select({ web: { outlineStyle: 'none' } as any }),
                    ]}
                    className="px-4 py-3 rounded-xl border font-sans text-sm outline-none input-bg-app"
                  />
                </View>

                {/* Recurring Series Linker */}
                {type !== 'TRANSFER' && recurringSeriesList.length > 0 ? (
                  <View className="mt-2 mb-2">
                    <Text style={{ color: colors.textSecondary, fontFamily: 'Inter-SemiBold' }} className="text-xs mb-1.5">
                      {COPY.activity.transactionForm.fields.recurringSeriesLabel}
                    </Text>
                    <ScrollView horizontal showsHorizontalScrollIndicator={false}>
                      <View className="flex-row gap-x-2">
                        <Pressable
                          onPress={() => setRecurringSeriesId(undefined)}
                          style={{
                            backgroundColor: !recurringSeriesId ? colors.primaryBg : colors.bgApp,
                            borderColor: !recurringSeriesId ? colors.primary : colors.border,
                          }}
                          className="px-3 py-1.5 rounded-xl border"
                        >
                          <Text
                            style={{
                              color: !recurringSeriesId ? colors.primaryLight : colors.textSecondary,
                              fontFamily: 'Inter-SemiBold',
                            }}
                            className="text-xs"
                          >
                            {COPY.activity.transactionForm.fields.recurringNone}
                          </Text>
                        </Pressable>
                        {recurringSeriesList
                          .filter((s) => s.type === type && s.status !== 'ARCHIVED')
                          .map((s) => {
                            const selected = recurringSeriesId === s.id;
                            return (
                              <Pressable
                                key={s.id}
                                onPress={() => setRecurringSeriesId(selected ? undefined : s.id)}
                                style={{
                                  backgroundColor: selected ? colors.primaryBg : colors.bgApp,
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
                                  {s.title}
                                </Text>
                              </Pressable>
                            );
                          })}
                      </View>
                    </ScrollView>
                  </View>
                ) : null}
              </ScrollView>

              {/* Primary CTA Button */}
              <ActionButton
                onPress={handleSave}
                isLoading={isSubmitting}
                label={COPY.common.actions.saveChanges}
                accessibilityLabel={COPY.common.actions.saveChanges}
                className="mt-2 shadow-lg"
              />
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
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    borderTopWidth: 1,
    borderLeftWidth: 1,
    borderRightWidth: 1,
    padding: 20,
    maxHeight: '90%',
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
});
