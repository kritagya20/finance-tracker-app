import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { View, Text, Pressable, ScrollView, RefreshControl, SafeAreaView, StatusBar, StyleSheet } from 'react-native';
import { useRouter, useFocusEffect } from 'expo-router';
import * as SecureStore from 'expo-secure-store';
import { TopHeader } from '../../components/dashboard/TopHeader';
import { BalanceCard } from '../../components/dashboard/BalanceCard';
import { BudgetProgressBar } from '../../components/dashboard/BudgetProgressBar';
import { RecentActivity } from '../../components/dashboard/RecentActivity';
import { AddTransactionDrawer } from '../../components/activity/AddTransactionDrawer';
import { TransactionDetailDrawer } from '../../components/activity/TransactionDetailDrawer';
import { EditTransactionDrawer } from '../../components/activity/EditTransactionDrawer';
import { ConfirmDeleteModal } from '../../components/common/ConfirmDeleteModal';
import { SplitsLedgerDrawer } from '../../components/splits/SplitsLedgerDrawer';
import { ReconcileAccountModal } from '../../components/profile/ReconcileAccountModal';
import { Users, ArrowRight } from '../../components/icons';
import { FinanceService } from '@/services/FinanceService';
import { AuthService } from '@/services/AuthService';
import { NotificationService } from '../../services/NotificationService';
import { Transaction, Category, Account, SplitContact } from '@/domain/models/types';
import { computeContactLedgers, computeTotalCreditCardDues } from '@/domain/engine/splitUtils';
import { formatCurrency } from '@/domain/engine/moneyUtils';
import { useTheme } from '../../context/ThemeContext';
import { usePrivacy } from '../../context/PrivacyContext';
import { useToast } from '../../context/ToastContext';

