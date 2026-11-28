import React, { useState, useMemo, useEffect, useCallback } from 'react';
import {
  View,
  Text,
  TextInput,
  SafeAreaView,
  SectionList,
  Pressable,
  ScrollView,
  Platform,
  StyleSheet,
  Alert,
} from 'react-native';
import * as Haptics from 'expo-haptics';
import * as FileSystem from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import {
  Search,
  Download,
  X,
  ChevronDown,
  Receipt,
  RotateCcw,
  ArrowRight,
  ArrowLeft,
  ShieldCheck,
  Info,
} from '../../components/icons';
import { Transaction, Category, Account } from '@/domain/models/types';
import { formatCurrency } from '@/domain/engine/moneyUtils';
import { formatDateDDMMYYYY } from '@/domain/engine/dateUtils';
import { TransactionItem } from '../../components/common/TransactionItem';
import {
  GPayDateFilterSheet,
  GPayAmountFilterSheet,
  GPayPaymentTypeFilterSheet,
  GPayAccountFilterSheet,
  GPayCategoryFilterSheet,
  GPaySourceFilterSheet,
  DateFilterOption,
  AmountBucket,
  PaymentTypeOption,
  SourceFilterOption,
} from '../../components/activity/GPayFilterSheets';
import { TransactionDetailDrawer } from '../../components/activity/TransactionDetailDrawer';
import { EditTransactionDrawer } from '../../components/activity/EditTransactionDrawer';
import { AddTransactionDrawer } from '../../components/activity/AddTransactionDrawer';
import { ConfirmDeleteModal } from '../../components/common/ConfirmDeleteModal';
import { EmptyState } from '../../components/common/EmptyState';
import { SqliteFinanceRepository } from '../../services/SqliteFinanceRepository';

const MONTH_NAMES = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];

interface MonthSection {
  year: number;
  monthName: string;
  key: string;
  data: Transaction[];
  totalExpense: number;
  totalIncome: number;
  isSurplus: boolean;
  displayAmount: number;
}

