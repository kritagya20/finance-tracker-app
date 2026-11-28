import React, { useMemo } from 'react';
import {
  View,
  Text,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Platform,
} from 'react-native';
import { Calendar } from '../icons';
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
  const dayTransactions = useMemo(() => {
    if (!visible || !dateStr) return [];
    const targetYMD = dateStr.slice(0, 10);
    return transactions.filter((t) => t.date.slice(0, 10) === targetYMD);
  }, [visible, dateStr, transactions]);

  const totalExpense = useMemo(() => {
    return dayTransactions
      .filter((t) => t.type === 'EXPENSE')
      .reduce((sum, t) => sum + t.amount, 0);
  }, [dayTransactions]);

  const totalIncome = useMemo(() => {
    return dayTransactions
      .filter((t) => t.type === 'INCOME')
      .reduce((sum, t) => sum + t.amount, 0);
  }, [dayTransactions]);

  const formattedDate = dateStr ? formatDateDDMMYYYY(dateStr) : '';
  const hasTransactions = dayTransactions.length > 0;

  return (
    <Modal
      visible={visible}
      animationType="slide"
      transparent
      onRequestClose={onClose}
    >
      <View style={styles.backdrop}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} />
        <View style={styles.sheetContainer}>
          {/* Pull Handle */}
          <View className="w-9 h-1 rounded-full bg-slate-700/60 mx-auto my-2.5" />

          {/* Clean Header Bar: No back icon and no cross icon */}
          <View className="px-5 py-3.5 border-b border-slate-800">
            <Text className="text-white text-lg font-bold font-sans">
              Daily Activity
            </Text>
            <Text className="text-slate-400 text-xs font-mono mt-0.5">
              {formattedDate}
            </Text>
          </View>

          {/* Summary Cards: ONLY displayed when transactions exist */}
          {hasTransactions && (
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
          )}

          {/* Feed or Normal Static Empty State */}
          <ScrollView
            className="flex-1"
            contentContainerStyle={hasTransactions ? styles.feedContainer : styles.emptyScrollContainer}
          >
            {!hasTransactions ? (
              <View style={styles.emptyContent}>
                {/* Normal Static Graphic */}
                <View style={styles.staticGraphicContainer}>
                  <Calendar size={36} color="#94a3b8" />
                </View>

                {/* Single Text Message */}
                <Text className="text-slate-300 text-sm font-sans text-center mt-3 font-medium">
                  No entry logged for this date
                </Text>
              </View>
            ) : (
              <View className="p-4 gap-y-2">
                {dayTransactions.map((tx) => (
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
                    <View className="items-end">
                      <Text
                        className={`text-sm font-bold font-mono ${
                          tx.type === 'INCOME' ? 'text-emerald-400' : 'text-slate-100'
                        }`}
                      >
                        {tx.type === 'INCOME' ? '+' : ''}{formatCurrency(tx.amount)}
                      </Text>
                      <Text className="text-slate-500 text-[10px] font-mono mt-0.5">
                        {tx.date.slice(11, 16) || '12:00'}
                      </Text>
                    </View>
                  </Pressable>
                ))}
              </View>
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
  feedContainer: {
    paddingBottom: 24,
  },
  emptyScrollContainer: {
    flexGrow: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingVertical: 32,
    paddingHorizontal: 20,
  },
  emptyContent: {
    alignItems: 'center',
    justifyContent: 'center',
    width: '100%',
    paddingVertical: 20,
  },
  staticGraphicContainer: {
    width: 68,
    height: 68,
    borderRadius: 34,
    backgroundColor: '#1e293b',
    borderWidth: 1,
    borderColor: '#334155',
    alignItems: 'center',
    justifyContent: 'center',
  },
});
