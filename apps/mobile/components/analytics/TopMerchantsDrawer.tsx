import React from 'react';
import { View, Text, Modal, Pressable, ScrollView, StyleSheet } from 'react-native';
import { Store } from '../icons';
import { Category, Transaction } from '@/domain/models/types';
import { formatCurrency } from '@/domain/engine/moneyUtils';
import { getEffectiveExpenseAmount, getEffectiveIncomeAmount } from '@/domain/engine/splitUtils';
import { formatDateDDMMYYYY } from '@/domain/engine/dateUtils';
import { useTheme } from '../../context/ThemeContext';
import { usePrivacy } from '../../context/PrivacyContext';
import { commonDrawerStyles } from '../ui/DrawerShell';
import { COPY } from '@/constants/copy';

interface TopMerchantsDrawerProps {
  visible: boolean;
  onClose: () => void;
  merchantName: string | null;
  isIncome?: boolean;
  transactions: Transaction[];
  categories?: Category[];
  onSelectTransaction?: (tx: Transaction) => void;
}

export const TopMerchantsDrawer: React.FC<TopMerchantsDrawerProps> = ({
  visible,
  onClose,
  merchantName,
  isIncome = false,
  transactions,
  categories = [],
  onSelectTransaction,
}) => {
  const { colors } = useTheme();
  const { hideBalances } = usePrivacy();
  const categoryNameMap = React.useMemo(() => {
    const map = new Map<string, string>();
    categories.forEach((c) => map.set(c.id, c.name));
    return map;
  }, [categories]);
  const matchingTxList = React.useMemo(() => {
    if (!visible || !merchantName) return [];
    const target = merchantName.trim().toLowerCase();
    return transactions.filter((tx) => {
      if (tx.isSettlement) return false;
      const matchName = (tx.merchantName || '').trim().toLowerCase() === target;
      return isIncome
        ? tx.type === 'INCOME' && matchName
        : tx.type === 'EXPENSE' && matchName && getEffectiveExpenseAmount(tx) > 0;
    });
  }, [visible, merchantName, isIncome, transactions]);

  const totalAmount = matchingTxList.reduce(
    (sum, tx) => sum + (isIncome ? getEffectiveIncomeAmount(tx) : getEffectiveExpenseAmount(tx)),
    0
  );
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
              {merchantName || COPY.analytics.topMerchantsDrawer.titleFallback}
            </Text>
            <Text style={{ color: colors.textSecondary }} className="text-xs font-sans mt-0.5">
              {COPY.analytics.topMerchantsDrawer.subtitle(matchingTxList.length, isIncome)}
            </Text>
          </View>

          {/* Hero Metrics */}
          <View style={{ borderBottomColor: colors.borderDivider }} className="p-4 flex-row gap-x-3 border-b">
            <View style={{ backgroundColor: colors.bgCardSubtle, borderColor: colors.border }} className="flex-1 p-3.5 rounded-2xl border">
              <Text style={{ color: colors.textSecondary }} className="text-xs font-sans font-medium uppercase tracking-wider">
                {isIncome ? COPY.analytics.topMerchantsDrawer.totalInflow : COPY.analytics.topMerchantsDrawer.totalOutflow}
              </Text>
              <Text className={`${isIncome ? 'text-emerald-400' : 'text-rose-400'} font-mono text-xl font-bold mt-0.5`}>
                {hideBalances ? COPY.common.privacy.maskedAmount : formatCurrency(totalAmount)}
              </Text>
            </View>
            <View style={{ backgroundColor: colors.bgCardSubtle, borderColor: colors.border }} className="flex-1 p-3.5 rounded-2xl border">
              <Text style={{ color: colors.textSecondary }} className="text-xs font-sans font-medium uppercase tracking-wider">
                {isIncome ? COPY.analytics.topMerchantsDrawer.avgPerCredit : COPY.analytics.topMerchantsDrawer.avgPerOrder}
              </Text>
              <Text style={{ color: colors.primaryLight }} className="font-mono text-xl font-bold mt-0.5">
                {hideBalances ? COPY.common.privacy.maskedAmount : formatCurrency(avgAmount)}
              </Text>
            </View>
          </View>

          {/* Transaction History */}
          <ScrollView
            className="flex-1"
            contentContainerStyle={{ padding: 16, gap: 10 }}
          >
            {matchingTxList.length === 0 ? (
              <View className="items-center justify-center py-12">
                <Store size={32} color={colors.textMuted} />
                <Text style={{ color: colors.textSecondary }} className="text-sm font-medium font-sans mt-3">
                  {COPY.analytics.topMerchantsDrawer.empty}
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
                      {formatDateDDMMYYYY(tx.date)} • {categoryNameMap.get(tx.categoryId) || COPY.analytics.topMerchantsDrawer.categoryFallback}
                    </Text>
                  </View>
                  <Text
                    style={{
                      color: isIncome ? '#34d399' : colors.textPrimary,
                    }}
                    className="font-mono text-sm font-bold"
                  >
                    {hideBalances
                      ? COPY.common.privacy.maskedAmount
                      : `${isIncome ? '+' : '-'}${formatCurrency(
                          isIncome ? getEffectiveIncomeAmount(tx) : getEffectiveExpenseAmount(tx)
                        )}`}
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
    height: '82%',
    flexDirection: 'column',
  },
});
