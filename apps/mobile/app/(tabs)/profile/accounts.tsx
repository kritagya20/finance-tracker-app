import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { View, Text, SafeAreaView, ScrollView, Pressable, TouchableOpacity, TextInput, StyleSheet, Platform } from 'react-native';
import { useRouter } from 'expo-router';
import * as Haptics from 'expo-haptics';
import {
  CreditCard,
  Landmark,
  Wallet,
  Plus,
  Search,
  ShieldCheck,
  ChevronRight,
} from '../../../components/icons';
import { SqliteFinanceRepository } from '../../../services/SqliteFinanceRepository';
import { AddAccountDrawer } from '../../../components/profile/AddAccountDrawer';
import { ReconcileAccountModal } from '../../../components/profile/ReconcileAccountModal';
import { EmptyState } from '../../../components/common/EmptyState';
import { Account } from '@/domain/models/types';
import { formatCurrency } from '@/domain/engine/moneyUtils';
import { useTheme } from '../../../context/ThemeContext';
import { usePrivacy } from '../../../context/PrivacyContext';

const DEFAULT_ACCOUNTS: Account[] = [
  { id: 'acc-1', name: 'HDFC Savings Account', type: 'SAVINGS', currency: 'INR', maskNumber: '4102', currentBalance: 11245000, isActive: true, isBalanceCalibrated: true },
  { id: 'acc-2', name: 'ICICI Salary Account', type: 'CHECKING', currency: 'INR', maskNumber: '8890', currentBalance: 2450000, isActive: true, isBalanceCalibrated: true },
  { id: 'acc-3', name: 'Cash Wallet', type: 'CASH', currency: 'INR', maskNumber: '7721', currentBalance: 59000, isActive: true, isBalanceCalibrated: true },
  { id: 'acc-4', name: 'Axis Credit Card', type: 'CREDIT_CARD', currency: 'INR', maskNumber: '1094', currentBalance: 0, isActive: true, isBalanceCalibrated: false },
];

type InstrumentFilter = 'ALL' | 'BANK' | 'CARD' | 'WALLET';

