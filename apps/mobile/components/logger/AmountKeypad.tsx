import React from 'react';
import { View, Text, Pressable } from 'react-native';
import { ArrowLeft } from '../icons';
import { useReferenceData } from '../../context/ReferenceDataContext';
import { getActiveCurrencySymbol } from '@/domain/engine/moneyUtils';
import { COPY } from '@/constants/copy';

interface AmountKeypadProps {
  amountStr: string;
  type: 'EXPENSE' | 'INCOME' | 'TRANSFER';
  onTypeChange: (type: 'EXPENSE' | 'INCOME' | 'TRANSFER') => void;
  onKeyPress: (key: string) => void;
  onQuickAdd: (value: number) => void;
  onNext: () => void;
}

export const AmountKeypad: React.FC<AmountKeypadProps> = ({
  amountStr,
  type,
  onTypeChange,
  onKeyPress,
  onQuickAdd,
  onNext,
}) => {
  const { getOptions } = useReferenceData();
  const txTypes = getOptions('transaction_type');
  const quickAmounts = getOptions('quick_amount');
  const currencySymbol = getActiveCurrencySymbol();
  const displayVal = amountStr || '0';

  return (
    <View className="flex-1 justify-between bg-slate-950 p-4">
      {/* Type Switcher Segment */}
      <View className="flex-row p-1 rounded-2xl bg-slate-900 border border-slate-800 mb-6">
        {txTypes.map((opt) => {
          const t = opt.value as 'EXPENSE' | 'INCOME' | 'TRANSFER';
          const isSelected = type === t;
          let activeColor = 'bg-violet-600';
          if (t === 'EXPENSE') activeColor = 'bg-rose-600';
          if (t === 'INCOME') activeColor = 'bg-emerald-600';
          if (t === 'TRANSFER') activeColor = 'bg-sky-600';

          return (
            <Pressable
              key={t}
              onPress={() => onTypeChange(t)}
              className={`flex-1 py-2.5 rounded-xl items-center active:scale-95 ${
                isSelected ? activeColor : ''
              }`}
            >
              <Text
                className={`text-xs font-bold font-sans ${
                  isSelected ? 'text-white' : 'text-slate-400'
                }`}
              >
                {opt.label.toUpperCase()}
              </Text>
            </Pressable>
          );
        })}
      </View>

      {/* Hero Display Amount */}
      <View className="items-center justify-center my-6">
        <Text className="text-slate-400 text-xs font-sans uppercase tracking-wider mb-2">
          {COPY.activity.logger.amountKeypad.amountHeader(type)}
        </Text>
        <Text className="text-white font-mono text-5xl font-bold tracking-tight">
          {currencySymbol}{displayVal}
        </Text>
      </View>

      {/* Quick Addition Chips */}
      <View className="flex-row justify-center gap-x-2 mb-4">
        {quickAmounts.map((opt) => {
          const val = Number(opt.metadata?.amountRupees ?? opt.value) || 0;
          return (
            <Pressable
              key={opt.value}
              onPress={() => onQuickAdd(val)}
              className="px-3 py-1.5 rounded-xl bg-slate-900 border border-slate-800 active:scale-95"
            >
              <Text className="text-violet-400 text-xs font-mono font-semibold">
                +{val}
              </Text>
            </Pressable>
          );
        })}
      </View>

      {/* 12-Button Keypad Grid */}
      <View className="w-full max-w-sm mx-auto">
        {[
          ['1', '2', '3'],
          ['4', '5', '6'],
          ['7', '8', '9'],
          ['.', '0', 'BACKSPACE'],
        ].map((row, rIdx) => (
          <View key={rIdx} className="flex-row justify-between mb-3">
            {row.map((k) => (
              <Pressable
                key={k}
                onPress={() => onKeyPress(k)}
                className="w-[30%] h-14 rounded-2xl bg-slate-900 border border-slate-800/80 items-center justify-center active:bg-slate-800 active:scale-95"
              >
                {k === 'BACKSPACE' ? (
                  <ArrowLeft size={22} color="#94a3b8" />
                ) : (
                  <Text className="text-white font-mono text-xl font-bold">
                    {k}
                  </Text>
                )}
              </Pressable>
            ))}
          </View>
        ))}
      </View>

      {/* Next CTA */}
      <Pressable
        onPress={onNext}
        accessibilityRole="button"
        accessibilityLabel={COPY.activity.logger.amountKeypad.continueCta}
        className="w-full h-14 rounded-2xl bg-violet-600 active:bg-violet-700 items-center justify-center shadow-lg shadow-violet-600/30 active:scale-97 mt-4"
      >
        <Text className="text-white text-base font-bold font-sans">
          {COPY.activity.logger.amountKeypad.continueCta}
        </Text>
      </Pressable>
    </View>
  );
};
