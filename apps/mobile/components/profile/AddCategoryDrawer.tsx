import React, { useState } from 'react';
import { View, Text, Modal, Pressable, TextInput, ScrollView, StyleSheet, Platform } from 'react-native';
import { ArrowLeft, X, Tag } from '../icons';
import { Category } from '@/domain/models/types';

interface AddCategoryDrawerProps {
  visible: boolean;
  onClose: () => void;
  onAddCategory: (category: Partial<Category>) => void;
}

const COLOR_PALETTE = [
  '#f43f5e', '#ec4899', '#d946ef', '#a855f7',
  '#8b5cf6', '#6366f1', '#3b82f6', '#0ea5e9',
  '#06b6d4', '#14b8a6', '#10b981', '#22c55e',
  '#84cc16', '#eab308', '#f97316', '#ef4444',
];

export const AddCategoryDrawer: React.FC<AddCategoryDrawerProps> = ({
  visible,
  onClose,
  onAddCategory,
}) => {
  const [name, setName] = useState('');
  const [isIncome, setIsIncome] = useState(false);
  const [selectedColor, setSelectedColor] = useState(COLOR_PALETTE[0]);
  const [error, setError] = useState('');

  const handleSubmit = () => {
    if (!name.trim()) {
      setError('Please enter a category name');
      return;
    }

    onAddCategory({
      name: name.trim(),
      iconName: 'Tag',
      colorHex: selectedColor,
      bgClass: 'bg-violet-500/10',
      textClass: 'text-violet-400',
      isIncome,
      isDefault: false,
    });

    setName('');
    setIsIncome(false);
    setSelectedColor(COLOR_PALETTE[0]);
    setError('');
    onClose();
  };

  return (
    <Modal visible={visible} animationType="slide" transparent>
      <View style={styles.backdrop}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} />
        <View style={styles.sheetContainer}>
          {/* Pull Handle */}
          <View className="w-9 h-1 rounded-full bg-slate-700/60 mx-auto my-2.5" />

          {/* Header */}
          <View className="flex-row items-center justify-between px-5 py-3 border-b border-slate-800">
            <View className="flex-row items-center gap-x-3">
              <Pressable
                onPress={onClose}
                className="size-10 rounded-full bg-slate-800/80 border border-slate-700 items-center justify-center active:scale-95"
              >
                <ArrowLeft size={18} color="#94a3b8" />
              </Pressable>
              <View>
                <Text className="text-white text-lg font-bold font-sans">
                  Add New Category
                </Text>
                <Text className="text-slate-400 text-xs font-sans">
                  Custom Expense or Income Category
                </Text>
              </View>
            </View>

            <Pressable
              onPress={onClose}
              className="size-10 rounded-full bg-slate-800/80 border border-slate-700 items-center justify-center active:scale-95"
            >
              <X size={18} color="#94a3b8" />
            </Pressable>
          </View>

          <ScrollView className="flex-1 p-5 gap-y-4">
            {/* Type Segment */}
            <View className="flex-row p-1 rounded-2xl bg-slate-950 border border-slate-800">
              <Pressable
                onPress={() => setIsIncome(false)}
                className={`flex-1 py-2.5 rounded-xl items-center active:scale-95 ${
                  !isIncome ? 'bg-rose-500/20 border border-rose-500/40' : ''
                }`}
              >
                <Text className={`text-xs font-bold font-sans ${!isIncome ? 'text-rose-400' : 'text-slate-400'}`}>
                  Expense Category
                </Text>
              </Pressable>

              <Pressable
                onPress={() => setIsIncome(true)}
                className={`flex-1 py-2.5 rounded-xl items-center active:scale-95 ${
                  isIncome ? 'bg-emerald-500/20 border border-emerald-500/40' : ''
                }`}
              >
                <Text className={`text-xs font-bold font-sans ${isIncome ? 'text-emerald-400' : 'text-slate-400'}`}>
                  Income Category
                </Text>
              </Pressable>
            </View>

            {/* Category Name Input */}
            <View className="gap-y-1.5">
              <Text className="text-xs font-medium text-slate-400 font-sans">
                Category Name <Text className="text-rose-500">*</Text>
              </Text>
              <TextInput
                value={name}
                onChangeText={setName}
                placeholder="e.g. Subscriptions, Pet Care"
                placeholderTextColor="#64748b"
                className="h-12 w-full rounded-2xl border border-slate-800 bg-slate-950 px-4 text-sm font-medium text-white"
              />
              {error ? <Text className="text-rose-500 text-xs mt-1">{error}</Text> : null}
            </View>

            {/* Color Palette Selector */}
            <View className="gap-y-2">
              <Text className="text-xs font-medium text-slate-400 font-sans">
                Category Theme Color
              </Text>
              <View className="flex-row flex-wrap gap-2.5">
                {COLOR_PALETTE.map((color) => {
                  const isSelected = selectedColor === color;
                  return (
                    <Pressable
                      key={color}
                      onPress={() => setSelectedColor(color)}
                      style={{ backgroundColor: color }}
                      className={`size-8 rounded-full items-center justify-center active:scale-90 ${
                        isSelected ? 'ring-2 ring-white ring-offset-2 ring-offset-slate-900' : ''
                      }`}
                    />
                  );
                })}
              </View>
            </View>

            {/* Submit CTA */}
            <Pressable
              onPress={handleSubmit}
              accessibilityRole="button"
              accessibilityLabel="Create Category"
              className="h-12 w-full items-center justify-center rounded-2xl bg-violet-600 active:bg-violet-700 shadow-md active:scale-[0.97] mt-4"
            >
              <Text className="text-sm font-bold text-white font-sans">
                Create Category
              </Text>
            </Pressable>
          </ScrollView>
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
    height: '75%',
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
    flexDirection: 'column',
  },
});
