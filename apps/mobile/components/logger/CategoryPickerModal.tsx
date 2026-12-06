import React, { useState } from 'react';
import { Modal, View, Text, Pressable, ScrollView, TextInput, StyleSheet, Platform } from 'react-native';
import { Tag, Search, Check, X } from '../icons';
import { Category } from '@/domain/models/types';
import { COPY } from '@/constants/copy';

interface CategoryPickerModalProps {
  visible: boolean;
  onClose: () => void;
  categories: Category[];
  selectedCategoryId: string;
  onSelectCategory: (cat: Category) => void;
}

export const CategoryPickerModal: React.FC<CategoryPickerModalProps> = ({
  visible,
  onClose,
  categories,
  selectedCategoryId,
  onSelectCategory,
}) => {
  const [search, setSearch] = useState('');

  const filtered = categories.filter((c) =>
    c.name.toLowerCase().includes(search.toLowerCase().trim())
  );

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} />

        <View style={styles.sheetContainer}>
          <View className="pb-3 border-b border-slate-800 mb-3">
            <View className="flex-row items-center gap-x-2">
              <Tag size={20} color="#8b5cf6" />
              <Text className="text-white text-lg font-bold font-sans">
                {COPY.activity.logger.categoryPicker.title}
              </Text>
            </View>
          </View>

          {/* Search Input */}
          <View className="h-11 rounded-xl bg-slate-950 border border-slate-800 px-3 flex-row items-center mb-4">
            <Search size={16} color="#64748b" className="mr-2" />
            <TextInput
              value={search}
              onChangeText={setSearch}
              placeholder={COPY.activity.logger.categoryPicker.searchPlaceholder}
              placeholderTextColor="#64748b"
              autoComplete="off"
              style={Platform.select({ web: { outlineStyle: 'none' } as any })}
              className="flex-1 text-white text-xs font-sans outline-none input-bg-app"
            />
          </View>

          <ScrollView showsVerticalScrollIndicator={false}>
            <View className="flex-row flex-wrap justify-between">
              {filtered.map((cat) => {
                const isSelected = cat.id === selectedCategoryId || cat.name === selectedCategoryId;
                return (
                  <Pressable
                    key={cat.id}
                    onPress={() => {
                      onSelectCategory(cat);
                      onClose();
                    }}
                    className={`w-[48%] flex-row items-center justify-between p-3.5 rounded-2xl border mb-3 active:scale-95 ${
                      isSelected
                        ? 'bg-violet-600/20 border-violet-500/50'
                        : 'bg-slate-950/60 border-slate-800'
                    }`}
                  >
                    <View className="flex-row items-center gap-x-2.5 flex-1 min-w-0">
                      <View className={`size-8 rounded-xl items-center justify-center ${cat.bgClass || 'bg-violet-500/15'}`}>
                        <Tag size={16} color={cat.colorHex || '#8b5cf6'} />
                      </View>
                      <Text className="text-white text-xs font-bold font-sans truncate">
                        {cat.name}
                      </Text>
                    </View>

                    {isSelected ? <Check size={16} color="#a78bfa" /> : null}
                  </Pressable>
                );
              })}
            </View>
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
    maxHeight: '85%',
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
