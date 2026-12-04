import React, { useState, useEffect, useMemo } from 'react';
import { View, Text, Modal, Pressable, TextInput, ScrollView, StyleSheet, Platform } from 'react-native';
import { ArrowDownLeft, ArrowUpRight, ArrowLeftRight, Landmark, Wallet, CreditCard } from '../icons';
import { Transaction, TransactionType, Account, Category } from '@/domain/models/types';
import { parseKeypadToPaise, formatCurrency } from '@/domain/engine/moneyUtils';
import { SqliteFinanceRepository } from '@/services/SqliteFinanceRepository';
import {
  DEFAULT_CATEGORIES,
  DEFAULT_EXPENSE_CATEGORIES,
  DEFAULT_INCOME_CATEGORIES,
  TRANSFER_CATEGORY,
} from '@/domain/engine/categories';
import { Dropdown, DropdownOption } from '../ui/Dropdown';
import { useTheme } from '../../context/ThemeContext';

interface AddTransactionDrawerProps {
  visible?: boolean;
  isOpen?: boolean;
  onClose: () => void;
  onAdd?: (transaction: Partial<Transaction>) => void;
  onTransactionCreated?: () => void;
  initialType?: TransactionType;
  defaultType?: TransactionType;
}

const FALLBACK_ACCOUNTS: Account[] = [
  { id: 'acc_hdfc', name: 'HDFC Bank', type: 'SAVINGS', currency: 'INR', maskNumber: '4102', currentBalance: 9545000, isActive: true },
  { id: 'acc_icici', name: 'ICICI Salary', type: 'SAVINGS', currency: 'INR', maskNumber: '9821', currentBalance: 3500000, isActive: true },
  { id: 'acc_cash', name: 'Cash Wallet', type: 'CASH', currency: 'INR', maskNumber: '7721', currentBalance: 1240000, isActive: true },
  { id: 'acc_axis', name: 'Axis Bank', type: 'CREDIT_CARD', currency: 'INR', maskNumber: '1094', currentBalance: 0, isActive: true },
];

