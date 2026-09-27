import React from 'react';
import { View, Text, Pressable } from 'react-native';
import { useRouter } from 'expo-router';
import { ShoppingBag, Coffee, Home, Utensils, ArrowUpRight, ArrowDownLeft, ChevronRight } from '../icons';

export interface DummyTransaction {
  id: string;
  title: string;
  category: string;
  amountPaise: number; // Integer paise
  type: 'EXPENSE' | 'INCOME';
  dateDDMMYYYY: string;
  accountName: string;
}

const mockTransactions: DummyTransaction[] = [
  {
    id: 'tx-1',
    title: 'Grocery Store Purchase',
    category: 'Groceries',
    amountPaise: 245000, // ₹2,450.00
    type: 'EXPENSE',
    dateDDMMYYYY: '27-09-2026',
    accountName: 'HDFC Savings',
  },
  {
    id: 'tx-2',
    title: 'Monthly Salary Credit',
    category: 'Salary',
    amountPaise: 8500000, // ₹85,000.00
    type: 'INCOME',
    dateDDMMYYYY: '25-09-2026',
    accountName: 'ICICI Salary',
  },
  {
    id: 'tx-3',
    title: 'Coffee & Breakfast',
    category: 'Dining Out',
    amountPaise: 45000, // ₹450.00
    type: 'EXPENSE',
    dateDDMMYYYY: '24-09-2026',
    accountName: 'UPI Pay',
  },
  {
    id: 'tx-4',
    title: 'Apartment Maintenance',
    category: 'Housing',
    amountPaise: 450000, // ₹4,500.00
    type: 'EXPENSE',
    dateDDMMYYYY: '22-09-2026',
    accountName: 'HDFC Savings',
  },
  {
    id: 'tx-5',
    title: 'Freelance Design Payment',
    category: 'Freelance',
    amountPaise: 1500000, // ₹15,000.00
    type: 'INCOME',
    dateDDMMYYYY: '20-09-2026',
    accountName: 'Razorpay',
  },
];

interface RecentActivityProps {
  transactions?: DummyTransaction[];
}

export const RecentActivity: React.FC<RecentActivityProps> = ({
  transactions = mockTransactions,
}) => {
  const router = useRouter();

  const getIcon = (category: string, type: 'EXPENSE' | 'INCOME') => {
    if (type === 'INCOME') return <ArrowDownLeft size={18} color="#34d399" />;
    switch (category.toLowerCase()) {
      case 'groceries':
        return <ShoppingBag size={18} color="#fb7185" />;
      case 'dining out':
        return <Utensils size={18} color="#f59e0b" />;
      case 'housing':
        return <Home size={18} color="#38bdf8" />;
      default:
        return <ArrowUpRight size={18} color="#fb7185" />;
    }
  };

  const formatRupees = (paise: number) => {
    return `₹${(paise / 100).toLocaleString('en-IN', {
      minimumFractionDigits: 2,
    })}`;
  };

  return (
    <View className="mx-4 my-3">
      {/* Header */}
      <View className="flex-row items-center justify-between mb-3">
        <Text className="text-slate-100 text-base font-bold font-sans">
          Recent Activity
        </Text>
        <Pressable
          onPress={() => router.push('/(tabs)/activity')}
          className="flex-row items-center space-x-1 active:opacity-70"
        >
          <Text className="text-violet-400 text-xs font-semibold font-sans">
            View All
          </Text>
          <ChevronRight size={14} color="#a7f3d0" />
        </Pressable>
      </View>

      {/* Transaction Feed */}
      <View className="rounded-2xl bg-slate-900 border border-slate-800 divide-y divide-slate-800/60 overflow-hidden">
        {transactions.map((tx) => {
          const isIncome = tx.type === 'INCOME';
          return (
            <Pressable
              key={tx.id}
              onPress={() => router.push('/(tabs)/activity')}
              className="flex-row items-center justify-between p-3.5 active:bg-slate-800/40"
            >
              {/* Left: Icon + Description */}
              <View className="flex-row items-center space-x-3 flex-1 mr-2">
                <View
                  className={`size-10 rounded-xl ${
                    isIncome ? 'bg-emerald-500/10 border border-emerald-500/20' : 'bg-slate-800 border border-slate-700/50'
                  } items-center justify-center`}
                >
                  {getIcon(tx.category, tx.type)}
                </View>
                <View className="flex-1">
                  <Text className="text-slate-200 text-sm font-semibold font-sans numberOfLines={1}">
                    {tx.title}
                  </Text>
                  <Text className="text-slate-400 text-xs font-sans mt-0.5">
                    {tx.category} • {tx.accountName}
                  </Text>
                </View>
              </View>

              {/* Right: Amount + Date */}
              <View className="items-end">
                <Text
                  className={`text-sm font-bold font-mono ${
                    isIncome ? 'text-emerald-400' : 'text-slate-100'
                  }`}
                >
                  {isIncome ? '+' : '-'}{formatRupees(tx.amountPaise)}
                </Text>
                <Text className="text-slate-500 text-[11px] font-mono mt-0.5">
                  {tx.dateDDMMYYYY}
                </Text>
              </View>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
};
