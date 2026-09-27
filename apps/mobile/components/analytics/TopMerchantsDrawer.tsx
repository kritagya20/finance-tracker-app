import React from 'react';
import { View, Text, Modal, Pressable, ScrollView } from 'react-native';
import { ArrowLeft, X, Store } from '../icons';
import { Transaction } from '@finance-tracker/shared/domain/models/types';
import { formatCurrency } from '@finance-tracker/shared/domain/engine/moneyUtils';
import { formatDateDDMMYYYY } from '@finance-tracker/shared/domain/engine/dateUtils';

interface TopMerchantsDrawerProps {
  visible: boolean;
  onClose: () => void;
  merchantName: string | null;
  isIncome?: boolean;
  transactions: Transaction[];
  onSelectTransaction?: (tx: Transaction) => void;
}

export const TopMerchantsDrawer: React.FC<TopMerchantsDrawerProps> = ({
  visible,
  onClose,
  merchantName,
  isIncome = false,
  transactions,
  onSelectTransaction,
}) => {
  const matchingTxList = React.useMemo(() => {
    if (!visible || !merchantName) return [];
    const target = merchantName.trim().toLowerCase();
    return transactions.filter((tx) => {
      const matchName = (tx.merchantName || '').trim().toLowerCase() === target;
      return isIncome ? tx.type === 'INCOME' && matchName : tx.type === 'EXPENSE' && matchName;
    });
  }, [visible, merchantName, isIncome, transactions]);

  const totalAmount = matchingTxList.reduce((sum, tx) => sum + tx.amount, 0);
  const avgAmount = matchingTxList.length > 0 ? Math.round(totalAmount / matchingTxList.length) : 0;

  return (
    <Modal visible={visible} animationType="slide" transparent>
      <View className="flex-1 bg-black/60 backdrop-blur-sm justify-end z-40">
        <View className="h-[82%] w-full rounded-t-3xl bg-slate-900 border-t border-slate-800 shadow-2xl flex flex-col">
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
                  {merchantName || 'Merchant Details'}
                </Text>
                <Text className="text-slate-400 text-xs font-sans">
                  {matchingTxList.length} Transactions • {isIncome ? 'Income Source' : 'Spending Destination'}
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

          {/* Hero Metrics */}
          <View className="p-4 flex-row space-x-3 border-b border-slate-800/60">
            <View className="flex-1 p-3.5 rounded-2xl bg-slate-950 border border-slate-800">
              <Text className="text-slate-400 text-xs font-sans font-medium uppercase tracking-wider">
                Total Outflow
              </Text>
              <Text className="text-rose-400 font-mono text-xl font-bold mt-0.5">
                {formatCurrency(totalAmount)}
              </Text>
            </View>
            <View className="flex-1 p-3.5 rounded-2xl bg-slate-950 border border-slate-800">
              <Text className="text-slate-400 text-xs font-sans font-medium uppercase tracking-wider">
                Avg per Order
              </Text>
              <Text className="text-violet-400 font-mono text-xl font-bold mt-0.5">
                {formatCurrency(avgAmount)}
              </Text>
            </View>
          </View>

          {/* Transaction History */}
          <ScrollView className="flex-1 p-4 space-y-2">
            {matchingTxList.length === 0 ? (
              <View className="items-center justify-center py-12">
                <Store size={32} color="#64748b" />
                <Text className="text-slate-400 text-sm font-medium font-sans mt-3">
                  No records found for this merchant
                </Text>
              </View>
            ) : (
              matchingTxList.map((tx) => (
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
                      {formatDateDDMMYYYY(tx.date)} • {tx.categoryId}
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
