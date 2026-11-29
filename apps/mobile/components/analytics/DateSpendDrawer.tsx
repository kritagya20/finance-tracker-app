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
import { useTheme } from '../../context/ThemeContext';
import { usePrivacy } from '../../context/PrivacyContext';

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
  const { colors } = useTheme();
  const { hideBalances } = usePrivacy();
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
      <View style={[styles.backdrop, { backgroundColor: colors.modalBackdrop }]}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} />
        <View style={[styles.sheetContainer, { backgroundColor: colors.bgCard, borderColor: colors.border }]}>
          {/* Pull Handle */}
          <View style={{ backgroundColor: colors.borderSubtle }} className="w-9 h-1 rounded-full mx-auto my-2.5" />

          {/* Clean Header Bar: No back icon and no cross icon */}
          <View style={{ borderBottomColor: colors.borderDivider }} className="px-5 py-3.5 border-b">
            <Text style={{ color: colors.textPrimary }} className="text-lg font-bold font-sans">
              Daily Activity
            </Text>
            <Text style={{ color: colors.textSecondary }} className="text-xs font-mono mt-0.5">
              {formattedDate}
            </Text>
          </View>

          {/* Summary Cards: ONLY displayed when transactions exist */}
          {hasTransactions && (
            <View style={{ borderBottomColor: colors.borderDivider }} className="p-4 flex-row gap-x-3 border-b">
              <View className="flex-1 p-3 rounded-2xl bg-rose-500/10 border border-rose-500/20">
                <Text className="text-rose-400 text-xs font-sans font-medium">Daily Outflow</Text>
                <Text className="text-rose-400 font-mono text-lg font-bold mt-0.5">
                  {hideBalances ? '••••••' : formatCurrency(totalExpense)}
                </Text>
              </View>
              <View className="flex-1 p-3 rounded-2xl bg-emerald-500/10 border border-emerald-500/20">
                <Text className="text-emerald-400 text-xs font-sans font-medium">Daily Inflow</Text>
                <Text className="text-emerald-400 font-mono text-lg font-bold mt-0.5">
                  {hideBalances ? '••••••' : formatCurrency(totalIncome)}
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
                <View style={[styles.staticGraphicContainer, { backgroundColor: colors.bgCardSubtle, borderColor: colors.border }]}>
                  <Calendar size={36} color={colors.textSecondary} />
                </View>

                {/* Single Text Message */}
                <Text style={{ color: colors.textSecondary }} className="text-sm font-sans text-center mt-3 font-medium">
                  No entry logged for this date
                </Text>
              </View>
            ) : (
              <View className="p-4 gap-y-2">
                {dayTransactions.map((tx) => (
                  <Pressable
                    key={tx.id}
                    onPress={() => onSelectTransaction?.(tx)}
                    style={{ backgroundColor: colors.bgCardSubtle, borderColor: colors.border }}
                    className="p-3.5 rounded-2xl border flex-row items-center justify-between active:opacity-75"
                  >
                    <View className="flex-1 mr-3">
                      <Text style={{ color: colors.textPrimary }} className="font-semibold text-sm font-sans">
                        {tx.merchantName}
                      </Text>
                      <Text style={{ color: colors.textSecondary }} className="text-xs font-sans mt-0.5">
                        {tx.categoryId} • {tx.source || 'MANUAL'}
                      </Text>
                    </View>
                    <View className="items-end">
                      <Text
                        style={{
                          color: tx.type === 'INCOME' ? '#34d399' : colors.textPrimary,
                        }}
                        className="text-sm font-bold font-mono"
                      >
                        {hideBalances ? '••••••' : (tx.type === 'INCOME' ? '+' : '') + formatCurrency(tx.amount)}
                      </Text>
                      <Text style={{ color: colors.textMuted }} className="text-[10px] font-mono mt-0.5">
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
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    borderTopWidth: 1,
    borderLeftWidth: 1,
    borderRightWidth: 1,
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
