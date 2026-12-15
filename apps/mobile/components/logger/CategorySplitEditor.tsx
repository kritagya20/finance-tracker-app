import React, { useState } from 'react';
import { View, Text, Pressable, TextInput, Platform } from 'react-native';
import { Plus, Trash2, Tag, Split } from '../icons';
import { Category, SplitItem } from '@/domain/models/types';
import { COPY } from '@/constants/copy';

interface CategorySplitEditorProps {
  totalAmountPaise: number;
  categories: Category[];
  splits: SplitItem[];
  onChangeSplits: (splits: SplitItem[]) => void;
}

export const CategorySplitEditor: React.FC<CategorySplitEditorProps> = ({
  totalAmountPaise,
  categories,
  splits,
  onChangeSplits,
}) => {
  const allocatedPaise = splits.reduce((sum, s) => sum + s.amount, 0);
  const remainingPaise = totalAmountPaise - allocatedPaise;

  const handleAddSplit = () => {
    const firstCat = categories[0]?.id;
    if (!firstCat) return;
    const newSplit: SplitItem = {
      id: `split-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      categoryId: firstCat,
      amount: remainingPaise > 0 ? remainingPaise : 0,
    };
    onChangeSplits([...splits, newSplit]);
  };

  const handleRemoveSplit = (index: number) => {
    const updated = splits.filter((_, idx) => idx !== index);
    onChangeSplits(updated);
  };

  const handleUpdateAmount = (index: number, valStr: string) => {
    const valPaise = Math.round((parseFloat(valStr) || 0) * 100);
    const updated = splits.map((item, idx) =>
      idx === index ? { ...item, amount: valPaise } : item
    );
    onChangeSplits(updated);
  };

  const handleUpdateCategory = (index: number, catId: string) => {
    const updated = splits.map((item, idx) =>
      idx === index ? { ...item, categoryId: catId } : item
    );
    onChangeSplits(updated);
  };

  return (
    <View className="rounded-3xl border border-slate-800 bg-slate-900 p-4 my-3">
      <View className="flex-row items-center justify-between mb-3 border-b border-slate-800/80 pb-2.5">
        <View className="flex-row items-center gap-x-2">
          <Split size={18} color="#8b5cf6" />
          <Text className="text-white text-sm font-bold font-sans">
            {COPY.activity.logger.categorySplit.title}
          </Text>
        </View>

        <Pressable
          onPress={handleAddSplit}
          className="flex-row items-center gap-x-1 px-3 py-1 rounded-xl bg-violet-600/20 border border-violet-500/30 active:scale-95"
        >
          <Plus size={14} color="#a78bfa" />
          <Text className="text-violet-300 text-xs font-semibold font-sans">
            {COPY.activity.logger.categorySplit.addSplitCta}
          </Text>
        </Pressable>
      </View>

      {/* Allocation Summary Bar */}
      <View className="flex-row items-center justify-between bg-slate-950 p-3 rounded-2xl border border-slate-800 mb-3">
        <Text className="text-slate-400 text-xs font-sans">
          {COPY.activity.logger.categorySplit.allocatedLabel}
          <Text className="text-white font-mono font-bold">
            ₹{(allocatedPaise / 100).toFixed(2)}
          </Text>
        </Text>
        <Text className="text-slate-400 text-xs font-sans">
          {COPY.activity.logger.categorySplit.remainingLabel}
          <Text
            className={`font-mono font-bold ${
              remainingPaise === 0
                ? 'text-emerald-400'
                : remainingPaise < 0
                ? 'text-rose-400'
                : 'text-amber-400'
            }`}
          >
            ₹{(remainingPaise / 100).toFixed(2)}
          </Text>
        </Text>
      </View>

      {/* Split Rows */}
      {splits.map((item, index) => {
        const cat = categories.find((c) => c.id === item.categoryId);
        return (
          <View
            key={index}
            className="flex-row items-center gap-x-2 bg-slate-950/60 p-2.5 rounded-2xl border border-slate-800/80 mb-2"
          >
            {/* Category Select Button */}
            <Pressable
              onPress={() => {
                const nextIdx = (categories.findIndex((c) => c.id === item.categoryId) + 1) % categories.length;
                handleUpdateCategory(index, categories[nextIdx].id);
              }}
              className="flex-1 h-10 px-3 rounded-xl bg-slate-900 border border-slate-800 flex-row items-center gap-x-2"
            >
              <Tag size={14} color="#8b5cf6" />
              <Text className="text-white text-xs font-medium font-sans truncate">
                {cat?.name || COPY.activity.logger.categorySplit.categoryFallback}
              </Text>
            </Pressable>

            {/* Amount Input */}
            <View className="w-28 h-10 px-2.5 rounded-xl bg-slate-900 border border-slate-800 flex-row items-center">
              <Text className="text-slate-400 text-xs font-mono mr-1">₹</Text>
              <TextInput
                value={(item.amount / 100).toString()}
                onChangeText={(text) => handleUpdateAmount(index, text)}
                keyboardType="numeric"
                autoComplete="off"
                style={Platform.select({ web: { outlineStyle: 'none' } as any })}
                className="flex-1 text-white font-mono text-xs font-bold outline-none"
              />
            </View>

            {/* Remove Action */}
            <Pressable
              onPress={() => handleRemoveSplit(index)}
              className="size-10 rounded-xl bg-rose-500/10 border border-rose-500/20 items-center justify-center active:scale-95"
            >
              <Trash2 size={16} color="#fb7185" />
            </Pressable>
          </View>
        );
      })}
    </View>
  );
};
