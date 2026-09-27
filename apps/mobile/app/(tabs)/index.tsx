import React, { useState, useEffect, useCallback } from 'react';
import { View, ScrollView, RefreshControl, SafeAreaView, StatusBar } from 'react-native';
import { TopHeader } from '../../components/dashboard/TopHeader';
import { BalanceCard } from '../../components/dashboard/BalanceCard';
import { QuickActions } from '../../components/dashboard/QuickActions';
import { BudgetProgressBar } from '../../components/dashboard/BudgetProgressBar';
import { RecentActivity } from '../../components/dashboard/RecentActivity';
import { AddTransactionDrawer } from '../../components/activity/AddTransactionDrawer';
import { SqliteFinanceRepository } from '../../services/SqliteFinanceRepository';
import { Transaction, TransactionType } from '@finance-tracker/shared/domain/models/types';

export default function HomeScreen() {
  const [refreshing, setRefreshing] = useState(false);
  const [isAddDrawerOpen, setIsAddDrawerOpen] = useState(false);
  const [drawerType, setDrawerType] = useState<TransactionType>('EXPENSE');
  const [summary, setSummary] = useState({
    totalBalance: 14285000,
    monthlyIncome: 8500000,
    monthlySpent: 3245000,
    monthlyBudgetLimit: 5000000,
  });

  const repo = React.useMemo(() => new SqliteFinanceRepository(), []);

  const loadData = useCallback(async () => {
    try {
      const data = await repo.getSummary();
      if (data && data.totalBalance !== 0) {
        setSummary({
          totalBalance: data.totalBalance,
          monthlyIncome: data.monthlyIncome,
          monthlySpent: data.monthlySpent,
          monthlyBudgetLimit: data.monthlyBudgetLimit || 5000000,
        });
      }
    } catch {
      // fallback to initial state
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

  const handleOpenAdd = (type: TransactionType) => {
    setDrawerType(type);
    setIsAddDrawerOpen(true);
  };

  const handleAddTransaction = async (tx: Partial<Transaction>) => {
    try {
      await repo.addTransaction(tx as any);
      await loadData();
    } catch {
      // fallback
    }
  };

  return (
    <SafeAreaView className="flex-1 bg-slate-950">
      <StatusBar barStyle="light-content" backgroundColor="#020617" />
      <TopHeader userName="Alex" unreadCount={2} />
      <ScrollView
        className="flex-1"
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ paddingBottom: 24 }}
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
          totalBalancePaise={summary.totalBalance}
          monthlyIncomePaise={summary.monthlyIncome}
          monthlyExpensesPaise={summary.monthlySpent}
        />
        <QuickActions
          onAddExpense={() => handleOpenAdd('EXPENSE')}
          onAddIncome={() => handleOpenAdd('INCOME')}
          onTransfer={() => handleOpenAdd('TRANSFER')}
          onScanReceipt={() => handleOpenAdd('EXPENSE')}
        />
        <BudgetProgressBar
          spentPaise={summary.monthlySpent}
          limitPaise={summary.monthlyBudgetLimit}
        />
        <RecentActivity />
      </ScrollView>

      <AddTransactionDrawer
        visible={isAddDrawerOpen}
        initialType={drawerType}
        onClose={() => setIsAddDrawerOpen(false)}
        onAdd={handleAddTransaction}
      />
    </SafeAreaView>
  );
}