export default function AccountsScreen() {
  const router = useRouter();
  const { colors, isDark } = useTheme();
  const { hideBalances } = usePrivacy();
  const [accounts, setAccounts] = useState<Account[]>(DEFAULT_ACCOUNTS);
  const [filter, setFilter] = useState<InstrumentFilter>('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [isAddDrawerOpen, setIsAddDrawerOpen] = useState(false);
  const [accountToReconcile, setAccountToReconcile] = useState<Account | null>(null);

  const repo = useMemo(() => new SqliteFinanceRepository(), []);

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

  const filteredAccounts = useMemo(() => {
    return accounts.filter((acc) => {
      const t = acc.type?.toUpperCase() || '';

      if (filter === 'BANK' && !['SAVINGS', 'CURRENT', 'CHECKING'].includes(t)) {
        return false;
      }
      if (filter === 'CARD' && !['CREDIT', 'CREDIT_CARD'].includes(t)) {
        return false;
      }
      if (filter === 'WALLET' && !['WALLET', 'CASH'].includes(t)) {
        return false;
      }

      if (searchQuery.trim()) {
        const query = searchQuery.toLowerCase().trim();
        const nameMatch = acc.name.toLowerCase().includes(query);
        const typeMatch = (acc.type || '').toLowerCase().includes(query);
        const maskMatch = (acc.maskNumber || '').includes(query);
        return nameMatch || typeMatch || maskMatch;
      }

      return true;
    });
  }, [accounts, filter, searchQuery]);

  const getAccountIcon = (type: string) => {
    const t = type?.toUpperCase() || '';
    if (t === 'CREDIT' || t === 'CREDIT_CARD') {
      return (
        <View className="size-11 rounded-2xl bg-purple-500/15 border border-purple-500/30 items-center justify-center">
          <CreditCard size={20} color="#a855f7" />
        </View>
      );
    }
    if (t === 'WALLET' || t === 'CASH') {
      return (
        <View className="size-11 rounded-2xl bg-emerald-500/15 border border-emerald-500/30 items-center justify-center">
          <Wallet size={20} color="#34d399" />
        </View>
      );
    }
    return (
      <View className="size-11 rounded-2xl bg-sky-500/15 border border-sky-500/30 items-center justify-center">
        <Landmark size={20} color="#38bdf8" />
      </View>
    );
  };

  const getBadgeInfo = (type: string) => {
    const t = type?.toUpperCase() || '';
    if (t === 'CREDIT' || t === 'CREDIT_CARD') {
      return { label: 'Card', bg: 'bg-purple-500/15', border: 'border-purple-500/30', text: 'text-purple-400' };
    }
    if (t === 'WALLET' || t === 'CASH') {
      return { label: 'Wallet', bg: 'bg-emerald-500/15', border: 'border-emerald-500/30', text: 'text-emerald-400' };
    }
    return { label: 'Bank', bg: 'bg-sky-500/15', border: 'border-sky-500/30', text: 'text-sky-400' };
  };

  const isDefaultAccount = (acc: Account) => {
    const t = acc.type?.toUpperCase() || '';
    return t === 'CASH' || acc.id === 'acc_cash' || acc.name.toLowerCase().trim() === 'cash wallet';
  };

  const handleAddAccount = async (newAcc: Partial<Account>) => {
    try {
      await repo.addAccount(newAcc as any);
      await loadAccounts();
    } catch {
      setAccounts((prev) => [...prev, { ...newAcc, id: `acc-${Date.now()}` } as Account]);
    }
    setIsAddDrawerOpen(false);
  };

  const handleDeleteAccount = async (accountId: string) => {
    const acc = accounts.find((a) => a.id === accountId);
    if (!acc || isDefaultAccount(acc)) return;
    try {
      await repo.deleteAccount(accountId);
      await loadAccounts();
    } catch {
      setAccounts((prev) => prev.filter((a) => a.id !== accountId));
    }
    setAccountToReconcile(null);
  };

  const handleReconcile = async (accountId: string, amountPaise: number, notes?: string) => {
    try {
      await repo.reconcileAccountBalance(accountId, amountPaise, notes);
      await loadAccounts();
    } catch {
      setAccounts((prev) =>
        prev.map((a) =>
          a.id === accountId
            ? {
                ...a,
                currentBalance: amountPaise,
                isBalanceCalibrated: true,
                lastReconciledAt: Date.now(),
              }
            : a
        )
      );
    }
    setAccountToReconcile(null);
  };

  const handleSetTrackingOnly = async (accountId: string) => {
    try {
      await repo.updateAccount(accountId, { isBalanceCalibrated: false });
      await loadAccounts();
    } catch {
      setAccounts((prev) =>
        prev.map((a) => (a.id === accountId ? { ...a, isBalanceCalibrated: false } : a))
      );
    }
    setAccountToReconcile(null);
  };

  const filterTabs: { id: InstrumentFilter; label: string }[] = [
    { id: 'ALL', label: 'All' },
    { id: 'BANK', label: 'Banks' },
    { id: 'CARD', label: 'Cards' },
    { id: 'WALLET', label: 'Wallets' },
  ];

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.bgApp }}>
      <View style={{ flex: 1, width: '100%', maxWidth: 500, alignSelf: 'center' }}>
        {/* Header Bar - Clean title without back icon */}
        <View style={{ borderBottomColor: colors.borderDivider, backgroundColor: colors.bgApp }} className="flex-row items-center justify-between px-4 py-3 border-b">
          <View>
            <Text style={{ color: colors.textPrimary }} className="text-lg font-bold font-sans">
              Payment Options
            </Text>
            <Text style={{ color: colors.textSecondary }} className="text-xs font-sans mt-0.5">
              {accounts.length} linked accounts & wallets
            </Text>
          </View>
        </View>

        {/* Search & Filter Row */}
        <View className="px-4 pt-3 pb-1 gap-y-2.5">
          {/* Search Box */}
          <View style={{ backgroundColor: colors.bgCardSubtle, borderColor: colors.border }} className="flex-row items-center px-4 py-2.5 rounded-full border">
            <Search size={16} color={colors.textMuted} className="mr-2.5" />
            <TextInput
              value={searchQuery}
              onChangeText={setSearchQuery}
              placeholder="Search payment options..."
              placeholderTextColor={colors.textMuted}
              style={[{ color: colors.textPrimary }, Platform.select({ web: { outlineStyle: 'none' } as any })]}
              className="flex-1 font-sans text-xs outline-none"
            />
          </View>

          {/* Filter Pills */}
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            style={{ flexGrow: 0 }}
            contentContainerStyle={{ flexDirection: 'row', alignItems: 'center', paddingBottom: 4 }}
          >
            {filterTabs.map((tab) => {
              const isSelected = filter === tab.id;
              return (
                <TouchableOpacity
                  key={tab.id}
                  onPress={() => {
                    Haptics.selectionAsync().catch(() => {});
                    setFilter(tab.id);
                  }}
                  activeOpacity={0.8}
                  accessibilityRole="button"
                  accessibilityLabel={`Filter ${tab.label}`}
                  style={[
                    styles.filterPill,
                    isSelected
                      ? styles.filterPillActive
                      : [styles.filterPillInactive, { backgroundColor: colors.bgCardSubtle, borderColor: colors.border }],
                  ]}
                >
                  <Text
                    style={[
                      styles.filterPillText,
                      isSelected ? styles.filterPillTextActive : { color: colors.textSecondary },
                    ]}
                  >
                    {tab.label}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </ScrollView>
        </View>

        {/* Account Cards List */}
        <ScrollView
          showsVerticalScrollIndicator={false}
          contentContainerStyle={{ padding: 16, paddingBottom: 40 }}
          className="flex-1"
        >
          {filteredAccounts.length === 0 ? (
            <EmptyState
              icon={CreditCard}
              title="No Accounts Found"
              description="No payment instruments match your search criteria or active filter."
              actionLabel="Add Account"
              onAction={() => setIsAddDrawerOpen(true)}
            />
          ) : (
            <View>
              {/* Privacy Reassurance Note */}
              <View
                style={{
                  backgroundColor: isDark ? 'rgba(124, 58, 237, 0.08)' : '#f5f3ff',
                  borderColor: isDark ? 'rgba(124, 58, 237, 0.25)' : '#ddd6fe',
                }}
                className="mb-3.5 p-3.5 rounded-2xl border flex-row items-center gap-x-2.5"
              >
                <ShieldCheck size={18} color="#8b5cf6" />
                <View className="flex-1">
                  <Text style={{ color: colors.textPrimary }} className="text-xs font-bold font-sans">
                    100% Private On-Device Ledgers
                  </Text>
                  <Text style={{ color: colors.textSecondary }} className="text-[11px] font-sans mt-0.5">
                    No bank credentials or aggregators. Tap any payment option to calibrate balance or manage settings.
                  </Text>
                </View>
              </View>

              <View style={{ backgroundColor: colors.bgCard, borderColor: colors.border }} className="rounded-3xl border overflow-hidden shadow-sm">
                {filteredAccounts.map((acc, index) => {
                  const badge = getBadgeInfo(acc.type);

                  return (
                    <Pressable
                      key={acc.id}
                      onPress={() => {
                        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
                        setAccountToReconcile(acc);
                      }}
                      style={({ pressed }) => [
                        {
                          borderBottomColor: colors.borderDivider,
                          borderBottomWidth: index === filteredAccounts.length - 1 ? 0 : 1,
                          backgroundColor: pressed
                            ? isDark
                              ? 'rgba(255, 255, 255, 0.04)'
                              : 'rgba(0, 0, 0, 0.03)'
                            : 'transparent',
                        },
                      ]}
                      className="p-4 flex-row items-center justify-between"
                      accessibilityRole="button"
                      accessibilityLabel={`Manage ${acc.name}`}
                    >
                      <View className="flex-row items-center gap-x-3.5 flex-1 mr-3">
                        {getAccountIcon(acc.type)}
                        <View className="flex-1">
                          <View className="flex-row items-center gap-x-2">
                            <Text
                              style={{ color: colors.textPrimary }}
                              className="text-sm font-semibold font-sans capitalize"
                              numberOfLines={1}
                            >
                              {acc.name}
                            </Text>
                            <View className={`px-2 py-0.5 rounded-md border ${badge.bg} ${badge.border}`}>
                              <Text className={`text-[10px] font-sans font-bold uppercase ${badge.text}`}>
                                {badge.label}
                              </Text>
                            </View>
                          </View>
                          <Text style={{ color: colors.textSecondary }} className="text-xs font-mono mt-1">
                            {acc.maskNumber ? `•••• ${acc.maskNumber} • ` : ''}Active
                          </Text>
                        </View>
                      </View>

                      <View className="flex-row items-center gap-x-3">
                        <View className="items-end">
                          <Text style={{ color: colors.textPrimary }} className="font-bold font-mono text-sm">
                            {hideBalances
                              ? '••••••'
                              : acc.isBalanceCalibrated === false
                              ? 'Spend Only'
                              : formatCurrency(acc.currentBalance)}
                          </Text>
                          <Text
                            style={{
                              color: acc.isBalanceCalibrated === false ? '#f59e0b' : colors.textMuted,
                            }}
                            className="text-[10px] font-sans mt-0.5"
                          >
                            {acc.isBalanceCalibrated === false ? 'Uncalibrated' : 'Balance'}
                          </Text>
                        </View>
                        <ChevronRight size={16} color={colors.textMuted} />
                      </View>
                    </Pressable>
                  );
                })}
              </View>
            </View>
          )}
        </ScrollView>

        {/* Bottom CTA Button */}
        <View style={{ borderTopColor: colors.borderDivider, backgroundColor: colors.bgApp }} className="p-4 border-t">
          <Pressable
            onPress={() => {
              Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
              setIsAddDrawerOpen(true);
            }}
            accessibilityRole="button"
            accessibilityLabel="Link Payment Option"
            className="h-12 rounded-2xl bg-violet-600 items-center justify-center flex-row gap-x-2 active:scale-[0.98] shadow-md shadow-violet-600/30"
          >
            <Plus size={18} color="#ffffff" />
            <Text className="text-white font-bold font-sans text-sm">
              Link Payment Option
            </Text>
          </Pressable>
        </View>
      </View>

      <AddAccountDrawer
        visible={isAddDrawerOpen}
        onClose={() => setIsAddDrawerOpen(false)}
        onAddAccount={handleAddAccount}
      />

      <ReconcileAccountModal
        visible={!!accountToReconcile}
        onClose={() => setAccountToReconcile(null)}
        account={accountToReconcile}
        accounts={accounts}
        preselectedAccountId={accountToReconcile?.id}
        onReconcile={handleReconcile}
        onSetTrackingOnly={handleSetTrackingOnly}
        onDeleteAccount={handleDeleteAccount}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  filterPill: {
    height: 32,
    paddingHorizontal: 14,
    borderRadius: 9999,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 8,
  },
  filterPillActive: {
    backgroundColor: '#7c3aed',
    borderWidth: 1,
    borderColor: '#7c3aed',
  },
  filterPillInactive: {
    borderWidth: 1,
  },
  filterPillText: {
    fontSize: 12,
    fontFamily: 'Inter_500Medium',
  },
  filterPillTextActive: {
    color: '#ffffff',
    fontWeight: '600',
  },
});
