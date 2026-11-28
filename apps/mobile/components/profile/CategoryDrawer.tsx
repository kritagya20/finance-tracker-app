import React, { useState, useEffect } from 'react';
import { View, Text, Modal, Pressable, TextInput, ScrollView, StyleSheet, Platform } from 'react-native';
import * as Haptics from 'expo-haptics';
import { X, Lock, Trash2, Tag, AlertTriangle } from '../icons';
import { Category, Budget } from '@/domain/models/types';

export interface CategoryDrawerProps {
  visible: boolean;
  onClose: () => void;
  category: Category | null;
  existingBudget?: Budget | null;
  onSaveCategory: (updated: Category, monthlyLimitPaise?: number) => Promise<void> | void;
  onDeleteCategory?: (id: string) => Promise<void> | void;
}

const BUDGET_PRESETS = [
  { label: '₹2,000', value: 2000 },
  { label: '₹5,000', value: 5000 },
  { label: '₹10,000', value: 10000 },
  { label: '₹25,000', value: 25000 },
  { label: '₹50,000', value: 50000 },
];

export const CategoryDrawer: React.FC<CategoryDrawerProps> = ({
  visible,
  onClose,
  category,
  existingBudget,
  onSaveCategory,
  onDeleteCategory,
}) => {
  const isEditing = !!category;
  const isDefaultCategory = Boolean(
    category &&
      (category.isDefault ||
        [
          'cat_dining',
          'cat_groceries',
          'cat_fuel',
          'cat_bills',
          'cat_entertainment',
          'cat_shopping',
          'cat_salary',
          'cat_freelance',
        ].includes(category.id))
  );

  const [name, setName] = useState('');
  const [isIncome, setIsIncome] = useState(false);
  const [budgetInput, setBudgetInput] = useState('');
  const [nameError, setNameError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    if (category) {
      setName(category.name || '');
      setIsIncome(category.isIncome || false);
      const budget = existingBudget?.limitAmount ?? (category as any).budgetLimitPaise;
      setBudgetInput(budget ? Math.round(budget / 100).toString() : '');
      setNameError('');
    } else {
      setName('');
      setIsIncome(false);
      setBudgetInput('');
      setNameError('');
    }
  }, [category, existingBudget, visible]);

  const handleSave = async () => {
    if (!name.trim()) {
      setNameError('Please enter a category name');
      return;
    }
    if (!category) return;

    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
    setIsSubmitting(true);
    try {
      const budgetLimitPaise = Math.round((parseFloat(budgetInput) || 0) * 100);
      const updatedCategory: Category = {
        ...category,
        name: name.trim(),
        isIncome,
      };
      await onSaveCategory(updatedCategory, budgetLimitPaise);
      onClose();
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} />

        <View style={styles.sheetContainer}>
          <View className="w-9 h-1 bg-slate-700/60 rounded-full mx-auto mb-4" />

          {/* Header */}
          <View className="flex-row items-center justify-between pb-4 border-b border-slate-800">
            <View className="flex-row items-center gap-x-2">
              <Text className="text-white text-lg font-bold font-sans">
                {isEditing ? 'Edit Category' : 'Add Category'}
              </Text>
              {isDefaultCategory && (
                <View className="px-2 py-0.5 rounded-full bg-slate-800 border border-slate-700 flex-row items-center gap-x-1">
                  <Lock size={10} color="#94a3b8" />
                  <Text className="text-slate-400 text-[10px] font-mono">System Default</Text>
                </View>
              )}
            </View>
            <Pressable
              onPress={onClose}
              accessibilityRole="button"
              accessibilityLabel="Close Drawer"
              className="size-9 rounded-full bg-slate-800 items-center justify-center active:scale-95"
            >
              <X size={18} color="#94a3b8" />
            </Pressable>
          </View>

          <ScrollView className="my-4 gap-y-4" showsVerticalScrollIndicator={false}>
            {/* Type Badges: Expense is Rose, Income is Emerald */}
            <View className="flex-row p-1 rounded-xl bg-slate-950 border border-slate-800 mb-2">
              <Pressable
                disabled={isDefaultCategory}
                onPress={() => {
                  Haptics.selectionAsync().catch(() => {});
                  setIsIncome(false);
                }}
                className={`flex-1 py-2 rounded-lg items-center ${
                  !isIncome ? 'bg-rose-500/10 border border-rose-500/30' : ''
                }`}
              >
                <Text className={`text-xs font-sans font-bold ${!isIncome ? 'text-rose-400' : 'text-slate-400'}`}>
                  Expense
                </Text>
              </Pressable>

              <Pressable
                disabled={isDefaultCategory}
                onPress={() => {
                  Haptics.selectionAsync().catch(() => {});
                  setIsIncome(true);
                }}
                className={`flex-1 py-2 rounded-lg items-center ${
                  isIncome ? 'bg-emerald-500/10 border border-emerald-500/30' : ''
                }`}
              >
                <Text className={`text-xs font-sans font-bold ${isIncome ? 'text-emerald-400' : 'text-slate-400'}`}>
                  Income
                </Text>
              </Pressable>
            </View>

            {/* Category Name (Locked for system defaults) */}
            <View className="mb-2">
              <Text className="text-slate-300 text-xs font-semibold font-sans mb-1.5">
                Category Name
                <Text className="text-rose-500 ml-0.5" aria-hidden={true}>*</Text>
              </Text>
              <TextInput
                value={name}
                onChangeText={(text) => {
                  setName(text);
                  if (text.trim()) setNameError('');
                }}
                editable={!isDefaultCategory}
                placeholder="e.g. Subscriptions, Gaming"
                placeholderTextColor="#64748b"
                className={`px-4 py-3 rounded-xl border text-slate-100 font-sans text-sm ${
                  isDefaultCategory
                    ? 'bg-slate-950/40 border-slate-800/50 text-slate-400'
                    : 'bg-slate-950 border-slate-800 focus:border-violet-500'
                }`}
              />
              {nameError.length > 0 && (
                <Text className="text-rose-400 text-xs font-sans mt-1">{nameError}</Text>
              )}
            </View>

            {/* Monthly Budget Limit */}
            <View className="mb-2">
              <Text className="text-slate-300 text-xs font-semibold font-sans mb-1.5">
                Monthly Budget Limit (₹)
              </Text>
              <TextInput
                value={budgetInput}
                onChangeText={setBudgetInput}
                placeholder="5000"
                placeholderTextColor="#64748b"
                keyboardType="decimal-pad"
                className="px-4 py-3 rounded-xl bg-slate-950 border border-slate-800 text-slate-100 font-mono text-sm focus:border-violet-500"
              />

              {/* Quick Preset Badges */}
              <View className="flex-row flex-wrap gap-2 mt-2">
                {BUDGET_PRESETS.map((p) => (
                  <Pressable
                    key={p.value}
                    onPress={() => {
                      Haptics.selectionAsync().catch(() => {});
                      setBudgetInput(p.value.toString());
                    }}
                    className={`px-2.5 py-1 rounded-lg border ${
                      budgetInput === p.value.toString()
                        ? 'bg-violet-600/20 border-violet-500 text-violet-300'
                        : 'bg-slate-800/60 border-slate-700/60'
                    }`}
                  >
                    <Text
                      className={`text-xs font-mono ${
                        budgetInput === p.value.toString() ? 'text-violet-300 font-bold' : 'text-slate-400'
                      }`}
                    >
                      {p.label}
                    </Text>
                  </Pressable>
                ))}
              </View>
            </View>

            {isDefaultCategory && (
              <View className="p-3 rounded-xl bg-slate-950/60 border border-slate-800/80 flex-row items-center gap-x-2">
                <AlertTriangle size={14} color="#f59e0b" />
                <Text className="text-slate-400 text-xs font-sans flex-1">
                  Default system categories cannot be renamed or deleted, but budget limits can be tailored anytime.
                </Text>
              </View>
            )}
          </ScrollView>

          {/* Action CTAs */}
          <View className="gap-y-2 pt-2 border-t border-slate-800">
            <Pressable
              onPress={handleSave}
              disabled={isSubmitting}
              className="h-12 rounded-xl bg-violet-600 items-center justify-center active:scale-[0.97]"
            >
              <Text className="text-white font-bold font-sans text-base">
                {isSubmitting ? 'Saving...' : 'Save Category'}
              </Text>
            </Pressable>

            {!isDefaultCategory && onDeleteCategory && category && (
              <Pressable
                onPress={() => {
                  Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
                  onDeleteCategory(category.id);
                  onClose();
                }}
                className="h-11 rounded-xl bg-rose-500/10 border border-rose-500/30 items-center justify-center active:scale-[0.97] flex-row gap-x-2"
              >
                <Trash2 size={16} color="#f43f5e" />
                <Text className="text-rose-400 font-bold font-sans text-sm">
                  Delete Category
                </Text>
              </Pressable>
            )}
          </View>
        </View>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.75)',
    justifyContent: 'flex-end',
    alignItems: 'center',
    width: '100%',
  },
  sheetContainer: {
    width: '100%',
    maxWidth: 500,
    alignSelf: 'center',
    backgroundColor: '#0f172a',
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    borderTopWidth: 1,
    borderLeftWidth: 1,
    borderRightWidth: 1,
    borderColor: '#1e293b',
    padding: 20,
    maxHeight: '90%',
    ...Platform.select({
      ios: {
        shadowColor: '#000000',
        shadowOffset: { width: 0, height: -10 },
        shadowOpacity: 0.5,
        shadowRadius: 20,
      },
      android: {
        elevation: 24,
      },
      web: {
        boxShadow: '0 -10px 20px rgba(0, 0, 0, 0.5)',
      },
    }),
  },
});
