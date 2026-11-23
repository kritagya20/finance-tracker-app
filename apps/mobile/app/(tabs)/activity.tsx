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
  ArrowRight,
  ArrowLeft,
  Receipt,
} from '../../components/icons';
import { Transaction, Category, Account, DatePreset } from '@/domain/models/types';
import { formatCurrency } from '@/domain/engine/moneyUtils';
import { formatDateDDMMYYYY } from '@/domain/engine/dateUtils';
import { TransactionItem } from '../../components/common/TransactionItem';
import { Dropdown } from '../../components/ui/Dropdown';
import { TransactionDetailDrawer } from '../../components/activity/TransactionDetailDrawer';
import { EditTransactionDrawer } from '../../components/activity/EditTransactionDrawer';
import { AddTransactionDrawer } from '../../components/activity/AddTransactionDrawer';
import { ConfirmDeleteModal } from '../../components/common/ConfirmDeleteModal';
import { EmptyState } from '../../components/common/EmptyState';
import { SqliteFinanceRepository } from '../../services/SqliteFinanceRepository';

type TypeFilter = 'ALL' | 'EXPENSE' | 'INCOME' | 'TRANSFER';
type DateFilter = DatePreset;
type SourceFilter = 'ALL' | 'AUTO_SMS' | 'MANUAL';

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

  // Filters
  const [searchQuery, setSearchQuery] = useState('');
  const [typeFilter, setTypeFilter] = useState<TypeFilter>('ALL');
  const [dateFilter, setDateFilter] = useState<DateFilter>('LAST_7_DAYS');
  const [sourceFilter, setSourceFilter] = useState<SourceFilter>('ALL');
  const [categoryFilter, setCategoryFilter] = useState<string>('ALL');

  // Active Dropdown state
  const [activeDropdown, setActiveDropdown] = useState<'type' | 'date' | 'source' | 'category' | null>(null);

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

  const hasActiveFilters =
    searchQuery.trim() !== '' ||
    typeFilter !== 'ALL' ||
    dateFilter !== 'LAST_7_DAYS' ||
    sourceFilter !== 'ALL' ||
    categoryFilter !== 'ALL';

  const handleResetFilters = () => {
    setSearchQuery('');
    setTypeFilter('ALL');
    setDateFilter('LAST_7_DAYS');
    setSourceFilter('ALL');
    setCategoryFilter('ALL');
  };

  // Filtered transactions
  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const now = new Date();

    return transactions.filter((tx) => {
      // Search
      if (q) {
        const matchMerchant = tx.merchantName.toLowerCase().includes(q);
        const matchNotes = tx.notes ? tx.notes.toLowerCase().includes(q) : false;
        if (!matchMerchant && !matchNotes) return false;
      }

      // Type
      if (typeFilter !== 'ALL' && tx.type !== typeFilter) return false;

      // Source
      if (sourceFilter !== 'ALL' && tx.source !== sourceFilter) return false;

      // Category
      if (categoryFilter !== 'ALL' && tx.categoryId !== categoryFilter) return false;

      // Date Filtering
      const txDate = new Date(tx.date);
      if (dateFilter === 'LAST_7_DAYS') {
        const sevenDaysAgo = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
        sevenDaysAgo.setHours(0, 0, 0, 0);
        const endToday = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59, 999);
        if (txDate < sevenDaysAgo || txDate > endToday) return false;
      } else if (dateFilter === 'LAST_15_DAYS') {
        const fifteenDaysAgo = new Date(now.getTime() - 15 * 24 * 60 * 60 * 1000);
        fifteenDaysAgo.setHours(0, 0, 0, 0);
        const endToday = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59, 999);
        if (txDate < fifteenDaysAgo || txDate > endToday) return false;
      } else if (dateFilter === 'LAST_30_DAYS') {
        const thirtyDaysAgo = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
        thirtyDaysAgo.setHours(0, 0, 0, 0);
        const endToday = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59, 999);
        if (txDate < thirtyDaysAgo || txDate > endToday) return false;
      } else if (dateFilter === 'THIS_MONTH') {
        const start = new Date(now.getFullYear(), now.getMonth(), 1, 0, 0, 0, 0);
        const end = new Date(now.getFullYear(), now.getMonth() + 1, 0, 23, 59, 59, 999);
        if (txDate < start || txDate > end) return false;
      } else if (dateFilter === 'LAST_MONTH') {
        const start = new Date(now.getFullYear(), now.getMonth() - 1, 1, 0, 0, 0, 0);
        const end = new Date(now.getFullYear(), now.getMonth(), 0, 23, 59, 59, 999);
        if (txDate < start || txDate > end) return false;
      } else if (dateFilter === 'THIS_YEAR') {
        const start = new Date(now.getFullYear(), 0, 1, 0, 0, 0, 0);
        const end = new Date(now.getFullYear(), 11, 31, 23, 59, 59, 999);
        if (txDate < start || txDate > end) return false;
      }

      return true;
    });
  }, [transactions, searchQuery, typeFilter, dateFilter, sourceFilter, categoryFilter]);

  const totalSpent = useMemo(() => {
    return filtered
      .filter((t) => t.type === 'EXPENSE')
      .reduce((sum, t) => sum + t.amount, 0);
  }, [filtered]);

  const totalIncome = useMemo(() => {
    return filtered
      .filter((t) => t.type === 'INCOME')
      .reduce((sum, t) => sum + t.amount, 0);
  }, [filtered]);

  // Group into sections by date
  const groupedSections = useMemo(() => {
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const yesterday = new Date(today.getTime() - 86400000);

    const map = new Map<string, { title: string; data: Transaction[]; totalSpent: number }>();

    filtered.forEach((tx) => {
      const d = new Date(tx.date);
      d.setHours(0, 0, 0, 0);

      let groupKey: string;
      let groupTitle: string;

      if (d.getTime() === today.getTime()) {
        groupKey = 'today';
        groupTitle = `Today (${formatDateDDMMYYYY(d)})`;
      } else if (d.getTime() === yesterday.getTime()) {
        groupKey = 'yesterday';
        groupTitle = `Yesterday (${formatDateDDMMYYYY(d)})`;
      } else {
        groupKey = d.toISOString();
        groupTitle = formatDateDDMMYYYY(d);
      }

      if (!map.has(groupKey)) {
        map.set(groupKey, { title: groupTitle, data: [], totalSpent: 0 });
      }

      const grp = map.get(groupKey)!;
      grp.data.push(tx);
      if (tx.type === 'EXPENSE') {
        grp.totalSpent += tx.amount;
      }
    });

    return Array.from(map.values());
  }, [filtered]);

  // Filter option sets
  const TYPE_OPTIONS = [
    { label: 'All', value: 'ALL' },
    { label: 'Debit', value: 'EXPENSE' },
    { label: 'Credit', value: 'INCOME' },
    { label: 'Transfer', value: 'TRANSFER' },
  ];

  const DATE_OPTIONS = [
    { label: '7 Days', value: 'LAST_7_DAYS' },
    { label: '15 Days', value: 'LAST_15_DAYS' },
    { label: '30 Days', value: 'LAST_30_DAYS' },
    { label: 'This Month', value: 'THIS_MONTH' },
    { label: 'Last Month', value: 'LAST_MONTH' },
    { label: 'This Year', value: 'THIS_YEAR' },
  ];

  const SOURCE_OPTIONS = [
    { label: 'All', value: 'ALL' },
    { label: 'Manual', value: 'MANUAL' },
    { label: 'SMS', value: 'AUTO_SMS' },
  ];

  const categoryOptions = useMemo(
    () => [
      { label: 'All', value: 'ALL' },
      ...categories.map((c) => ({ label: c.name, value: c.id })),
    ],
    [categories]
  );

  const typeLabel =
    typeFilter === 'EXPENSE'
      ? 'Type: Debit'
      : typeFilter === 'INCOME'
      ? 'Type: Credit'
      : typeFilter === 'TRANSFER'
      ? 'Type: Transfer'
      : 'Type: All';

  const dateLabel =
    dateFilter === 'LAST_7_DAYS'
      ? 'Last: 7 Days'
      : dateFilter === 'LAST_15_DAYS'
      ? 'Last: 15 Days'
      : dateFilter === 'LAST_30_DAYS'
      ? 'Last: 30 Days'
      : dateFilter === 'THIS_MONTH'
      ? 'This Month'
      : dateFilter === 'LAST_MONTH'
      ? 'Last Month'
      : 'Last: 7 Days';

  const sourceLabel =
    sourceFilter === 'AUTO_SMS'
      ? 'Source: SMS'
      : sourceFilter === 'MANUAL'
      ? 'Source: Manual'
      : 'Source: All';

  const categoryLabel =
    categoryFilter === 'ALL'
      ? 'Category: All'
      : `Category: ${categories.find((c) => c.id === categoryFilter)?.name || 'Other'}`;

  const isIncomeView = typeFilter === 'INCOME';
  const displayTotal = isIncomeView ? totalIncome : totalSpent;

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
        {/* Header Bar */}
        <View style={styles.header}>
          <Text style={styles.headerTitle}>Activity</Text>
          <Pressable
            onPress={handleExportCSV}
            style={styles.exportBtn}
            className="active:scale-95"
            hitSlop={8}
            accessibilityLabel="Export as CSV"
          >
            <Download size={19} color="#cbd5e1" />
          </Pressable>
        </View>

        {/* Search Bar & Filter Chips */}
        <View style={styles.filterSection}>
          {/* Search Input */}
          <View style={styles.searchBox}>
            <Search size={16} color="#64748b" style={styles.searchIcon} />
            <TextInput
              style={styles.searchInput}
              placeholder="Search merchant, category, or note..."
              placeholderTextColor="#64748b"
              value={searchQuery}
              onChangeText={setSearchQuery}
              clearButtonMode="while-editing"
            />
          </View>

          {/* Filter Chips Horizontal Row */}
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.filterChipsRow}
          >
            <Dropdown
              label={typeLabel}
              options={TYPE_OPTIONS}
              selectedValue={typeFilter}
              onSelect={(val) => setTypeFilter(val as TypeFilter)}
              isActive={typeFilter !== 'ALL'}
              isOpen={activeDropdown === 'type'}
              onOpenChange={(open) => setActiveDropdown(open ? 'type' : null)}
              align="left"
              ariaLabel="Filter by transaction type"
            />

            <Dropdown
              label={dateLabel}
              options={DATE_OPTIONS}
              selectedValue={dateFilter}
              onSelect={(val) => setDateFilter(val as DateFilter)}
              isActive={dateFilter !== 'LAST_7_DAYS'}
              isOpen={activeDropdown === 'date'}
              onOpenChange={(open) => setActiveDropdown(open ? 'date' : null)}
              align="auto"
              ariaLabel="Filter by date range"
            />

            <Dropdown
              label={sourceLabel}
              options={SOURCE_OPTIONS}
              selectedValue={sourceFilter}
              onSelect={(val) => setSourceFilter(val as SourceFilter)}
              isActive={sourceFilter !== 'ALL'}
              isOpen={activeDropdown === 'source'}
              onOpenChange={(open) => setActiveDropdown(open ? 'source' : null)}
              align="right"
              ariaLabel="Filter by source"
            />

            <Dropdown
              label={categoryLabel}
              options={categoryOptions}
              selectedValue={categoryFilter}
              onSelect={(val) => setCategoryFilter(val)}
              isActive={categoryFilter !== 'ALL'}
              isOpen={activeDropdown === 'category'}
              onOpenChange={(open) => setActiveDropdown(open ? 'category' : null)}
              align="right"
              ariaLabel="Filter by category"
            />
          </ScrollView>
        </View>

        {/* Metadata & Symmetrical Swipe Hint Pill */}
        {filtered.length > 0 && (
          <View style={styles.metadataContainer}>
            <Text style={styles.metadataText}>
              Showing{' '}
              <Text style={styles.metadataHighlight}>
                {filtered.length} {filtered.length === 1 ? 'transaction' : 'transactions'}
              </Text>
              {'  •  '}
              {isIncomeView ? 'Total received: ' : 'Total spent: '}
              <Text style={styles.metadataHighlightMono}>
                {hideBalances ? '••••••' : formatCurrency(displayTotal)}
              </Text>
            </Text>

            {/* Symmetrical Hint Pill */}
            <View style={styles.hintPill}>
              <View style={styles.hintSide}>
                <View style={styles.hintIconCircleBlue}>
                  <ArrowRight size={11} color="#60a5fa" />
                </View>
                <Text style={styles.hintText}>Swipe right to edit</Text>
              </View>

              <View style={styles.hintDivider} />

              <View style={styles.hintSide}>
                <Text style={styles.hintText}>Swipe left to delete</Text>
                <View style={styles.hintIconCircleRed}>
                  <ArrowLeft size={11} color="#fb7185" />
                </View>
              </View>
            </View>
          </View>
        )}

        {/* Grouped SectionList */}
        <SectionList
          sections={groupedSections}
          keyExtractor={(item) => item.id}
          showsVerticalScrollIndicator={false}
          contentContainerStyle={styles.listContent}
          renderSectionHeader={({ section: { title, totalSpent } }) => (
            <View style={styles.sectionHeader}>
              <Text style={styles.sectionHeaderText}>
                {totalSpent > 0 ? `${title}  •  ${formatCurrency(totalSpent)}` : title}
              </Text>
            </View>
          )}
          renderItem={({ item }) => (
            <View style={styles.itemWrapper}>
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
            </View>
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
        />
      </View>

      {/* Transaction Detail Drawer */}
      <TransactionDetailDrawer
        visible={!!inspectingTransaction}
        transaction={inspectingTransaction}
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
  header: {
    height: 56,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
  },
  headerTitle: {
    fontSize: 24,
    fontWeight: '700',
    color: '#f8fafc',
    letterSpacing: -0.4,
  },
  exportBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: '#0f172a',
    borderWidth: 1,
    borderColor: '#1e293b',
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.15,
    shadowRadius: 2,
    elevation: 1,
  },
  filterSection: {
    paddingHorizontal: 16,
    gap: 12,
    marginTop: 4,
  },
  searchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    height: 48,
    borderRadius: 14,
    backgroundColor: '#0f172a',
    borderWidth: 1,
    borderColor: '#1e293b',
    paddingHorizontal: 12,
  },
  searchIcon: {
    marginRight: 8,
  },
  searchInput: {
    flex: 1,
    fontSize: 14,
    fontWeight: '500',
    color: '#f8fafc',
    paddingVertical: 0,
  },
  filterChipsRow: {
    flexDirection: 'row',
    gap: 8,
    paddingVertical: 2,
  },
  metadataContainer: {
    paddingHorizontal: 16,
    marginTop: 14,
    gap: 10,
  },
  metadataText: {
    fontSize: 12,
    color: '#94a3b8',
    paddingHorizontal: 2,
  },
  metadataHighlight: {
    fontWeight: '700',
    color: '#f8fafc',
  },
  metadataHighlightMono: {
    fontWeight: '700',
    fontFamily: 'JetBrainsMono-Bold',
    color: '#f8fafc',
  },
  hintPill: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#0f172a',
    borderWidth: 1,
    borderColor: '#1e293b',
    borderRadius: 20,
    paddingHorizontal: 14,
    paddingVertical: 7,
  },
  hintSide: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  hintIconCircleBlue: {
    width: 18,
    height: 18,
    borderRadius: 9,
    backgroundColor: 'rgba(59, 130, 246, 0.2)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  hintIconCircleRed: {
    width: 18,
    height: 18,
    borderRadius: 9,
    backgroundColor: 'rgba(244, 63, 94, 0.2)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  hintText: {
    fontSize: 11,
    fontWeight: '600',
    color: '#94a3b8',
  },
  hintDivider: {
    width: 1,
    height: 14,
    backgroundColor: '#1e293b',
  },
  listContent: {
    paddingHorizontal: 16,
    paddingTop: 12,
    paddingBottom: 40,
  },
  sectionHeader: {
    paddingVertical: 8,
    backgroundColor: '#020617',
  },
  sectionHeaderText: {
    fontSize: 11,
    fontWeight: '700',
    fontFamily: 'JetBrainsMono-Bold',
    color: '#64748b',
    textTransform: 'uppercase',
    letterSpacing: 0.8,
  },
  itemWrapper: {
    marginBottom: 10,
  },
});
