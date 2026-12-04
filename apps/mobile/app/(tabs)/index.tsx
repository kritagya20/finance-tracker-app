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
import { ReconcileAccountModal } from '../../components/profile/ReconcileAccountModal';
import { SqliteFinanceRepository } from '../../services/SqliteFinanceRepository';
import { NotificationService } from '../../services/NotificationService';
import { Transaction, Category, Account } from '@/domain/models/types';
import { useTheme } from '../../context/ThemeContext';
import { usePrivacy } from '../../context/PrivacyContext';

export default function HomeScreen() {
  const router = useRouter();
  const { colors, isDark } = useTheme();
  const { hideBalances, togglePrivacyMode: toggleHideBalances } = usePrivacy();
  const [refreshing, setRefreshing] = useState(false);

  // Modal / Drawer states
  const [isAddOpen, setIsAddOpen] = useState(false);
  const [isDetailOpen, setIsDetailOpen] = useState(false);
  const [isEditOpen, setIsEditOpen] = useState(false);
  const [isReconcileOpen, setIsReconcileOpen] = useState(false);
  const [selectedTx, setSelectedTx] = useState<Transaction | null>(null);
  const [editingTx, setEditingTx] = useState<Transaction | null>(null);

  const [categories, setCategories] = useState<Category[]>([]);
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [unreadCount, setUnreadCount] = useState(2);
  const [summary, setSummary] = useState({
    totalBalance: 14285000,
    monthlyIncome: 8500000,
    monthlySpent: 3245000,
    monthlyBudgetLimit: 5000000,
    isBalanceCalibrated: true,
  });

  const repo = useMemo(() => new SqliteFinanceRepository(), []);

  useEffect(() => {
    let mounted = true;
    const updateUnread = async () => {
      const count = await NotificationService.getUnreadCount();
      if (mounted) setUnreadCount(count);
    };
    updateUnread();
    const unsubscribe = NotificationService.subscribe(updateUnread);
    return () => {
      mounted = false;
      unsubscribe();
    };
  }, []);

  const loadData = useCallback(async () => {
    try {
      const [sumData, txs, cats, accs] = await Promise.all([
        repo.getSummary(),
        repo.getTransactions(),
        repo.getCategories(),
        repo.getAccounts(),
      ]);

      if (sumData) {
        setSummary({
          totalBalance: sumData.totalBalance,
          monthlyIncome: sumData.monthlyIncome,
          monthlySpent: sumData.monthlySpent,
          monthlyBudgetLimit: sumData.monthlyBudgetLimit || 5000000,
          isBalanceCalibrated: sumData.isBalanceCalibrated !== false,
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

  const handleReconcile = async (accountId: string, amountPaise: number, notes?: string) => {
    try {
      await repo.reconcileAccountBalance(accountId, amountPaise, notes);
      await loadData();
    } catch {
      // fallback
    }
  };

  const handleSetTrackingOnly = async (accountId: string) => {
    try {
      await repo.updateAccount(accountId, { isBalanceCalibrated: false });
      await loadData();
    } catch {
      // fallback
    }
  };

  return (
    <SafeAreaView style={[styles.safeArea, { backgroundColor: colors.bgApp }]}>
      <StatusBar barStyle={isDark ? "light-content" : "dark-content"} backgroundColor={colors.bgApp} />
      <View style={[styles.appContainer, { backgroundColor: colors.bgApp }]}>
        <TopHeader
          userName="Alex"
          hideBalances={hideBalances}
          onToggleHideBalances={toggleHideBalances}
          onProfileClick={() => router.push('/(tabs)/profile')}
          onNotificationsClick={() => router.push('/notifications')}
          unreadCount={unreadCount}
        />
        <ScrollView
          style={[styles.scrollView, { backgroundColor: colors.bgApp }]}
          showsVerticalScrollIndicator={false}
          contentContainerStyle={[styles.scrollContent, { backgroundColor: colors.bgApp }]}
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
            onCalibratePress={() => setIsReconcileOpen(true)}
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

      {/* Reconcile / Calibrate Balance Modal */}
      <ReconcileAccountModal
        visible={isReconcileOpen}
        onClose={() => setIsReconcileOpen(false)}
        accounts={accounts}
        onReconcile={handleReconcile}
        onSetTrackingOnly={handleSetTrackingOnly}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
  },
  appContainer: {
    flex: 1,
    width: '100%',
    maxWidth: 500,
    alignSelf: 'center',
  },
  scrollView: {
    flex: 1,
  },
  scrollContent: {
    paddingBottom: 40,
  },
});
