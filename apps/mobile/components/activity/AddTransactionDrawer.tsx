import React, { useState, useEffect, useMemo } from 'react';
import { View, Text, Modal, Pressable, TextInput, ScrollView, StyleSheet, Platform } from 'react-native';
import * as Haptics from 'expo-haptics';
import { ArrowDownLeft, ArrowUpRight, ArrowLeftRight, Landmark, Wallet, CreditCard, Users, X } from '../icons';
import { Transaction, TransactionType, Account, Category, SplitContact, RecurringSeriesWithStats } from '@/domain/models/types';
import { parseKeypadToPaise, formatCurrency, getActiveCurrencyCode } from '@/domain/engine/moneyUtils';
import { buildMultiPeerSplitPayload, SELF_PARTICIPANT_ID } from '@/domain/engine/splitUtils';
import { FinanceService } from '@/services/FinanceService';
import { SmsService } from '@/services/SmsService';
import {
  SplitExpenseSheetContent,
  SplitConfiguration,
  recomputeSplitAllocations,
} from '../splits/SplitExpenseDrawer';
import { Dropdown, DropdownOption } from '../ui/Dropdown';
import { ActionButton } from '../ui/ActionButton';
import { useTheme } from '../../context/ThemeContext';
import { useGuardedMutation } from '@/hooks/useGuardedMutation';
import { COPY } from '@/constants/copy';

interface AddTransactionDrawerProps {
  visible?: boolean;
  isOpen?: boolean;
  onClose: () => void;
  onAdd?: (
    transaction: Partial<Transaction>,
    options?: { idempotencyKey?: string }
  ) => Promise<void> | void;
  onTransactionCreated?: () => void;
  initialType?: TransactionType;
  defaultType?: TransactionType;
}

