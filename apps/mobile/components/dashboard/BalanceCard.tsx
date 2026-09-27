import React, { useState, useEffect } from 'react';
import { View, Text, Pressable } from 'react-native';
import * as SecureStore from 'expo-secure-store';
import Svg, { Defs, LinearGradient, Stop, Rect, Circle, Path } from 'react-native-svg';
import { Eye, EyeOff, TrendingUp, TrendingDown } from '../icons';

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
    const next = !isHidden;
    setIsHidden(next);
    try {
      await SecureStore.setItemAsync('@hide_balance', String(next));
    } catch {
      // fallback
    }
  };

  const formatRupees = (paise: number) => {
    const rupees = paise / 100;
    return `₹${rupees.toLocaleString('en-IN', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    })}`;
  };

  return (
    <View className="mx-4 my-2 rounded-3xl overflow-hidden border border-violet-500/20 shadow-2xl relative bg-slate-900">
      {/* Background SVG decorative glow */}
      <View className="absolute inset-0">
        <Svg height="100%" width="100%" viewBox="0 0 360 180">
          <Defs>
            <LinearGradient id="bgGradient" x1="0%" y1="0%" x2="100%" y2="100%">
              <Stop offset="0%" stopColor="#1e1b4b" stopOpacity="0.9" />
              <Stop offset="50%" stopColor="#0f172a" stopOpacity="0.95" />
              <Stop offset="100%" stopColor="#020617" stopOpacity="1" />
            </LinearGradient>
            <LinearGradient id="glowGradient" x1="0%" y1="0%" x2="100%" y2="0%">
              <Stop offset="0%" stopColor="#8b5cf6" stopOpacity="0.3" />
              <Stop offset="100%" stopColor="#6366f1" stopOpacity="0.05" />
            </LinearGradient>
          </Defs>
          <Rect x="0" y="0" width="360" height="180" fill="url(#bgGradient)" />
          <Circle cx="300" cy="20" r="100" fill="url(#glowGradient)" />
          <Path
            d="M-20,120 Q80,60 180,110 T380,80"
            fill="none"
            stroke="#8b5cf6"
            strokeWidth="1.5"
            strokeOpacity="0.15"
          />
        </Svg>
      </View>

      {/* Card Content */}
      <View className="p-5">
        {/* Card Header: Label + Eye Toggle */}
        <View className="flex-row items-center justify-between mb-2">
          <Text className="text-slate-400 text-xs font-sans font-medium uppercase tracking-wider">
            Total Net Balance
          </Text>
          <Pressable
            onPress={toggleHide}
            className="p-1.5 rounded-full bg-slate-800/60 border border-slate-700/50 active:scale-95"
            hitSlop={8}
          >
            {isHidden ? (
              <EyeOff size={16} color="#a7f3d0" />
            ) : (
              <Eye size={16} color="#94a3b8" />
            )}
          </Pressable>
        </View>

        {/* Big Balance Amount (Font Mono) */}
        <View className="mb-6">
          <Text className="text-white text-3xl font-bold font-mono tracking-tight">
            {isHidden ? '••••••••' : formatRupees(totalBalancePaise)}
          </Text>
        </View>

        {/* Outflow / Inflow Summary Pills */}
        <View className="flex-row items-center justify-between pt-4 border-t border-slate-800/80">
          {/* Income */}
          <View className="flex-row items-center space-x-2.5">
            <View className="size-8 rounded-full bg-emerald-500/10 border border-emerald-500/20 items-center justify-center">
              <TrendingUp size={14} color="#34d399" />
            </View>
            <View>
              <Text className="text-slate-400 text-[11px] font-sans">
                Monthly Income
              </Text>
              <Text className="text-emerald-400 text-sm font-semibold font-mono">
                {isHidden ? '••••••' : formatRupees(monthlyIncomePaise)}
              </Text>
            </View>
          </View>

          {/* Expenses */}
          <View className="flex-row items-center space-x-2.5">
            <View className="size-8 rounded-full bg-rose-500/10 border border-rose-500/20 items-center justify-center">
              <TrendingDown size={14} color="#fb7185" />
            </View>
            <View>
              <Text className="text-slate-400 text-[11px] font-sans">
                Monthly Outflow
              </Text>
              <Text className="text-rose-400 text-sm font-semibold font-mono">
                {isHidden ? '••••••' : formatRupees(monthlyExpensesPaise)}
              </Text>
            </View>
          </View>
        </View>
      </View>
    </View>
  );
};