export default function HomeScreen() {
  const router = useRouter();
  const { colors, isDark } = useTheme();
  const { hideBalances, togglePrivacyMode: toggleHideBalances } = usePrivacy();
  const toast = useToast();
  const [refreshing, setRefreshing] = useState(false);

  // Modal / Drawer states
  const [isAddOpen, setIsAddOpen] = useState(false);
  const [isDetailOpen, setIsDetailOpen] = useState(false);
  const [isEditOpen, setIsEditOpen] = useState(false);
  const [isReconcileOpen, setIsReconcileOpen] = useState(false);
  const [isSplitsOpen, setIsSplitsOpen] = useState(false);
  const [splitsContactId, setSplitsContactId] = useState<string | null>(null);
  const [detailReturnContactId, setDetailReturnContactId] = useState<string | null>(null);
  const [editReturnTx, setEditReturnTx] = useState<Transaction | null>(null);
  const [selectedTx, setSelectedTx] = useState<Transaction | null>(null);
  const [editingTx, setEditingTx] = useState<Transaction | null>(null);
  const [deletingTransaction, setDeletingTransaction] = useState<Transaction | null>(null);
  const [isDeletingTx, setIsDeletingTx] = useState(false);

  const [categories, setCategories] = useState<Category[]>([]);
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [splitContacts, setSplitContacts] = useState<SplitContact[]>([]);
  const [userName, setUserName] = useState<string>('');
  const [unreadCount, setUnreadCount] = useState(2);
  const [summary, setSummary] = useState({
    totalBalance: 14285000,
    monthlyIncome: 8500000,
    monthlySpent: 3245000,
    monthlyBudgetLimit: 5000000,
    isBalanceCalibrated: true,
    totalOwedToYou: 0,
    totalYouOwe: 0,
    totalCreditCardDues: 0,
  });

  const repo = useMemo(() => FinanceService.getRepo(), []);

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
      AuthService.getMe()
        .then((saved) => {
          if (saved?.name) {
            setUserName((prev) => prev || saved.name);
          }
        })
        .catch(() => { });

      const [sumData, txs, cats, accs, contacts, profile] = await Promise.all([
        repo.getSummary(),
        repo.getTransactions(),
        repo.getCategories(),
        repo.getAccounts(),
        repo.getSplitContacts(),
        repo.getProfile().catch(() => null),
      ]);
      if (profile?.name) {
        setUserName(profile.name);
      }

      if (sumData) {
        setSummary({
          totalBalance: sumData.totalBalance,
          monthlyIncome: sumData.monthlyIncome,
          monthlySpent: sumData.monthlySpent,
          monthlyBudgetLimit: sumData.monthlyBudgetLimit || 5000000,
          isBalanceCalibrated: sumData.isBalanceCalibrated !== false,
          totalOwedToYou: sumData.totalOwedToYou ?? 0,
          totalYouOwe: sumData.totalYouOwe ?? 0,
          totalCreditCardDues: sumData.totalCreditCardDues ?? 0,
        });
      }
      if (txs) {
        setTransactions(txs);
      }
      if (cats && cats.length > 0) {
        setCategories(cats);
      }
      if (accs && accs.length > 0) {
        setAccounts(accs);
      }
      if (contacts) {
        setSplitContacts(contacts);
      }
    } catch {
      // fallback
    }
  }, [repo]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  useFocusEffect(
    useCallback(() => {
      loadData();
    }, [loadData])
  );

  const openSplitLedgers = useMemo(
    () =>
      computeContactLedgers(transactions, splitContacts).filter(
        (l) => l.unsettledCount > 0
      ),
    [transactions, splitContacts]
  );
  const primarySplitLedger = openSplitLedgers[0] || null;

  const liveTotalOwedToYou = useMemo(
    () => openSplitLedgers.reduce((s, l) => s + (l.netBalance > 0 ? l.netBalance : 0), 0),
    [openSplitLedgers]
  );
  const liveTotalYouOwe = useMemo(
    () => openSplitLedgers.reduce((s, l) => s + (l.netBalance < 0 ? Math.abs(l.netBalance) : 0), 0),
    [openSplitLedgers]
  );

  const liveTotalCardDues = useMemo(
    () => computeTotalCreditCardDues(accounts),
    [accounts]
  );

  const balanceCardSummary = useMemo(
    () => ({
      ...summary,
      totalOwedToYou: transactions.length > 0 ? liveTotalOwedToYou : (summary.totalOwedToYou ?? 0),
      totalYouOwe: transactions.length > 0 ? liveTotalYouOwe : (summary.totalYouOwe ?? 0),
      totalCreditCardDues: accounts.length > 0 ? liveTotalCardDues : (summary.totalCreditCardDues ?? 0),
    }),
    [summary, transactions.length, accounts.length, liveTotalOwedToYou, liveTotalYouOwe, liveTotalCardDues]
  );

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    await loadData();
    setRefreshing(false);
  }, [loadData]);

  const handleDelete = (id: string) => {
    const target = transactions.find((t) => t.id === id) || selectedTx;
    if (!target) return;
    setIsDetailOpen(false);
    setSelectedTx(null);
    setDeletingTransaction(target);
  };

  const handleConfirmDelete = async () => {
    if (!deletingTransaction || isDeletingTx) return;
    setIsDeletingTx(true);
    try {
      await repo.deleteTransaction(deletingTransaction.id);
      await loadData();
      setDeletingTransaction(null);
      toast.success('Transaction deleted', 'Home');
    } catch (err) {
      setDeletingTransaction(null);
      toast.fromError(err, 'Unable to delete transaction');
    } finally {
      setIsDeletingTx(false);
    }
  };

  const handleSaveEdit = async (updated: Transaction) => {
    try {
      await repo.updateTransaction(updated.id, updated);
      await loadData();
      setIsEditOpen(false);
      setEditingTx(null);
      setEditReturnTx(null);
      toast.success('Transaction updated', 'Home');
    } catch (err) {
      toast.fromError(err, 'Unable to update transaction');
    }
  };

  const handleReconcile = async (accountId: string, amountPaise: number, notes?: string) => {
    try {
      await repo.reconcileAccountBalance(accountId, amountPaise, notes);
      await loadData();
      toast.success('Balance calibrated', 'Accounts');
    } catch (err) {
      toast.fromError(err, 'Unable to calibrate balance');
    }
  };

  const handleSetTrackingOnly = async (accountId: string) => {
    try {
      await repo.updateAccount(accountId, { isBalanceCalibrated: false });
      await loadData();
      toast.info('Account set to tracking only', 'Accounts');
    } catch (err) {
      toast.fromError(err, 'Unable to update account mode');
    }
  };

  return (
    <SafeAreaView style={[styles.safeArea, { backgroundColor: colors.bgApp }]}>
      <StatusBar barStyle={isDark ? "light-content" : "dark-content"} backgroundColor={colors.bgApp} />
      <View style={[styles.appContainer, { backgroundColor: colors.bgApp }]}>
        <TopHeader
          userName={userName}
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
            summary={balanceCardSummary}
            hideBalances={hideBalances}
            onCalibratePress={() => setIsReconcileOpen(true)}
            onSplitsPress={() => {
              setSplitsContactId(null);
              setIsSplitsOpen(true);
            }}
          />
          <BudgetProgressBar
            summary={summary}
            transactions={transactions}
            hideBalances={hideBalances}
          />
          {primarySplitLedger && (
            <Pressable
              onPress={() => {
                setSplitsContactId(null);
                setIsSplitsOpen(true);
              }}
              style={{
                backgroundColor: colors.bgCard,
                borderColor:
                  primarySplitLedger.netBalance >= 0
                    ? colors.incomeBorder
                    : colors.expenseBorder,
                marginHorizontal: 16,
                marginBottom: 14,
              }}
              className="p-3.5 rounded-2xl border flex-row items-center justify-between active:opacity-80"
            >
              <View className="flex-row items-center gap-x-3 flex-1 mr-2">
                <View
                  style={{
                    backgroundColor:
                      primarySplitLedger.netBalance >= 0
                        ? colors.incomeBg
                        : colors.expenseBg,
                    borderColor:
                      primarySplitLedger.netBalance >= 0
                        ? colors.incomeBorder
                        : colors.expenseBorder,
                  }}
                  className="size-9 rounded-xl border items-center justify-center"
                >
                  <Users
                    size={16}
                    color={
                      primarySplitLedger.netBalance >= 0
                        ? colors.income
                        : colors.expense
                    }
                  />
                </View>
                <View className="flex-1">
                  <Text style={{ color: colors.textPrimary }} className="text-xs font-bold font-sans">
                    {primarySplitLedger.netBalance > 0
                      ? `${primarySplitLedger.contact.name} owes you ${hideBalances
                        ? '••••'
                        : formatCurrency(primarySplitLedger.netBalance, 'INR', 'auto')
                      }`
                      : primarySplitLedger.netBalance < 0
                        ? `You owe ${primarySplitLedger.contact.name} ${hideBalances
                          ? '••••'
                          : formatCurrency(
                            Math.abs(primarySplitLedger.netBalance),
                            'INR',
                            'auto'
                          )
                        }`
                        : `Balanced with ${primarySplitLedger.contact.name}`}
                  </Text>
                  <Text style={{ color: colors.textSecondary }} className="text-[11px] font-sans mt-0.5">
                    {primarySplitLedger.unsettledCount} unsettled split
                    {primarySplitLedger.unsettledCount === 1 ? '' : 's'} • Tap to review & settle
                  </Text>
                </View>
              </View>
              <ArrowRight size={15} color={colors.textMuted} />
            </Pressable>
          )}
          <RecentActivity
            transactions={transactions}
            hideBalances={hideBalances}
            onSeeAll={() => router.push('/(tabs)/activity')}
            onSelectTransaction={(tx) => {
              setDetailReturnContactId(null);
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
        categories={categories}
        accounts={accounts}
        showBack={detailReturnContactId !== null}
        onBack={() => {
          const cid = detailReturnContactId;
          setIsDetailOpen(false);
          setDetailReturnContactId(null);
          setSplitsContactId(cid);
          setIsSplitsOpen(true);
        }}
        onClose={() => {
          setDetailReturnContactId(null);
          setIsDetailOpen(false);
        }}
        onEdit={(tx) => {
          setEditReturnTx(tx);
          setIsDetailOpen(false);
          setEditingTx(tx);
          setIsEditOpen(true);
        }}
        onDelete={handleDelete}
        onTransactionUpdated={loadData}
      />

      {/* Shared Splits & Settle Up Ledger */}
      <SplitsLedgerDrawer
        visible={isSplitsOpen}
        onClose={() => setIsSplitsOpen(false)}
        transactions={transactions}
        contacts={splitContacts}
        accounts={accounts}
        initialContactId={splitsContactId}
        onSettle={async (payload) => {
          await repo.settleContactBalance(payload);
          await loadData();
        }}
        onAddContact={async (name) => {
          const created = await repo.addSplitContact({ name });
          await loadData();
          return created;
        }}
        onRenameContact={async (id, name) => {
          await repo.updateSplitContact(id, { name });
          await loadData();
        }}
        onSelectTransaction={(tx, contactId) => {
          setIsSplitsOpen(false);
          setDetailReturnContactId(contactId ?? '');
          setSelectedTx(tx);
          setIsDetailOpen(true);
        }}
      />

      {/* Add Transaction Drawer */}
      <AddTransactionDrawer
        visible={isAddOpen}
        onClose={() => setIsAddOpen(false)}
        onAdd={async (newTx) => {
          try {
            await repo.addTransaction(newTx as any);
            await loadData();
            setIsAddOpen(false);
            toast.success('Transaction recorded', 'Home');
          } catch (err) {
            toast.fromError(err, 'Unable to add transaction');
          }
        }}
      />

      {/* Edit Transaction Drawer */}
      <EditTransactionDrawer
        visible={isEditOpen}
        transaction={editingTx}
        showBack={!!editReturnTx}
        onBack={() => {
          const ret = editReturnTx;
          setIsEditOpen(false);
          setEditingTx(null);
          setEditReturnTx(null);
          if (ret) {
            setSelectedTx(ret);
            setIsDetailOpen(true);
          }
        }}
        onClose={() => {
          setEditReturnTx(null);
          setIsEditOpen(false);
        }}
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

      {/* Centered Delete Confirmation Modal */}
      <ConfirmDeleteModal
        visible={!!deletingTransaction}
        title="Delete Transaction"
        description={`Are you sure you want to delete "${deletingTransaction?.merchantName}"? This action cannot be undone.`}
        confirmLabel="Delete Transaction"
        isLoading={isDeletingTx}
        onConfirm={handleConfirmDelete}
        onCancel={() => {
          if (!isDeletingTx) setDeletingTransaction(null);
        }}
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