export const AddTransactionDrawer: React.FC<AddTransactionDrawerProps> = ({
  visible,
  isOpen,
  onClose,
  onAdd,
  onTransactionCreated,
  initialType = 'EXPENSE',
  defaultType,
}) => {
  const { colors, isDark } = useTheme();
  const isDrawerOpen = isOpen !== undefined ? isOpen : (visible ?? false);
  const activeInitialType = defaultType || initialType;

  const [type, setType] = useState<TransactionType>(activeInitialType);
  const [merchantName, setMerchantName] = useState('');
  const [amountInput, setAmountInput] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [fromAccountId, setFromAccountId] = useState('');
  const [toAccountId, setToAccountId] = useState('');
  const [notes, setNotes] = useState('');

  // Loaded database accounts, categories and split contacts
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [splitContacts, setSplitContacts] = useState<SplitContact[]>([]);
  const [recurringSeriesList, setRecurringSeriesList] = useState<RecurringSeriesWithStats[]>([]);
  const [recurringSeriesId, setRecurringSeriesId] = useState<string | undefined>(undefined);
  const [splitConfig, setSplitConfig] = useState<SplitConfiguration | null>(null);
  const [isSplitDrawerOpen, setIsSplitDrawerOpen] = useState(false);
  const splitContactsRef = React.useRef<SplitContact[]>(splitContacts);
  splitContactsRef.current = splitContacts;
  const [sheetHeight, setSheetHeight] = useState<number | undefined>(undefined);
  const [showSmsPaste, setShowSmsPaste] = useState(false);
  const [smsDraftText, setSmsDraftText] = useState('');
  const [smsStatusMsg, setSmsStatusMsg] = useState<string | null>(null);
  const [smsRefId, setSmsRefId] = useState<string | undefined>(undefined);
  const [isRefundFlag, setIsRefundFlag] = useState(false);

  // Validation state
  const [merchantError, setMerchantError] = useState('');
  const [amountError, setAmountError] = useState('');
  const [accountError, setAccountError] = useState('');

  // Synchronize accounts and categories when drawer opens
  useEffect(() => {
    let isMounted = true;
    if (isDrawerOpen) {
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
            if (recSeries) setRecurringSeriesList(recSeries);
            if (accs && accs.length > 0) {
              setAccounts(accs);
              if (!accs.some((a) => a.id === fromAccountId)) {
                setFromAccountId(accs[0].id);
              }
              if (!accs.some((a) => a.id === toAccountId)) {
                setToAccountId(accs.length > 1 ? accs[1].id : accs[0].id);
              }
            }
            if (cats && cats.length > 0) {
              setCategories(cats);
              if (!cats.some((c) => c.id === categoryId)) {
                const defaultCat =
                  type === 'INCOME'
                    ? cats.find((c) => !!c.isIncome && c.name.toLowerCase() !== 'transfer') || cats[0]
                    : type === 'TRANSFER'
                      ? cats.find((c) => c.name.toLowerCase() === 'transfer' || c.name.toLowerCase() === 'other') || cats[0]
                      : cats.find((c) => !c.isIncome && c.name.toLowerCase() !== 'transfer') || cats[0];
                if (defaultCat) setCategoryId(defaultCat.id);
              }
            }
            if (contacts) {
              setSplitContacts(contacts);
            }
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
  }, [isDrawerOpen]);

  // Segregated categories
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

  const resolveTransferCategoryId = () => {
    const match =
      categories.find((c) => c.name.toLowerCase() === 'transfer') ||
      categories.find((c) => c.name.toLowerCase() === 'other');
    return match?.id || categories[0]?.id || '';
  };

  // Type change handler with automatic category realignment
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

  const currentAmountPaise = parseKeypadToPaise(amountInput);
  const addPayloadSig = `${type}:${merchantName.trim()}:${currentAmountPaise}:${categoryId}:${fromAccountId}:${toAccountId}:${notes.trim()}:${recurringSeriesId || ''}`;

  const { execute: runAdd, isSubmitting } = useGuardedMutation(
    async ({ idempotencyKey }) => {
      const isMValid = validateMerchant();
      const isAValid = validateAmount();
      const isAccValid = validateAccounts();

      if (!isMValid || !isAValid || !isAccValid) return;

      const amountPaise = parseKeypadToPaise(amountInput);

      let splitFields: Partial<Transaction> = {};
      if (type === 'EXPENSE' && splitConfig) {
        const resolvedAllocations = recomputeSplitAllocations(splitConfig, amountPaise);
        const payload = buildMultiPeerSplitPayload({
          totalAmountPaise: amountPaise,
          contacts: splitContactsRef.current,
          allocationsByParticipantPaise: resolvedAllocations,
          paidById: splitConfig.paidById,
        });
        splitFields = payload;
      }

      const newTx: Partial<Transaction> = {
        id: `tx-${Date.now()}`,
        merchantName: merchantName.trim(),
        amount: amountPaise,
        type: type,
        categoryId: type === 'TRANSFER' ? resolveTransferCategoryId() : categoryId,
        accountId: fromAccountId,
        destinationAccountId: type === 'TRANSFER' ? toAccountId : undefined,
        currency: getActiveCurrencyCode(),
        date: new Date().toISOString(),
        source: smsRefId ? 'AUTO_SMS' : 'MANUAL',
        smsReferenceId: smsRefId,
        isRefund: isRefundFlag,
        recurringSeriesId: type !== 'TRANSFER' ? recurringSeriesId : undefined,
        notes: notes.trim().slice(0, 256) || undefined,
        createdAt: Date.now(),
        updatedAt: Date.now(),
        ...splitFields,
      };

      if (onAdd) {
        await onAdd(newTx, { idempotencyKey });
      } else {
        const repo = FinanceService.getRepo();
        await repo.addTransaction(newTx as any, { idempotencyKey });
      }
      if (onTransactionCreated) {
        onTransactionCreated();
      }
      resetForm();
      onClose();
    },
    { idempotent: true, payloadSignature: addPayloadSig }
  );

  const handleSubmit = () => {
    void runAdd();
  };

  const resetForm = () => {
    setMerchantName('');
    setAmountInput('');
    setNotes('');
    setMerchantError('');
    setAmountError('');
    setAccountError('');
    setSplitConfig(null);
    setIsSplitDrawerOpen(false);
    setShowSmsPaste(false);
    setSmsDraftText('');
    setSmsStatusMsg(null);
    setSmsRefId(undefined);
    setIsRefundFlag(false);
    setRecurringSeriesId(undefined);
    if (type === 'EXPENSE') {
      setCategoryId(expenseCategories[0]?.id || categories[0]?.id || '');
    } else if (type === 'INCOME') {
      setCategoryId(incomeCategories[0]?.id || categories[0]?.id || '');
    }
  };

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

  return (
    <Modal
      visible={isDrawerOpen}
      transparent
      animationType="slide"
      onRequestClose={() => {
        if (isSubmitting) return;
        if (isSplitDrawerOpen) {
          setIsSplitDrawerOpen(false);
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

              {/* Header */}
              <View style={{ borderBottomColor: colors.borderDivider }} className="pb-4 border-b flex-row items-center justify-between">
                <Text style={{ color: colors.textPrimary }} className="text-lg font-bold font-sans">
                  {COPY.activity.transactionForm.addTitle}
                </Text>
                <Pressable
                  onPress={async () => {
                    setSmsStatusMsg(null);
                    const clip = await SmsService.detectClipboardSms();
                    if (clip && clip.success) {
                      handleTypeChange(clip.type);
                      setAmountInput((clip.amount / 100).toFixed(2).replace(/\.00$/, ''));
                      setMerchantName(clip.merchantName || '');
                      setSmsRefId(clip.smsReferenceId);
                      setIsRefundFlag(Boolean(clip.isRefund));
                      if (clip.accountMask) {
                        const matched = accounts.find((a) => a.maskNumber?.replace(/\*/g, '') === clip.accountMask);
                        if (matched) setFromAccountId(matched.id);
                      }
                      setSmsStatusMsg(COPY.activity.transactionForm.sms.autoFilledStatus(clip.type));
                      return;
                    }
                    setShowSmsPaste((v) => !v);
                  }}
                  style={{ backgroundColor: colors.primaryBg, borderColor: colors.primaryBorder }}
                  className="px-2.5 py-1 rounded-full border"
                >
                  <Text style={{ color: colors.primaryLight }} className="text-[11px] font-semibold font-sans">
                    {showSmsPaste
                      ? COPY.activity.transactionForm.sms.hidePaste
                      : COPY.activity.transactionForm.sms.quickDetect}
                  </Text>
                </Pressable>
              </View>

              {showSmsPaste && (
                <View style={{ backgroundColor: colors.bgApp, borderColor: colors.border }} className="mt-3 p-3 rounded-2xl border gap-y-2">
                  <TextInput
                    value={smsDraftText}
                    onChangeText={setSmsDraftText}
                    multiline
                    autoComplete="off"
                    placeholder={COPY.activity.transactionForm.sms.pastePlaceholder}
                    placeholderTextColor={colors.textMuted}
                    style={{ color: colors.textPrimary, fontSize: 12, minHeight: 54 }}
                    className="outline-none input-bg-app"
                  />
                  <Pressable
                    onPress={() => {
                      const parsed = SmsService.parseSms(smsDraftText);
                      if (!parsed.success) {
                        setSmsStatusMsg(parsed.rejectedReason || COPY.activity.transactionForm.sms.rejectedFallback);
                        return;
                      }
                      handleTypeChange(parsed.type);
                      setAmountInput((parsed.amount / 100).toFixed(2).replace(/\.00$/, ''));
                      setMerchantName(parsed.merchantName || '');
                      setSmsRefId(parsed.smsReferenceId);
                      setIsRefundFlag(Boolean(parsed.isRefund));
                      if (parsed.accountMask) {
                        const matched = accounts.find((a) => a.maskNumber?.replace(/\*/g, '') === parsed.accountMask);
                        if (matched) setFromAccountId(matched.id);
                      }
                      setSmsStatusMsg(COPY.activity.transactionForm.sms.parsedStatus(parsed.type, formatCurrency(parsed.amount)));
                      setShowSmsPaste(false);
                    }}
                    style={{ backgroundColor: colors.primary }}
                    className="h-9 rounded-xl items-center justify-center"
                  >
                    <Text className="text-white text-xs font-bold font-sans">{COPY.activity.transactionForm.sms.autoFillCta}</Text>
                  </Pressable>
                </View>
              )}
              {smsStatusMsg ? (
                <Text style={{ color: colors.primaryLight }} className="text-[11px] font-medium font-sans mt-2">
                  {smsStatusMsg}
                </Text>
              ) : null}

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

                {/* Merchant / Description Field */}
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

                {/* Amount Input Field with inline Split Expense button */}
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
                    {type === 'EXPENSE' && (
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

                {/* Recurring Series Linker */}
                {type !== 'TRANSFER' && recurringSeriesList.length > 0 ? (
                  <View className="mb-3">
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
                            {COPY.activity.transactionForm.fields.recurringAutoMatch}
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
              </ScrollView>

              {/* Primary CTA Button */}
              <ActionButton
                onPress={handleSubmit}
                isLoading={isSubmitting}
                label={COPY.activity.transactionForm.saveTransactionCta}
                accessibilityLabel={COPY.activity.transactionForm.saveTransactionCta}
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