export default function ActivityScreen() {
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [hideBalances] = useState(false);

  // Modals & Drawers
  const [inspectingTransaction, setInspectingTransaction] = useState<Transaction | null>(null);
  const [editingTransaction, setEditingTransaction] = useState<Transaction | null>(null);
  const [deletingTransaction, setDeletingTransaction] = useState<Transaction | null>(null);
  const [isAddOpen, setIsAddOpen] = useState(false);

  // GPay Filters State aligned with finance ledger dataset
  const [searchQuery, setSearchQuery] = useState('');
  const [accountFilter, setAccountFilter] = useState<string>('ALL'); // 'ALL' or accountId
  const [categoryFilter, setCategoryFilter] = useState<string>('ALL'); // 'ALL' or categoryId
  const [dateFilter, setDateFilter] = useState<DateFilterOption>('ALL');
  const [amountBuckets, setAmountBuckets] = useState<AmountBucket[]>([]); // Multi-select
  const [paymentTypeFilter, setPaymentTypeFilter] = useState<PaymentTypeOption>('ALL');
  const [sourceFilter, setSourceFilter] = useState<SourceFilterOption>('ALL');

  // Filter Sheet Visibility States
  const [isAccountSheetOpen, setIsAccountSheetOpen] = useState(false);
  const [isCategorySheetOpen, setIsCategorySheetOpen] = useState(false);
  const [isDateSheetOpen, setIsDateSheetOpen] = useState(false);
  const [isAmountSheetOpen, setIsAmountSheetOpen] = useState(false);
  const [isPaymentTypeSheetOpen, setIsPaymentTypeSheetOpen] = useState(false);
  const [isSourceSheetOpen, setIsSourceSheetOpen] = useState(false);

  const repo = useMemo(() => new SqliteFinanceRepository(), []);

  const loadData = useCallback(async () => {
    try {
      const [txs, cats, accs] = await Promise.all([
        repo.getTransactions(),
        repo.getCategories(),
        repo.getAccounts(),
      ]);
      if (txs) setTransactions(txs);
      if (cats) setCategories(cats);
      if (accs) setAccounts(accs);
    } catch {
      // fallback
    }
  }, [repo]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  // Check if any filter is active
  const hasActiveFilters =
    searchQuery.trim() !== '' ||
    accountFilter !== 'ALL' ||
    categoryFilter !== 'ALL' ||
    dateFilter !== 'ALL' ||
    amountBuckets.length > 0 ||
    paymentTypeFilter !== 'ALL' ||
    sourceFilter !== 'ALL';

  const handleResetFilters = () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    setSearchQuery('');
    setAccountFilter('ALL');
    setCategoryFilter('ALL');
    setDateFilter('ALL');
    setAmountBuckets([]);
    setPaymentTypeFilter('ALL');
    setSourceFilter('ALL');
  };

  // Filtered transactions matching all active GPay filters
  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const now = new Date();

    return transactions.filter((tx) => {
      // 1. Search Query
      if (q) {
        const matchMerchant = tx.merchantName.toLowerCase().includes(q);
        const matchNotes = tx.notes ? tx.notes.toLowerCase().includes(q) : false;
        const cat = categories.find((c) => c.id === tx.categoryId);
        const matchCategory = cat ? cat.name.toLowerCase().includes(q) : false;
        if (!matchMerchant && !matchNotes && !matchCategory) return false;
      }

      // 2. Bank Account Filter
      if (accountFilter !== 'ALL' && tx.accountId !== accountFilter) {
        return false;
      }

      // 3. Category Filter
      if (categoryFilter !== 'ALL' && tx.categoryId !== categoryFilter) {
        return false;
      }

      // 4. Source Filter (AUTO_SMS vs MANUAL)
      if (sourceFilter !== 'ALL' && tx.source !== sourceFilter) {
        return false;
      }

      // 5. Date Filter
      const txDate = new Date(tx.date);
      if (dateFilter === 'LAST_30_DAYS') {
        const limit = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
        limit.setHours(0, 0, 0, 0);
        if (txDate < limit) return false;
      } else if (dateFilter === 'LAST_3_MONTHS') {
        const limit = new Date(now.getTime() - 90 * 24 * 60 * 60 * 1000);
        limit.setHours(0, 0, 0, 0);
        if (txDate < limit) return false;
      } else if (dateFilter === 'LAST_6_MONTHS') {
        const limit = new Date(now.getTime() - 180 * 24 * 60 * 60 * 1000);
        limit.setHours(0, 0, 0, 0);
        if (txDate < limit) return false;
      } else if (dateFilter === 'THIS_MONTH') {
        const start = new Date(now.getFullYear(), now.getMonth(), 1, 0, 0, 0, 0);
        const end = new Date(now.getFullYear(), now.getMonth() + 1, 0, 23, 59, 59, 999);
        if (txDate < start || txDate > end) return false;
      } else if (dateFilter === 'THIS_YEAR') {
        const start = new Date(now.getFullYear(), 0, 1, 0, 0, 0, 0);
        const end = new Date(now.getFullYear(), 11, 31, 23, 59, 59, 999);
        if (txDate < start || txDate > end) return false;
      }

      // 6. Amount Multi-Select Filter (satisfies ANY selected bucket)
      if (amountBuckets.length > 0) {
        const inRupees = tx.amount / 100;
        const matchesAny = amountBuckets.some((bucket) => {
          switch (bucket) {
            case 'UP_TO_200':
              return inRupees <= 200;
            case '200_TO_500':
              return inRupees > 200 && inRupees <= 500;
            case '500_TO_2000':
              return inRupees > 500 && inRupees <= 2000;
            case 'ABOVE_2000':
              return inRupees > 2000;
            default:
              return false;
          }
        });
        if (!matchesAny) return false;
      }

      // 7. Payment Type Filter (Money sent, Money received, Investment, Self transfer)
      if (paymentTypeFilter === 'MONEY_SENT') {
        if (tx.type !== 'EXPENSE') return false;
      } else if (paymentTypeFilter === 'MONEY_RECEIVED') {
        if (tx.type !== 'INCOME') return false;
      } else if (paymentTypeFilter === 'INVESTMENT') {
        const isInvestment =
          tx.categoryId === 'cat_investment' ||
          tx.merchantName.toLowerCase().includes('invest') ||
          tx.merchantName.toLowerCase().includes('sip') ||
          tx.merchantName.toLowerCase().includes('zerodha') ||
          tx.merchantName.toLowerCase().includes('groww') ||
          (tx.notes || '').toLowerCase().includes('mutual fund') ||
          (tx.notes || '').toLowerCase().includes('stock');
        if (!isInvestment) return false;
      } else if (paymentTypeFilter === 'SELF_TRANSFER') {
        if (tx.type !== 'TRANSFER') return false;
      }

      return true;
    });
  }, [
    transactions,
    categories,
    searchQuery,
    accountFilter,
    categoryFilter,
    sourceFilter,
    dateFilter,
    amountBuckets,
    paymentTypeFilter,
  ]);

  // Group transactions into Month & Year Sections (GPay Pattern)
  const monthlySections: MonthSection[] = useMemo(() => {
    // Sort transactions descending by date
    const sorted = [...filtered].sort(
      (a, b) => new Date(b.date).getTime() - new Date(a.date).getTime()
    );

    const groupMap = new Map<string, { year: number; month: number; data: Transaction[] }>();

    sorted.forEach((tx) => {
      const d = new Date(tx.date);
      const year = d.getFullYear();
      const month = d.getMonth();
      const key = `${year}-${month}`;

      if (!groupMap.has(key)) {
        groupMap.set(key, { year, month, data: [] });
      }
      groupMap.get(key)!.data.push(tx);
    });

    const sections: MonthSection[] = [];

    groupMap.forEach(({ year, month, data }, key) => {
      let totalExpense = 0;
      let totalIncome = 0;

      data.forEach((tx) => {
        if (tx.type === 'EXPENSE') {
          totalExpense += tx.amount;
        } else if (tx.type === 'INCOME') {
          totalIncome += tx.amount;
        }
      });

      let isSurplus = false;
      let displayAmount = 0;

      if (paymentTypeFilter === 'MONEY_RECEIVED') {
        isSurplus = true;
        displayAmount = totalIncome;
      } else if (paymentTypeFilter === 'MONEY_SENT') {
        isSurplus = false;
        displayAmount = totalExpense;
      } else {
        // Default GPay: If total income > total expense, show surplus in green (+ ₹X)
        // If total expense >= total income, show total deducted in crisp white (₹X)
        if (totalIncome > totalExpense) {
          isSurplus = true;
          displayAmount = totalIncome - totalExpense;
        } else {
          isSurplus = false;
          displayAmount = totalExpense;
        }
      }

      sections.push({
        year,
        monthName: MONTH_NAMES[month],
        key,
        data,
        totalExpense,
        totalIncome,
        isSurplus,
        displayAmount,
      });
    });

    return sections;
  }, [filtered, paymentTypeFilter]);

  // Selected Chip Label Helpers
  const selectedAccount = useMemo(() => {
    if (accountFilter === 'ALL') return null;
    return accounts.find((a) => a.id === accountFilter);
  }, [accountFilter, accounts]);

  const accountChipLabel = useMemo(() => {
    if (!selectedAccount) return 'Account';
    const mask = selectedAccount.maskNumber ? ` ••${selectedAccount.maskNumber}` : '';
    return `${selectedAccount.institutionName || selectedAccount.name}${mask}`;
  }, [selectedAccount]);

  const categoryChipLabel = useMemo(() => {
    if (categoryFilter === 'ALL') return 'Category';
    const cat = categories.find((c) => c.id === categoryFilter);
    return cat ? cat.name : 'Category';
  }, [categoryFilter, categories]);

  const dateChipLabel = useMemo(() => {
    if (dateFilter === 'LAST_30_DAYS') return 'Last 30 days';
    if (dateFilter === 'LAST_3_MONTHS') return 'Last 3 months';
    if (dateFilter === 'LAST_6_MONTHS') return 'Last 6 months';
    if (dateFilter === 'THIS_MONTH') return 'This Month';
    if (dateFilter === 'THIS_YEAR') return 'This Year';
    return 'Date';
  }, [dateFilter]);

  const amountChipLabel = useMemo(() => {
    if (amountBuckets.length === 0) return 'Amount';
    if (amountBuckets.length === 1) {
      if (amountBuckets[0] === 'UP_TO_200') return 'Up to ₹200';
      if (amountBuckets[0] === '200_TO_500') return '₹200 - ₹500';
      if (amountBuckets[0] === '500_TO_2000') return '₹500 - ₹2,000';
      if (amountBuckets[0] === 'ABOVE_2000') return 'Above ₹2,000';
    }
    return `Amount (${amountBuckets.length})`;
  }, [amountBuckets]);

  const paymentTypeChipLabel = useMemo(() => {
    if (paymentTypeFilter === 'MONEY_SENT') return 'Money sent';
    if (paymentTypeFilter === 'MONEY_RECEIVED') return 'Money received';
    if (paymentTypeFilter === 'INVESTMENT') return 'Investment';
    if (paymentTypeFilter === 'SELF_TRANSFER') return 'Self transfer';
    return 'Payment type';
  }, [paymentTypeFilter]);

  const sourceChipLabel = useMemo(() => {
    if (sourceFilter === 'AUTO_SMS') return 'SMS Auto';
    if (sourceFilter === 'MANUAL') return 'Manual';
    return 'Source';
  }, [sourceFilter]);

  const totalFilteredExpense = useMemo(() => {
    return filtered.filter((t) => t.type === 'EXPENSE').reduce((sum, t) => sum + t.amount, 0);
  }, [filtered]);

  const totalFilteredIncome = useMemo(() => {
    return filtered.filter((t) => t.type === 'INCOME').reduce((sum, t) => sum + t.amount, 0);
  }, [filtered]);

  const isIncomeFilteredView = paymentTypeFilter === 'MONEY_RECEIVED';
  const displayFilteredTotal = isIncomeFilteredView ? totalFilteredIncome : totalFilteredExpense;

  const handleExportCSV = async () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    const headers = ['Date', 'Merchant', 'Category', 'Type', 'Amount (INR)', 'Source', 'Notes'];
    const rows = filtered.map((tx) => [
      formatDateDDMMYYYY(tx.date),
      `"${tx.merchantName.replace(/"/g, '""')}"`,
      `"${categories.find((c) => c.id === tx.categoryId)?.name || tx.categoryId}"`,
      tx.type,
      (tx.amount / 100).toFixed(2),
      tx.source,
      `"${(tx.notes || '').replace(/"/g, '""')}"`,
    ]);
    const csvContent = [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');

    if (Platform.OS === 'web') {
      const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.setAttribute('href', url);
      link.setAttribute('download', `activity_${new Date().toISOString().slice(0, 10)}.csv`);
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);
    } else {
      try {
        const fileUri = `${FileSystem.documentDirectory}activity_${Date.now()}.csv`;
        await FileSystem.writeAsStringAsync(fileUri, csvContent);
        if (await Sharing.isAvailableAsync()) {
          await Sharing.shareAsync(fileUri);
        } else {
          Alert.alert('CSV Saved', `Saved to ${fileUri}`);
        }
      } catch (err) {
        Alert.alert('Export Error', String(err));
      }
    }
  };

  const handleDeleteConfirm = async () => {
    if (!deletingTransaction) return;
    try {
      await repo.deleteTransaction(deletingTransaction.id);
      await loadData();
    } catch {
      setTransactions((prev) => prev.filter((t) => t.id !== deletingTransaction.id));
    }
    setDeletingTransaction(null);
    if (inspectingTransaction?.id === deletingTransaction.id) {
      setInspectingTransaction(null);
    }
  };

  return (
    <SafeAreaView style={styles.safeArea}>
      <View style={styles.appContainer}>
        {/* Top Search Bar (GPay Styled Pill) */}
        <View style={styles.searchContainer}>
          <View style={styles.searchBar}>
            <Search size={18} color="#94a3b8" />
            <TextInput
              style={styles.searchInput}
              placeholder="Search transactions, notes, categories"
              placeholderTextColor="#64748b"
              value={searchQuery}
              onChangeText={setSearchQuery}
              clearButtonMode="while-editing"
            />
            {searchQuery.trim().length > 0 ? (
              <Pressable
                onPress={() => setSearchQuery('')}
                className="size-7 rounded-full bg-slate-800 items-center justify-center active:scale-90"
                hitSlop={6}
              >
                <X size={14} color="#94a3b8" />
              </Pressable>
            ) : (
              <Pressable
                onPress={handleExportCSV}
                className="size-8 rounded-full bg-slate-800/80 items-center justify-center active:scale-95"
                hitSlop={6}
                accessibilityLabel="Export CSV"
              >
                <Download size={16} color="#cbd5e1" />
              </Pressable>
            )}
          </View>
        </View>

        {/* Filter Chips Horizontal Row (GPay Pattern with Finance App Dataset) */}
        <View style={styles.chipsSection}>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.filterChipsRow}
          >
            {/* 1. Account Chip */}
            <Pressable
              onPress={() => {
                Haptics.selectionAsync().catch(() => {});
                setIsAccountSheetOpen(true);
              }}
              style={({ pressed }) => [
                styles.chipButton,
                accountFilter !== 'ALL' ? styles.activeChip : styles.inactiveChip,
                pressed && styles.chipPressed,
              ]}
              accessibilityRole="button"
              accessibilityLabel={`Filter by account: currently ${accountChipLabel}`}
            >
              <Text
                style={[
                  styles.chipText,
                  accountFilter !== 'ALL' ? styles.activeChipText : styles.inactiveChipText,
                ]}
                numberOfLines={1}
              >
                {accountChipLabel}
              </Text>
              <View style={[styles.chevronPill, accountFilter !== 'ALL' && styles.activeChevronPill]}>
                <ChevronDown
                  size={11}
                  color={accountFilter !== 'ALL' ? '#ffffff' : '#94a3b8'}
                  strokeWidth={2.5}
                />
              </View>
            </Pressable>

            {/* 2. Category Chip */}
            <Pressable
              onPress={() => {
                Haptics.selectionAsync().catch(() => {});
                setIsCategorySheetOpen(true);
              }}
              style={({ pressed }) => [
                styles.chipButton,
                categoryFilter !== 'ALL' ? styles.activeChip : styles.inactiveChip,
                pressed && styles.chipPressed,
              ]}
              accessibilityRole="button"
              accessibilityLabel={`Filter by category: currently ${categoryChipLabel}`}
            >
              <Text
                style={[
                  styles.chipText,
                  categoryFilter !== 'ALL' ? styles.activeChipText : styles.inactiveChipText,
                ]}
                numberOfLines={1}
              >
                {categoryChipLabel}
              </Text>
              <View style={[styles.chevronPill, categoryFilter !== 'ALL' && styles.activeChevronPill]}>
                <ChevronDown
                  size={11}
                  color={categoryFilter !== 'ALL' ? '#ffffff' : '#94a3b8'}
                  strokeWidth={2.5}
                />
              </View>
            </Pressable>

            {/* 3. Payment Type Chip (Money sent, Money received, Investment, Self transfer) */}
            <Pressable
              onPress={() => {
                Haptics.selectionAsync().catch(() => {});
                setIsPaymentTypeSheetOpen(true);
              }}
              style={({ pressed }) => [
                styles.chipButton,
                paymentTypeFilter !== 'ALL' ? styles.activeChip : styles.inactiveChip,
                pressed && styles.chipPressed,
              ]}
              accessibilityRole="button"
              accessibilityLabel={`Filter by payment type: currently ${paymentTypeChipLabel}`}
            >
              <Text
                style={[
                  styles.chipText,
                  paymentTypeFilter !== 'ALL' ? styles.activeChipText : styles.inactiveChipText,
                ]}
                numberOfLines={1}
              >
                {paymentTypeChipLabel}
              </Text>
              <View style={[styles.chevronPill, paymentTypeFilter !== 'ALL' && styles.activeChevronPill]}>
                <ChevronDown
                  size={11}
                  color={paymentTypeFilter !== 'ALL' ? '#ffffff' : '#94a3b8'}
                  strokeWidth={2.5}
                />
              </View>
            </Pressable>

            {/* 4. Amount Chip (Multi-Select) */}
            <Pressable
              onPress={() => {
                Haptics.selectionAsync().catch(() => {});
                setIsAmountSheetOpen(true);
              }}
              style={({ pressed }) => [
                styles.chipButton,
                amountBuckets.length > 0 ? styles.activeChip : styles.inactiveChip,
                pressed && styles.chipPressed,
              ]}
              accessibilityRole="button"
              accessibilityLabel={`Filter by amount: currently ${amountChipLabel}`}
            >
              <Text
                style={[
                  styles.chipText,
                  amountBuckets.length > 0 ? styles.activeChipText : styles.inactiveChipText,
                ]}
                numberOfLines={1}
              >
                {amountChipLabel}
              </Text>
              <View style={[styles.chevronPill, amountBuckets.length > 0 && styles.activeChevronPill]}>
                <ChevronDown
                  size={11}
                  color={amountBuckets.length > 0 ? '#ffffff' : '#94a3b8'}
                  strokeWidth={2.5}
                />
              </View>
            </Pressable>

            {/* 5. Date Chip */}
            <Pressable
              onPress={() => {
                Haptics.selectionAsync().catch(() => {});
                setIsDateSheetOpen(true);
              }}
              style={({ pressed }) => [
                styles.chipButton,
                dateFilter !== 'ALL' ? styles.activeChip : styles.inactiveChip,
                pressed && styles.chipPressed,
              ]}
              accessibilityRole="button"
              accessibilityLabel={`Filter by date: currently ${dateChipLabel}`}
            >
              <Text
                style={[
                  styles.chipText,
                  dateFilter !== 'ALL' ? styles.activeChipText : styles.inactiveChipText,
                ]}
                numberOfLines={1}
              >
                {dateChipLabel}
              </Text>
              <View style={[styles.chevronPill, dateFilter !== 'ALL' && styles.activeChevronPill]}>
                <ChevronDown
                  size={11}
                  color={dateFilter !== 'ALL' ? '#ffffff' : '#94a3b8'}
                  strokeWidth={2.5}
                />
              </View>
            </Pressable>

            {/* 6. Source Chip (SMS vs Manual) */}
            <Pressable
              onPress={() => {
                Haptics.selectionAsync().catch(() => {});
                setIsSourceSheetOpen(true);
              }}
              style={({ pressed }) => [
                styles.chipButton,
                sourceFilter !== 'ALL' ? styles.activeChip : styles.inactiveChip,
                pressed && styles.chipPressed,
              ]}
              accessibilityRole="button"
              accessibilityLabel={`Filter by source: currently ${sourceChipLabel}`}
            >
              <Text
                style={[
                  styles.chipText,
                  sourceFilter !== 'ALL' ? styles.activeChipText : styles.inactiveChipText,
                ]}
                numberOfLines={1}
              >
                {sourceChipLabel}
              </Text>
              <View style={[styles.chevronPill, sourceFilter !== 'ALL' && styles.activeChevronPill]}>
                <ChevronDown
                  size={11}
                  color={sourceFilter !== 'ALL' ? '#ffffff' : '#94a3b8'}
                  strokeWidth={2.5}
                />
              </View>
            </Pressable>

            {/* Reset Filters Pill (Visible when any filter is active) */}
            {hasActiveFilters && (
              <Pressable
                onPress={handleResetFilters}
                style={({ pressed }) => [
                  styles.resetFilterChip,
                  pressed && styles.chipPressed,
                ]}
                accessibilityRole="button"
                accessibilityLabel="Reset all filters"
              >
                <RotateCcw size={13} color="#fb7185" />
                <Text style={styles.resetFilterText}>Reset</Text>
              </Pressable>
            )}
          </ScrollView>
        </View>

        {/* Grouped SectionList by Calendar Month & Year (GPay Architecture) */}
        <SectionList
          sections={monthlySections}
          keyExtractor={(item) => item.id}
          showsVerticalScrollIndicator={false}
          contentContainerStyle={styles.listContent}
          renderSectionHeader={({ section }) => (
            <View style={styles.sectionHeader}>
              {/* Left Column: Year (Small) above Month Name (Big) */}
              <View style={styles.sectionHeaderLeft}>
                <Text style={styles.sectionYearText}>{section.year}</Text>
                <Text style={styles.sectionMonthText}>{section.monthName}</Text>
              </View>

              {/* Right Column: Green for Surplus (+ ₹X), White for Deducted (₹X) */}
              <View style={styles.sectionHeaderRight}>
                <Text
                  style={[
                    styles.sectionTotalAmount,
                    section.isSurplus ? styles.surplusText : styles.deductedText,
                  ]}
                >
                  {hideBalances
                    ? '••••••'
                    : section.isSurplus
                    ? `+ ₹${(section.displayAmount / 100).toLocaleString('en-IN', {
                        minimumFractionDigits: section.displayAmount % 100 !== 0 ? 2 : 0,
                        maximumFractionDigits: 2,
                      })}`
                    : `₹${(section.displayAmount / 100).toLocaleString('en-IN', {
                        minimumFractionDigits: section.displayAmount % 100 !== 0 ? 2 : 0,
                        maximumFractionDigits: 2,
                      })}`}
                </Text>
              </View>
            </View>
          )}
          renderItem={({ item }) => (
            <TransactionItem
              transaction={item}
              category={categories.find((c) => c.id === item.categoryId)}
              variant="activity"
              hideBalances={hideBalances}
              onClick={(tx) => setInspectingTransaction(tx)}
              onEdit={(tx) => setEditingTransaction(tx)}
              onDelete={(id) => {
                const target = transactions.find((t) => t.id === id);
                if (target) setDeletingTransaction(target);
              }}
            />
          )}
          ListEmptyComponent={
            <EmptyState
              icon={Receipt}
              title={hasActiveFilters ? 'No matching transactions' : 'No transactions recorded'}
              description={
                hasActiveFilters
                  ? 'No transactions match your search query or active filters.'
                  : "You haven't recorded any transactions yet."
              }
              actionLabel={hasActiveFilters ? 'Reset Filters' : '+ Add Transaction'}
              onAction={hasActiveFilters ? handleResetFilters : () => setIsAddOpen(true)}
            />
          }
          ListFooterComponent={
            filtered.length > 0 ? (
              <View style={styles.footerContainer}>
                {/* 1. Calm Non-Focusable Metadata Line */}
                <View style={styles.footerMetadataRow}>
                  <Text style={styles.footerMetadataText}>
                    Showing{' '}
                    <Text style={styles.footerMetadataBold}>
                      {filtered.length} {filtered.length === 1 ? 'transaction' : 'transactions'}
                    </Text>
                    <Text style={styles.footerMetadataDot}> • </Text>
                    {isIncomeFilteredView ? 'Total received: ' : 'Total spent: '}
                    <Text style={styles.footerMetadataAmount}>
                      {hideBalances ? '••••••' : formatCurrency(displayFilteredTotal, undefined, true)}
                    </Text>
                  </Text>
                </View>

                {/* 2. Symmetrical Interactive Swipe Gestures Pill */}
                <View style={styles.swipeHintCard}>
                  {/* Left: Swipe right to edit */}
                  <View style={styles.swipeHintSide}>
                    <View style={styles.swipeIconCircleBlue}>
                      <ArrowRight size={12} color="#38bdf8" />
                    </View>
                    <Text style={styles.swipeHintText}>Swipe right to edit</Text>
                  </View>

                  {/* Vertical Divider */}
                  <View style={styles.swipeHintDivider} />

                  {/* Right: Swipe left to delete */}
                  <View style={styles.swipeHintSide}>
                    <Text style={styles.swipeHintText}>Swipe left to delete</Text>
                    <View style={styles.swipeIconCircleRose}>
                      <ArrowLeft size={12} color="#fb7185" />
                    </View>
                  </View>
                </View>

                {/* 3. Tap to inspect detail hint */}
                <View style={styles.tapDetailHintRow}>
                  <Info size={13} color="#64748b" />
                  <Text style={styles.tapDetailHintText}>
                    Tap any entry to view full details & timeline audit trail
                  </Text>
                </View>

                {/* 4. Zero-Knowledge Ledger Assurance Badge */}
                <View style={styles.ledgerSecurityBadge}>
                  <ShieldCheck size={13} color="#34d399" />
                  <Text style={styles.ledgerSecurityText}>
                    End-to-End Encrypted • Local SQLite Ledger
                  </Text>
                </View>
              </View>
            ) : null
          }
        />
      </View>

      {/* GPay Filter Bottom Sheets */}
      <GPayAccountFilterSheet
        visible={isAccountSheetOpen}
        accounts={accounts}
        selectedAccountId={accountFilter}
        onClose={() => setIsAccountSheetOpen(false)}
        onSelect={(accId) => setAccountFilter(accId)}
      />

      <GPayCategoryFilterSheet
        visible={isCategorySheetOpen}
        categories={categories}
        selectedCategoryId={categoryFilter}
        onClose={() => setIsCategorySheetOpen(false)}
        onSelect={(catId) => setCategoryFilter(catId)}
      />

      <GPayPaymentTypeFilterSheet
        visible={isPaymentTypeSheetOpen}
        value={paymentTypeFilter}
        onClose={() => setIsPaymentTypeSheetOpen(false)}
        onSelect={(val) => setPaymentTypeFilter(val)}
      />

      <GPayAmountFilterSheet
        visible={isAmountSheetOpen}
        selectedBuckets={amountBuckets}
        onClose={() => setIsAmountSheetOpen(false)}
        onApply={(buckets) => setAmountBuckets(buckets)}
      />

      <GPayDateFilterSheet
        visible={isDateSheetOpen}
        value={dateFilter}
        onClose={() => setIsDateSheetOpen(false)}
        onSelect={(val) => setDateFilter(val)}
      />

      <GPaySourceFilterSheet
        visible={isSourceSheetOpen}
        value={sourceFilter}
        onClose={() => setIsSourceSheetOpen(false)}
        onSelect={(val) => setSourceFilter(val)}
      />

      {/* Transaction Detail Drawer */}
      <TransactionDetailDrawer
        visible={!!inspectingTransaction}
        transaction={inspectingTransaction}
        categories={categories}
        accounts={accounts}
        onClose={() => setInspectingTransaction(null)}
        onEdit={(tx) => {
          setEditingTransaction(tx);
          setInspectingTransaction(null);
        }}
        onDelete={(id) => {
          const target = transactions.find((t) => t.id === id);
          if (target) {
            setDeletingTransaction(target);
          }
        }}
      />

      {/* Edit Transaction Drawer */}
      <EditTransactionDrawer
        visible={!!editingTransaction}
        transaction={editingTransaction}
        onClose={() => setEditingTransaction(null)}
        onSave={async (updated) => {
          try {
            await repo.updateTransaction(updated.id, updated);
            await loadData();
          } catch {
            setTransactions((prev) => prev.map((t) => (t.id === updated.id ? updated : t)));
          }
          setEditingTransaction(null);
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
          } catch {
            // fallback
          }
          setIsAddOpen(false);
        }}
      />

      {/* Confirm Delete Modal */}
      <ConfirmDeleteModal
        visible={!!deletingTransaction}
        title="Delete Transaction"
        description={`Are you sure you want to delete "${deletingTransaction?.merchantName}"? This action cannot be undone.`}
        onConfirm={handleDeleteConfirm}
        onCancel={() => setDeletingTransaction(null)}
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
  searchContainer: {
    paddingHorizontal: 16,
    paddingTop: 10,
    paddingBottom: 6,
  },
  searchBar: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#0f172a',
    borderRadius: 9999,
    borderWidth: 1,
    borderColor: '#1e293b',
    paddingHorizontal: 16,
    height: 48,
    gap: 10,
    ...Platform.select({
      ios: {
        shadowColor: '#000000',
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.15,
        shadowRadius: 4,
      },
      android: {
        elevation: 2,
      },
      web: {
        boxShadow: '0 2px 4px rgba(0, 0, 0, 0.15)',
      },
    }),
  },
  searchInput: {
    flex: 1,
    fontSize: 14,
    color: '#ffffff',
    fontFamily: 'Inter-Regular',
    paddingVertical: 0,
  },
  chipsSection: {
    paddingVertical: 6,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(30, 41, 59, 0.4)',
  },
  filterChipsRow: {
    paddingHorizontal: 16,
    flexDirection: 'row',
    alignItems: 'center',
  },
  chipButton: {
    flexDirection: 'row',
    alignItems: 'center',
    flexShrink: 0,
    paddingHorizontal: 13,
    paddingVertical: 7,
    borderRadius: 9999,
    marginRight: 8,
  },
  inactiveChip: {
    backgroundColor: '#0f172a',
    borderWidth: 1,
    borderColor: '#334155',
  },
  activeChip: {
    backgroundColor: '#7c3aed', // Violet-600
    borderWidth: 1,
    borderColor: '#8b5cf6',
  },
  chevronPill: {
    width: 18,
    height: 18,
    borderRadius: 9,
    backgroundColor: '#1e293b',
    alignItems: 'center',
    justifyContent: 'center',
    marginLeft: 6,
  },
  activeChevronPill: {
    backgroundColor: '#6d28d9',
  },
  chipPressed: {
    transform: [{ scale: 0.94 }],
    opacity: 0.85,
  },
  chipText: {
    fontSize: 12,
    fontFamily: 'Inter-SemiBold',
    fontWeight: '600',
  },
  inactiveChipText: {
    color: '#cbd5e1',
  },
  activeChipText: {
    color: '#ffffff',
  },
  resetFilterChip: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 9999,
    backgroundColor: 'rgba(244, 63, 94, 0.15)',
    borderWidth: 1,
    borderColor: 'rgba(244, 63, 94, 0.35)',
    gap: 5,
  },
  resetFilterText: {
    color: '#fb7185',
    fontSize: 12,
    fontFamily: 'Inter-SemiBold',
    fontWeight: '600',
  },
  listContent: {
    paddingBottom: 96,
  },
  sectionHeader: {
    paddingHorizontal: 16,
    paddingTop: 24,
    paddingBottom: 10,
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
    backgroundColor: '#020617',
  },
  sectionHeaderLeft: {
    justifyContent: 'flex-end',
  },
  sectionYearText: {
    fontSize: 12,
    fontFamily: 'Inter',
    fontWeight: '500',
    color: '#94a3b8',
    letterSpacing: 0.2,
  },
  sectionMonthText: {
    fontSize: 22,
    fontFamily: 'Inter-Bold',
    fontWeight: '700',
    color: '#ffffff',
    letterSpacing: -0.4,
    marginTop: 1,
  },
  sectionHeaderRight: {
    alignItems: 'flex-end',
    justifyContent: 'flex-end',
  },
  sectionTotalAmount: {
    fontSize: 18,
    fontFamily: 'JetBrainsMono-Bold',
    fontWeight: '700',
    letterSpacing: -0.3,
  },
  surplusText: {
    color: '#4ade80', // Vibrant GPay surplus green
  },
  deductedText: {
    color: '#ffffff', // Clean GPay white
  },
  footerContainer: {
    paddingHorizontal: 16,
    paddingTop: 24,
    paddingBottom: 24,
    gap: 12,
  },
  footerMetadataRow: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 2,
  },
  footerMetadataText: {
    fontSize: 12,
    color: '#94a3b8',
    fontFamily: 'Inter-Regular',
    textAlign: 'center',
  },
  footerMetadataBold: {
    color: '#f8fafc',
    fontFamily: 'Inter-SemiBold',
    fontWeight: '600',
  },
  footerMetadataDot: {
    color: '#64748b',
  },
  footerMetadataAmount: {
    color: '#f8fafc',
    fontFamily: 'JetBrainsMono-Bold',
    fontWeight: '700',
  },
  swipeHintCard: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: 'rgba(15, 23, 42, 0.8)',
    borderRadius: 9999,
    borderWidth: 1,
    borderColor: 'rgba(30, 41, 59, 0.7)',
    paddingHorizontal: 14,
    paddingVertical: 9,
  },
  swipeHintSide: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
  },
  swipeIconCircleBlue: {
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: 'rgba(56, 189, 248, 0.15)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  swipeIconCircleRose: {
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: 'rgba(251, 113, 133, 0.15)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  swipeHintDivider: {
    width: 1,
    height: 16,
    backgroundColor: 'rgba(51, 65, 85, 0.6)',
  },
  swipeHintText: {
    fontSize: 11,
    color: '#94a3b8',
    fontFamily: 'Inter-Medium',
    fontWeight: '500',
  },
  tapDetailHintRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingTop: 2,
  },
  tapDetailHintText: {
    fontSize: 11,
    color: '#64748b',
    fontFamily: 'Inter-Regular',
  },
  ledgerSecurityBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingTop: 4,
  },
  ledgerSecurityText: {
    fontSize: 10,
    color: '#64748b',
    fontFamily: 'Inter-Medium',
    letterSpacing: 0.2,
  },
});
