import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import * as Haptics from 'expo-haptics';
import { ChevronRight, Repeat } from '../icons';
import { Category, RecurringSeriesRollup } from '@/domain/models/types';
import { formatCurrency } from '@/domain/engine/moneyUtils';
import { formatGPayDate } from '../common/TransactionItem';
import { useTheme } from '@/context/ThemeContext';

export interface RecurringRollupCardProps {
  rollup: RecurringSeriesRollup;
  category?: Category;
  hideBalances?: boolean;
  onPress: (rollup: RecurringSeriesRollup) => void;
}

export const RecurringRollupCard: React.FC<RecurringRollupCardProps> = ({
  rollup,
  category,
  hideBalances = false,
  onPress,
}) => {
  const { colors } = useTheme();
  const isIncome = rollup.type === 'INCOME';
  const accentColor = isIncome
    ? colors.income
    : category?.colorHex || colors.primaryLight;

  const dateLabel = formatGPayDate(rollup.latestDate);
  const amountText = hideBalances
    ? '••••••'
    : `${isIncome ? '+ ' : ''}${formatCurrency(rollup.totalAmount, 'INR', 'auto')}`;

  return (
    <Pressable
      onPress={() => {
        Haptics.selectionAsync().catch(() => {});
        onPress(rollup);
      }}
      style={({ pressed }) => [
        styles.row,
        {
          backgroundColor: colors.bgApp,
          borderBottomColor: colors.borderDivider,
          opacity: pressed ? 0.78 : 1,
        },
      ]}
      accessibilityRole="button"
      accessibilityLabel={`${rollup.title}, ${rollup.entryCount} entries`}
    >
      <View
        style={[
          styles.avatar,
          {
            backgroundColor: colors.primaryBg,
            borderColor: colors.primaryBorder,
          },
        ]}
      >
        <Repeat size={18} color={accentColor} strokeWidth={2.2} />
      </View>

      <View className="flex-1 min-w-0 mr-2">
        <Text
          numberOfLines={1}
          style={{ color: colors.textPrimary, fontFamily: 'Inter-SemiBold' }}
          className="text-[15px] tracking-[-0.2px]"
        >
          {rollup.title}
        </Text>
        <Text
          numberOfLines={1}
          style={{ color: colors.textSecondary, fontFamily: 'Inter-Medium' }}
          className="text-xs mt-0.5"
        >
          {dateLabel} •{' '}
          <Text style={{ fontFamily: 'JetBrainsMono-Medium', color: colors.textSecondary }}>
            {rollup.entryCount}
          </Text>{' '}
          {rollup.entryCount === 1 ? 'entry' : 'entries'} • Avg{' '}
          <Text style={{ fontFamily: 'JetBrainsMono-Medium', color: colors.textSecondary }}>
            {hideBalances ? '••••' : formatCurrency(rollup.averageAmount, 'INR', 'auto')}
          </Text>
        </Text>
      </View>

      <View className="flex-row items-center gap-x-1 flex-shrink-0">
        <Text
          style={{
            color: isIncome ? colors.income : colors.textPrimary,
            fontFamily: 'JetBrainsMono-Bold',
          }}
          className="text-base tracking-[-0.3px]"
        >
          {amountText}
        </Text>
        <ChevronRight size={13} color={colors.textMuted} />
      </View>
    </Pressable>
  );
};

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 14,
    paddingHorizontal: 16,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  avatar: {
    width: 44,
    height: 44,
    borderRadius: 22,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 14,
    flexShrink: 0,
  },
});
