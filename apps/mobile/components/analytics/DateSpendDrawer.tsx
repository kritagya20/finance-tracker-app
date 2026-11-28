import React from 'react';
import { View, Text, Modal, Pressable, ScrollView, StyleSheet, Platform } from 'react-native';
import { ArrowLeft, X, Calendar } from '../icons';
import { Transaction } from '@/domain/models/types';
import { formatCurrency } from '@/domain/engine/moneyUtils';
import { formatDateDDMMYYYY } from '@/domain/engine/dateUtils';

interface DateSpendDrawerProps {
  visible: boolean;
  onClose: () => void;
  dateStr: string | null;
  transactions: Transaction[];
  onSelectTransaction?: (tx: Transaction) => void;
}

export const DateSpendDrawer: React.FC<DateSpendDrawerProps> = ({
  visible,
  onClose,
  dateStr,
  transactions,
  onSelectTransaction,
}) => {
  const dayTransactions = React.useMemo(() => {
    if (!visible || !dateStr) return [];
    const targetYMD = dateStr.slice(0, 10);
    return transactions.filter((t) => t.date.slice(0, 10) === targetYMD);
  }, [visible, dateStr, transactions]);

  const totalExpense = dayTransactions
    .filter((t) => t.type === 'EXPENSE')
    .reduce((sum, t) => sum + t.amount, 0);

  const totalIncome = dayTransactions
    .filter((t) => t.type === 'INCOME')
    .reduce((sum, t) => sum + t.amount, 0);

  const formattedDate = dateStr ? formatDateDDMMYYYY(dateStr) : '';

  return (
    <Modal visible={visible} animationType="slide" transparent>
      <View style={styles.backdrop}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} />
        <View style={styles.sheetContainer}>
          {/* Pull Handle */}
          <View className="w-9 h-1 rounded-full bg-slate-700/60 mx-auto my-2.5" />

          {/* Header */}
          <View className="flex-row items-center justify-between px-5 py-3 border-b border-slate-800">
            <View className="flex-row items-center gap-x-3">
              <Pressable
                onPress={onClose}
                className="size-10 rounded-full bg-slate-800/80 border border-slate-700 items-center justify-center active:scale-95"
              >
                <ArrowLeft size={18} color="#94a3b8" />
              </Pressable>
              <View>
                <Text className="text-white text-lg font-bold font-sans">
                  Daily Activity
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

          {/* Summary Cards */}
          <View className="p-4 flex-row gap-x-3 border-b border-slate-800/60">
            <View className="flex-1 p-3 rounded-2xl bg-rose-500/10 border border-rose-500/20">
              <Text className="text-rose-400 text-xs font-sans font-medium">Daily Outflow</Text>
              <Text className="text-rose-400 font-mono text-lg font-bold mt-0.5">
                {formatCurrency(totalExpense)}
              </Text>
            </View>
            <View className="flex-1 p-3 rounded-2xl bg-emerald-500/10 border border-emerald-500/20">
              <Text className="text-emerald-400 text-xs font-sans font-medium">Daily Inflow</Text>
              <Text className="text-emerald-400 font-mono text-lg font-bold mt-0.5">
                {formatCurrency(totalIncome)}
              </Text>
            </View>
          </View>

          {/* Feed */}
          <ScrollView className="flex-1 p-4 gap-y-2">
            {dayTransactions.length === 0 ? (
              <View className="items-center justify-center py-12">
                <Calendar size={32} color="#64748b" />
                <Text className="text-slate-400 text-sm font-medium font-sans mt-3">
                  No transactions recorded on this date
                </Text>
              </View>
            ) : (
              dayTransactions.map((tx) => (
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
                      {tx.categoryId} • {tx.source || 'MANUAL'}
                    </Text>
                  </View>
                  <Text
                    className={`font-mono text-sm font-bold ${
                      tx.type === 'INCOME' ? 'text-emerald-400' : 'text-slate-100'
                    }`}
                  >
                    {tx.type === 'INCOME' ? '+' : '-'}{formatCurrency(tx.amount)}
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

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.75)',
    justifyContent: 'flex-end',
    alignItems: 'center',
    width: '100%',
  },
  sheetContainer: {
    height: '80%',
    width: '100%',
    maxWidth: 500,
    alignSelf: 'center',
    backgroundColor: '#0f172a',
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    borderTopWidth: 1,
    borderLeftWidth: 1,
    borderRightWidth: 1,
    borderColor: '#1e293b',
    ...Platform.select({
      ios: {
        shadowColor: '#000000',
        shadowOffset: { width: 0, height: -10 },
        shadowOpacity: 0.5,
        shadowRadius: 20,
      },
      android: {
        elevation: 24,
      },
      web: {
        boxShadow: '0 -10px 20px rgba(0, 0, 0, 0.5)',
      },
    }),
    flexDirection: 'column',
  },
});
