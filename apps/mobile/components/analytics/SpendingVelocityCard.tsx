import React, { useState } from 'react';
import { View, Text, Pressable } from 'react-native';
import { Calendar, ChevronRight } from '../icons';

interface VelocityPoint {
  dateDDMMYYYY: string;
  amountPaise: number;
}

const mockVelocityData: VelocityPoint[] = [
  { dateDDMMYYYY: '01-09-2026', amountPaise: 120000 },
  { dateDDMMYYYY: '05-09-2026', amountPaise: 450000 },
  { dateDDMMYYYY: '10-09-2026', amountPaise: 230000 },
  { dateDDMMYYYY: '15-09-2026', amountPaise: 890000 },
  { dateDDMMYYYY: '20-09-2026', amountPaise: 150000 },
  { dateDDMMYYYY: '25-09-2026', amountPaise: 670000 },
  { dateDDMMYYYY: '27-09-2026', amountPaise: 245000 },
];

export const SpendingVelocityCard: React.FC = () => {
  const [selectedPoint, setSelectedPoint] = useState<VelocityPoint | null>(null);

  const formatRupees = (paise: number) => {
    return `₹${(paise / 100).toLocaleString('en-IN')}`;
  };

  const maxVal = Math.max(...mockVelocityData.map((d) => d.amountPaise), 100000);

  return (
    <View className="p-4 rounded-3xl bg-slate-900 border border-slate-800 my-2">
      <View className="flex-row items-center justify-between mb-2">
        <Text className="text-white text-base font-bold font-sans">
          Spending Velocity
        </Text>
        <Text className="text-slate-400 text-xs font-mono">
          Sep 2026 Daily Outflow
        </Text>
      </View>

      {/* Dynamic Y-Axis Velocity Points */}
      <View className="h-32 flex-row items-end justify-between pt-6 px-2 my-2 border-b border-slate-800">
        {mockVelocityData.map((pt) => {
          const isSelected = selectedPoint?.dateDDMMYYYY === pt.dateDDMMYYYY;
          const heightPercent = Math.max((pt.amountPaise / maxVal) * 100, 10);

          return (
            <Pressable
              key={pt.dateDDMMYYYY}
              onPress={() => setSelectedPoint(isSelected ? null : pt)}
              className="items-center flex-1 active:scale-95"
            >
              <View
                className={`w-3 rounded-t-full ${
                  isSelected ? 'bg-violet-400 shadow-md shadow-violet-500' : 'bg-violet-600/40'
                }`}
                style={{ height: `${heightPercent}%` }}
              />
              <Text className="text-slate-500 text-[9px] font-mono mt-2">
                {pt.dateDDMMYYYY.slice(0, 2)}
              </Text>
            </Pressable>
          );
        })}
      </View>

      {/* Date-Specific CTA Button: Appears ONLY when a date point on graph is clicked */}
      {selectedPoint && (
        <Pressable
          onPress={() => console.log('View transactions for date:', selectedPoint.dateDDMMYYYY)}
          className="mt-3 p-3 rounded-2xl bg-violet-600/20 border border-violet-500/40 flex-row items-center justify-between active:scale-[0.98]"
        >
          <View className="flex-row items-center space-x-2">
            <Calendar size={16} color="#a7f3d0" />
            <Text className="text-violet-300 text-xs font-mono font-semibold">
              {selectedPoint.dateDDMMYYYY}: {formatRupees(selectedPoint.amountPaise)} spent
            </Text>
          </View>
          <View className="flex-row items-center space-x-1">
            <Text className="text-violet-400 text-xs font-sans font-bold">
              View Day Transactions
            </Text>
            <ChevronRight size={14} color="#8b5cf6" />
          </View>
        </Pressable>
      )}
    </View>
  );
};
