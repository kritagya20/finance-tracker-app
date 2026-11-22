import React, { useState, useEffect } from 'react';
import { View, Text, Pressable } from 'react-native';
import * as SecureStore from 'expo-secure-store';
import * as Haptics from 'expo-haptics';
import { SkiaGlassCard } from '@/components/ui/SkiaGlassCard';
import { Eye, EyeOff, TrendingUp, TrendingDown } from '@/components/icons';
import { formatAdaptiveCardCurrency } from '@/domain/engine/moneyUtils';

interface BalanceCardProps {
  totalBalancePaise?: number; // Integer paise
  monthlyIncomePaise?: number;
  monthlyExpensesPaise?: number;
}

export const BalanceCard: React.FC<BalanceCardProps> = ({
  totalBalancePaise = 14285000, // ₹1,42,850.00
  monthlyIncomePaise = 8500000, // ₹85,000.00
  monthlyExpensesPaise = 3245000, // ₹32,450.00
}) => {
  const [isHidden, setIsHidden] = useState(false);

  useEffect(() => {
    async function loadPreference() {
      try {
        const val = await SecureStore.getItemAsync('@hide_balance');
        if (val !== null) {
          setIsHidden(val === 'true');
        }
      } catch {
        // fallback
      }
    }
    loadPreference();
  }, []);

  const toggleHide = async () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    const next = !isHidden;
    setIsHidden(next);
    try {
      await SecureStore.setItemAsync('@hide_balance', String(next));
    } catch {
      // fallback
    }
  };

  const totalFormatted = formatAdaptiveCardCurrency(totalBalancePaise, false);
  const incomeFormatted = formatAdaptiveCardCurrency(monthlyIncomePaise, true);
  const expensesFormatted = formatAdaptiveCardCurrency(monthlyExpensesPaise, true);

  return (
    <View className="mx-4 my-2">
      <SkiaGlassCard borderRadius={32} borderWidth={1.5} glowColor="#8b5cf6">
        <View className="p-6">
          {/* Header Row: Label + Eye Visibility Toggle */}
          <View className="flex-row items-center justify-between mb-2">
            <Text className="text-slate-400 text-[11px] font-sans font-semibold uppercase tracking-[0.14em]">
              TOTAL BALANCE
            </Text>
            <Pressable
              onPress={toggleHide}
              className="p-2 rounded-full bg-slate-800/60 border border-slate-700/50 active:scale-90 transition-all"
              hitSlop={8}
            >
              {isHidden ? (
                <EyeOff size={16} color="#34d399" />
              ) : (
                <Eye size={16} color="#94a3b8" />
              )}
            </Pressable>
          </View>

          {/* Hero Balance Amount (Strict Tabular Font Mono) */}
          <View className="mt-1 mb-6">
            <Text className="text-white text-3xl sm:text-4xl font-bold font-mono tracking-tight">
              {isHidden ? '••••••••' : totalFormatted}
            </Text>
          </View>

          {/* Income vs Expenses Inflow/Outflow Split Pills */}
          <View className="flex-row items-center justify-between pt-4 border-t border-slate-800/80">
            {/* Monthly Income Pill */}
            <View className="flex-row items-center gap-2.5">
              <View className="size-8 rounded-full bg-emerald-500/15 border border-emerald-500/25 items-center justify-center">
                <TrendingUp size={15} color="#34d399" />
              </View>
              <View>
                <Text className="text-slate-400 text-[11px] font-sans">
                  Monthly Income
                </Text>
                <Text className="text-emerald-400 text-sm font-semibold font-mono tracking-tight">
                  {isHidden ? '••••••' : incomeFormatted}
                </Text>
              </View>
            </View>

            {/* Monthly Outflow Pill */}
            <View className="flex-row items-center gap-2.5">
              <View className="size-8 rounded-full bg-rose-500/15 border border-rose-500/25 items-center justify-center">
                <TrendingDown size={15} color="#fb7185" />
              </View>
              <View>
                <Text className="text-slate-400 text-[11px] font-sans">
                  Monthly Outflow
                </Text>
                <Text className="text-rose-400 text-sm font-semibold font-mono tracking-tight">
                  {isHidden ? '••••••' : expensesFormatted}
                </Text>
              </View>
            </View>
          </View>
        </View>
      </SkiaGlassCard>
    </View>
  );
};
