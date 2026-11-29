import React, { useState, useEffect, useCallback, useMemo } from 'react';
import {
  View,
  Text,
  SafeAreaView,
  ScrollView,
  Pressable,
  TouchableOpacity,
  TextInput,
  StyleSheet,
  Platform,
} from 'react-native';
import { useRouter } from 'expo-router';
import * as Haptics from 'expo-haptics';
import {
  Plus,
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
import { useTheme } from '../../../context/ThemeContext';

const DEFAULT_CATEGORIES: Category[] = [
  { id: '1', name: 'Groceries', iconName: 'ShoppingBag', colorHex: '#fb7185', bgClass: 'bg-rose-500/10', textClass: 'text-rose-400', isIncome: false, categoryType: 'NEED', isDefault: true },
  { id: '2', name: 'Dining Out', iconName: 'Utensils', colorHex: '#f59e0b', bgClass: 'bg-amber-500/10', textClass: 'text-amber-400', isIncome: false, categoryType: 'WANT', isDefault: true },
  { id: '3', name: 'Housing', iconName: 'Home', colorHex: '#38bdf8', bgClass: 'bg-sky-500/10', textClass: 'text-sky-400', isIncome: false, categoryType: 'NEED', isDefault: true },
  { id: '4', name: 'Salary', iconName: 'ArrowDownLeft', colorHex: '#34d399', bgClass: 'bg-emerald-500/10', textClass: 'text-emerald-400', isIncome: true, isDefault: true },
  { id: '5', name: 'Freelance', iconName: 'Laptop', colorHex: '#a7f3d0', bgClass: 'bg-emerald-500/10', textClass: 'text-emerald-400', isIncome: true, isDefault: false },
  { id: '6', name: 'Mutual Funds & Stocks', iconName: 'TrendingUp', colorHex: '#fbbf24', bgClass: 'bg-amber-500/10', textClass: 'text-amber-400', isIncome: false, isInvestment: true, categoryType: 'SAVING', isDefault: true },
];

export type CategoryFilter = 'ALL' | 'EXPENSE' | 'INCOME' | 'INVESTMENT';

export function getCategoryKind(cat: Category): 'EXPENSE' | 'INCOME' | 'INVESTMENT' {
  if (cat.isInvestment || (cat as any).kind === 'INVESTMENT') return 'INVESTMENT';
  const n = (cat.name || '').toLowerCase();
  if (
    n.includes('invest') ||
    n.includes('mutual') ||
    n.includes('stock') ||
    n.includes('crypto') ||
    n.includes('gold') ||
    n.includes('sip') ||
    n.includes('equity')
  ) {
    return 'INVESTMENT';
  }
  if (cat.isIncome) return 'INCOME';
  return 'EXPENSE';
}

export default function CategoriesScreen() {
  const router = useRouter();
  const { colors, isDark } = useTheme();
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
      const kind = getCategoryKind(cat);
      if (filter === 'EXPENSE' && kind !== 'EXPENSE') return false;
      if (filter === 'INCOME' && kind !== 'INCOME') return false;
      if (filter === 'INVESTMENT' && kind !== 'INVESTMENT') return false;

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
    { id: 'INVESTMENT', label: 'Investments' },
  ];

  return (
    <SafeAreaView style={[styles.safeArea, { backgroundColor: colors.bgApp }]}>
      <View style={styles.container}>
        {/* Header Bar - Clean title without back icon */}
        <View style={[styles.headerBar, { borderBottomColor: colors.borderDivider, backgroundColor: colors.bgApp }]}>
          <View>
            <Text style={[styles.headerTitle, { color: colors.textPrimary }]}>Categories</Text>
            <Text style={[styles.headerSubtitle, { color: colors.textSecondary }]}>
              {categories.length} active categories
            </Text>
          </View>
        </View>

        {/* Search & Filter Row */}
        <View style={styles.searchAndFilterSection}>
          {/* Compact Search Box with controlled height */}
          <View style={[styles.searchContainer, { backgroundColor: colors.bgCardSubtle, borderColor: colors.border }]}>
            <Search size={15} color={colors.textMuted} />
            <TextInput
              value={searchQuery}
              onChangeText={setSearchQuery}
              placeholder="Search categories..."
              placeholderTextColor={colors.textMuted}
              style={[styles.searchInput, { color: colors.textPrimary }]}
              clearButtonMode="while-editing"
            />
          </View>

          {/* Filter Pills with Investment option */}
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            style={styles.filterScrollView}
            contentContainerStyle={styles.filterRow}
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

        {/* Category List */}
        <ScrollView
          showsVerticalScrollIndicator={false}
          contentContainerStyle={styles.listContent}
          style={styles.listScrollView}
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
            <View style={styles.categoryCardsList}>
              {filteredCategories.map((cat) => {
                const catBudget = budgets.find((b) => b.categoryId === cat.id);
                const kind = getCategoryKind(cat);
                const isExpense = kind === 'EXPENSE';
                const isIncome = kind === 'INCOME';
                const isInvestment = kind === 'INVESTMENT';

                // Selected category color chosen when adding/editing or semantic fallback
                const categoryColor = cat.colorHex || (cat as any).color || (isExpense ? '#fb7185' : isIncome ? '#34d399' : '#fbbf24');
                const hasCustomColor = !!(cat.colorHex || (cat as any).color);
                const catType = cat.categoryType || (cat.isInvestment ? 'SAVING' : null);

                return (
                  <Pressable
                    key={cat.id}
                    onPress={() => handleEditCategory(cat)}
                    accessibilityRole="button"
                    accessibilityLabel={`Edit ${cat.name}`}
                    style={[
                      styles.categoryCard,
                      isExpense && styles.categoryCardExpense,
                      isIncome && styles.categoryCardIncome,
                      isInvestment && styles.categoryCardInvestment,
                    ]}
                    className="active:scale-[0.98] active:opacity-85"
                  >
                    <View style={styles.categoryCardLeft}>
                      <View
                        style={[
                          styles.categoryIconBox,
                          isExpense && styles.categoryIconBoxExpense,
                          isIncome && styles.categoryIconBoxIncome,
                          isInvestment && styles.categoryIconBoxInvestment,
                          hasCustomColor && {
                            backgroundColor: `${categoryColor}20`,
                            borderColor: `${categoryColor}40`,
                          },
                        ]}
                      >
                        <Tag
                          size={18}
                          color={categoryColor}
                        />
                      </View>

                      <View style={styles.categoryInfoCol}>
                        <View style={styles.categoryNameRow}>
                          <Text style={[styles.categoryNameText, { color: colors.textPrimary }]}>
                            {cat.name}
                          </Text>
                          {!cat.isDefault && (
                            <Text style={styles.customBadgeText}>Custom</Text>
                          )}
                          {catType && !isIncome && (
                            <View
                              style={[
                                styles.typeBadge,
                                catType === 'NEED' && styles.typeBadgeNeed,
                                catType === 'WANT' && styles.typeBadgeWant,
                                catType === 'SAVING' && styles.typeBadgeSaving,
                              ]}
                            >
                              <Text
                                style={[
                                  styles.typeBadgeText,
                                  catType === 'NEED' && { color: '#38bdf8' },
                                  catType === 'WANT' && { color: '#a78bfa' },
                                  catType === 'SAVING' && { color: '#34d399' },
                                ]}
                              >
                                {catType === 'NEED' ? 'Need' : catType === 'WANT' ? 'Want' : 'Saving'}
                              </Text>
                            </View>
                          )}
                        </View>

                        {catBudget && catBudget.limitAmount > 0 && !isIncome && (
                          <Text style={styles.categoryLimitText}>
                            Limit: {formatCurrency(catBudget.limitAmount)}/mo
                          </Text>
                        )}
                      </View>
                    </View>

                    <ChevronRight size={16} color="#64748b" />
                  </Pressable>
                );
              })}
            </View>
          )}
        </ScrollView>

        {/* Bottom CTA Button pinned to the bottom of the screen */}
        <View style={[styles.bottomCtaContainer, { borderTopColor: colors.borderDivider, backgroundColor: colors.bgApp }]}>
          <Pressable
            onPress={() => {
              Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
              setIsAddDrawerOpen(true);
            }}
            accessibilityRole="button"
            accessibilityLabel="Add Category"
            style={styles.addCategoryButton}
            className="active:opacity-90 active:scale-[0.99]"
          >
            <Plus size={18} color="#ffffff" />
            <Text style={styles.addCategoryButtonText}>
              Add Category
            </Text>
          </Pressable>
        </View>
      </View>

      <AddCategoryDrawer
        visible={isAddDrawerOpen}
        onClose={() => setIsAddDrawerOpen(false)}
        onAddCategory={handleAddCategory}
      />

      <CategoryDrawer
        visible={isEditDrawerOpen}
        category={editingCategory}
        existingBudget={budgets.find((b) => b.categoryId === editingCategory?.id)}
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
          const cat = categories.find((c) => c.id === id);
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
  safeArea: {
    flex: 1,
    backgroundColor: '#020617',
  },
  container: {
    flex: 1,
    width: '100%',
    maxWidth: 500,
    alignSelf: 'center',
  },
  headerBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#1e293b',
  },
  headerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  backButton: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: '#0f172a',
    borderWidth: 1,
    borderColor: '#1e293b',
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTitle: {
    color: '#ffffff',
    fontSize: 18,
    fontFamily: 'Inter-Bold',
    fontWeight: '700',
  },
  headerSubtitle: {
    color: '#94a3b8',
    fontSize: 12,
    fontFamily: 'Inter-Regular',
    marginTop: 2,
  },
  searchAndFilterSection: {
    paddingHorizontal: 16,
    paddingTop: 12,
    paddingBottom: 6,
    gap: 10,
  },
  searchContainer: {
    height: 38,
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#0f172a',
    borderWidth: 1,
    borderColor: '#334155',
    borderRadius: 9999,
    paddingHorizontal: 13,
  },
  searchInput: {
    flex: 1,
    height: '100%',
    paddingVertical: 0,
    marginLeft: 8,
    color: '#f8fafc',
    fontSize: 13,
    fontFamily: 'Inter-Regular',
    ...Platform.select({
      web: {
        outlineStyle: 'none',
      },
    }),
  },
  filterScrollView: {
    flexGrow: 0,
  },
  filterRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingBottom: 4,
  },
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
  listScrollView: {
    flex: 1,
  },
  listContent: {
    padding: 16,
    paddingBottom: 24,
  },
  categoryCardsList: {
    gap: 8,
  },
  categoryCard: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: 12,
    borderRadius: 18,
    borderWidth: 1,
  },
  categoryCardExpense: {
    backgroundColor: 'rgba(244, 63, 94, 0.06)',
    borderColor: 'rgba(244, 63, 94, 0.22)',
  },
  categoryCardIncome: {
    backgroundColor: 'rgba(52, 211, 153, 0.06)',
    borderColor: 'rgba(52, 211, 153, 0.22)',
  },
  categoryCardInvestment: {
    backgroundColor: 'rgba(245, 158, 11, 0.06)',
    borderColor: 'rgba(245, 158, 11, 0.22)',
  },
  categoryCardPressed: {
    opacity: 0.85,
    transform: [{ scale: 0.98 }],
  },
  categoryCardLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
    marginRight: 10,
    gap: 12,
  },
  categoryIconBox: {
    width: 42,
    height: 42,
    borderRadius: 13,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  categoryIconBoxExpense: {
    backgroundColor: 'rgba(244, 63, 94, 0.14)',
    borderColor: 'rgba(244, 63, 94, 0.35)',
  },
  categoryIconBoxIncome: {
    backgroundColor: 'rgba(52, 211, 153, 0.14)',
    borderColor: 'rgba(52, 211, 153, 0.35)',
  },
  categoryIconBoxInvestment: {
    backgroundColor: 'rgba(245, 158, 11, 0.14)',
    borderColor: 'rgba(245, 158, 11, 0.35)',
  },
  categoryInfoCol: {
    flex: 1,
  },
  categoryNameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  categoryNameText: {
    color: '#ffffff',
    fontSize: 13,
    fontFamily: 'Inter-SemiBold',
    fontWeight: '600',
    textTransform: 'capitalize',
  },
  customBadgeText: {
    fontSize: 10,
    color: '#a78bfa',
    fontFamily: 'Inter-Medium',
  },
  typeBadge: {
    paddingHorizontal: 6,
    paddingVertical: 1.5,
    borderRadius: 6,
    borderWidth: 1,
    marginLeft: 4,
  },
  typeBadgeNeed: {
    backgroundColor: 'rgba(14, 165, 233, 0.12)',
    borderColor: 'rgba(14, 165, 233, 0.3)',
  },
  typeBadgeWant: {
    backgroundColor: 'rgba(139, 92, 246, 0.12)',
    borderColor: 'rgba(139, 92, 246, 0.3)',
  },
  typeBadgeSaving: {
    backgroundColor: 'rgba(16, 185, 129, 0.12)',
    borderColor: 'rgba(16, 185, 129, 0.3)',
  },
  typeBadgeText: {
    fontSize: 9,
    fontFamily: 'Inter-Bold',
    fontWeight: '700',
  },
  categoryLimitText: {
    fontSize: 11,
    color: '#94a3b8',
    fontFamily: 'JetBrainsMono-Regular',
    marginTop: 2,
  },
  bottomCtaContainer: {
    paddingHorizontal: 16,
    paddingTop: 12,
    paddingBottom: Platform.OS === 'ios' ? 24 : 16,
    borderTopWidth: 1,
    borderTopColor: '#0f172a',
    backgroundColor: '#020617',
  },
  addCategoryButton: {
    height: 48,
    borderRadius: 16,
    backgroundColor: '#7c3aed',
    alignItems: 'center',
    justifyContent: 'center',
    flexDirection: 'row',
    gap: 8,
    ...Platform.select({
      ios: {
        shadowColor: '#7c3aed',
        shadowOffset: { width: 0, height: 4 },
        shadowOpacity: 0.3,
        shadowRadius: 8,
      },
      android: {
        elevation: 4,
      },
      web: {
        boxShadow: '0 4px 12px rgba(124, 58, 237, 0.3)',
      },
    }),
  },
  addCategoryButtonPressed: {
    transform: [{ scale: 0.98 }],
    opacity: 0.9,
  },
  addCategoryButtonText: {
    color: '#ffffff',
    fontSize: 14,
    fontFamily: 'Inter-Bold',
    fontWeight: '700',
  },
});
