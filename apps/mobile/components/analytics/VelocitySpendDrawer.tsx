import React from 'react';
import { View, Text, Modal, Pressable, ScrollView } from 'react-native';
import { ArrowLeft, X, TrendingUp } from '../icons';
import { Transaction } from '@finance-tracker/shared/domain/models/types';
import { formatCurrency } from '@finance-tracker/shared/domain/engine/moneyUtils';
import { formatDateDDMMYYYY } from '@finance-tracker/shared/domain/engine/dateUtils';

interface VelocitySpendDrawerProps {
  visible: boolean;
  onClose: () => void;
  dayPoint: {
    day: number;
    dateStr: string;
    cumulative: number;
    daily: number;
  } | null;
  transactions: Transaction[];
  onSelectTransaction?: (tx: Transaction) => void;
}

export const VelocitySpendDrawer: React.FC<VelocitySpendDrawerProps> = ({
  visible,
  onClose,
  dayPoint,
  transactions,
  onSelectTransaction,
}) => {
  const dayTxList = React.useMemo(() => {
    if (!visible || !dayPoint) return [];
    const targetYMD = dayPoint.dateStr.slice(0, 10);
    return transactions.filter(
      (tx) => tx.type === 'EXPENSE' && tx.date.slice(0, 10) === targetYMD
    );
  }, [visible, dayPoint, transactions]);

  const formattedDate = dayPoint ? formatDateDDMMYYYY(dayPoint.dateStr) : '';

  return (
    <Modal visible={visible} animationType="slide" transparent>
      <View className="flex-1 bg-black/60 backdrop-blur-sm justify-end z-40">
        <View className="h-[80%] w-full rounded-t-3xl bg-slate-900 border-t border-slate-800 shadow-2xl flex flex-col">
          {/* Pull Handle */}
          <View className="w-9 h-1 rounded-full bg-slate-700/60 mx-auto my-2.5" />

          {/* Header */}
          <View className="flex-row items-center justify-between px-5 py-3 border-b border-slate-800">
            <View className="flex-row items-center space-x-3">
              <Pressable
                onPress={onClose}
                className="size-10 rounded-full bg-slate-800/80 border border-slate-700 items-center justify-center active:scale-95"
              >
                <ArrowLeft size={18} color="#94a3b8" />
              </Pressable>
              <View>
                <Text className="text-white text-lg font-bold font-sans">
                  Velocity & Daily Burn
                </Text>
                <Text className="text-slate-400 text-xs font-sans">
                  {formattedDate}
                </Text>
              </View>
            </View>

            <Pressable
              onPress={onClose}
              className="size-10 rounded-full bg-slate-800/80 border border-slate-700 items-center justify-center active:scale-95"
            >
              <X size={18} color="#94a3b8" />
            </Pressable>
          </View>

          {/* Stat Cards */}
          {dayPoint && (
            <View className="p-4 flex-row space-x-3 border-b border-slate-800/60">
              <View className="flex-1 p-3.5 rounded-2xl bg-slate-950 border border-slate-800">
                <Text className="text-slate-400 text-xs font-sans font-medium uppercase tracking-wider">
                  Daily Spend
                </Text>
                <Text className="text-rose-400 font-mono text-xl font-bold mt-0.5">
                  {formatCurrency(dayPoint.daily)}
                </Text>
              </View>
              <View className="flex-1 p-3.5 rounded-2xl bg-slate-950 border border-slate-800">
                <Text className="text-slate-400 text-xs font-sans font-medium uppercase tracking-wider">
                  Cumulative Spend
                </Text>
                <Text className="text-violet-400 font-mono text-xl font-bold mt-0.5">
                  {formatCurrency(dayPoint.cumulative)}
                </Text>
              </View>
            </View>
          )}

          {/* Feed */}
          <ScrollView className="flex-1 p-4 space-y-2">
            {dayTxList.length === 0 ? (
              <View className="items-center justify-center py-12">
                <TrendingUp size={32} color="#64748b" />
                <Text className="text-slate-400 text-sm font-medium font-sans mt-3">
                  No expense records on this velocity point
                </Text>
              </View>
            ) : (
              dayTxList.map((tx) => (
                <Pressable
                  key={tx.id}
                  onPress={() => onSelectTransaction?.(tx)}
                  className="p-3.5 rounded-2xl bg-slate-950 border border-slate-800 flex-row items-center justify-between active:bg-slate-800/40"
                >
                  <View className="flex-1 mr-3">
                    <Text className="text-slate-100 font-semibold text-sm font-sans">
                      {tx.merchantName}
                    </Text>
                    <Text className="text-slate-400 text-xs font-sans mt-0.5">
                      {tx.categoryId} • {formatDateDDMMYYYY(tx.date)}
                    </Text>
                  </View>
                  <Text className="text-white font-mono text-sm font-bold">
                    {formatCurrency(tx.amount)}
                  </Text>
                </Pressable>
              ))
            )}
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
};
