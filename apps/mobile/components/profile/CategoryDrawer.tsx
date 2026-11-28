import React, { useState, useEffect } from 'react';
import { View, Text, Modal, Pressable, TextInput, ScrollView, StyleSheet, Platform } from 'react-native';
import * as Haptics from 'expo-haptics';
import { Trash2, Tag } from '../icons';
import { Category, Budget } from '@/domain/models/types';
import { useTheme } from '../../context/ThemeContext';
import { LockedInputField } from '../ui/LockedInputField';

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
];

export const CategoryDrawer: React.FC<CategoryDrawerProps> = ({
  visible,
  onClose,
  category,
  existingBudget,
  onSaveCategory,
  onDeleteCategory,
}) => {
  const { colors } = useTheme();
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

  const categoryColor = category?.colorHex || (category as any)?.color || (isIncome ? '#34d399' : '#fb7185');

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

        <View style={[styles.sheetContainer, { backgroundColor: colors.bgCard, borderColor: colors.border }]}>
          <View style={{ backgroundColor: colors.borderSubtle }} className="w-9 h-1 rounded-full mx-auto mb-4" />

          {/* Header without system default tag or cross button */}
          <View style={{ borderBottomColor: colors.borderDivider }} className="pb-4 border-b">
            <Text style={{ color: colors.textPrimary }} className="text-lg font-bold font-sans">
              {isEditing ? 'Edit Category' : 'Add Category'}
            </Text>
          </View>

          <ScrollView className="my-4 gap-y-4" showsVerticalScrollIndicator={false}>
            {/* Type Badges: Expense is Rose, Income is Emerald */}
            <View style={{ backgroundColor: colors.bgApp, borderColor: colors.border }} className="flex-row p-1 rounded-xl border mb-2">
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

            {/* Category Name (Locked with right lock icon for system defaults) */}
            <LockedInputField
              label="Category Name"
              required={true}
              value={name}
              editable={!isDefaultCategory}
              onChangeText={(text) => {
                setName(text);
                if (text.trim()) setNameError('');
              }}
              placeholder="e.g. Subscriptions, Gaming"
              placeholderTextColor={colors.textMuted}
              error={nameError}
              leftIcon={
                <View
                  style={[
                    styles.tagBadge,
                    {
                      backgroundColor: `${categoryColor}1A`,
                      borderColor: `${categoryColor}40`,
                    },
                  ]}
                >
                  <Tag size={16} color={categoryColor} />
                </View>
              }
              style={{ marginBottom: 8 }}
            />

            {/* Monthly Budget Limit */}
            <View className="mb-2">
              <Text style={{ color: colors.textSecondary }} className="text-xs font-semibold font-sans mb-1.5">
                Monthly Budget Limit (₹)
              </Text>
              <TextInput
                value={budgetInput}
                onChangeText={setBudgetInput}
                placeholder="5000"
                placeholderTextColor={colors.textMuted}
                keyboardType="decimal-pad"
                style={[{ backgroundColor: colors.bgApp, borderColor: colors.border, color: colors.textPrimary }, Platform.select({ web: { outlineStyle: 'none' } as any })]}
                className="px-4 py-3 rounded-xl border font-mono text-sm outline-none"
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
                    style={[
                      {
                        backgroundColor:
                          budgetInput === p.value.toString() ? 'rgba(124, 58, 237, 0.2)' : colors.bgApp,
                        borderColor:
                          budgetInput === p.value.toString() ? colors.primary : colors.border,
                      },
                    ]}
                    className="px-2.5 py-1 rounded-lg border"
                  >
                    <Text
                      style={{
                        color:
                          budgetInput === p.value.toString() ? colors.primaryLight : colors.textSecondary,
                      }}
                      className="text-xs font-mono"
                    >
                      {p.label}
                    </Text>
                  </Pressable>
                ))}
              </View>
            </View>
          </ScrollView>

          {/* Action CTAs */}
          <View style={{ borderTopColor: colors.borderDivider }} className="gap-y-2 pt-2 border-t">
            <Pressable
              onPress={handleSave}
              disabled={isSubmitting}
              style={{ backgroundColor: colors.primary }}
              className="h-12 rounded-xl items-center justify-center active:scale-[0.97]"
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
  inputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#020617',
    borderWidth: 1,
    borderColor: '#1e293b',
    borderRadius: 14,
    height: 48,
    paddingHorizontal: 14,
  },
  inputRowLocked: {
    backgroundColor: 'rgba(2, 6, 23, 0.5)',
    borderColor: 'rgba(30, 41, 59, 0.6)',
  },
  tagBadge: {
    width: 28,
    height: 28,
    borderRadius: 8,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 10,
  },
  inputField: {
    flex: 1,
    height: '100%',
    paddingVertical: 0,
    fontSize: 14,
    fontFamily: 'Inter',
    color: '#f8fafc',
    ...Platform.select({
      web: {
        outlineStyle: 'none',
      },
    }),
  },
  inputFieldLocked: {
    color: '#94a3b8',
  },
  lockIconWrapper: {
    marginLeft: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
