import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { View, ScrollView, RefreshControl, SafeAreaView, StatusBar, StyleSheet } from 'react-native';
import { useRouter } from 'expo-router';
import * as SecureStore from 'expo-secure-store';
import { TopHeader } from '../../components/dashboard/TopHeader';
import { BalanceCard } from '../../components/dashboard/BalanceCard';
import { BudgetProgressBar } from '../../components/dashboard/BudgetProgressBar';
import { RecentActivity } from '../../components/dashboard/RecentActivity';
import { AddTransactionDrawer } from '../../components/activity/AddTransactionDrawer';
import { TransactionDetailDrawer } from '../../components/activity/TransactionDetailDrawer';
import { EditTransactionDrawer } from '../../components/activity/EditTransactionDrawer';
import { SqliteFinanceRepository } from '../../services/SqliteFinanceRepository';
import { Transaction, Category, Account } from '@/domain/models/types';

export default function HomeScreen() {
  const router = useRouter();
  const [refreshing, setRefreshing] = useState(false);
  const [hideBalances, setHideBalances] = useState(false);

  // Modal / Drawer states
  const [isAddOpen, setIsAddOpen] = useState(false);
  const [isDetailOpen, setIsDetailOpen] = useState(false);
  const [isEditOpen, setIsEditOpen] = useState(false);
  const [selectedTx, setSelectedTx] = useState<Transaction | null>(null);
  const [editingTx, setEditingTx] = useState<Transaction | null>(null);

  const [categories, setCategories] = useState<Category[]>([]);
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [summary, setSummary] = useState({
    totalBalance: 14285000,
    monthlyIncome: 8500000,
    monthlySpent: 3245000,
    monthlyBudgetLimit: 5000000,
  });

  const repo = useMemo(() => new SqliteFinanceRepository(), []);

  useEffect(() => {
    async function loadPreference() {
      try {
        const val = await SecureStore.getItemAsync('@hide_balances');
        if (val !== null) {
          setHideBalances(val === 'true');
        }
      } catch {
        // fallback
      }
    }
    loadPreference();
  }, []);

  const toggleHideBalances = async () => {
    const next = !hideBalances;
    setHideBalances(next);
    try {
      await SecureStore.setItemAsync('@hide_balances', String(next));
    } catch {
      // fallback
    }
  };

  const loadData = useCallback(async () => {
    try {
      const [sumData, txs, cats, accs] = await Promise.all([
        repo.getSummary(),
        repo.getTransactions(),
        repo.getCategories(),
        repo.getAccounts(),
      ]);

      if (sumData && sumData.totalBalance !== 0) {
        setSummary({
          totalBalance: sumData.totalBalance,
          monthlyIncome: sumData.monthlyIncome,
          monthlySpent: sumData.monthlySpent,
          monthlyBudgetLimit: sumData.monthlyBudgetLimit || 5000000,
        });
      }
      if (txs && txs.length > 0) {
        setTransactions(txs);
      }
      if (cats && cats.length > 0) {
        setCategories(cats);
      }
      if (accs && accs.length > 0) {
        setAccounts(accs);
      }
    } catch {
      // fallback
    }
  }, [repo]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    await loadData();
    setRefreshing(false);
  }, [loadData]);

  const handleDelete = async (id: string) => {
    try {
      await repo.deleteTransaction(id);
      await loadData();
    } catch {
      setTransactions((prev) => prev.filter((t) => t.id !== id));
    }
    setIsDetailOpen(false);
    setSelectedTx(null);
  };

  const handleSaveEdit = async (updated: Transaction) => {
    try {
      await repo.updateTransaction(updated.id, updated);
      await loadData();
    } catch {
      setTransactions((prev) => prev.map((t) => (t.id === updated.id ? updated : t)));
    }
    setIsEditOpen(false);
    setEditingTx(null);
  };

  return (
    <SafeAreaView style={styles.safeArea}>
      <StatusBar barStyle="light-content" backgroundColor="#020617" />
      <View style={styles.appContainer}>
        <TopHeader
          userName="Alex"
          hideBalances={hideBalances}
          onToggleHideBalances={toggleHideBalances}
          onProfileClick={() => router.push('/(tabs)/profile')}
          onNotificationsClick={() => router.push('/(tabs)/profile/security')}
          unreadCount={2}
        />
        <ScrollView
          style={styles.scrollView}
          showsVerticalScrollIndicator={false}
          contentContainerStyle={styles.scrollContent}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={onRefresh}
              tintColor="#8b5cf6"
              colors={['#8b5cf6']}
            />
          }
        >
          <BalanceCard
            summary={summary}
            hideBalances={hideBalances}
          />
          <BudgetProgressBar
            summary={summary}
            transactions={transactions}
            hideBalances={hideBalances}
          />
          <RecentActivity
            transactions={transactions}
            hideBalances={hideBalances}
            onSeeAll={() => router.push('/(tabs)/activity')}
            onSelectTransaction={(tx) => {
              setSelectedTx(tx);
              setIsDetailOpen(true);
            }}
            onOpenAddModal={() => setIsAddOpen(true)}
          />
        </ScrollView>
      </View>

      {/* Transaction Detail Drawer */}
      <TransactionDetailDrawer
        visible={isDetailOpen}
        transaction={selectedTx}
        onClose={() => setIsDetailOpen(false)}
        onEdit={(tx) => {
          setEditingTx(tx);
          setIsEditOpen(true);
        }}
        onDelete={handleDelete}
      />

      {/* Add Transaction Drawer */}
      <AddTransactionDrawer
        visible={isAddOpen}
        onClose={() => setIsAddOpen(false)}
        onAdd={async (newTx) => {
          try {
            await repo.addTransaction(newTx as any);
            await loadData();
          } catch {
            // fallback
          }
          setIsAddOpen(false);
        }}
      />

      {/* Edit Transaction Drawer */}
      <EditTransactionDrawer
        visible={isEditOpen}
        transaction={editingTx}
        onClose={() => setIsEditOpen(false)}
        onSave={handleSaveEdit}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: '#020617',
  },
  appContainer: {
    flex: 1,
    width: '100%',
    maxWidth: 500,
    alignSelf: 'center',
    backgroundColor: '#020617',
  },
  scrollView: {
    flex: 1,
  },
  scrollContent: {
    paddingBottom: 40,
  },
});
