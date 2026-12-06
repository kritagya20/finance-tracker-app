import React, { useState, useMemo, useEffect, useCallback, useRef } from 'react';
import {
  View,
  Text,
  TextInput,
  SafeAreaView,
  SectionList,
  Pressable,
  TouchableOpacity,
  ScrollView,
  ActivityIndicator,
  RefreshControl,
  Platform,
  StyleSheet,
} from 'react-native';
import * as Haptics from 'expo-haptics';
import { router, useFocusEffect } from 'expo-router';
import {
  Search,
  Download,
  Upload,
  X,
  ChevronDown,
  Receipt,
  RotateCcw,
  ArrowRight,
  ShieldCheck,
  Info,
  Users,
} from '../../components/icons';
import { Transaction, Category, Account, SplitContact } from '@/domain/models/types';
import { formatCurrency } from '@/domain/engine/moneyUtils';
import {
  getEffectiveExpenseAmount,
  getEffectiveIncomeAmount,
} from '@/domain/engine/splitUtils';
import {
  buildMonthlySectionsFromFeed,
  datePresetToIsoRange,
  mergeTransactionPages,
} from '@/domain/engine/feedUtils';
import { formatDateDDMMYYYY } from '@/domain/engine/dateUtils';
import { getCategoryById } from '@/domain/engine/categories';
import { TransactionItem } from '../../components/common/TransactionItem';
import { SplitsLedgerDrawer } from '../../components/splits/SplitsLedgerDrawer';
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
import { CsvImportModal } from '../../components/activity/CsvImportModal';
import { ConfirmDeleteModal } from '../../components/common/ConfirmDeleteModal';
import { EmptyState } from '../../components/common/EmptyState';
import { FinanceService } from '@/services/FinanceService';
import {
  MonthlyTransactionTotal,
  TransactionFeedFilter,
} from '@/services/contracts/IFinanceRepository';
import { useTheme } from '../../context/ThemeContext';
import { usePrivacy } from '../../context/PrivacyContext';

const ACTIVITY_PAGE_SIZE = 25;