export const AddTransactionDrawer: React.FC<AddTransactionDrawerProps> = ({
  visible,
  isOpen,
  onClose,
  onAdd,
  onTransactionCreated,
  initialType = 'EXPENSE',
  defaultType,
}) => {
  const { colors } = useTheme();
  const isDrawerOpen = isOpen !== undefined ? isOpen : (visible ?? false);
  const activeInitialType = defaultType || initialType;

  const [type, setType] = useState<TransactionType>(activeInitialType);
  const [merchantName, setMerchantName] = useState('');
  const [amountInput, setAmountInput] = useState('');
  const [categoryId, setCategoryId] = useState('cat_groceries');
  const [fromAccountId, setFromAccountId] = useState('acc_hdfc');
  const [toAccountId, setToAccountId] = useState('acc_icici');
  const [notes, setNotes] = useState('');

  // Loaded database accounts and categories
  const [accounts, setAccounts] = useState<Account[]>(FALLBACK_ACCOUNTS);
  const [categories, setCategories] = useState<Category[]>(DEFAULT_CATEGORIES);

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
          const repo = new SqliteFinanceRepository();
          const [accs, cats] = await Promise.all([
            repo.getAccounts(),
            repo.getCategories(),
          ]);
          if (isMounted) {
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
    () => categories.filter((c) => !c.isIncome && c.id !== 'cat_transfer'),
    [categories]
  );

  const incomeCategories = useMemo(
    () => categories.filter((c) => !!c.isIncome && c.id !== 'cat_transfer'),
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
        subtitle: `Balance: ${formatCurrency(acc.currentBalance)}`,
      };
    });
  }, [accounts]);

  // Type change handler with automatic category realignment
  const handleTypeChange = (newType: TransactionType) => {
    setType(newType);
    setMerchantError('');
    setAmountError('');
    setAccountError('');

    if (newType === 'EXPENSE') {
      if (!expenseCategories.some((c) => c.id === categoryId)) {
        setCategoryId(expenseCategories[0]?.id || 'cat_groceries');
      }
    } else if (newType === 'INCOME') {
      if (!incomeCategories.some((c) => c.id === categoryId)) {
        setCategoryId(incomeCategories[0]?.id || 'cat_salary');
      }
    } else if (newType === 'TRANSFER') {
      setCategoryId('cat_transfer');
      // Ensure from and to accounts are not identical if multiple accounts exist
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
          ? 'Please enter a transfer description'
          : 'Please enter a merchant or description'
      );
      return false;
    }
    setMerchantError('');
    return true;
  };

  const validateAmount = () => {
    const num = parseFloat(amountInput);
    if (isNaN(num) || num <= 0) {
      setAmountError('Please enter a valid amount greater than 0');
      return false;
    }
    setAmountError('');
    return true;
  };

  const validateAccounts = () => {
    if (type === 'TRANSFER') {
      if (!fromAccountId || !toAccountId) {
        setAccountError('Please select both source and destination accounts');
        return false;
      }
      if (fromAccountId === toAccountId) {
        setAccountError('Source and destination accounts must be different');
        return false;
      }
    }
    setAccountError('');
    return true;
  };

  const handleSubmit = () => {
    const isMValid = validateMerchant();
    const isAValid = validateAmount();
    const isAccValid = validateAccounts();

    if (!isMValid || !isAValid || !isAccValid) return;

    const amountPaise = parseKeypadToPaise(amountInput);

    const newTx: Partial<Transaction> = {
      id: `tx-${Date.now()}`,
      merchantName: merchantName.trim(),
      amount: amountPaise,
      type: type,
      categoryId: type === 'TRANSFER' ? 'cat_transfer' : categoryId,
      accountId: fromAccountId,
      destinationAccountId: type === 'TRANSFER' ? toAccountId : undefined,
      currency: 'INR',
      date: new Date().toISOString(),
      source: 'MANUAL',
      notes: notes.trim().slice(0, 256) || undefined,
      createdAt: Date.now(),
      updatedAt: Date.now(),
    };

    if (onAdd) {
      onAdd(newTx);
    } else {
      try {
        const repo = new SqliteFinanceRepository();
        repo.addTransaction(newTx as any);
      } catch {
        // fallback
      }
    }
    if (onTransactionCreated) {
      onTransactionCreated();
    }
    resetForm();
    onClose();
  };

  const resetForm = () => {
    setMerchantName('');
    setAmountInput('');
    setNotes('');
    setMerchantError('');
    setAmountError('');
    setAccountError('');
    if (type === 'EXPENSE') {
      setCategoryId(expenseCategories[0]?.id || 'cat_groceries');
    } else if (type === 'INCOME') {
      setCategoryId(incomeCategories[0]?.id || 'cat_salary');
    }
  };

  return (
    <Modal
      visible={isDrawerOpen}
      transparent
      animationType="slide"
      onRequestClose={onClose}
    >
      <View style={styles.backdrop}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} />

        <View style={[styles.sheetContainer, { backgroundColor: colors.bgCard, borderColor: colors.border }]}>
          {/* Pull Handle */}
          <View style={{ backgroundColor: colors.borderSubtle }} className="w-9 h-1 rounded-full mx-auto mb-4" />

          {/* Header */}
          <View style={{ borderBottomColor: colors.borderDivider }} className="pb-4 border-b">
            <Text style={{ color: colors.textPrimary }} className="text-lg font-bold font-sans">
              Add New Transaction
            </Text>
          </View>

          <ScrollView showsVerticalScrollIndicator={false} className="my-4 gap-y-4">
            {/* Transaction Type Segment Selector */}
            <View style={{ backgroundColor: colors.bgApp, borderColor: colors.border }} className="flex-row p-1 rounded-xl border mb-2">
              <Pressable
                onPress={() => handleTypeChange('EXPENSE')}
                className={`flex-1 py-2.5 rounded-lg items-center active:scale-95 ${
                  type === 'EXPENSE' ? 'bg-rose-500/20 border border-rose-500/40' : ''
                }`}
              >
                <Text
                  className={`text-xs font-sans font-bold ${
                    type === 'EXPENSE' ? 'text-rose-400' : 'text-slate-400'
                  }`}
                >
                  Expense
                </Text>
              </Pressable>

              <Pressable
                onPress={() => handleTypeChange('INCOME')}
                className={`flex-1 py-2.5 rounded-lg items-center active:scale-95 ${
                  type === 'INCOME' ? 'bg-emerald-500/20 border border-emerald-500/40' : ''
                }`}
              >
                <Text
                  className={`text-xs font-sans font-bold ${
                    type === 'INCOME' ? 'text-emerald-400' : 'text-slate-400'
                  }`}
                >
                  Income
                </Text>
              </Pressable>

              <Pressable
                onPress={() => handleTypeChange('TRANSFER')}
                className={`flex-1 py-2.5 rounded-lg items-center active:scale-95 ${
                  type === 'TRANSFER' ? 'bg-indigo-500/20 border border-indigo-500/40' : ''
                }`}
              >
                <Text
                  className={`text-xs font-sans font-bold ${
                    type === 'TRANSFER' ? 'text-indigo-400' : 'text-slate-400'
                  }`}
                >
                  Transfer
                </Text>
              </Pressable>
            </View>

            {/* Merchant / Description Field */}
            <View className="mb-2">
              <Text style={{ color: colors.textSecondary }} className="text-xs font-semibold font-sans mb-1.5">
                {type === 'TRANSFER' ? 'Transfer Description' : 'Merchant / Description'}
                <Text className="text-rose-500 ml-0.5" aria-hidden={true}>*</Text>
              </Text>
              <TextInput
                value={merchantName}
                onChangeText={setMerchantName}
                onBlur={validateMerchant}
                placeholder={
                  type === 'TRANSFER'
                    ? 'e.g. Savings transfer, Self transfer'
                    : type === 'INCOME'
                    ? 'e.g. Salary, Client payment, Freelance'
                    : 'e.g. Swiggy, Amazon, Groceries'
                }
                placeholderTextColor={colors.textMuted}
                style={[
                  { backgroundColor: colors.bgApp, borderColor: colors.border, color: colors.textPrimary },
                  Platform.select({ web: { outlineStyle: 'none' } as any }),
                ]}
                className="px-4 py-3 rounded-xl border font-sans text-sm outline-none"
              />
              {merchantError.length > 0 && (
                <Text className="text-rose-400 text-xs font-sans mt-1">
                  {merchantError}
                </Text>
              )}
            </View>

            {/* Amount Input Field */}
            <View className="mb-2">
              <Text style={{ color: colors.textSecondary }} className="text-xs font-semibold font-sans mb-1.5">
                Amount (₹)
                <Text className="text-rose-500 ml-0.5" aria-hidden={true}>*</Text>
              </Text>
              <TextInput
                value={amountInput}
                onChangeText={setAmountInput}
                onBlur={validateAmount}
                placeholder="0.00"
                placeholderTextColor={colors.textMuted}
                keyboardType="decimal-pad"
                style={[
                  { backgroundColor: colors.bgApp, borderColor: colors.border, color: colors.textPrimary },
                  Platform.select({ web: { outlineStyle: 'none' } as any }),
                ]}
                className="px-4 py-3 rounded-xl border font-mono text-base font-bold outline-none"
              />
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
                  Category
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
                    From Bank / Account (Debit)
                    <Text className="text-rose-500 ml-0.5" aria-hidden={true}>*</Text>
                  </Text>
                  <Dropdown
                    label="Select Source Bank"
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
                    To Bank / Account (Credit)
                    <Text className="text-rose-500 ml-0.5" aria-hidden={true}>*</Text>
                  </Text>
                  <Dropdown
                    label="Select Destination Bank"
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
              <View className="mb-2">
                <Text style={{ color: colors.textSecondary }} className="text-xs font-semibold font-sans mb-1.5">
                  Payment Account
                  <Text className="text-rose-500 ml-0.5" aria-hidden={true}>*</Text>
                </Text>
                <Dropdown
                  label="Select Account"
                  options={accountOptions}
                  selectedValue={fromAccountId}
                  onSelect={(val) => setFromAccountId(val)}
                  variant="form"
                  inline={true}
                />
              </View>
            )}

            {/* Notes Field */}
            <View className="mb-2">
              <View className="flex-row items-center justify-between mb-1.5">
                <Text style={{ color: colors.textSecondary }} className="text-xs font-semibold font-sans">
                  Notes
                </Text>
                <Text style={{ color: colors.textMuted }} className="text-[10px] font-mono">
                  {notes.length}/256
                </Text>
              </View>
              <TextInput
                value={notes}
                onChangeText={(t) => setNotes(t.slice(0, 256))}
                maxLength={256}
                placeholder="Add additional remarks or tags..."
                placeholderTextColor={colors.textMuted}
                multiline
                numberOfLines={2}
                textAlignVertical="top"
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
                className="px-4 py-3 rounded-xl border font-sans text-sm outline-none"
              />
            </View>
          </ScrollView>

          {/* Primary CTA Button */}
          <Pressable
            onPress={handleSubmit}
            accessibilityRole="button"
            accessibilityLabel="Save Transaction"
            style={{ backgroundColor: colors.primary }}
            className="h-12 rounded-xl items-center justify-center active:scale-[0.97] mt-2 shadow-lg"
          >
            <Text className="text-white font-bold font-sans text-base">
              Save Transaction
            </Text>
          </Pressable>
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
