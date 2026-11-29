import React from 'react';
import { View, Text, Pressable, ScrollView } from 'react-native';
import { ArrowUp, ArrowDown, Filter } from '../icons';
import { DEFAULT_CATEGORIES } from '@/domain/engine/categories';

export type FilterType = 'ALL' | 'EXPENSE' | 'INCOME' | 'TRANSFER';
export type SortOrder = 'ASC' | 'DESC';

interface SortBarProps {
  activeType: FilterType;
  onSelectType: (type: FilterType) => void;
  selectedCategory?: string;
  onSelectCategory?: (category: string) => void;
  sortOrder: SortOrder;
  onToggleSort: () => void;
}

const CATEGORIES = ['All', ...DEFAULT_CATEGORIES.map((c) => c.name)];

export const SortBar: React.FC<SortBarProps> = ({
  activeType,
  onSelectType,
  selectedCategory = 'All',
  onSelectCategory,
  sortOrder,
  onToggleSort,
}) => {
  const types: { id: FilterType; label: string }[] = [
    { id: 'ALL', label: 'All' },
    { id: 'EXPENSE', label: 'Expenses' },
    { id: 'INCOME', label: 'Income' },
    { id: 'TRANSFER', label: 'Transfers' },
  ];

  return (
    <View className="gap-y-2 py-2">
      {/* Type Selector Tabs + Sort Direction Toggle */}
      <View className="flex-row items-center justify-between">
        <View className="flex-row p-1 rounded-xl bg-slate-900 border border-slate-800">
          {types.map((t) => {
            const isSelected = activeType === t.id;
            return (
              <Pressable
                key={t.id}
                onPress={() => onSelectType(t.id)}
                className={`px-3 py-1.5 rounded-lg active:scale-95 ${
                  isSelected ? 'bg-violet-600' : 'bg-transparent'
                }`}
              >
                <Text
                  className={`text-xs font-sans font-medium ${
                    isSelected ? 'text-white' : 'text-slate-400'
                  }`}
                >
                  {t.label}
                </Text>
              </Pressable>
            );
          })}
        </View>

        {/* Directional Arrow Invariant: Ascending uses ArrowUp, Descending uses ArrowDown */}
        <Pressable
          onPress={onToggleSort}
          className="flex-row items-center gap-x-1 px-3 py-2 rounded-xl bg-slate-900 border border-slate-800 active:scale-95"
        >
          <Text className="text-slate-400 text-xs font-sans font-medium">
            Sort
          </Text>
          {sortOrder === 'ASC' ? (
            <ArrowUp size={14} color="#8b5cf6" />
          ) : (
            <ArrowDown size={14} color="#8b5cf6" />
          )}
        </Pressable>
      </View>

      {/* Category Horizontal Scroll Chips */}
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        className="flex-row"
        contentContainerStyle={{ paddingRight: 8 }}
      >
        {CATEGORIES.map((cat) => {
          const isSelected = selectedCategory === cat;
          return (
            <Pressable
              key={cat}
              onPress={() => onSelectCategory && onSelectCategory(cat)}
              className={`mr-2 px-3 py-1.5 rounded-full border active:scale-95 ${
                isSelected
                  ? 'bg-violet-500/20 border-violet-500/50'
                  : 'bg-slate-900 border-slate-800'
              }`}
            >
              <Text
                className={`text-xs font-sans ${
                  isSelected ? 'text-violet-300 font-semibold' : 'text-slate-400'
                }`}
              >
                {cat}
              </Text>
            </Pressable>
          );
        })}
      </ScrollView>
    </View>
  );
};
