import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { View, Text, SafeAreaView, ScrollView, Pressable, TextInput, StyleSheet } from 'react-native';
import { useRouter } from 'expo-router';
import * as Haptics from 'expo-haptics';
import {
  ArrowLeft,
  Plus,
  Lock,
  Pencil,
  Trash2,
  Tag,
  Search,
  ChevronRight,
} from '../../../components/icons';
import { SqliteFinanceRepository } from '../../../services/SqliteFinanceRepository';
import { AddCategoryDrawer } from '../../../components/profile/AddCategoryDrawer';
import { CategoryDrawer } from '../../../components/profile/CategoryDrawer';
import { ConfirmDeleteModal } from '../../../components/common/ConfirmDeleteModal';
import { EmptyState } from '../../../components/common/EmptyState';
import { Category, Budget } from '@/domain/models/types';
import { formatCurrency } from '@/domain/engine/moneyUtils';

const DEFAULT_CATEGORIES: Category[] = [
  { id: '1', name: 'Groceries', iconName: 'ShoppingBag', colorHex: '#fb7185', bgClass: 'bg-rose-500/10', textClass: 'text-rose-400', isIncome: false, isDefault: true },
  { id: '2', name: 'Dining Out', iconName: 'Utensils', colorHex: '#f59e0b', bgClass: 'bg-amber-500/10', textClass: 'text-amber-400', isIncome: false, isDefault: true },
  { id: '3', name: 'Housing', iconName: 'Home', colorHex: '#38bdf8', bgClass: 'bg-sky-500/10', textClass: 'text-sky-400', isIncome: false, isDefault: true },
  { id: '4', name: 'Salary', iconName: 'ArrowDownLeft', colorHex: '#34d399', bgClass: 'bg-emerald-500/10', textClass: 'text-emerald-400', isIncome: true, isDefault: true },
  { id: '5', name: 'Freelance', iconName: 'Laptop', colorHex: '#a7f3d0', bgClass: 'bg-emerald-500/10', textClass: 'text-emerald-400', isIncome: true, isDefault: false },
];

type CategoryFilter = 'ALL' | 'EXPENSE' | 'INCOME';

