import React, { useState } from 'react';
import { View, Text, Modal, Pressable, TextInput, ScrollView, StyleSheet, Platform } from 'react-native';
import { X, ArrowDownLeft, ArrowUpRight, ArrowLeftRight } from '../icons';
import { Transaction, TransactionType } from '@/domain/models/types';
import { formatDateDDMMYYYY } from '@/domain/engine/dateUtils';
import { parseKeypadToPaise } from '@/domain/engine/moneyUtils';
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

const CATEGORIES = ['Groceries', 'Dining Out', 'Salary', 'Housing', 'Freelance', 'Utilities', 'Shopping', 'Travel'];
const ACCOUNTS = ['HDFC Savings', 'ICICI Salary', 'UPI Pay', 'Cash Wallet'];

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
  const [category, setCategory] = useState('Groceries');
  const [account, setAccount] = useState('HDFC Savings');
  const [notes, setNotes] = useState('');

  // Validation state (triggers ONLY on blur or submission)
  const [merchantError, setMerchantError] = useState('');
  const [amountError, setAmountError] = useState('');

  const validateMerchant = () => {
    if (!merchantName.trim()) {
      setMerchantError('Please enter a merchant or transaction name');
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

  const handleSubmit = () => {
    const isMValid = validateMerchant();
    const isAValid = validateAmount();

    if (!isMValid || !isAValid) return;

    const amountPaise = parseKeypadToPaise(amountInput);

    const newTx: Partial<Transaction> = {
      id: `tx-${Date.now()}`,
      merchantName: merchantName.trim(),
      amount: amountPaise,
      type: type,
      categoryId: category,
      accountId: account,
      currency: 'INR',
      date: new Date().toISOString(),
      source: 'MANUAL',
      notes: notes.trim() || undefined,
      createdAt: Date.now(),
      updatedAt: Date.now(),
    };

    if (onAdd) {
      onAdd(newTx);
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
                onPress={() => setType('EXPENSE')}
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
                onPress={() => setType('INCOME')}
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
                onPress={() => setType('TRANSFER')}
                className={`flex-1 py-2.5 rounded-lg items-center active:scale-95 ${
                  type === 'TRANSFER' ? 'bg-violet-500/20 border border-violet-500/40' : ''
                }`}
              >
                <Text
                  className={`text-xs font-sans font-bold ${
                    type === 'TRANSFER' ? 'text-violet-400' : 'text-slate-400'
                  }`}
                >
                  Transfer
                </Text>
              </Pressable>
            </View>

            {/* Merchant / Description Field */}
            <View className="mb-2">
              <Text style={{ color: colors.textSecondary }} className="text-xs font-semibold font-sans mb-1.5">
                Merchant / Description
                <Text className="text-rose-500 ml-0.5" aria-hidden={true}>*</Text>
              </Text>
              <TextInput
                value={merchantName}
                onChangeText={setMerchantName}
                onBlur={validateMerchant}
                placeholder="e.g. Swiggy, Amazon, Salary"
                placeholderTextColor={colors.textMuted}
                style={[{ backgroundColor: colors.bgApp, borderColor: colors.border, color: colors.textPrimary }, Platform.select({ web: { outlineStyle: 'none' } as any })]}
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
                style={[{ backgroundColor: colors.bgApp, borderColor: colors.border, color: colors.textPrimary }, Platform.select({ web: { outlineStyle: 'none' } as any })]}
                className="px-4 py-3 rounded-xl border font-mono text-base font-bold outline-none"
              />
              {amountError.length > 0 && (
                <Text className="text-rose-400 text-xs font-sans mt-1">
                  {amountError}
                </Text>
              )}
            </View>

            {/* Category Selector Grid */}
            <View className="mb-2">
              <Text style={{ color: colors.textSecondary }} className="text-xs font-semibold font-sans mb-1.5">
                Category
                <Text className="text-rose-500 ml-0.5" aria-hidden={true}>*</Text>
              </Text>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} className="flex-row">
                {CATEGORIES.map((cat) => {
                  const isSelected = category === cat;
                  return (
                    <Pressable
                      key={cat}
                      onPress={() => setCategory(cat)}
                      style={[
                        {
                          backgroundColor: isSelected ? 'rgba(124, 58, 237, 0.2)' : colors.bgApp,
                          borderColor: isSelected ? colors.primary : colors.border,
                        },
                      ]}
                      className="mr-2 px-3 py-2 rounded-xl border active:scale-95"
                    >
                      <Text
                        style={{ color: isSelected ? colors.primaryLight : colors.textSecondary }}
                        className="text-xs font-sans font-medium"
                      >
                        {cat}
                      </Text>
                    </Pressable>
                  );
                })}
              </ScrollView>
            </View>

            {/* Account Selector */}
            <View className="mb-2">
              <Text style={{ color: colors.textSecondary }} className="text-xs font-semibold font-sans mb-1.5">
                Account
                <Text className="text-rose-500 ml-0.5" aria-hidden={true}>*</Text>
              </Text>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} className="flex-row">
                {ACCOUNTS.map((acc) => {
                  const isSelected = account === acc;
                  return (
                    <Pressable
                      key={acc}
                      onPress={() => setAccount(acc)}
                      style={[
                        {
                          backgroundColor: isSelected ? 'rgba(16, 185, 129, 0.2)' : colors.bgApp,
                          borderColor: isSelected ? '#10b981' : colors.border,
                        },
                      ]}
                      className="mr-2 px-3 py-2 rounded-xl border active:scale-95"
                    >
                      <Text
                        style={{ color: isSelected ? '#34d399' : colors.textSecondary }}
                        className="text-xs font-sans font-medium"
                      >
                        {acc}
                      </Text>
                    </Pressable>
                  );
                })}
              </ScrollView>
            </View>

            {/* Notes Field */}
            <View className="mb-2">
              <Text style={{ color: colors.textSecondary }} className="text-xs font-semibold font-sans mb-1.5">
                Notes
              </Text>
              <TextInput
                value={notes}
                onChangeText={setNotes}
                placeholder="Add additional remarks or tags..."
                placeholderTextColor={colors.textMuted}
                multiline
                numberOfLines={2}
                style={[{ backgroundColor: colors.bgApp, borderColor: colors.border, color: colors.textPrimary }, Platform.select({ web: { outlineStyle: 'none' } as any })]}
                className="px-4 py-3 rounded-xl border font-sans text-sm h-16 outline-none"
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
    backgroundColor: '#0f172a', // Slate-900
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    borderTopWidth: 1,
    borderLeftWidth: 1,
    borderRightWidth: 1,
    borderColor: '#1e293b', // Slate-800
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
