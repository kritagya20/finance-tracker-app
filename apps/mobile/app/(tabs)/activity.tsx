import React, { useState, useMemo } from 'react';
import {
  View,
  Text,
  SafeAreaView,
  SectionList,
  Pressable,
} from 'react-native';
import { Plus } from '../../components/icons';
import { SearchInput } from '../../components/activity/SearchInput';
import { SortBar, FilterType, SortOrder } from '../../components/activity/SortBar';
import { SwipeableTransactionItem } from '../../components/activity/SwipeableTransactionItem';
import { TransactionDetailDrawer } from '../../components/activity/TransactionDetailDrawer';
import { AddTransactionDrawer } from '../../components/activity/AddTransactionDrawer';
import { EditTransactionDrawer } from '../../components/activity/EditTransactionDrawer';
import { Transaction } from '@/domain/models/types';
import { SqliteFinanceRepository } from '../../services/SqliteFinanceRepository';
import {
  formatDateDDMMYYYY,
  formatContextualDateDDMMYYYY,
} from '@/domain/engine/dateUtils';

const INITIAL_TRANSACTIONS: Transaction[] = [
  {
    id: 'tx-101',
    accountId: 'HDFC Savings',
    categoryId: 'Groceries',
    type: 'EXPENSE',
    amount: 245000, // ₹2,450.00
    currency: 'INR',
    merchantName: 'Supermarket Fresh',
    date: '2026-09-27T10:30:00.000Z',
    source: 'MANUAL',
    notes: 'Weekly household groceries and supplies',
    createdAt: Date.now() - 3600000,
    updatedAt: Date.now() - 3600000,
  },
  {
    id: 'tx-102',
    accountId: 'UPI Pay',
    categoryId: 'Dining Out',
    type: 'EXPENSE',
    amount: 65000, // ₹650.00
    currency: 'INR',
    merchantName: 'Blue Tokai Coffee',
    date: '2026-09-27T08:15:00.000Z',
    source: 'MANUAL',
    notes: 'Morning coffee & croissant',
    createdAt: Date.now() - 7200000,
    updatedAt: Date.now() - 7200000,
  },
  {
    id: 'tx-103',
    accountId: 'ICICI Salary',
    categoryId: 'Salary',
    type: 'INCOME',
    amount: 8500000, // ₹85,000.00
    currency: 'INR',
    merchantName: 'TechCorp Salary Direct Deposit',
    date: '2026-09-25T09:00:00.000Z',
    source: 'AUTO_SMS',
    notes: 'September 2026 Salary',
    createdAt: Date.now() - 172800000,
    updatedAt: Date.now() - 172800000,
  },
  {
    id: 'tx-104',
    accountId: 'HDFC Savings',
    categoryId: 'Housing',
    type: 'EXPENSE',
    amount: 450000, // ₹4,500.00
    currency: 'INR',
    merchantName: 'Society Maintenance Fee',
    date: '2026-09-22T14:20:00.000Z',
    source: 'MANUAL',
    createdAt: Date.now() - 432000000,
    updatedAt: Date.now() - 432000000,
  },
  {
    id: 'tx-105',
    accountId: 'Razorpay',
    categoryId: 'Freelance',
    type: 'INCOME',
    amount: 1500000, // ₹15,000.00
    currency: 'INR',
    merchantName: 'Acme Corp Consulting',
    date: '2026-09-20T16:45:00.000Z',
    source: 'MANUAL',
    notes: 'UI Design Milestone 1',
    createdAt: Date.now() - 604800000,
    updatedAt: Date.now() - 604800000,
  },
];

