import React from 'react';
import { View, Text, Modal, Pressable, ScrollView, StyleSheet } from 'react-native';
import { TrendingUp } from '../icons';
import { Category, Transaction } from '@/domain/models/types';
import { formatCurrency } from '@/domain/engine/moneyUtils';
import { getEffectiveExpenseAmount } from '@/domain/engine/splitUtils';
import { formatDateDDMMYYYY, toLocalYMD } from '@/domain/engine/dateUtils';
import { getCategoryById } from '@/domain/engine/categories';
import { useTheme } from '../../context/ThemeContext';
import { usePrivacy } from '../../context/PrivacyContext';
import { commonDrawerStyles } from '../ui/DrawerShell';

export interface VelocityDayPoint {
  day: number;
  dateStr: string;
  isoDate?: string;
  cumulative: number;
  daily: number;
}

export interface VelocitySpendDrawerProps {
  visible: boolean;
  onClose: () => void;
  dayPoint: VelocityDayPoint | null;
  transactions: Transaction[];
  categories?: Category[];
  onSelectTransaction?: (tx: Transaction) => void;
}

export const VelocitySpendDrawer: React.FC<VelocitySpendDrawerProps> = ({
  visible,
  onClose,
  dayPoint,
  transactions,
  categories,
  onSelectTransaction,
}) => {
  const { colors } = useTheme();
  const { hideBalances } = usePrivacy();
  const categoryNameMap = React.useMemo(() => {
    const map = new Map<string, string>();
    categories?.forEach((c) => map.set(c.id, c.name));
    return map;
  }, [categories]);

  const dayTxList = React.useMemo(() => {
    if (!visible || !dayPoint) return [];
    const targetYMD = dayPoint.isoDate || toLocalYMD(dayPoint.dateStr);
    if (!targetYMD) return [];
    return transactions.filter(
      (tx) =>
        tx.type === 'EXPENSE' &&
        getEffectiveExpenseAmount(tx) > 0 &&
        toLocalYMD(tx.date) === targetYMD
    );
  }, [visible, dayPoint, transactions]);

  const formattedDate = dayPoint
    ? formatDateDDMMYYYY(dayPoint.isoDate || dayPoint.dateStr)
    : '';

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
          <ScrollView
            className="flex-1"
            contentContainerStyle={{ padding: 16, gap: 10 }}
          >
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
                      {categoryNameMap.get(tx.categoryId) || getCategoryById(tx.categoryId).name} • {formatDateDDMMYYYY(tx.date)}
                    </Text>
                  </View>
                  <Text style={{ color: colors.textPrimary }} className="font-mono text-sm font-bold">
                    {hideBalances ? '••••••' : formatCurrency(getEffectiveExpenseAmount(tx))}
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
  backdrop: commonDrawerStyles.backdrop,
  sheetContainer: {
    ...commonDrawerStyles.sheetContainer,
    height: '80%',
    flexDirection: 'column',
  },
});
