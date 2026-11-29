import React from 'react';
import { View, Text, Modal, Pressable, ScrollView, StyleSheet, Platform } from 'react-native';
import { Store } from '../icons';
import { Transaction } from '@/domain/models/types';
import { formatCurrency } from '@/domain/engine/moneyUtils';
import { formatDateDDMMYYYY } from '@/domain/engine/dateUtils';
import { useTheme } from '../../context/ThemeContext';
import { usePrivacy } from '../../context/PrivacyContext';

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
  const { colors } = useTheme();
  const { hideBalances } = usePrivacy();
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
    <Modal visible={visible} animationType="slide" transparent onRequestClose={onClose}>
      <View style={[styles.backdrop, { backgroundColor: colors.modalBackdrop }]}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} />
        <View style={[styles.sheetContainer, { backgroundColor: colors.bgCard, borderColor: colors.border }]}>
          {/* Pull Handle */}
          <View style={{ backgroundColor: colors.borderSubtle }} className="w-9 h-1 rounded-full mx-auto my-2.5" />

          {/* Header */}
          <View style={{ borderBottomColor: colors.borderDivider }} className="px-5 py-3.5 border-b">
            <Text style={{ color: colors.textPrimary }} className="text-lg font-bold font-sans">
              {merchantName || 'Merchant Details'}
            </Text>
            <Text style={{ color: colors.textSecondary }} className="text-xs font-sans mt-0.5">
              {matchingTxList.length} Transactions • {isIncome ? 'Income Source' : 'Spending Destination'}
            </Text>
          </View>

          {/* Hero Metrics */}
          <View style={{ borderBottomColor: colors.borderDivider }} className="p-4 flex-row gap-x-3 border-b">
            <View style={{ backgroundColor: colors.bgCardSubtle, borderColor: colors.border }} className="flex-1 p-3.5 rounded-2xl border">
              <Text style={{ color: colors.textSecondary }} className="text-xs font-sans font-medium uppercase tracking-wider">
                Total Outflow
              </Text>
              <Text className="text-rose-400 font-mono text-xl font-bold mt-0.5">
                {hideBalances ? '••••••' : formatCurrency(totalAmount)}
              </Text>
            </View>
            <View style={{ backgroundColor: colors.bgCardSubtle, borderColor: colors.border }} className="flex-1 p-3.5 rounded-2xl border">
              <Text style={{ color: colors.textSecondary }} className="text-xs font-sans font-medium uppercase tracking-wider">
                Avg per Order
              </Text>
              <Text style={{ color: colors.primaryLight }} className="font-mono text-xl font-bold mt-0.5">
                {hideBalances ? '••••••' : formatCurrency(avgAmount)}
              </Text>
            </View>
          </View>

          {/* Transaction History */}
          <ScrollView className="flex-1 p-4 gap-y-2">
            {matchingTxList.length === 0 ? (
              <View className="items-center justify-center py-12">
                <Store size={32} color={colors.textMuted} />
                <Text style={{ color: colors.textSecondary }} className="text-sm font-medium font-sans mt-3">
                  No records found for this merchant
                </Text>
              </View>
            ) : (
              matchingTxList.map((tx) => (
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
                      {formatDateDDMMYYYY(tx.date)} • {tx.categoryId}
                    </Text>
                  </View>
                  <Text style={{ color: colors.textPrimary }} className="font-mono text-sm font-bold">
                    {hideBalances ? '••••••' : formatCurrency(tx.amount)}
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
    height: '82%',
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
});