export default function ActivityScreen() {
  const [transactions, setTransactions] = useState<Transaction[]>(INITIAL_TRANSACTIONS);
  const [searchQuery, setSearchQuery] = useState('');
  const [activeType, setActiveType] = useState<FilterType>('ALL');
  const [selectedCategory, setSelectedCategory] = useState<string>('All');
  const [sortOrder, setSortOrder] = useState<SortOrder>('DESC');

  // Modal states
  const [selectedTx, setSelectedTx] = useState<Transaction | null>(null);
  const [isDetailOpen, setIsDetailOpen] = useState(false);
  const [isAddOpen, setIsAddOpen] = useState(false);
  const [isEditOpen, setIsEditOpen] = useState(false);
  const [editingTx, setEditingTx] = useState<Transaction | null>(null);

  const repo = React.useMemo(() => new SqliteFinanceRepository(), []);

  const loadTransactions = React.useCallback(async () => {
    try {
      const data = await repo.getTransactions();
      if (data && data.length > 0) {
        setTransactions(data);
      }
    } catch {
      // fallback
    }
  }, [repo]);

  React.useEffect(() => {
    loadTransactions();
  }, [loadTransactions]);

  // Filtered & Sorted Transactions
  const filteredTransactions = useMemo(() => {
    return transactions.filter((tx) => {
      // Type filter
      if (activeType !== 'ALL' && tx.type !== activeType) return false;

      // Category filter
      if (selectedCategory !== 'All' && tx.categoryId.toLowerCase() !== selectedCategory.toLowerCase()) {
        return false;
      }

      // Search query filter
      if (searchQuery.trim().length > 0) {
        const q = searchQuery.toLowerCase().trim();
        const matchMerchant = tx.merchantName.toLowerCase().includes(q);
        const matchCategory = tx.categoryId.toLowerCase().includes(q);
        const matchNotes = tx.notes ? tx.notes.toLowerCase().includes(q) : false;
        const matchAmount = (tx.amount / 100).toString().includes(q);
        if (!matchMerchant && !matchCategory && !matchNotes && !matchAmount) {
          return false;
        }
      }

      return true;
    }).sort((a, b) => {
      const timeA = new Date(a.date).getTime();
      const timeB = new Date(b.date).getTime();
      return sortOrder === 'DESC' ? timeB - timeA : timeA - timeB;
    });
  }, [transactions, searchQuery, activeType, selectedCategory, sortOrder]);

  // Group into SectionList sections by DD-MM-YYYY date header
  const sections = useMemo(() => {
    const map = new Map<string, Transaction[]>();

    filteredTransactions.forEach((tx) => {
      const contextualHeader = formatContextualDateDDMMYYYY(tx.date);
      if (!map.has(contextualHeader)) {
        map.set(contextualHeader, []);
      }
      map.get(contextualHeader)!.push(tx);
    });

    return Array.from(map.entries()).map(([title, data]) => ({
      title,
      data,
    }));
  }, [filteredTransactions]);

  const handleDelete = async (id: string) => {
    try {
      await repo.deleteTransaction(id);
      await loadTransactions();
    } catch {
      setTransactions((prev) => prev.filter((t) => t.id !== id));
    }

    if (selectedTx && selectedTx.id === id) {
      setSelectedTx(null);
      setIsDetailOpen(false);
    }
  };

  const handleAdd = async (newTx: Partial<Transaction>) => {
    try {
      await repo.addTransaction(newTx as any);
      await loadTransactions();
    } catch {
      setTransactions((prev) => [newTx as Transaction, ...prev]);
    }
  };

  const handleSaveEdit = async (updated: Transaction) => {
    try {
      await repo.updateTransaction(updated.id, updated);
      await loadTransactions();
    } catch {
      setTransactions((prev) => prev.map((t) => (t.id === updated.id ? updated : t)));
    }
  };

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: '#020617' }} className="flex-1 bg-slate-950">
      {/* Screen Header Bar */}
      <View className="p-4 border-b border-slate-800">
        <Text className="text-white text-xl font-bold font-sans">
          Activity & Transactions
        </Text>
        <Text className="text-slate-400 text-xs font-sans mt-0.5">
          {filteredTransactions.length} transaction records found
        </Text>
      </View>

      {/* Main Container */}
      <View className="flex-1 px-4 pt-3">
        {/* Search Bar */}
        <SearchInput
          value={searchQuery}
          onChangeText={setSearchQuery}
        />

        {/* Sort & Filter Controls */}
        <SortBar
          activeType={activeType}
          onSelectType={setActiveType}
          selectedCategory={selectedCategory}
          onSelectCategory={setSelectedCategory}
          sortOrder={sortOrder}
          onToggleSort={() => setSortOrder(sortOrder === 'ASC' ? 'DESC' : 'ASC')}
        />

        {/* SectionList Activity Feed */}
        <SectionList
          sections={sections}
          keyExtractor={(item) => item.id}
          showsVerticalScrollIndicator={false}
          contentContainerStyle={{ paddingBottom: 80 }}
          renderSectionHeader={({ section: { title } }) => (
            <View className="py-2.5 bg-slate-950">
              {/* Date display format invariant: DD-MM-YYYY in font-mono */}
              <Text className="text-slate-400 text-xs font-bold font-mono uppercase tracking-wider">
                {title}
              </Text>
            </View>
          )}
          renderItem={({ item }) => (
            <SwipeableTransactionItem
              transaction={item}
              onPress={(tx) => {
                setSelectedTx(tx);
                setIsDetailOpen(true);
              }}
              onDelete={handleDelete}
              onEdit={(tx) => {
                setEditingTx(tx);
                setIsEditOpen(true);
              }}
            />
          )}
          ListEmptyComponent={
            <View className="items-center justify-center py-16">
              <Text className="text-slate-400 font-sans text-sm">
                No matching transactions found.
              </Text>
              <Pressable
                onPress={() => {
                  setSearchQuery('');
                  setActiveType('ALL');
                  setSelectedCategory('All');
                }}
                className="mt-3 px-4 py-2 rounded-xl bg-slate-900 border border-slate-800"
              >
                <Text className="text-violet-400 text-xs font-semibold font-sans">
                  Reset Search Filters
                </Text>
              </Pressable>
            </View>
          }
        />
      </View>

      {/* Floating Action Button (FAB) to Add Transaction */}
      <Pressable
        onPress={() => setIsAddOpen(true)}
        className="absolute bottom-6 right-6 size-14 rounded-full bg-gradient-to-r from-violet-600 to-violet-500 items-center justify-center shadow-xl shadow-violet-600/40 active:scale-95 z-30"
      >
        <Plus size={26} color="#ffffff" />
      </Pressable>

      {/* Drawers */}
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

      <AddTransactionDrawer
        visible={isAddOpen}
        onClose={() => setIsAddOpen(false)}
        onAdd={handleAdd}
      />

      <EditTransactionDrawer
        visible={isEditOpen}
        transaction={editingTx}
        onClose={() => setIsEditOpen(false)}
        onSave={handleSaveEdit}
      />
    </SafeAreaView>
  );
}
