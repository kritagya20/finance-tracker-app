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
import { FinanceService } from '@/services/FinanceService';
import { AddCategoryDrawer } from '../../../components/profile/AddCategoryDrawer';
import { CategoryDrawer } from '../../../components/profile/CategoryDrawer';
import { ConfirmDeleteModal } from '../../../components/common/ConfirmDeleteModal';
import { EmptyState } from '../../../components/common/EmptyState';
import { Category, Budget } from '@/domain/models/types';
import { formatCurrency } from '@/domain/engine/moneyUtils';
import { useTheme } from '../../../context/ThemeContext';
import { useReferenceData } from '../../../context/ReferenceDataContext';
import { useToast } from '../../../context/ToastContext';
import { useGuardedMutation } from '@/hooks/useGuardedMutation';
import { COPY } from '@/constants/copy';

export type CategoryFilter = 'ALL' | 'EXPENSE' | 'INCOME' | 'INVESTMENT';

export function getCategoryKind(cat: Category): 'EXPENSE' | 'INCOME' | 'INVESTMENT' {
  if (cat.isInvestment || cat.categoryType === 'SAVING' || (cat as any).kind === 'INVESTMENT') {
    return 'INVESTMENT';
  }
  if (cat.isIncome) return 'INCOME';
  return 'EXPENSE';
}

export default function CategoriesScreen() {
  const router = useRouter();
  const { colors, isDark } = useTheme();
  const { getOptions } = useReferenceData();
  const toast = useToast();
  const filterTabs = useMemo(
    () => getOptions('category_filter_tab').map((o) => ({ id: o.value as CategoryFilter, label: o.label })),
    [getOptions]
  );

  const [categories, setCategories] = useState<Category[]>([]);
  const [budgets, setBudgets] = useState<Budget[]>([]);
  const [filter, setFilter] = useState<CategoryFilter>('ALL');
  const [searchQuery, setSearchQuery] = useState('');

  const [isAddDrawerOpen, setIsAddDrawerOpen] = useState(false);
  const [isEditDrawerOpen, setIsEditDrawerOpen] = useState(false);
  const [editingCategory, setEditingCategory] = useState<Category | null>(null);
  const [categoryToDelete, setCategoryToDelete] = useState<Category | null>(null);

  const repo = useMemo(() => FinanceService.getRepo(), []);

  const loadData = useCallback(async () => {
    try {
      const [cats, bdgts] = await Promise.all([
        repo.getCategories(),
        repo.getBudgets(),
      ]);
      setCategories(cats || []);
      setBudgets(bdgts || []);
    } catch {
      // ignore offline error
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

  const handleAddCategory = async (
    newCat: Partial<Category>,
    opts?: { idempotencyKey?: string }
  ) => {
    try {
      await repo.addCategory(newCat as any, opts);
      await loadData();
      setIsAddDrawerOpen(false);
    } catch (err) {
      toast.fromError(err, COPY.profile.categories.toasts.addFailed);
      throw err;
    }
  };

  const handleEditCategory = (cat: Category) => {
    setEditingCategory(cat);
    setIsEditDrawerOpen(true);
  };

  const { execute: runConfirmDelete, isSubmitting: isDeletingCategory } = useGuardedMutation(async () => {
    if (!categoryToDelete || categoryToDelete.isDefault) return;
    try {
      await repo.deleteCategory(categoryToDelete.id);
      await loadData();
      setCategoryToDelete(null);
      toast.success(COPY.profile.categories.toasts.deleted, COPY.profile.categories.scopeTitle);
    } catch (err) {
      toast.fromError(err, COPY.profile.categories.toasts.deleteFailed);
    }
  });

  const handleConfirmDelete = () => {
    void runConfirmDelete();
  };

  return (
    <SafeAreaView style={[styles.safeArea, { backgroundColor: colors.bgApp }]}>
      <View style={styles.container}>
        {/* Header Bar - Clean title without back icon */}
        <View style={[styles.headerBar, { borderBottomColor: colors.borderDivider, backgroundColor: colors.bgApp }]}>
          <View>
            <Text style={[styles.headerTitle, { color: colors.textPrimary }]}>{COPY.profile.categories.title}</Text>
            <Text style={[styles.headerSubtitle, { color: colors.textSecondary }]}>
              {COPY.profile.categories.subtitle(categories.length)}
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
              placeholder={COPY.profile.categories.searchPlaceholder}
              placeholderTextColor={colors.textMuted}
              autoComplete="off"
              style={[styles.searchInput, { color: colors.textPrimary }]}
              className="outline-none input-bg-subtle"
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
                  accessibilityLabel={COPY.profile.categories.filterA11y(tab.label)}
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
              title={COPY.profile.categories.emptyTitle}
              description={COPY.profile.categories.emptyDescription}
              actionLabel={COPY.profile.categories.addCta}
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
                    accessibilityLabel={COPY.profile.categories.editA11y(cat.name)}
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
                            <Text style={styles.customBadgeText}>{COPY.profile.categories.customBadge}</Text>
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
                                {catType === 'NEED'
                                  ? COPY.profile.categories.classifications.need
                                  : catType === 'WANT'
                                  ? COPY.profile.categories.classifications.want
                                  : COPY.profile.categories.classifications.saving}
                              </Text>
                            </View>
                          )}
                        </View>

                        {catBudget && catBudget.limitAmount > 0 && !isIncome && (
                          <Text style={styles.categoryLimitText}>
                            {COPY.profile.categories.limitMonthly(formatCurrency(catBudget.limitAmount))}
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
            accessibilityLabel={COPY.profile.categories.addCta}
            style={styles.addCategoryButton}
            className="active:opacity-90 active:scale-[0.99]"
          >
            <Plus size={18} color="#ffffff" />
            <Text style={styles.addCategoryButtonText}>
              {COPY.profile.categories.addCta}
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
            setIsEditDrawerOpen(false);
            setEditingCategory(null);
          } catch (err) {
            toast.fromError(err, COPY.profile.categories.toasts.updateFailed);
            throw err;
          }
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
        title={COPY.profile.categories.deleteModal.title}
        description={COPY.profile.categories.deleteModal.description(categoryToDelete?.name)}
        confirmLabel={COPY.profile.categories.deleteModal.confirmLabel}
        isLoading={isDeletingCategory}
        onConfirm={handleConfirmDelete}
        onCancel={() => {
          if (!isDeletingCategory) setCategoryToDelete(null);
        }}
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
