import React, { useState } from 'react';
import { View, Text, Modal, Pressable, TextInput, ScrollView, StyleSheet, Platform } from 'react-native';
import { ArrowLeft, X, CreditCard, Building2, Wallet } from '../icons';
import { Account, AccountType } from '@/domain/models/types';
import { parseKeypadToPaise } from '@/domain/engine/moneyUtils';

interface AddAccountDrawerProps {
  visible: boolean;
  onClose: () => void;
  onAddAccount: (account: Partial<Account>) => void;
}

const ACCOUNT_TYPES: { type: AccountType; label: string; icon: any }[] = [
  { type: 'SAVINGS', label: 'Savings Account', icon: Building2 },
  { type: 'CREDIT_CARD', label: 'Credit Card', icon: CreditCard },
  { type: 'CASH', label: 'Cash Wallet', icon: Wallet },
];

export const AddAccountDrawer: React.FC<AddAccountDrawerProps> = ({
  visible,
  onClose,
  onAddAccount,
}) => {
  const [name, setName] = useState('');
  const [type, setType] = useState<AccountType>('SAVINGS');
  const [balanceInput, setBalanceInput] = useState('');
  const [institution, setInstitution] = useState('');
  const [mask, setMask] = useState('');
  const [error, setError] = useState('');

  const handleSubmit = () => {
    if (!name.trim()) {
      setError('Please enter an account name');
      return;
    }

    const currentBalance = parseKeypadToPaise(balanceInput);

    onAddAccount({
      name: name.trim(),
      type,
      currency: 'INR',
      currentBalance,
      institutionName: institution.trim() || undefined,
      maskNumber: mask.trim() || undefined,
      isActive: true,
    });

    setName('');
    setBalanceInput('');
    setInstitution('');
    setMask('');
    setError('');
    onClose();
  };

  return (
    <Modal visible={visible} animationType="slide" transparent>
      <View style={styles.backdrop}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} />
        <View style={styles.sheetContainer}>
          {/* Pull Handle */}
          <View className="w-9 h-1 rounded-full bg-slate-700/60 mx-auto my-2.5" />

          {/* Header */}
          <View className="flex-row items-center justify-between px-5 py-3 border-b border-slate-800">
            <View className="flex-row items-center gap-x-3">
              <Pressable
                onPress={onClose}
                className="size-10 rounded-full bg-slate-800/80 border border-slate-700 items-center justify-center active:scale-95"
              >
                <ArrowLeft size={18} color="#94a3b8" />
              </Pressable>
              <View>
                <Text className="text-white text-lg font-bold font-sans">
                  Add Payment Account
                </Text>
                <Text className="text-slate-400 text-xs font-sans">
                  Bank, Credit Card or Cash Wallet
                </Text>
              </View>
            </View>

            <Pressable
              onPress={onClose}
              className="size-10 rounded-full bg-slate-800/80 border border-slate-700 items-center justify-center active:scale-95"
            >
              <X size={18} color="#94a3b8" />
            </Pressable>
          </View>

          <ScrollView className="flex-1 p-5 gap-y-4">
            {/* Account Type Selector */}
            <View className="gap-y-1.5">
              <Text className="text-xs font-medium text-slate-400 font-sans">
                Account Type <Text className="text-rose-500">*</Text>
              </Text>
              <View className="flex-row gap-x-2">
                {ACCOUNT_TYPES.map((t) => {
                  const isSelected = type === t.type;
                  return (
                    <Pressable
                      key={t.type}
                      onPress={() => setType(t.type)}
                      className={`flex-1 py-3 px-2 rounded-2xl border items-center justify-center gap-y-1 active:scale-95 ${
                        isSelected
                          ? 'bg-violet-600/20 border-violet-500/50'
                          : 'bg-slate-950 border-slate-800'
                      }`}
                    >
                      <Text
                        className={`text-xs font-semibold font-sans ${
                          isSelected ? 'text-violet-400' : 'text-slate-400'
                        }`}
                      >
                        {t.label}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            </View>

            {/* Account Name */}
            <View className="gap-y-1.5">
              <Text className="text-xs font-medium text-slate-400 font-sans">
                Account Name <Text className="text-rose-500">*</Text>
              </Text>
              <TextInput
                value={name}
                onChangeText={setName}
                placeholder="e.g. HDFC Salary Account"
                placeholderTextColor="#64748b"
                className="h-12 w-full rounded-2xl border border-slate-800 bg-slate-950 px-4 text-sm font-medium text-white"
              />
              {error ? <Text className="text-rose-500 text-xs mt-1">{error}</Text> : null}
            </View>

            {/* Initial Balance */}
            <View className="gap-y-1.5">
              <Text className="text-xs font-medium text-slate-400 font-sans">
                Opening Balance
              </Text>
              <TextInput
                value={balanceInput}
                onChangeText={setBalanceInput}
                keyboardType="numeric"
                placeholder="0.00"
                placeholderTextColor="#64748b"
                className="h-12 w-full rounded-2xl border border-slate-800 bg-slate-950 px-4 text-sm font-mono font-medium text-white"
              />
            </View>

            {/* Bank Institution */}
            <View className="gap-y-1.5">
              <Text className="text-xs font-medium text-slate-400 font-sans">
                Institution Name
              </Text>
              <TextInput
                value={institution}
                onChangeText={setInstitution}
                placeholder="e.g. HDFC Bank"
                placeholderTextColor="#64748b"
                className="h-12 w-full rounded-2xl border border-slate-800 bg-slate-950 px-4 text-sm font-medium text-white"
              />
            </View>

            {/* Mask Number */}
            <View className="gap-y-1.5">
              <Text className="text-xs font-medium text-slate-400 font-sans">
                Mask / Last 4 Digits
              </Text>
              <TextInput
                value={mask}
                onChangeText={setMask}
                maxLength={4}
                keyboardType="numeric"
                placeholder="e.g. 4321"
                placeholderTextColor="#64748b"
                className="h-12 w-full rounded-2xl border border-slate-800 bg-slate-950 px-4 text-sm font-mono font-medium text-white"
              />
            </View>

            {/* Submit CTA */}
            <Pressable
              onPress={handleSubmit}
              accessibilityRole="button"
              accessibilityLabel="Create Account"
              className="h-12 w-full items-center justify-center rounded-2xl bg-violet-600 active:bg-violet-700 shadow-md active:scale-[0.97] mt-4"
            >
              <Text className="text-sm font-bold text-white font-sans">
                Create Account
              </Text>
            </Pressable>
          </ScrollView>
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
    height: '80%',
    width: '100%',
    maxWidth: 500,
    alignSelf: 'center',
    backgroundColor: '#0f172a',
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    borderTopWidth: 1,
    borderLeftWidth: 1,
    borderRightWidth: 1,
    borderColor: '#1e293b',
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
    flexDirection: 'column',
  },
});
