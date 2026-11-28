import React, { useState, useEffect } from 'react';
import { View, Text, Modal, Pressable, TextInput, ScrollView, StyleSheet, Platform } from 'react-native';
import { X } from '../icons';
import { Transaction, TransactionType } from '@/domain/models/types';

interface EditTransactionDrawerProps {
  visible: boolean;
  transaction: Transaction | null;
  onClose: () => void;
  onSave: (updated: Transaction) => void;
}

const CATEGORIES = ['Groceries', 'Dining Out', 'Salary', 'Housing', 'Freelance', 'Utilities', 'Shopping', 'Travel'];
const ACCOUNTS = ['HDFC Savings', 'ICICI Salary', 'UPI Pay', 'Cash Wallet'];

export const EditTransactionDrawer: React.FC<EditTransactionDrawerProps> = ({
  visible,
  transaction,
  onClose,
  onSave,
}) => {
  const [type, setType] = useState<TransactionType>('EXPENSE');
  const [merchantName, setMerchantName] = useState('');
  const [amountInput, setAmountInput] = useState('');
  const [category, setCategory] = useState('Groceries');
  const [account, setAccount] = useState('HDFC Savings');
  const [notes, setNotes] = useState('');

  const [merchantError, setMerchantError] = useState('');
  const [amountError, setAmountError] = useState('');

  useEffect(() => {
    if (transaction) {
      setType(transaction.type);
      setMerchantName(transaction.merchantName);
      setAmountInput((transaction.amount / 100).toString());
      setCategory(transaction.categoryId || 'Groceries');
      setAccount(transaction.accountId || 'HDFC Savings');
      setNotes(transaction.notes || '');
      setMerchantError('');
      setAmountError('');
    }
  }, [transaction]);

  if (!transaction) return null;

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

  const handleSave = () => {
    const isMValid = validateMerchant();
    const isAValid = validateAmount();

    if (!isMValid || !isAValid) return;

    const amountPaise = Math.round(parseFloat(amountInput) * 100);

    const updatedTx: Transaction = {
      ...transaction,
      merchantName: merchantName.trim(),
      amount: amountPaise,
      type: type,
      categoryId: category,
      accountId: account,
      notes: notes.trim() || undefined,
      updatedAt: Date.now(),
    };

    onSave(updatedTx);
    onClose();
  };

  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      onRequestClose={onClose}
    >
      <View style={styles.backdrop}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} />

        <View style={styles.sheetContainer}>
          {/* Pull Handle */}
          <View className="w-9 h-1 bg-slate-700/60 rounded-full mx-auto mb-4" />

          {/* Clean Title Bar Invariant: Solely title & close button, zero decorative header icons */}
          <View className="flex-row items-center justify-between pb-4 border-b border-slate-800">
            <Text className="text-white text-lg font-bold font-sans">
              Edit Transaction
            </Text>
            <Pressable
              onPress={onClose}
              className="size-9 rounded-full bg-slate-800 items-center justify-center active:scale-95"
            >
              <X size={18} color="#94a3b8" />
            </Pressable>
          </View>

          <ScrollView showsVerticalScrollIndicator={false} className="my-4 gap-y-4">
            {/* Transaction Type Segment Selector */}
            <View className="flex-row p-1 rounded-xl bg-slate-950 border border-slate-800 mb-2">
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

            {/* Merchant / Description */}
            <View className="mb-2">
              <Text className="text-slate-300 text-xs font-semibold font-sans mb-1.5">
                Merchant / Description
                <Text className="text-rose-500 ml-0.5" aria-hidden={true}>*</Text>
              </Text>
              <TextInput
                value={merchantName}
                onChangeText={setMerchantName}
                onBlur={validateMerchant}
                placeholder="Merchant name"
                placeholderTextColor="#64748b"
                className="px-4 py-3 rounded-xl bg-slate-950 border border-slate-800 text-slate-100 font-sans text-sm focus:border-violet-500"
              />
              {merchantError.length > 0 && (
                <Text className="text-rose-400 text-xs font-sans mt-1">
                  {merchantError}
                </Text>
              )}
            </View>

            {/* Amount Input */}
            <View className="mb-2">
              <Text className="text-slate-300 text-xs font-semibold font-sans mb-1.5">
                Amount (₹)
                <Text className="text-rose-500 ml-0.5" aria-hidden={true}>*</Text>
              </Text>
              <TextInput
                value={amountInput}
                onChangeText={setAmountInput}
                onBlur={validateAmount}
                placeholder="0.00"
                placeholderTextColor="#64748b"
                keyboardType="decimal-pad"
                className="px-4 py-3 rounded-xl bg-slate-950 border border-slate-800 text-slate-100 font-mono text-base font-bold focus:border-violet-500"
              />
              {amountError.length > 0 && (
                <Text className="text-rose-400 text-xs font-sans mt-1">
                  {amountError}
                </Text>
              )}
            </View>

            {/* Category Selector Grid */}
            <View className="mb-2">
              <Text className="text-slate-300 text-xs font-semibold font-sans mb-1.5">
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
                      className={`mr-2 px-3 py-2 rounded-xl border active:scale-95 ${
                        isSelected
                          ? 'bg-violet-600/30 border-violet-500'
                          : 'bg-slate-950 border-slate-800'
                      }`}
                    >
                      <Text
                        className={`text-xs font-sans ${
                          isSelected ? 'text-violet-300 font-bold' : 'text-slate-400'
                        }`}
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
              <Text className="text-slate-300 text-xs font-semibold font-sans mb-1.5">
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
                      className={`mr-2 px-3 py-2 rounded-xl border active:scale-95 ${
                        isSelected
                          ? 'bg-emerald-600/30 border-emerald-500'
                          : 'bg-slate-950 border-slate-800'
                      }`}
                    >
                      <Text
                        className={`text-xs font-sans ${
                          isSelected ? 'text-emerald-300 font-bold' : 'text-slate-400'
                        }`}
                      >
                        {acc}
                      </Text>
                    </Pressable>
                  );
                })}
              </ScrollView>
            </View>

            {/* Notes */}
            <View className="mb-2">
              <Text className="text-slate-300 text-xs font-semibold font-sans mb-1.5">
                Notes
              </Text>
              <TextInput
                value={notes}
                onChangeText={setNotes}
                placeholder="Remarks..."
                placeholderTextColor="#64748b"
                multiline
                numberOfLines={2}
                className="px-4 py-3 rounded-xl bg-slate-950 border border-slate-800 text-slate-100 font-sans text-sm focus:border-violet-500 h-16"
              />
            </View>
          </ScrollView>

          {/* Primary CTA */}
          <Pressable
            onPress={handleSave}
            accessibilityRole="button"
            accessibilityLabel="Update Changes"
            className="h-12 rounded-xl bg-violet-600 active:bg-violet-700 items-center justify-center active:scale-[0.97] mt-2 shadow-lg shadow-violet-600/30"
          >
            <Text className="text-white font-bold font-sans text-base">
              Update Changes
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
