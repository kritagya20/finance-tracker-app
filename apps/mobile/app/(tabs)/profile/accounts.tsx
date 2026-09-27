import React, { useState, useEffect, useCallback } from 'react';
import { View, Text, SafeAreaView, ScrollView, Pressable } from 'react-native';
import { useRouter } from 'expo-router';
import { ArrowLeft, CreditCard, Plus, CheckCircle2 } from '../../../components/icons';
import { SqliteFinanceRepository } from '../../../services/SqliteFinanceRepository';
import { AddAccountDrawer } from '../../../components/profile/AddAccountDrawer';
import { Account } from '@finance-tracker/shared/domain/models/types';
import { formatCurrency } from '@finance-tracker/shared/domain/engine/moneyUtils';

const DEFAULT_ACCOUNTS: Account[] = [
  { id: 'acc-1', name: 'HDFC Savings Account', type: 'SAVINGS', currency: 'INR', maskNumber: '4102', currentBalance: 11245000, isActive: true },
  { id: 'acc-2', name: 'ICICI Salary Account', type: 'CHECKING', currency: 'INR', maskNumber: '8890', currentBalance: 2450000, isActive: true },
  { id: 'acc-3', name: 'UPI Pay Wallet', type: 'CASH', currency: 'INR', maskNumber: '7721', currentBalance: 59000, isActive: true },
  { id: 'acc-4', name: 'Axis Credit Card', type: 'CREDIT_CARD', currency: 'INR', maskNumber: '1094', currentBalance: 0, isActive: true },
];

export default function AccountsScreen() {
  const router = useRouter();
  const [accounts, setAccounts] = useState<Account[]>(DEFAULT_ACCOUNTS);
  const [isAddDrawerOpen, setIsAddDrawerOpen] = useState(false);

  const repo = React.useMemo(() => new SqliteFinanceRepository(), []);

  const loadAccounts = useCallback(async () => {
    try {
      const data = await repo.getAccounts();
      if (data && data.length > 0) {
        setAccounts(data);
      }
    } catch {
      // fallback
    }
  }, [repo]);

  useEffect(() => {
    loadAccounts();
  }, [loadAccounts]);

  const handleAddAccount = async (newAcc: Partial<Account>) => {
    try {
      await repo.addAccount(newAcc as any);
      await loadAccounts();
    } catch {
      setAccounts((prev) => [...prev, { ...newAcc, id: `acc-${Date.now()}` } as Account]);
    }
  };

  return (
    <SafeAreaView className="flex-1 bg-slate-950">
      <View className="flex-row items-center justify-between px-4 py-3 border-b border-slate-800">
        <View className="flex-row items-center space-x-3">
          <Pressable
            onPress={() => router.back()}
            className="size-10 rounded-full bg-slate-900 border border-slate-800 items-center justify-center active:scale-95"
          >
            <ArrowLeft size={18} color="#94a3b8" />
          </Pressable>
          <View>
            <Text className="text-white text-lg font-bold font-sans">
              Payment Accounts
            </Text>
            <Text className="text-slate-400 text-xs font-sans">
              {accounts.length} linked accounts & wallets
            </Text>
          </View>
        </View>

        <Pressable
          onPress={() => setIsAddDrawerOpen(true)}
          className="size-10 rounded-full bg-violet-600 border border-violet-500 items-center justify-center active:scale-95 shadow-md"
        >
          <Plus size={20} color="#ffffff" />
        </Pressable>
      </View>

      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ padding: 16 }}
        className="flex-1 space-y-3"
      >
        {accounts.map((acc) => (
          <View
            key={acc.id}
            className="p-4 rounded-3xl bg-slate-900 border border-slate-800 flex-row items-center justify-between"
          >
            <View className="flex-row items-center space-x-3 flex-1 mr-2">
              <View className="size-11 rounded-2xl bg-emerald-500/10 border border-emerald-500/20 items-center justify-center">
                <CreditCard size={20} color="#34d399" />
              </View>
              <View className="flex-1">
                <View className="flex-row items-center space-x-2">
                  <Text className="text-white text-sm font-semibold font-sans">
                    {acc.name}
                  </Text>
                  {acc.isActive && <CheckCircle2 size={14} color="#34d399" />}
                </View>
                <Text className="text-slate-400 text-xs font-mono mt-0.5">
                  {acc.maskNumber ? `•••• ${acc.maskNumber} • ` : ''}{acc.type}
                </Text>
              </View>
            </View>

            <Text className="text-white font-bold font-mono text-base">
              {formatCurrency(acc.currentBalance)}
            </Text>
          </View>
        ))}
      </ScrollView>

      <AddAccountDrawer
        visible={isAddDrawerOpen}
        onClose={() => setIsAddDrawerOpen(false)}
        onAddAccount={handleAddAccount}
      />
    </SafeAreaView>
  );
}
