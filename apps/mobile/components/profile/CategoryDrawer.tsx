import React, { useState, useEffect, useMemo } from 'react';
import { View, Text, Modal, Pressable, TextInput, ScrollView, StyleSheet, Platform } from 'react-native';
import * as Haptics from 'expo-haptics';
import { Trash2, Tag, Lock } from '../icons';
import { Category, Budget, CategoryType } from '@/domain/models/types';
import { useTheme } from '../../context/ThemeContext';
import { useToast } from '../../context/ToastContext';
import { useReferenceData } from '../../context/ReferenceDataContext';
import { LockedInputField } from '../ui/LockedInputField';
import { ActionButton } from '../ui/ActionButton';
import { useFormDirtyState, useGuardedMutation } from '@/hooks/useGuardedMutation';
import { getActiveCurrencySymbol } from '@/domain/engine/moneyUtils';
import { COPY } from '@/constants/copy';

export interface CategoryDrawerProps {
  visible: boolean;
  onClose: () => void;
  category: Category | null;
  existingBudget?: Budget | null;
  onSaveCategory: (updated: Category, monthlyLimitPaise?: number) => Promise<void> | void;
  onDeleteCategory?: (id: string) => Promise<void> | void;
}

export const CategoryDrawer: React.FC<CategoryDrawerProps> = ({
  visible,
  onClose,
  category,
  existingBudget,
  onSaveCategory,
  onDeleteCategory,
}) => {
  const { colors } = useTheme();
  const toast = useToast();
  const { getOptions } = useReferenceData();
  const budgetPresets = getOptions('budget_preset');
  const classifications = getOptions('category_classification');

  const isEditing = !!category;
  const isDefaultCategory = Boolean(category?.isDefault);

  const [name, setName] = useState('');
  const [isIncome, setIsIncome] = useState(false);
  const [categoryType, setCategoryType] = useState<CategoryType>('NEED');
  const [budgetInput, setBudgetInput] = useState('');
  const [nameError, setNameError] = useState('');

  useEffect(() => {
    if (category) {
      setName(category.name || '');
      setIsIncome(category.isIncome || false);
      setCategoryType(
        category.categoryType ||
        (category.isInvestment ? 'SAVING' : 'WANT')
      );
      const budget = existingBudget?.limitAmount ?? (category as any).budgetLimitPaise;
      setBudgetInput(budget ? Math.round(budget / 100).toString() : '');
      setNameError('');
    } else {
      setName('');
      setIsIncome(false);
      setCategoryType('NEED');
      setBudgetInput('');
      setNameError('');
    }
  }, [category, existingBudget, visible]);

  const categoryColor = category?.colorHex || (category as any)?.color || (isIncome ? '#34d399' : '#fb7185');

  const baselineSnapshot = useMemo(() => {
    if (!category) return null;
    const budget = existingBudget?.limitAmount ?? (category as any).budgetLimitPaise ?? 0;
    return {
      name: category.name || '',
      isIncome: Boolean(category.isIncome),
      categoryType:
        category.categoryType || (category.isInvestment ? 'SAVING' : 'WANT'),
      budgetPaise: Math.round(Number(budget) || 0),
    };
  }, [category, existingBudget]);

  const currentSnapshot = useMemo(
    () => ({
      name,
      isIncome,
      categoryType,
      budgetPaise: Math.round((parseFloat(budgetInput) || 0) * 100),
    }),
    [name, isIncome, categoryType, budgetInput]
  );

  const { isDirty } = useFormDirtyState(baselineSnapshot, currentSnapshot);

  const { execute: runSave, isSubmitting } = useGuardedMutation(
    async () => {
      if (!name.trim()) {
        setNameError(COPY.profile.categoryDrawer.validationName);
        return;
      }
      if (!category) return;

      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
      const budgetLimitPaise = Math.round((parseFloat(budgetInput) || 0) * 100);
      const updatedCategory: Category = {
        ...category,
        name: name.trim(),
        isIncome,
        categoryType: isIncome ? null : categoryType,
      };
      await onSaveCategory(updatedCategory, budgetLimitPaise);
      onClose();
    },
    {
      isDirty: baselineSnapshot ? isDirty : true,
      onNoChanges: () => {
        toast.info('No changes to save');
        onClose();
      },
    }
  );

  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      onRequestClose={() => {
        if (!isSubmitting) onClose();
      }}
    >
      <View style={[styles.backdrop, { backgroundColor: colors.modalBackdrop }]}>
        <Pressable
          style={StyleSheet.absoluteFill}
          onPress={() => {
            if (!isSubmitting) onClose();
          }}
        />

        <View style={[styles.sheetContainer, { backgroundColor: colors.bgCard, borderColor: colors.border }]}>
          <View style={{ backgroundColor: colors.borderSubtle }} className="w-9 h-1 rounded-full mx-auto mb-4" />

          {/* Header without system default tag or cross button */}
          <View style={{ borderBottomColor: colors.borderDivider }} className="pb-4 border-b">
            <Text style={{ color: colors.textPrimary }} className="text-lg font-bold font-sans">
              {isEditing ? COPY.profile.categoryDrawer.editTitle : COPY.profile.categoryDrawer.addTitle}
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
                  {COPY.profile.categoryDrawer.expense}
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
                  {COPY.profile.categoryDrawer.income}
                </Text>
              </Pressable>
            </View>

            {/* Category Name (Locked with right lock icon for system defaults) */}
            <LockedInputField
              label={COPY.profile.categoryDrawer.nameLabel}
              required={true}
              value={name}
              editable={!isDefaultCategory}
              onChangeText={(text) => {
                setName(text);
                if (text.trim()) setNameError('');
              }}
              placeholder={COPY.profile.categoryDrawer.namePlaceholder}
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

            {/* Category Type (Need, Want, Saving) - Only for Expense categories */}
            {!isIncome && (
              isDefaultCategory ? (
                <LockedInputField
                  label={COPY.profile.categoryDrawer.typeLabel}
                  value={
                    categoryType === 'NEED'
                      ? COPY.profile.categories.classifications.need
                      : categoryType === 'WANT'
                      ? COPY.profile.categories.classifications.want
                      : COPY.profile.categories.classifications.saving
                  }
                  editable={false}
                  leftIcon={
                    <View
                      style={[
                        styles.tagBadge,
                        {
                          backgroundColor: `${
                            categoryType === 'NEED'
                              ? '#0ea5e9'
                              : categoryType === 'WANT'
                              ? '#8b5cf6'
                              : '#10b981'
                          }1A`,
                          borderColor: `${
                            categoryType === 'NEED'
                              ? '#0ea5e9'
                              : categoryType === 'WANT'
                              ? '#8b5cf6'
                              : '#10b981'
                          }40`,
                        },
                      ]}
                    >
                      <Tag
                        size={16}
                        color={
                          categoryType === 'NEED'
                            ? '#38bdf8'
                            : categoryType === 'WANT'
                            ? '#a78bfa'
                            : '#34d399'
                        }
                      />
                    </View>
                  }
                  style={{ marginBottom: 8 }}
                />
              ) : (
                <View className="mb-2">
                  <Text style={{ color: colors.textSecondary }} className="text-xs font-semibold font-sans mb-1.5">
                    {COPY.profile.categoryDrawer.typeLabel}
                  </Text>

                  <View
                    style={[
                      styles.typeSegmentContainer,
                      { backgroundColor: colors.bgApp, borderColor: colors.border },
                    ]}
                  >
                    {classifications.map((cls) => {
                      const t = cls.value as CategoryType;
                      const isSelected = categoryType === t;
                      let activeBg = 'rgba(14, 165, 233, 0.15)';
                      let activeBorder = 'rgba(14, 165, 233, 0.4)';
                      let activeText = '#38bdf8';

                      if (t === 'WANT') {
                        activeBg = 'rgba(139, 92, 246, 0.15)';
                        activeBorder = 'rgba(139, 92, 246, 0.4)';
                        activeText = '#a78bfa';
                      } else if (t === 'SAVING') {
                        activeBg = 'rgba(16, 185, 129, 0.15)';
                        activeBorder = 'rgba(16, 185, 129, 0.4)';
                        activeText = '#34d399';
                      }

                      return (
                        <Pressable
                          key={cls.value}
                          onPress={() => {
                            Haptics.selectionAsync().catch(() => {});
                            setCategoryType(t);
                          }}
                          style={[
                            styles.typeSegmentBtn,
                            isSelected && {
                              backgroundColor: activeBg,
                              borderColor: activeBorder,
                              borderWidth: 1,
                            },
                          ]}
                        >
                          <Text
                            style={[
                              styles.typeSegmentText,
                              {
                                color: isSelected ? activeText : colors.textSecondary,
                                fontFamily: isSelected ? 'Inter-Bold' : 'Inter-Medium',
                              },
                            ]}
                          >
                            {cls.label}
                          </Text>
                        </Pressable>
                      );
                    })}
                  </View>
                </View>
              )
            )}

            {/* Monthly Budget Limit */}
            <View className="mb-2">
              <Text style={{ color: colors.textSecondary }} className="text-xs font-semibold font-sans mb-1.5">
                {COPY.profile.categoryDrawer.budgetLimitLabel(getActiveCurrencySymbol())}
              </Text>
              <TextInput
                value={budgetInput}
                onChangeText={setBudgetInput}
                placeholder={COPY.profile.categoryDrawer.budgetLimitPlaceholder}
                placeholderTextColor={colors.textMuted}
                keyboardType="decimal-pad"
                autoComplete="off"
                style={[{ backgroundColor: colors.bgApp, borderColor: colors.border, color: colors.textPrimary }, Platform.select({ web: { outlineStyle: 'none' } as any })]}
                className="px-4 py-3 rounded-xl border font-mono text-sm outline-none input-bg-app"
              />

              {/* Quick Preset Badges */}
              <View className="flex-row flex-wrap gap-2 mt-2">
                {budgetPresets.map((p) => {
                  const valStr = String(p.metadata?.amountRupees ?? p.value);
                  return (
                    <Pressable
                      key={p.value}
                      onPress={() => {
                        Haptics.selectionAsync().catch(() => {});
                        setBudgetInput(valStr);
                      }}
                      style={[
                        {
                          backgroundColor:
                            budgetInput === valStr ? 'rgba(124, 58, 237, 0.2)' : colors.bgApp,
                          borderColor:
                            budgetInput === valStr ? colors.primary : colors.border,
                        },
                      ]}
                      className="px-2.5 py-1 rounded-lg border"
                    >
                      <Text
                        style={{
                          color:
                            budgetInput === valStr ? colors.primaryLight : colors.textSecondary,
                        }}
                        className="text-xs font-mono"
                      >
                        {p.label}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            </View>
          </ScrollView>

          {/* Action CTAs */}
          <View style={{ borderTopColor: colors.borderDivider }} className="gap-y-2 pt-2 border-t">
            <ActionButton
              onPress={() => runSave()}
              isLoading={isSubmitting}
              label={COPY.profile.categoryDrawer.saveCta}
              loadingLabel={COPY.profile.categoryDrawer.savingCta}
            />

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
                  {COPY.profile.categoryDrawer.deleteCta}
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
    backgroundColor: 'transparent',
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
  typeSegmentContainer: {
    flexDirection: 'row',
    borderRadius: 12,
    borderWidth: 1,
    padding: 3,
    gap: 4,
  },
  typeSegmentBtn: {
    flex: 1,
    paddingVertical: 9,
    paddingHorizontal: 4,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
  },
  typeSegmentText: {
    fontSize: 11,
    letterSpacing: -0.2,
  },
});
