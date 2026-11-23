import React, { useState, useMemo } from 'react';
import { View, Text, SafeAreaView, ScrollView, Pressable, TextInput } from 'react-native';
import { useRouter } from 'expo-router';
import * as Haptics from 'expo-haptics';
import { ArrowLeft, Check, Search } from '../../../components/icons';

const CURRENCIES = [
  { code: 'INR', symbol: '₹', name: 'Indian Rupee' },
  { code: 'USD', symbol: '$', name: 'US Dollar' },
  { code: 'EUR', symbol: '€', name: 'Euro' },
  { code: 'GBP', symbol: '£', name: 'British Pound' },
  { code: 'AED', symbol: 'AED', name: 'UAE Dirham' },
  { code: 'SGD', symbol: 'S$', name: 'Singapore Dollar' },
  { code: 'CAD', symbol: 'C$', name: 'Canadian Dollar' },
  { code: 'AUD', symbol: 'A$', name: 'Australian Dollar' },
  { code: 'JPY', symbol: '¥', name: 'Japanese Yen' },
];

type NumberingSystem = 'indian' | 'international';

export default function CurrencyScreen() {
  const router = useRouter();
  const [selectedCurrency, setSelectedCurrency] = useState('INR');
  const [numberingSystem, setNumberingSystem] = useState<NumberingSystem>('indian');
  const [searchQuery, setSearchQuery] = useState('');
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 2500);
  };

  const filteredCurrencies = useMemo(() => {
    if (!searchQuery.trim()) return CURRENCIES;
    const q = searchQuery.toLowerCase().trim();
    return CURRENCIES.filter(
      (c) => c.code.toLowerCase().includes(q) || c.name.toLowerCase().includes(q)
    );
  }, [searchQuery]);

  const handleSelectCurrency = (code: string) => {
    Haptics.selectionAsync().catch(() => {});
    setSelectedCurrency(code);
    const item = CURRENCIES.find((c) => c.code === code);
    showToast(`Currency updated to ${item?.name || code} (${item?.symbol})`);
  };

  const handleSelectNumbering = (sys: NumberingSystem) => {
    Haptics.selectionAsync().catch(() => {});
    setNumberingSystem(sys);
    showToast(
      sys === 'indian'
        ? 'Numbering set to Indian System (Lakhs & Crores)'
        : 'Numbering set to International System (Millions & Billions)'
    );
  };

  return (
    <SafeAreaView className="flex-1 bg-slate-950">
      <View style={{ flex: 1, width: '100%', maxWidth: 500, alignSelf: 'center' }}>
        {/* Header Bar */}
        <View className="flex-row items-center space-x-3 px-4 py-3 border-b border-slate-800">
          <Pressable
            onPress={() => router.back()}
            accessibilityRole="button"
            accessibilityLabel="Back to Profile"
            className="size-10 rounded-full bg-slate-900 border border-slate-800 items-center justify-center active:scale-95 shadow-sm"
            hitSlop={8}
          >
            <ArrowLeft size={18} color="#94a3b8" />
          </Pressable>
          <View>
            <Text className="text-white text-lg font-bold font-sans">
              Currency & Numbering
            </Text>
            <Text className="text-slate-400 text-xs font-sans mt-0.5">
              Configure global display formats
            </Text>
          </View>
        </View>

        <ScrollView
          showsVerticalScrollIndicator={false}
          contentContainerStyle={{ padding: 16, paddingBottom: 40 }}
          className="flex-1 space-y-5"
        >
          {/* Section 1: Numbering & Grouping Format */}
          <View className="space-y-2">
            <Text className="text-slate-400 text-[11px] font-bold font-sans uppercase tracking-wider px-1">
              Numbering & Grouping Format
            </Text>

            <View className="rounded-3xl bg-slate-900 border border-slate-800 divide-y divide-slate-800/80 overflow-hidden shadow-sm">
              {/* Indian System */}
              <Pressable
                onPress={() => handleSelectNumbering('indian')}
                accessibilityRole="button"
                accessibilityLabel="Indian System (Lakhs & Crores)"
                className="p-4 flex-row items-center justify-between active:bg-slate-800/40"
              >
                <View className="flex-1 mr-2">
                  <Text className="text-white text-sm font-semibold font-sans">
                    Indian System (Lakhs & Crores)
                  </Text>
                  <Text className="text-slate-400 text-xs font-mono mt-0.5">
                    Example: ₹ 1,42,850.00
                  </Text>
                </View>
                {numberingSystem === 'indian' && (
                  <View className="size-6 rounded-full bg-violet-600/20 border border-violet-500/40 items-center justify-center">
                    <Check size={14} color="#a78bfa" />
                  </View>
                )}
              </Pressable>

              {/* International System */}
              <Pressable
                onPress={() => handleSelectNumbering('international')}
                accessibilityRole="button"
                accessibilityLabel="International System (Millions & Billions)"
                className="p-4 flex-row items-center justify-between active:bg-slate-800/40"
              >
                <View className="flex-1 mr-2">
                  <Text className="text-white text-sm font-semibold font-sans">
                    International System (Millions & Billions)
                  </Text>
                  <Text className="text-slate-400 text-xs font-mono mt-0.5">
                    Example: ₹ 142,850.00
                  </Text>
                </View>
                {numberingSystem === 'international' && (
                  <View className="size-6 rounded-full bg-violet-600/20 border border-violet-500/40 items-center justify-center">
                    <Check size={14} color="#a78bfa" />
                  </View>
                )}
              </Pressable>
            </View>
          </View>

          {/* Section 2: Display Currency */}
          <View className="space-y-2.5">
            <Text className="text-slate-400 text-[11px] font-bold font-sans uppercase tracking-wider px-1">
              Display Currency
            </Text>

            {/* Search Box */}
            <View className="flex-row items-center px-3.5 py-2.5 rounded-2xl bg-slate-900 border border-slate-800">
              <Search size={16} color="#64748b" className="mr-2.5" />
              <TextInput
                value={searchQuery}
                onChangeText={setSearchQuery}
                placeholder="Search currencies by name or ISO code..."
                placeholderTextColor="#64748b"
                className="flex-1 text-slate-100 font-sans text-xs"
              />
            </View>

            {/* Currencies List */}
            <View className="space-y-2">
              {filteredCurrencies.map((c) => {
                const isSelected = selectedCurrency === c.code;
                return (
                  <Pressable
                    key={c.code}
                    onPress={() => handleSelectCurrency(c.code)}
                    accessibilityRole="button"
                    accessibilityLabel={`${c.name} (${c.code})`}
                    className={`p-3.5 rounded-2xl border flex-row items-center justify-between active:scale-[0.98] shadow-sm ${
                      isSelected
                        ? 'bg-violet-600/15 border-violet-500/50'
                        : 'bg-slate-900 border-slate-800'
                    }`}
                  >
                    <View className="flex-row items-center space-x-3 flex-1 mr-2">
                      <View className="size-10 rounded-xl bg-slate-800/90 items-center justify-center border border-slate-700">
                        <Text className="text-white font-mono font-bold text-sm">
                          {c.symbol}
                        </Text>
                      </View>
                      <View className="flex-1">
                        <Text className="text-white text-sm font-semibold font-sans">
                          {c.name}
                        </Text>
                        <Text className="text-slate-400 text-xs font-mono mt-0.5">
                          ISO Code: {c.code}
                        </Text>
                      </View>
                    </View>

                    {isSelected && (
                      <View className="size-6 rounded-full bg-violet-600/20 border border-violet-500/40 items-center justify-center">
                        <Check size={14} color="#a78bfa" />
                      </View>
                    )}
                  </Pressable>
                );
              })}
            </View>
          </View>
        </ScrollView>
      </View>

      {/* Floating Toast */}
      {toastMessage && (
        <View className="absolute bottom-6 left-6 right-6 self-center max-w-sm rounded-2xl border border-violet-500/40 bg-slate-900/95 px-4 py-3 shadow-2xl items-center">
          <Text className="text-violet-200 text-xs font-sans font-medium text-center">
            {toastMessage}
          </Text>
        </View>
      )}
    </SafeAreaView>
  );
}