export default function CategoriesScreen() {
  const router = useRouter();
  const [categories, setCategories] = useState<Category[]>(DEFAULT_CATEGORIES);
  const [budgets, setBudgets] = useState<Budget[]>([]);
  const [filter, setFilter] = useState<CategoryFilter>('ALL');
  const [searchQuery, setSearchQuery] = useState('');

  const [isAddDrawerOpen, setIsAddDrawerOpen] = useState(false);
  const [isEditDrawerOpen, setIsEditDrawerOpen] = useState(false);
  const [editingCategory, setEditingCategory] = useState<Category | null>(null);
  const [categoryToDelete, setCategoryToDelete] = useState<Category | null>(null);

  const repo = useMemo(() => new SqliteFinanceRepository(), []);

  const loadData = useCallback(async () => {
    try {
      const [cats, bdgts] = await Promise.all([
        repo.getCategories(),
        repo.getBudgets(),
      ]);
      if (cats && cats.length > 0) setCategories(cats);
      if (bdgts && bdgts.length > 0) setBudgets(bdgts);
    } catch {
      // fallback
    }
  }, [repo]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const filteredCategories = useMemo(() => {
    return categories.filter((cat) => {
      if (filter === 'EXPENSE' && cat.isIncome) return false;
      if (filter === 'INCOME' && !cat.isIncome) return false;

      if (searchQuery.trim()) {
        const query = searchQuery.toLowerCase().trim();
        return cat.name.toLowerCase().includes(query);
      }

      return true;
    });
  }, [categories, filter, searchQuery]);

  const handleAddCategory = async (newCat: Partial<Category>) => {
    try {
      await repo.addCategory(newCat as any);
      await loadData();
    } catch {
      setCategories((prev) => [...prev, { ...newCat, id: `cat-${Date.now()}` } as Category]);
    }
    setIsAddDrawerOpen(false);
  };

  const handleEditCategory = (cat: Category) => {
    setEditingCategory(cat);
    setIsEditDrawerOpen(true);
  };

  const handleConfirmDelete = async () => {
    if (!categoryToDelete || categoryToDelete.isDefault) return;
    try {
      await repo.deleteCategory(categoryToDelete.id);
      await loadData();
    } catch {
      setCategories((prev) => prev.filter((c) => c.id !== categoryToDelete.id));
    }
    setCategoryToDelete(null);
  };

  const filterTabs: { id: CategoryFilter; label: string }[] = [
    { id: 'ALL', label: 'All' },
    { id: 'EXPENSE', label: 'Expenses' },
    { id: 'INCOME', label: 'Income' },
  ];

  return (
    <SafeAreaView className="flex-1 bg-slate-950">
      <View style={{ flex: 1, width: '100%', maxWidth: 500, alignSelf: 'center' }}>
        {/* Header Bar */}
        <View className="flex-row items-center justify-between px-4 py-3 border-b border-slate-800">
          <View className="flex-row items-center gap-x-3">
            <Pressable
              onPress={() => router.back()}
              accessibilityRole="button"
              accessibilityLabel="Go back"
              className="size-10 rounded-full bg-slate-900 border border-slate-800 items-center justify-center active:scale-95 shadow-sm"
              hitSlop={8}
            >
              <ArrowLeft size={18} color="#94a3b8" />
            </Pressable>
            <View>
              <Text className="text-white text-lg font-bold font-sans">
                Categories
              </Text>
              <Text className="text-slate-400 text-xs font-sans mt-0.5">
                {categories.length} active categories
              </Text>
            </View>
          </View>

          <Pressable
            onPress={() => {
              Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
              setIsAddDrawerOpen(true);
            }}
            accessibilityRole="button"
            accessibilityLabel="Add Category"
            className="size-10 rounded-full bg-violet-600 border border-violet-500 items-center justify-center active:scale-95 shadow-md"
            hitSlop={8}
          >
            <Plus size={20} color="#ffffff" />
          </Pressable>
        </View>

        {/* Search & Filter Row */}
        <View className="px-4 pt-3 pb-1 gap-y-2.5">
          {/* Search Box */}
          <View className="flex-row items-center px-4 py-2.5 rounded-full bg-slate-900/90 border border-slate-800/80">
            <Search size={16} color="#64748b" className="mr-2.5" />
            <TextInput
              value={searchQuery}
              onChangeText={setSearchQuery}
              placeholder="Search categories..."
              placeholderTextColor="#64748b"
              className="flex-1 text-slate-100 font-sans text-xs"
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
                <Pressable
                  key={tab.id}
                  onPress={() => {
                    Haptics.selectionAsync().catch(() => {});
                    setFilter(tab.id);
                  }}
                  accessibilityRole="button"
                  accessibilityLabel={`Filter ${tab.label}`}
                  style={[
                    styles.filterPill,
                    isSelected ? styles.filterPillActive : styles.filterPillInactive,
                  ]}
                >
                  <Text
                    style={[
                      styles.filterPillText,
                      isSelected ? styles.filterPillTextActive : styles.filterPillTextInactive,
                    ]}
                  >
                    {tab.label}
                  </Text>
                </Pressable>
              );
            })}
          </ScrollView>
        </View>

        {/* Quick Add Inline Card */}
        {!searchQuery && (
          <View className="px-4 pt-1 pb-2">
            <Pressable
              onPress={() => {
                Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
                setIsAddDrawerOpen(true);
              }}
              accessibilityRole="button"
              accessibilityLabel="Create Custom Category"
              className="p-3.5 rounded-2xl border border-dashed border-violet-500/40 bg-violet-500/5 flex-row items-center gap-x-3 active:scale-[0.98]"
            >
              <View className="size-9 rounded-xl bg-violet-500/20 items-center justify-center">
                <Plus size={18} color="#c084fc" />
              </View>
              <View className="flex-1">
                <Text className="text-xs font-bold text-violet-400">
                  Create Custom Category
                </Text>
                <Text className="text-[10px] text-slate-400">
                  Personalized income or expense bucket with custom icon & color
                </Text>
              </View>
            </Pressable>
          </View>
        )}

        {/* Category List */}
        <ScrollView
          showsVerticalScrollIndicator={false}
          contentContainerStyle={{ padding: 16, paddingBottom: 60 }}
          className="flex-1"
        >
          {filteredCategories.length === 0 ? (
            <EmptyState
              icon={Tag}
              title="No Categories Found"
              description="No financial categories match your search or filter."
              actionLabel="Add Category"
              onAction={() => setIsAddDrawerOpen(true)}
            />
          ) : (
            <View className="rounded-3xl bg-slate-900/85 border border-slate-800/80 divide-y divide-slate-800/60 overflow-hidden shadow-sm">
              {filteredCategories.map((cat) => {
                const catBudget = budgets.find((b) => b.categoryId === cat.id);
                const color = cat.colorHex || '#8b5cf6';

                return (
                  <Pressable
                    key={cat.id}
                    onPress={() => handleEditCategory(cat)}
                    accessibilityRole="button"
                    accessibilityLabel={`Edit ${cat.name}`}
                    className="flex-row items-center justify-between p-3.5 active:bg-slate-800/40"
                  >
                    <View className="flex-row items-center gap-x-3 flex-1 mr-2">
                      <View
                        style={{
                          backgroundColor: `${color}20`,
                          borderColor: `${color}40`,
                        }}
                        className="size-10 rounded-xl border items-center justify-center"
                      >
                        <Tag size={18} color={color} />
                      </View>

                      <View className="flex-1">
                        <View className="flex-row items-center gap-x-1.5">
                          <Text className="text-white text-xs font-bold font-sans capitalize">
                            {cat.name}
                          </Text>
                          {!cat.isDefault && (
                            <Text className="text-[9px] font-medium font-sans text-violet-400">
                              Custom
                            </Text>
                          )}
                        </View>

                        <View className="flex-row items-center gap-x-1.5 mt-1">
                          <View
                            className={`px-1.5 py-0.2 rounded border ${
                              cat.isIncome
                                ? 'bg-emerald-500/15 border-emerald-500/30'
                                : 'bg-rose-500/15 border-rose-500/30'
                            }`}
                          >
                            <Text
                              className={`text-[9px] font-sans font-bold uppercase ${
                                cat.isIncome ? 'text-emerald-400' : 'text-rose-400'
                              }`}
                            >
                              {cat.isIncome ? 'Income' : 'Expense'}
                            </Text>
                          </View>

                          {!cat.isIncome && (
                            <View
                              className={`px-1.5 py-0.2 rounded border ${
                                catBudget && catBudget.limitAmount > 0
                                  ? 'bg-violet-500/10 border-violet-500/25'
                                  : 'bg-slate-800/80 border-slate-700/60'
                              }`}
                            >
                              <Text
                                className={`text-[9px] font-mono font-semibold ${
                                  catBudget && catBudget.limitAmount > 0
                                    ? 'text-violet-300'
                                    : 'text-slate-400'
                                }`}
                              >
                                {catBudget && catBudget.limitAmount > 0
                                  ? `Limit: ${formatCurrency(catBudget.limitAmount)}/mo`
                                  : 'Limit: NA'}
                              </Text>
                            </View>
                          )}
                        </View>
                      </View>
                    </View>

                    <ChevronRight size={16} color="#64748b" />
                  </Pressable>
                );
              })}
            </View>
          )}
        </ScrollView>
      </View>

      <AddCategoryDrawer
        visible={isAddDrawerOpen}
        onClose={() => setIsAddDrawerOpen(false)}
        onAddCategory={handleAddCategory}
      />

      <CategoryDrawer
        visible={isEditDrawerOpen}
        category={editingCategory}
        existingBudget={budgets.find(b => b.categoryId === editingCategory?.id)}
        onClose={() => {
          setIsEditDrawerOpen(false);
          setEditingCategory(null);
        }}
        onSaveCategory={async (updated: Category, monthlyLimitPaise?: number) => {
          try {
            await repo.updateCategory(updated.id, updated);
            if (monthlyLimitPaise !== undefined) {
              await repo.setCategoryBudget(updated.id, monthlyLimitPaise);
            }
            await loadData();
          } catch {
            // fallback
          }
          setIsEditDrawerOpen(false);
          setEditingCategory(null);
        }}
        onDeleteCategory={async (id: string) => {
          const cat = categories.find(c => c.id === id);
          if (cat) {
            setCategoryToDelete(cat);
          }
        }}
      />

      <ConfirmDeleteModal
        visible={!!categoryToDelete}
        title="Delete Category"
        description={`Are you sure you want to delete "${categoryToDelete?.name}"? Existing transactions will retain their historical records.`}
        confirmLabel="Delete Category"
        onConfirm={handleConfirmDelete}
        onCancel={() => setCategoryToDelete(null)}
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
    flexShrink: 0,
    flexWrap: 'nowrap',
  },
  filterPillActive: {
    backgroundColor: '#7c3aed',
    borderWidth: 1,
    borderColor: '#8b5cf6',
  },
  filterPillInactive: {
    backgroundColor: '#0f172a',
    borderWidth: 1,
    borderColor: '#334155',
  },
  filterPillText: {
    fontSize: 12,
    fontFamily: 'Inter-SemiBold',
    fontWeight: '600',
  },
  filterPillTextActive: {
    color: '#ffffff',
  },
  filterPillTextInactive: {
    color: '#cbd5e1',
  },
});

