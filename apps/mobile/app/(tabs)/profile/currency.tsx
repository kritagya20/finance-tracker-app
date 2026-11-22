import React, { useState } from 'react';
import { View, Text, SafeAreaView, ScrollView, Pressable } from 'react-native';
import { useRouter } from 'expo-router';
import { ArrowLeft, Check } from '../../../components/icons';

const CURRENCIES = [
  { code: 'INR', symbol: '₹', name: 'Indian Rupee' },
  { code: 'USD', symbol: '$', name: 'US Dollar' },
  { code: 'EUR', symbol: '€', name: 'Euro' },
  { code: 'GBP', symbol: '£', name: 'British Pound' },
  { code: 'AED', symbol: 'AED', name: 'UAE Dirham' },
];

export default function CurrencyScreen() {
  const router = useRouter();
  const [selectedCurrency, setSelectedCurrency] = useState('INR');

  return (
    <SafeAreaView className="flex-1 bg-slate-950">
      <View className="flex-row items-center space-x-3 px-4 py-3 border-b border-slate-800">
        <Pressable
          onPress={() => router.back()}
          className="size-10 rounded-full bg-slate-900 border border-slate-800 items-center justify-center active:scale-95"
        >
          <ArrowLeft size={18} color="#94a3b8" />
        </Pressable>
        <View>
          <Text className="text-white text-lg font-bold font-sans">
            Currency & Region
          </Text>
          <Text className="text-slate-400 text-xs font-sans">
            Select primary display currency
          </Text>
        </View>
      </View>

      <ScrollView className="flex-1 p-4 space-y-2">
        {CURRENCIES.map((c) => {
          const isSelected = selectedCurrency === c.code;
          return (
            <Pressable
              key={c.code}
              onPress={() => setSelectedCurrency(c.code)}
              className={`p-4 rounded-2xl border flex-row items-center justify-between active:scale-[0.98] ${
                isSelected
                  ? 'bg-violet-600/20 border-violet-500'
                  : 'bg-slate-900 border-slate-800'
              }`}
            >
              <View className="flex-row items-center space-x-3">
                <View className="size-10 rounded-xl bg-slate-800 items-center justify-center border border-slate-700">
                  <Text className="text-white font-mono font-bold text-sm">
                    {c.symbol}
                  </Text>
                </View>
                <View>
                  <Text className="text-white text-sm font-semibold font-sans">
                    {c.name}
                  </Text>
                  <Text className="text-slate-400 text-xs font-mono">
                    ISO Code: {c.code}
                  </Text>
                </View>
              </View>

              {isSelected && <Check size={18} color="#8b5cf6" />}
            </Pressable>
          );
        })}
      </ScrollView>
    </SafeAreaView>
  );
}