export default function ActivityScreen() {
  const { colors, isDark } = useTheme();
  const { hideBalances } = usePrivacy();
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [monthlyTotals, setMonthlyTotals] = useState<MonthlyTransactionTotal[]>([]);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [hasMore, setHasMore] = useState(false);
  const [isInitialLoading, setIsInitialLoading] = useState(true);
  const [isLoadingMore, setIsLoadingMore] = useState(false);
  const [isRefreshing, setIsRefreshing] = useState(false);

  const [categories, setCategories] = useState<Category[]>([]);
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [splitContacts, setSplitContacts] = useState<SplitContact[]>([]);
  const [openSplitsBalance, setOpenSplitsBalance] = useState(0);
  const [splitsTransactions, setSplitsTransactions] = useState<Transaction[] | null>(null);

  // Modals & Drawers
  const [inspectingTransaction, setInspectingTransaction] = useState<Transaction | null>(null);
  const [editingTransaction, setEditingTransaction] = useState<Transaction | null>(null);
  const [deletingTransaction, setDeletingTransaction] = useState<Transaction | null>(null);
  const [isAddOpen, setIsAddOpen] = useState(false);
  const [isCsvImportOpen, setIsCsvImportOpen] = useState(false);
  const [isSplitsOpen, setIsSplitsOpen] = useState(false);
  const [splitsContactId, setSplitsContactId] = useState<string | null>(null);
  const [detailReturnContactId, setDetailReturnContactId] = useState<string | null>(null);
  const [editReturnTx, setEditReturnTx] = useState<Transaction | null>(null);

  // GPay Filters State pushed down to server cursor query
  const [searchQuery, setSearchQuery] = useState('');
  const [debouncedQuery, setDebouncedQuery] = useState('');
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

  const repo = useMemo(() => FinanceService.getRepo(), []);
  const feedRequestSeqRef = useRef(0);
  const isFetchingMoreRef = useRef(false);

  // Debounce search text cleanly (280ms) before firing server keyset query
  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedQuery(searchQuery.trim());
    }, 280);
    return () => clearTimeout(timer);
  }, [searchQuery]);

  const buildFeedFilter = useCallback(
    (cursor?: string | null, includeTotals = false): TransactionFeedFilter => {
      const range = datePresetToIsoRange(dateFilter);
      let mappedType: TransactionFeedFilter['type'];
      let investmentOnly = false;
      if (paymentTypeFilter === 'MONEY_SENT') mappedType = 'EXPENSE';
      else if (paymentTypeFilter === 'MONEY_RECEIVED') mappedType = 'INCOME';
      else if (paymentTypeFilter === 'SELF_TRANSFER') mappedType = 'TRANSFER';
      else if (paymentTypeFilter === 'INVESTMENT') investmentOnly = true;

      return {
        limit: ACTIVITY_PAGE_SIZE,
        cursor: cursor ?? undefined,
        includeTotals,
        tzOffsetMinutes: -new Date().getTimezoneOffset(),
        query: debouncedQuery || undefined,
        accountId: accountFilter !== 'ALL' ? accountFilter : undefined,
        categoryId: categoryFilter !== 'ALL' ? categoryFilter : undefined,
        source: sourceFilter !== 'ALL' ? sourceFilter : undefined,
        type: mappedType,
        investmentOnly,
        startDate: range.startDate,
        endDate: range.endDate,
        amountBuckets: amountBuckets.length > 0 ? amountBuckets : undefined,
      };
    },
    [
      debouncedQuery,
      accountFilter,
      categoryFilter,
      dateFilter,
      amountBuckets,
      paymentTypeFilter,
      sourceFilter,
    ]
  );

  const loadMetaData = useCallback(async () => {
    const [sumRes, catRes, accRes, contactRes] = await Promise.allSettled([
      repo.getSummary(),
      repo.getCategories(),
      repo.getAccounts(),
      repo.getSplitContacts(),
    ]);
    if (sumRes.status === 'fulfilled' && sumRes.value) {
      const owed = sumRes.value.totalOwedToYou ?? 0;
      const owe = sumRes.value.totalYouOwe ?? 0;
      setOpenSplitsBalance(owed - owe);
    }
    if (catRes.status === 'fulfilled' && catRes.value) setCategories(catRes.value);
    if (accRes.status === 'fulfilled' && accRes.value) setAccounts(accRes.value);
    if (contactRes.status === 'fulfilled' && contactRes.value) setSplitContacts(contactRes.value);
  }, [repo]);

  const fetchFirstFeedPage = useCallback(async () => {
    const seq = ++feedRequestSeqRef.current;
    isFetchingMoreRef.current = false;
    setIsLoadingMore(false);
    try {
      const page = await repo.getTransactionsPage(buildFeedFilter(null, true));
      if (seq !== feedRequestSeqRef.current) return;
      setTransactions(mergeTransactionPages([], page.transactions));
      setMonthlyTotals(page.monthlyTotals);
      setNextCursor(page.nextCursor);
      setHasMore(page.hasMore);
    } finally {
      if (seq === feedRequestSeqRef.current) {
        setIsInitialLoading(false);
        setIsRefreshing(false);
      }
    }
  }, [repo, buildFeedFilter]);

  const loadNextFeedPage = useCallback(async () => {
    if (!hasMore || !nextCursor || isFetchingMoreRef.current) return;
    isFetchingMoreRef.current = true;
    setIsLoadingMore(true);
    const seq = feedRequestSeqRef.current;
    try {
      const page = await repo.getTransactionsPage(buildFeedFilter(nextCursor, false));
      if (seq !== feedRequestSeqRef.current) return;
      setTransactions((prev) => mergeTransactionPages(prev, page.transactions));
      setNextCursor(page.nextCursor);
      setHasMore(page.hasMore);
    } finally {
      isFetchingMoreRef.current = false;
      setIsLoadingMore(false);
    }
  }, [hasMore, nextCursor, repo, buildFeedFilter]);

  const loadSplitsDataset = useCallback(async () => {
    try {
      const all = await repo.getTransactions({ limit: 500 });
      setSplitsTransactions(all);
    } catch {
      // Fallback to already-loaded pages
    }
  }, [repo]);

  const loadData = useCallback(async () => {
    await Promise.all([loadMetaData(), fetchFirstFeedPage()]);
    if (isSplitsOpen) {
      await loadSplitsDataset();
    }
  }, [loadMetaData, fetchFirstFeedPage, isSplitsOpen, loadSplitsDataset]);

  useEffect(() => {
    loadMetaData();
  }, [loadMetaData]);

  useEffect(() => {
    fetchFirstFeedPage();
  }, [fetchFirstFeedPage]);

  useFocusEffect(
    useCallback(() => {
      loadData();
    }, [loadData])
  );

  useEffect(() => {
    if ((isSplitsOpen || isCsvImportOpen) && splitsTransactions === null) {
      loadSplitsDataset();
    }
  }, [isSplitsOpen, isCsvImportOpen, splitsTransactions, loadSplitsDataset]);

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
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => { });
    setSearchQuery('');
    setDebouncedQuery('');
    setAccountFilter('ALL');
    setCategoryFilter('ALL');
    setDateFilter('ALL');
    setAmountBuckets([]);
    setPaymentTypeFilter('ALL');
    setSourceFilter('ALL');
  };

  const filtered = transactions;

  // Group paginated transactions cleanly into Month & Year sections using authoritative server totals
  const monthlySections = useMemo(
    () => buildMonthlySectionsFromFeed(transactions, monthlyTotals, paymentTypeFilter),
    [transactions, monthlyTotals, paymentTypeFilter]
  );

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
      if (amountBuckets[0] === '2000_TO_5000') return '₹2,000 - ₹5,000';
      if (amountBuckets[0] === 'ABOVE_5000') return 'Above ₹5,000';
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
    if (monthlyTotals.length > 0) {
      return monthlyTotals.reduce((sum, m) => sum + m.totalExpense, 0);
    }
    return filtered
      .filter((t) => t.type === 'EXPENSE')
      .reduce((sum, t) => sum + getEffectiveExpenseAmount(t), 0);
  }, [monthlyTotals, filtered]);

  const totalFilteredIncome = useMemo(() => {
    if (monthlyTotals.length > 0) {
      return monthlyTotals.reduce((sum, m) => sum + m.totalIncome, 0);
    }
    return filtered
      .filter((t) => t.type === 'INCOME')
      .reduce((sum, t) => sum + getEffectiveIncomeAmount(t), 0);
  }, [monthlyTotals, filtered]);

  const totalMatchingCount = useMemo(() => {
    if (monthlyTotals.length > 0) {
      return monthlyTotals.reduce((sum, m) => sum + m.transactionCount, 0);
    }
    return filtered.length;
  }, [monthlyTotals, filtered.length]);

  const isIncomeFilteredView = paymentTypeFilter === 'MONEY_RECEIVED';
  const displayFilteredTotal = isIncomeFilteredView ? totalFilteredIncome : totalFilteredExpense;

  const exportRangeProps = useMemo(() => {
    const pad = (n: number) => String(n).padStart(2, '0');
    const ymd = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
    const now = new Date();
    if (dateFilter === 'THIS_MONTH') return { initialPreset: 'THIS_MONTH' as const };
    if (dateFilter === 'LAST_3_MONTHS') return { initialPreset: 'LAST_3_MONTHS' as const };
    if (dateFilter === 'LAST_30_DAYS') {
      const start = new Date(now);
      start.setDate(start.getDate() - 29);
      return { initialPreset: 'CUSTOM' as const, initialStartDate: ymd(start), initialEndDate: ymd(now) };
    }
    if (dateFilter === 'LAST_6_MONTHS') {
      const start = new Date(now.getFullYear(), now.getMonth() - 5, 1);
      return { initialPreset: 'CUSTOM' as const, initialStartDate: ymd(start), initialEndDate: ymd(now) };
    }
    if (dateFilter === 'THIS_YEAR') {
      const start = new Date(now.getFullYear(), 0, 1);
      return { initialPreset: 'CUSTOM' as const, initialStartDate: ymd(start), initialEndDate: ymd(now) };
    }
    return { initialPreset: 'THIS_MONTH' as const };
  }, [dateFilter]);

  const mappedExportType = useMemo(() => {
    if (paymentTypeFilter === 'MONEY_SENT') return 'EXPENSE' as const;
    if (paymentTypeFilter === 'MONEY_RECEIVED') return 'INCOME' as const;
    if (paymentTypeFilter === 'SELF_TRANSFER') return 'TRANSFER' as const;
    return 'ALL' as const;
  }, [paymentTypeFilter]);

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
    <SafeAreaView style={[styles.safeArea, { backgroundColor: colors.bgApp }]}>
      <View style={[styles.appContainer, { backgroundColor: colors.bgApp }]}>
        {/* Top Search Bar (GPay Styled Pill) */}
        <View style={styles.searchContainer}>
          <View style={[styles.searchBar, { backgroundColor: colors.bgCard, borderColor: colors.border }]}>
            <Search size={18} color={colors.textSecondary} />
            <TextInput
              style={[styles.searchInput, { color: colors.textPrimary }]}
              placeholder="Search transactions, notes, categories"
              placeholderTextColor={colors.textMuted}
              value={searchQuery}
              onChangeText={setSearchQuery}
              clearButtonMode="while-editing"
            />
            {searchQuery.trim().length > 0 ? (
              <Pressable
                onPress={() => setSearchQuery('')}
                style={{ backgroundColor: colors.bgCardSubtle }}
                className="size-7 rounded-full items-center justify-center active:scale-90"
                hitSlop={6}
              >
                <X size={14} color={colors.textSecondary} />
              </Pressable>
            ) : (
              <View className="flex-row items-center gap-x-1.5">
                <Pressable
                  onPress={() => setIsCsvImportOpen(true)}
                  style={{ backgroundColor: colors.bgCardSubtle }}
                  className="size-8 rounded-full items-center justify-center active:scale-95"
                  hitSlop={6}
                  accessibilityLabel="Import Bank CSV Statement"
                >
                  <Upload size={15} color={colors.textSecondary} />
                </Pressable>
                <Pressable
                  onPress={() => {
                    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
                    router.push({
                      pathname: '/(tabs)/profile/reports',
                      params: {
                        preset: exportRangeProps.initialPreset,
                        ...(exportRangeProps.initialStartDate ? { startDate: exportRangeProps.initialStartDate } : {}),
                        ...(exportRangeProps.initialEndDate ? { endDate: exportRangeProps.initialEndDate } : {}),
                        ...(mappedExportType !== 'ALL' ? { type: mappedExportType } : {}),
                        ...(categoryFilter !== 'ALL' ? { categoryId: categoryFilter } : {}),
                        ...(accountFilter !== 'ALL' ? { accountId: accountFilter } : {}),
                        ...(sourceFilter !== 'ALL' ? { source: sourceFilter } : {}),
                        ...(searchQuery.trim() ? { q: searchQuery.trim() } : {}),
                      },
                    });
                  }}
                  style={{ backgroundColor: colors.bgCardSubtle }}
                  className="size-8 rounded-full items-center justify-center active:scale-95"
                  hitSlop={6}
                  accessibilityLabel="Download Financial Statement"
                >
                  <Download size={16} color={colors.textSecondary} />
                </Pressable>
              </View>
            )}
          </View>
        </View>

        {/* Filter Chips Horizontal Row (Native Mobile Standard) */}
        <View style={[styles.chipsSection, { borderColor: colors.borderDivider }]}>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            style={styles.chipsScrollView}
            contentContainerStyle={styles.filterChipsRow}
          >
            {/* 0. Quick Splits & Settle Up Chip */}
            <TouchableOpacity
              onPress={() => {
                Haptics.selectionAsync().catch(() => { });
                setSplitsContactId(null);
                setIsSplitsOpen(true);
              }}
              activeOpacity={0.8}
              style={[
                styles.chipButton,
                openSplitsBalance !== 0
                  ? { backgroundColor: colors.primaryBg, borderColor: colors.primaryBorder }
                  : [styles.inactiveChip, { backgroundColor: colors.bgCard, borderColor: colors.border }],
              ]}
              accessibilityRole="button"
              accessibilityLabel="Open Shared Splits and Settlements"
            >
              <Users
                size={13}
                color={openSplitsBalance !== 0 ? colors.primaryLight : colors.textSecondary}
              />
              <Text
                style={[
                  styles.chipText,
                  {
                    color: openSplitsBalance !== 0 ? colors.primaryLight : colors.textPrimary,
                    marginLeft: 5,
                  },
                ]}
                numberOfLines={1}
              >
                {openSplitsBalance > 0
                  ? `Splits · +${hideBalances ? '••' : formatCurrency(openSplitsBalance, 'INR', 'auto')}`
                  : openSplitsBalance < 0
                  ? `Splits · −${hideBalances ? '••' : formatCurrency(Math.abs(openSplitsBalance), 'INR', 'auto')}`
                  : 'Splits'}
              </Text>
            </TouchableOpacity>

            {/* 1. Account Chip */}
            <TouchableOpacity
              onPress={() => {
                Haptics.selectionAsync().catch(() => { });
                setIsAccountSheetOpen(true);
              }}
              activeOpacity={0.8}
              style={[
                styles.chipButton,
                accountFilter !== 'ALL' ? styles.activeChip : [styles.inactiveChip, { backgroundColor: colors.bgCard, borderColor: colors.border }],
              ]}
              accessibilityRole="button"
              accessibilityLabel={`Filter by account: currently ${accountChipLabel}`}
            >
              <Text
                style={[
                  styles.chipText,
                  accountFilter !== 'ALL' ? styles.activeChipText : [styles.inactiveChipText, { color: colors.textPrimary }],
                ]}
                numberOfLines={1}
              >
                {accountChipLabel}
              </Text>
              <View style={styles.chevronWrapper}>
                <ChevronDown
                  size={12}
                  color={accountFilter !== 'ALL' ? '#ffffff' : colors.textSecondary}
                  strokeWidth={2.4}
                />
              </View>
            </TouchableOpacity>

            {/* 2. Category Chip */}
            <TouchableOpacity
              onPress={() => {
                Haptics.selectionAsync().catch(() => { });
                setIsCategorySheetOpen(true);
              }}
              activeOpacity={0.8}
              style={[
                styles.chipButton,
                categoryFilter !== 'ALL' ? styles.activeChip : [styles.inactiveChip, { backgroundColor: colors.bgCard, borderColor: colors.border }],
              ]}
              accessibilityRole="button"
              accessibilityLabel={`Filter by category: currently ${categoryChipLabel}`}
            >
              <Text
                style={[
                  styles.chipText,
                  categoryFilter !== 'ALL' ? styles.activeChipText : [styles.inactiveChipText, { color: colors.textPrimary }],
                ]}
                numberOfLines={1}
              >
                {categoryChipLabel}
              </Text>
              <View style={styles.chevronWrapper}>
                <ChevronDown
                  size={12}
                  color={categoryFilter !== 'ALL' ? '#ffffff' : colors.textSecondary}
                  strokeWidth={2.4}
                />
              </View>
            </TouchableOpacity>

            {/* 3. Payment Type Chip (Money sent, Money received, Investment, Self transfer) */}
            <TouchableOpacity
              onPress={() => {
                Haptics.selectionAsync().catch(() => { });
                setIsPaymentTypeSheetOpen(true);
              }}
              activeOpacity={0.8}
              style={[
                styles.chipButton,
                paymentTypeFilter !== 'ALL' ? styles.activeChip : [styles.inactiveChip, { backgroundColor: colors.bgCard, borderColor: colors.border }],
              ]}
              accessibilityRole="button"
              accessibilityLabel={`Filter by payment type: currently ${paymentTypeChipLabel}`}
            >
              <Text
                style={[
                  styles.chipText,
                  paymentTypeFilter !== 'ALL' ? styles.activeChipText : [styles.inactiveChipText, { color: colors.textPrimary }],
                ]}
                numberOfLines={1}
              >
                {paymentTypeChipLabel}
              </Text>
              <View style={styles.chevronWrapper}>
                <ChevronDown
                  size={12}
                  color={paymentTypeFilter !== 'ALL' ? '#ffffff' : colors.textSecondary}
                  strokeWidth={2.4}
                />
              </View>
            </TouchableOpacity>

            {/* 4. Amount Chip (Multi-Select) */}
            <TouchableOpacity
              onPress={() => {
                Haptics.selectionAsync().catch(() => { });
                setIsAmountSheetOpen(true);
              }}
              activeOpacity={0.8}
              style={[
                styles.chipButton,
                amountBuckets.length > 0 ? styles.activeChip : [styles.inactiveChip, { backgroundColor: colors.bgCard, borderColor: colors.border }],
              ]}
              accessibilityRole="button"
              accessibilityLabel={`Filter by amount: currently ${amountChipLabel}`}
            >
              <Text
                style={[
                  styles.chipText,
                  amountBuckets.length > 0 ? styles.activeChipText : [styles.inactiveChipText, { color: colors.textPrimary }],
                ]}
                numberOfLines={1}
              >
                {amountChipLabel}
              </Text>
              <View style={styles.chevronWrapper}>
                <ChevronDown
                  size={12}
                  color={amountBuckets.length > 0 ? '#ffffff' : colors.textSecondary}
                  strokeWidth={2.4}
                />
              </View>
            </TouchableOpacity>

            {/* 5. Date Chip */}
            <TouchableOpacity
              onPress={() => {
                Haptics.selectionAsync().catch(() => { });
                setIsDateSheetOpen(true);
              }}
              activeOpacity={0.8}
              style={[
                styles.chipButton,
                dateFilter !== 'ALL' ? styles.activeChip : [styles.inactiveChip, { backgroundColor: colors.bgCard, borderColor: colors.border }],
              ]}
              accessibilityRole="button"
              accessibilityLabel={`Filter by date: currently ${dateChipLabel}`}
            >
              <Text
                style={[
                  styles.chipText,
                  dateFilter !== 'ALL' ? styles.activeChipText : [styles.inactiveChipText, { color: colors.textPrimary }],
                ]}
                numberOfLines={1}
              >
                {dateChipLabel}
              </Text>
              <View style={styles.chevronWrapper}>
                <ChevronDown
                  size={12}
                  color={dateFilter !== 'ALL' ? '#ffffff' : colors.textSecondary}
                  strokeWidth={2.4}
                />
              </View>
            </TouchableOpacity>

            {/* 6. Source Chip (SMS vs Manual) */}
            <TouchableOpacity
              onPress={() => {
                Haptics.selectionAsync().catch(() => { });
                setIsSourceSheetOpen(true);
              }}
              activeOpacity={0.8}
              style={[
                styles.chipButton,
                sourceFilter !== 'ALL' ? styles.activeChip : [styles.inactiveChip, { backgroundColor: colors.bgCard, borderColor: colors.border }],
              ]}
              accessibilityRole="button"
              accessibilityLabel={`Filter by source: currently ${sourceChipLabel}`}
            >
              <Text
                style={[
                  styles.chipText,
                  sourceFilter !== 'ALL' ? styles.activeChipText : [styles.inactiveChipText, { color: colors.textPrimary }],
                ]}
                numberOfLines={1}
              >
                {sourceChipLabel}
              </Text>
              <View style={styles.chevronWrapper}>
                <ChevronDown
                  size={12}
                  color={sourceFilter !== 'ALL' ? '#ffffff' : colors.textSecondary}
                  strokeWidth={2.4}
                />
              </View>
            </TouchableOpacity>

            {/* Reset Filters Pill (Visible when any filter is active) */}
            {hasActiveFilters && (
              <TouchableOpacity
                onPress={handleResetFilters}
                activeOpacity={0.8}
                style={styles.resetFilterChip}
                accessibilityRole="button"
                accessibilityLabel="Reset all filters"
              >
                <RotateCcw size={13} color="#fb7185" />
                <Text style={styles.resetFilterText}>Reset</Text>
              </TouchableOpacity>
            )}
          </ScrollView>
        </View>

        {/* Grouped SectionList by Calendar Month & Year (Cursor Infinite Scroll) */}
        <SectionList
          sections={monthlySections}
          keyExtractor={(item) => item.id}
          showsVerticalScrollIndicator={false}
          contentContainerStyle={styles.listContent}
          initialNumToRender={16}
          maxToRenderPerBatch={15}
          windowSize={7}
          removeClippedSubviews={Platform.OS !== 'web'}
          onEndReached={loadNextFeedPage}
          onEndReachedThreshold={0.4}
          refreshControl={
            <RefreshControl
              refreshing={isRefreshing}
              onRefresh={() => {
                setIsRefreshing(true);
                loadData();
              }}
              tintColor="#8b5cf6"
              colors={['#8b5cf6']}
            />
          }
          renderSectionHeader={({ section }) => (
            <View style={[styles.sectionHeader, { backgroundColor: colors.bgApp }]}>
              {/* Left Column: Year (Small) above Month Name (Big) */}
              <View style={styles.sectionHeaderLeft}>
                <Text style={[styles.sectionYearText, { color: colors.textSecondary }]}>{section.year}</Text>
                <Text style={[styles.sectionMonthText, { color: colors.textPrimary }]}>{section.monthName}</Text>
              </View>

              {/* Right Column: Green for Surplus (+ ₹X), White for Deducted (₹X) */}
              <View style={styles.sectionHeaderRight}>
                <Text
                  style={[
                    styles.sectionTotalAmount,
                    section.isSurplus ? styles.surplusText : [styles.deductedText, { color: colors.textPrimary }],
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
            isInitialLoading ? (
              <View className="py-12 items-center justify-center gap-y-2">
                <ActivityIndicator size="small" color={colors.primaryLight || colors.primary} />
                <Text style={{ color: colors.textSecondary }} className="text-xs font-sans">
                  Loading transactions...
                </Text>
              </View>
            ) : (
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
            )
          }
          ListFooterComponent={
            filtered.length > 0 ? (
              <View style={styles.footerContainer}>
                {isLoadingMore ? (
                  <View className="flex-row items-center justify-center gap-x-2 py-2">
                    <ActivityIndicator size="small" color={colors.primaryLight || colors.primary} />
                    <Text style={{ color: colors.textSecondary }} className="text-xs font-sans">
                      Loading more records...
                    </Text>
                  </View>
                ) : (
                  <View style={styles.footerMetadataRow}>
                    <Text style={[styles.footerMetadataText, { color: colors.textSecondary }]}>
                      Showing{' '}
                      <Text style={[styles.footerMetadataBold, { color: colors.textPrimary }]}>
                        {hasMore
                          ? `${filtered.length} of ${totalMatchingCount}`
                          : `${filtered.length}`}{' '}
                        {totalMatchingCount === 1 ? 'transaction' : 'transactions'}
                      </Text>
                      <Text style={styles.footerMetadataDot}> • </Text>
                      {isIncomeFilteredView ? 'Total received: ' : 'Total spent: '}
                      <Text style={[styles.footerMetadataAmount, { color: colors.textPrimary }]}>
                        {hideBalances ? '••••••' : formatCurrency(displayFilteredTotal, undefined, true)}
                      </Text>
                    </Text>
                  </View>
                )}


                {/* 3. Tap to inspect detail hint */}
                <View style={styles.tapDetailHintRow}>
                  <Info size={13} color="#64748b" />
                  <Text style={styles.tapDetailHintText}>
                    Tap any entry to view full details & timeline audit trail
                  </Text>
                </View>

                {/* 4. Zero-Knowledge Ledger Assurance Badge */}
                <View style={styles.ledgerSecurityBadge}>
                  <Text style={styles.ledgerSecurityText}>
                    • Swipe left to delete
                    •  Swipe right to edit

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
        showBack={detailReturnContactId !== null}
        onBack={() => {
          const cid = detailReturnContactId;
          setInspectingTransaction(null);
          setDetailReturnContactId(null);
          setSplitsContactId(cid);
          setIsSplitsOpen(true);
        }}
        onClose={() => {
          setDetailReturnContactId(null);
          setInspectingTransaction(null);
        }}
        onEdit={(tx) => {
          setEditReturnTx(tx);
          setEditingTransaction(tx);
          setInspectingTransaction(null);
        }}
        onDelete={(id) => {
          const target = transactions.find((t) => t.id === id);
          if (target) {
            setDeletingTransaction(target);
          }
        }}
        onTransactionUpdated={loadData}
        onOpenSplitsLedger={(cid) => {
          setInspectingTransaction(null);
          setSplitsContactId(cid);
          setIsSplitsOpen(true);
        }}
      />

      {/* Shared Splits & Settle Up Ledger */}
      <SplitsLedgerDrawer
        visible={isSplitsOpen}
        onClose={() => setIsSplitsOpen(false)}
        transactions={splitsTransactions ?? transactions}
        contacts={splitContacts}
        accounts={accounts}
        initialContactId={splitsContactId}
        onSettle={async (payload) => {
          await repo.settleContactBalance(payload);
          await loadSplitsDataset();
          await loadData();
        }}
        onAddContact={async (name) => {
          const created = await repo.addSplitContact({ name });
          await loadMetaData();
          return created;
        }}
        onRenameContact={async (id, name) => {
          await repo.updateSplitContact(id, { name });
          await loadMetaData();
        }}
        onSelectTransaction={(tx, contactId) => {
          setIsSplitsOpen(false);
          setDetailReturnContactId(contactId ?? '');
          setInspectingTransaction(tx);
        }}
      />

      {/* Bank CSV Statement Importer */}
      <CsvImportModal
        visible={isCsvImportOpen}
        onClose={() => setIsCsvImportOpen(false)}
        accounts={accounts}
        categories={categories}
        existingTransactions={splitsTransactions ?? transactions}
        onImported={loadData}
      />

      {/* Edit Transaction Drawer */}
      <EditTransactionDrawer
        visible={!!editingTransaction}
        transaction={editingTransaction}
        showBack={!!editReturnTx}
        onBack={() => {
          const ret = editReturnTx;
          setEditingTransaction(null);
          setEditReturnTx(null);
          if (ret) setInspectingTransaction(ret);
        }}
        onClose={() => {
          setEditReturnTx(null);
          setEditingTransaction(null);
        }}
        onSave={async (updated) => {
          try {
            await repo.updateTransaction(updated.id, updated);
            await loadData();
          } catch {
            setTransactions((prev) => prev.map((t) => (t.id === updated.id ? updated : t)));
          }
          setEditReturnTx(null);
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
  },
  appContainer: {
    flex: 1,
    width: '100%',
    maxWidth: 500,
    alignSelf: 'center',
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
    ...Platform.select({
      web: {
        outlineStyle: 'none',
      },
    }),
  },
  chipsSection: {
    paddingVertical: 6,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(30, 41, 59, 0.4)',
  },
  chipsScrollView: {
    flexGrow: 0,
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
    flexWrap: 'nowrap',
    height: 36,
    paddingHorizontal: 13,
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
  chevronWrapper: {
    marginLeft: 5,
    flexShrink: 0,
    alignItems: 'center',
    justifyContent: 'center',
  },
  chipPressed: {
    transform: [{ scale: 0.94 }],
    opacity: 0.85,
  },
  chipText: {
    fontSize: 12,
    fontFamily: 'Inter-SemiBold',
    fontWeight: '600',
    flexShrink: 0,
  },
  inactiveChipText: {
    color: '#cbd5e1',
  },
  activeChipText: {
    color: '#ffffff',
    fontFamily: 'Inter-Bold',
    fontWeight: '700',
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
