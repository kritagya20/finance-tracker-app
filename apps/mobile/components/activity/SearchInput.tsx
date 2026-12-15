import React from 'react';
import { View, TextInput, Pressable, Platform } from 'react-native';
import { Search, X } from '../icons';
import { COPY } from '@/constants/copy';

interface SearchInputProps {
  value: string;
  onChangeText: (text: string) => void;
  placeholder?: string;
}

export const SearchInput: React.FC<SearchInputProps> = ({
  value,
  onChangeText,
  placeholder = COPY.activity.searchInput.defaultPlaceholder,
}) => {
  return (
    <View className="flex-row items-center px-3.5 py-2.5 rounded-xl bg-slate-900 border border-slate-800 focus:border-violet-500">
      <Search size={18} color="#94a3b8" />
      <TextInput
        value={value}
        onChangeText={onChangeText}
        placeholder={placeholder}
        placeholderTextColor="#64748b"
        style={Platform.select({ web: { outlineStyle: 'none' } as any })}
        className="flex-1 ml-2.5 text-slate-100 font-sans text-sm p-0 outline-none"
        autoCapitalize="none"
        autoComplete="off"
        autoCorrect={false}
      />
      {value.length > 0 && (
        <Pressable
          onPress={() => onChangeText('')}
          className="p-1 rounded-full bg-slate-800 active:scale-95"
          hitSlop={8}
        >
          <X size={14} color="#94a3b8" />
        </Pressable>
      )}
    </View>
  );
};
