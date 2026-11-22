import React, { useState } from 'react';
import { View, Text, Modal, Pressable, TextInput, ScrollView, StyleSheet } from 'react-native';
import { X, Lock } from '../icons';

interface CategoryModalProps {
  visible: boolean;
  onClose: () => void;
  onSave: (category: { name: string; isIncome: boolean; budgetLimitPaise: number }) => void;
  initialData?: { name: string; isIncome: boolean; budgetLimitPaise: number; isDefault?: boolean } | null;
}

export const CategoryDrawer: React.FC<CategoryModalProps> = ({
  visible,
  onClose,
  onSave,
  initialData,
}) => {
  const isEditing = !!initialData;
  const isDefaultCategory = initialData?.isDefault ?? false;

  const [name, setName] = useState(initialData?.name || '');
  const [isIncome, setIsIncome] = useState(initialData?.isIncome || false);
  const [budgetInput, setBudgetInput] = useState(
    initialData ? (initialData.budgetLimitPaise / 100).toString() : ''
  );

  const [nameError, setNameError] = useState('');

  const handleSave = () => {
    if (!name.trim()) {
      setNameError('Please enter a category name');
      return;
    }
    const budgetLimitPaise = Math.round((parseFloat(budgetInput) || 0) * 100);
    onSave({
      name: name.trim(),
      isIncome,
      budgetLimitPaise,
    });
    onClose();
  };

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} />

        <View style={styles.sheetContainer}>
          <View className="w-9 h-1 bg-slate-700/60 rounded-full mx-auto mb-4" />

          {/* Header */}
          <View className="flex-row items-center justify-between pb-4 border-b border-slate-800">
            <View className="flex-row items-center space-x-2">
              <Text className="text-white text-lg font-bold font-sans">
                {isEditing ? 'Edit Category' : 'Add Category'}
              </Text>
              {isDefaultCategory && (
                <View className="px-2 py-0.5 rounded-full bg-slate-800 border border-slate-700 flex-row items-center space-x-1">
                  <Lock size={10} color="#94a3b8" />
                  <Text className="text-slate-400 text-[10px] font-mono">System Default</Text>
                </View>
              )}
            </View>
            <Pressable
              onPress={onClose}
              className="size-9 rounded-full bg-slate-800 items-center justify-center active:scale-95"
            >
              <X size={18} color="#94a3b8" />
            </Pressable>
          </View>

          <ScrollView className="my-4 space-y-4">
            {/* Type Badges: Income is Emerald Green, Expense is Red/Rose Invariant */}
            <View className="flex-row p-1 rounded-xl bg-slate-950 border border-slate-800 mb-2">
              <Pressable
                onPress={() => !isDefaultCategory && setIsIncome(false)}
                className={`flex-1 py-2 rounded-lg items-center ${
                  !isIncome ? 'bg-rose-500/10 border border-rose-500/30' : ''
                }`}
              >
                <Text className={`text-xs font-sans font-bold ${!isIncome ? 'text-rose-400' : 'text-slate-400'}`}>
                  Expense
                </Text>
              </Pressable>

              <Pressable
                onPress={() => !isDefaultCategory && setIsIncome(true)}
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
                onChangeText={setName}
                editable={!isDefaultCategory}
                placeholder="e.g. Subscriptions, Gaming"
                placeholderTextColor="#64748b"
                className={`px-4 py-3 rounded-xl border text-slate-100 font-sans text-sm ${
                  isDefaultCategory ? 'bg-slate-950/40 border-slate-800/50 text-slate-400' : 'bg-slate-950 border-slate-800 focus:border-violet-500'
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
            </View>
          </ScrollView>

          {/* Submit Button */}
          <Pressable
            onPress={handleSave}
            className="h-12 rounded-xl bg-gradient-to-r from-violet-600 to-violet-500 items-center justify-center active:scale-[0.97]"
          >
            <Text className="text-white font-bold font-sans text-base">
              Save Category
            </Text>
          </Pressable>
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
    backgroundColor: '#0f172a', // Slate-900
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    borderTopWidth: 1,
    borderLeftWidth: 1,
    borderRightWidth: 1,
    borderColor: '#1e293b',
    padding: 20,
    maxHeight: '90%',
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: -10 },
    shadowOpacity: 0.5,
    shadowRadius: 20,
    elevation: 24,
  },
});
