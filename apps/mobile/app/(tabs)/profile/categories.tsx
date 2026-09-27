import React, { useState, useEffect, useCallback } from 'react';
import { View, Text, SafeAreaView, ScrollView, Pressable } from 'react-native';
import { useRouter } from 'expo-router';
import { ArrowLeft, Plus, Lock, Pencil, Trash2 } from '../../../components/icons';
import { SqliteFinanceRepository } from '../../../services/SqliteFinanceRepository';
import { AddCategoryDrawer } from '../../../components/profile/AddCategoryDrawer';
import { CategoryDrawer } from '../../../components/profile/CategoryDrawer';
import { Category } from '@finance-tracker/shared/domain/models/types';
import { formatCurrency } from '@finance-tracker/shared/domain/engine/moneyUtils';

const DEFAULT_CATEGORIES: Category[] = [
  { id: '1', name: 'Groceries', iconName: 'ShoppingBag', colorHex: '#fb7185', bgClass: 'bg-rose-500/10', textClass: 'text-rose-400', isIncome: false, isDefault: true },
  { id: '2', name: 'Dining Out', iconName: 'Utensils', colorHex: '#f59e0b', bgClass: 'bg-amber-500/10', textClass: 'text-amber-400', isIncome: false, isDefault: true },
  { id: '3', name: 'Housing', iconName: 'Home', colorHex: '#38bdf8', bgClass: 'bg-sky-500/10', textClass: 'text-sky-400', isIncome: false, isDefault: true },
  { id: '4', name: 'Salary', iconName: 'ArrowDownLeft', colorHex: '#34d399', bgClass: 'bg-emerald-500/10', textClass: 'text-emerald-400', isIncome: true, isDefault: true },
  { id: '5', name: 'Freelance', iconName: 'Laptop', colorHex: '#a7f3d0', bgClass: 'bg-emerald-500/10', textClass: 'text-emerald-400', isIncome: true, isDefault: false },
];

export default function CategoriesScreen() {
  const router = useRouter();
  const [categories, setCategories] = useState<Category[]>(DEFAULT_CATEGORIES);
  const [isAddDrawerOpen, setIsAddDrawerOpen] = useState(false);
  const [isEditDrawerOpen, setIsEditDrawerOpen] = useState(false);
  const [editingCategory, setEditingCategory] = useState<Category | null>(null);

  const repo = React.useMemo(() => new SqliteFinanceRepository(), []);

  const loadCategories = useCallback(async () => {
    try {
      const data = await repo.getCategories();
      if (data && data.length > 0) {
        setCategories(data);
      }
    } catch {
      // fallback
    }
  }, [repo]);

  useEffect(() => {
    loadCategories();
  }, [loadCategories]);

  const handleAddCategory = async (newCat: Partial<Category>) => {
    try {
      await repo.addCategory(newCat as any);
      await loadCategories();
    } catch {
      setCategories((prev) => [...prev, { ...newCat, id: `cat-${Date.now()}` } as Category]);
    }
  };

  const handleDelete = async (id: string, isDefault: boolean) => {
    if (isDefault) return;
    try {
      await repo.deleteCategory(id);
      await loadCategories();
    } catch {
      setCategories((prev) => prev.filter((c) => c.id !== id));
    }
  };

  return (
    <SafeAreaView className="flex-1 bg-slate-950">
      <View className="flex-row items-center justify-between px-4 py-3 border-b border-slate-800">
        <View className="flex-row items-center space-x-3">
          <Pressable
            onPress={() => router.back()}
            className="size-10 rounded-full bg-slate-900 border border-slate-800 items-center justify-center active:scale-95"
          >
            <ArrowLeft size={18} color="#94a3b8" />
          </Pressable>
          <View>
            <Text className="text-white text-lg font-bold font-sans">
              Categories & Budgets
            </Text>
            <Text className="text-slate-400 text-xs font-sans">
              {categories.length} active categories
            </Text>
          </View>
        </View>

        <Pressable
          onPress={() => setIsAddDrawerOpen(true)}
          className="size-10 rounded-full bg-violet-600 border border-violet-500 items-center justify-center active:scale-95 shadow-md"
        >
          <Plus size={20} color="#ffffff" />
        </Pressable>
      </View>

      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ padding: 16, paddingBottom: 80 }}
        className="flex-1 space-y-3"
      >
        {categories.map((cat) => (
          <View
            key={cat.id}
            className="flex-row items-center justify-between p-4 rounded-2xl bg-slate-900 border border-slate-800"
          >
            <View className="flex-row items-center space-x-3 flex-1 mr-2">
              <View
                className="size-10 rounded-xl items-center justify-center"
                style={{ backgroundColor: cat.colorHex ? `${cat.colorHex}20` : '#8b5cf620' }}
              >
                <Text className="text-base font-bold text-white">
                  {cat.name.charAt(0)}
                </Text>
              </View>

              <View>
                <View className="flex-row items-center space-x-1.5">
                  <Text className="text-white text-sm font-semibold font-sans">
                    {cat.name}
                  </Text>
                  {cat.isDefault && <Lock size={12} color="#64748b" />}
                </View>
                <Text
                  className={`text-xs font-sans mt-0.5 ${
                    cat.isIncome ? 'text-emerald-400 font-medium' : 'text-slate-400'
                  }`}
                >
                  {cat.isIncome ? 'Income Category' : 'Expense Category'}
                </Text>
              </View>
            </View>

            <View className="flex-row items-center space-x-2">
              <Pressable
                onPress={() => {
                  setEditingCategory(cat);
                  setIsEditDrawerOpen(true);
                }}
                className="size-8 rounded-lg bg-slate-800 items-center justify-center active:scale-95"
              >
                <Pencil size={14} color="#94a3b8" />
              </Pressable>

              {!cat.isDefault && (
                <Pressable
                  onPress={() => handleDelete(cat.id, !!cat.isDefault)}
                  className="size-8 rounded-lg bg-rose-500/10 border border-rose-500/20 items-center justify-center active:scale-95"
                >
                  <Trash2 size={14} color="#fb7185" />
                </Pressable>
              )}
            </View>
          </View>
        ))}
      </ScrollView>

      <AddCategoryDrawer
        visible={isAddDrawerOpen}
        onClose={() => setIsAddDrawerOpen(false)}
        onAddCategory={handleAddCategory}
      />

      {editingCategory && (
        <CategoryDrawer
          visible={isEditDrawerOpen}
          initialData={{
            name: editingCategory.name,
            isIncome: !!editingCategory.isIncome,
            budgetLimitPaise: 0,
            isDefault: editingCategory.isDefault,
          }}
          onClose={() => {
            setIsEditDrawerOpen(false);
            setEditingCategory(null);
          }}
          onSave={async (data) => {
            try {
              await repo.updateCategory(editingCategory.id, data as any);
              await loadCategories();
            } catch {
              // fallback
            }
          }}
        />
      )}
    </SafeAreaView>
  );
}
