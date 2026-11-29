import React from 'react';
import { View, Text, Modal, Pressable, ScrollView, StyleSheet, Platform } from 'react-native';
import { TrendingUp } from '../icons';
import { Transaction } from '@/domain/models/types';
import { formatCurrency } from '@/domain/engine/moneyUtils';
import { formatDateDDMMYYYY } from '@/domain/engine/dateUtils';
import { useTheme } from '../../context/ThemeContext';
import { usePrivacy } from '../../context/PrivacyContext';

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
  const { colors } = useTheme();
  const { hideBalances } = usePrivacy();
  const dayTxList = React.useMemo(() => {
    if (!visible || !dayPoint) return [];
    const targetYMD = dayPoint.dateStr.slice(0, 10);
    return transactions.filter(
      (tx) => tx.type === 'EXPENSE' && tx.date.slice(0, 10) === targetYMD
    );
  }, [visible, dayPoint, transactions]);

  const formattedDate = dayPoint ? formatDateDDMMYYYY(dayPoint.dateStr) : '';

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
              Velocity & Daily Burn
            </Text>
            <Text style={{ color: colors.textSecondary }} className="text-xs font-sans mt-0.5">
              {formattedDate}
            </Text>
          </View>

          {/* Stat Cards */}
          {dayPoint && (
            <View style={{ borderBottomColor: colors.borderDivider }} className="p-4 flex-row gap-x-3 border-b">
              <View style={{ backgroundColor: colors.bgCardSubtle, borderColor: colors.border }} className="flex-1 p-3.5 rounded-2xl border">
                <Text style={{ color: colors.textSecondary }} className="text-xs font-sans font-medium uppercase tracking-wider">
                  Daily Spend
                </Text>
                <Text className="text-rose-400 font-mono text-xl font-bold mt-0.5">
                  {hideBalances ? '••••••' : formatCurrency(dayPoint.daily)}
                </Text>
              </View>
              <View style={{ backgroundColor: colors.bgCardSubtle, borderColor: colors.border }} className="flex-1 p-3.5 rounded-2xl border">
                <Text style={{ color: colors.textSecondary }} className="text-xs font-sans font-medium uppercase tracking-wider">
                  Cumulative Spend
                </Text>
                <Text style={{ color: colors.primaryLight }} className="font-mono text-xl font-bold mt-0.5">
                  {hideBalances ? '••••••' : formatCurrency(dayPoint.cumulative)}
                </Text>
              </View>
            </View>
          )}

          {/* Feed */}
          <ScrollView className="flex-1 p-4 gap-y-2">
            {dayTxList.length === 0 ? (
              <View className="items-center justify-center py-12">
                <TrendingUp size={32} color={colors.textMuted} />
                <Text style={{ color: colors.textSecondary }} className="text-sm font-medium font-sans mt-3">
                  No expense records on this velocity point
                </Text>
              </View>
            ) : (
              dayTxList.map((tx) => (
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
                      {tx.categoryId} • {formatDateDDMMYYYY(tx.date)}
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
});
