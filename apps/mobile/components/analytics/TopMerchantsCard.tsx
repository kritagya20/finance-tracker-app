import React from 'react';
import { View, Text } from 'react-native';

interface MerchantRank {
  rank: number;
  name: string;
  amountPaise: number;
  percentage: number;
}

const mockMerchants: MerchantRank[] = [
  { rank: 1, name: 'Apartment Maintenance Society', amountPaise: 450000, percentage: 85 },
  { rank: 2, name: 'Supermarket Fresh Groceries', amountPaise: 245000, percentage: 65 },
  { rank: 3, name: 'Blue Tokai Coffee Roasters', amountPaise: 125000, percentage: 40 },
  { rank: 4, name: 'Uber Trips & Commute', amountPaise: 85000, percentage: 25 },
  { rank: 5, name: 'Swiggy Gourmet Delivery', amountPaise: 65000, percentage: 15 },
];

export const TopMerchantsCard: React.FC = () => {
  const formatRupees = (paise: number) => {
    return `₹${(paise / 100).toLocaleString('en-IN')}`;
  };

  return (
    <View className="p-4 rounded-3xl bg-slate-900 border border-slate-800 my-2">
      <Text className="text-white text-base font-bold font-sans mb-3">
        Top Spending Destinations
      </Text>

      {/* Top Merchants List with Single Rank Pill Invariant */}
      <View className="space-y-2.5">
        {mockMerchants.map((m) => (
          <View
            key={m.rank}
            className="p-3 rounded-2xl bg-slate-950/60 border border-slate-800/80 relative overflow-hidden flex-row items-center justify-between"
          >
            {/* Subtle background volume fill scaling with volume */}
            <View
              className="absolute left-0 top-0 bottom-0 bg-violet-500/[0.08]"
              style={{ width: `${m.percentage}%` }}
            />

            {/* Single Clean Numeric Rank Pill (1, 2, 3, 4, 5) */}
            <View className="flex-row items-center space-x-3 flex-1 mr-2">
              <View className="size-7 rounded-lg bg-slate-800 items-center justify-center border border-slate-700/60">
                <Text className="text-slate-300 font-mono text-xs font-bold">
                  {m.rank}
                </Text>
              </View>

              {/* Full width Merchant Name without ugly truncation */}
              <Text className="text-slate-100 text-sm font-semibold font-sans flex-1">
                {m.name}
              </Text>
            </View>

            {/* Amount (Font Mono) */}
            <Text className="text-white text-sm font-bold font-mono">
              {formatRupees(m.amountPaise)}
            </Text>
          </View>
        ))}
      </View>
    </View>
  );
};
