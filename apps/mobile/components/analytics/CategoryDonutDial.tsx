import React from 'react';
import { View, Text, Pressable } from 'react-native';
import Svg, { Circle, G } from 'react-native-svg';
import { ChevronRight } from '../icons';

export interface CategorySlice {
  id: string;
  name: string;
  amountPaise: number; // Integer paise
  percentage: number;
  color: string;
}

const mockCategories: CategorySlice[] = [
  { id: '1', name: 'Groceries', amountPaise: 1250000, percentage: 38, color: '#8b5cf6' },
  { id: '2', name: 'Dining Out', amountPaise: 840000, percentage: 26, color: '#f59e0b' },
  { id: '3', name: 'Housing', amountPaise: 650000, percentage: 20, color: '#38bdf8' },
  { id: '4', name: 'Utilities', amountPaise: 320000, percentage: 10, color: '#34d399' },
  { id: '5', name: 'Shopping', amountPaise: 195000, percentage: 6, color: '#ec4899' },
];

interface CategoryDonutDialProps {
  slices?: CategorySlice[];
  totalPaise?: number;
}

export const CategoryDonutDial: React.FC<CategoryDonutDialProps> = ({
  slices = mockCategories,
  totalPaise = 3255000, // ₹32,550.00
}) => {
  // Adaptive compact currency formatting
  const formatAdaptiveCardCurrency = (paise: number) => {
    const rupees = paise / 100;
    if (rupees >= 10000000) return `₹${(rupees / 10000000).toFixed(1)}Cr`;
    if (rupees >= 100000) return `₹${(rupees / 100000).toFixed(1)}L`;
    if (rupees >= 1000) return `₹${(rupees / 1000).toFixed(1)}k`;
    return `₹${Math.round(rupees)}`;
  };

  // Center font size scaling
  const getCenterFontSizeClass = (text: string) => {
    if (text.length > 10) return 'text-base';
    if (text.length > 7) return 'text-lg';
    return 'text-xl';
  };

  // SVG Ring Calculation
  const radius = 65;
  const strokeWidth = 14;
  const circumference = 2 * Math.PI * radius;

  let accumulatedPercent = 0;

  const totalFormatted = formatAdaptiveCardCurrency(totalPaise);
  const fontClass = getCenterFontSizeClass(totalFormatted);

  return (
    <View className="p-4 rounded-3xl bg-slate-900 border border-slate-800 my-2">
      <Text className="text-white text-base font-bold font-sans mb-4">
        Category Breakdown
      </Text>

      {/* Donut Dial Center Display */}
      <View className="items-center justify-center relative my-2">
        <Svg height="160" width="160" viewBox="0 0 160 160">
          <G rotation="-90" origin="80, 80">
            <Circle
              cx="80"
              cy="80"
              r={radius}
              stroke="#1e293b"
              strokeWidth={strokeWidth}
              fill="transparent"
            />
            {slices.map((slice) => {
              const strokeDashoffset = circumference - (slice.percentage / 100) * circumference;
              const rotationAngle = (accumulatedPercent / 100) * 360;
              accumulatedPercent += slice.percentage;

              return (
                <Circle
                  key={slice.id}
                  cx="80"
                  cy="80"
                  r={radius}
                  stroke={slice.color}
                  strokeWidth={strokeWidth}
                  strokeDasharray={`${circumference} ${circumference}`}
                  strokeDashoffset={strokeDashoffset}
                  strokeLinecap="round"
                  fill="transparent"
                  rotation={rotationAngle}
                  origin="80, 80"
                />
              );
            })}
          </G>
        </Svg>

        {/* Center Text displaying dynamically scaled currency */}
        <View className="absolute items-center justify-center inset-0">
          <Text className="text-slate-400 text-[10px] font-sans uppercase tracking-widest">
            Total Outflow
          </Text>
          <Text className={`text-white font-bold font-mono ${fontClass}`}>
            {totalFormatted}
          </Text>
        </View>
      </View>

      {/* Category Breakdown 2-Column Legend Invariant:
          [Dot + Category Name] and [Percentage %] [ChevronRight] without raw currency columns */}
      <View className="mt-4 space-y-2">
        {slices.map((slice) => (
          <Pressable
            key={slice.id}
            className="flex-row items-center justify-between p-2.5 rounded-xl bg-slate-950/60 border border-slate-800/80 active:bg-slate-800/40"
          >
            {/* Column 1: Dot + Category Name */}
            <View className="flex-row items-center space-x-2.5 flex-1">
              <View
                className="size-3 rounded-full"
                style={{ backgroundColor: slice.color }}
              />
              <Text className="text-slate-200 text-xs font-semibold font-sans">
                {slice.name}
              </Text>
            </View>

            {/* Column 2: Percentage % + ChevronRight */}
            <View className="flex-row items-center space-x-2">
              <Text className="text-slate-300 text-xs font-mono font-bold">
                {slice.percentage}%
              </Text>
              <ChevronRight size={14} color="#64748b" />
            </View>
          </Pressable>
        ))}
      </View>
    </View>
  );
};
