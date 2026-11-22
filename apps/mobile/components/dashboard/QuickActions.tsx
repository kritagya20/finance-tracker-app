import React from 'react';
import { View, Text, Pressable, StyleSheet } from 'react-native';
import * as Haptics from 'expo-haptics';
import { PlusCircle, ArrowDownLeft, ArrowUpRight, Scan } from '../icons';

interface QuickActionsProps {
  onAddExpense?: () => void;
  onAddIncome?: () => void;
  onTransfer?: () => void;
  onScanReceipt?: () => void;
}

export const QuickActions: React.FC<QuickActionsProps> = ({
  onAddExpense,
  onAddIncome,
  onTransfer,
  onScanReceipt,
}) => {
  const actions = [
    {
      id: 'expense',
      label: 'Add Expense',
      icon: PlusCircle,
      iconColor: '#fb7185', // rose-400
      bgColor: 'bg-rose-500/15',
      borderColor: 'border-rose-500/30',
      onPress: () => {
        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
        onAddExpense?.();
      },
    },
    {
      id: 'income',
      label: 'Add Income',
      icon: ArrowDownLeft,
      iconColor: '#34d399', // emerald-400
      bgColor: 'bg-emerald-500/15',
      borderColor: 'border-emerald-500/30',
      onPress: () => {
        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
        onAddIncome?.();
      },
    },
    {
      id: 'transfer',
      label: 'Transfer',
      icon: ArrowUpRight,
      iconColor: '#a78bfa', // violet-400
      bgColor: 'bg-violet-500/15',
      borderColor: 'border-violet-500/30',
      onPress: () => {
        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
        onTransfer?.();
      },
    },
    {
      id: 'scan',
      label: 'Scan Receipt',
      icon: Scan,
      iconColor: '#38bdf8', // sky-400
      bgColor: 'bg-sky-500/15',
      borderColor: 'border-sky-500/30',
      onPress: () => {
        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
        onScanReceipt?.();
      },
    },
  ];

  return (
    <View style={styles.container}>
      {actions.map((act) => {
        const Icon = act.icon;
        return (
          <Pressable
            key={act.id}
            onPress={act.onPress}
            style={styles.actionItem}
            className="active:scale-95 transition-all"
            hitSlop={6}
          >
            <View
              className={`size-14 rounded-2xl items-center justify-center ${act.bgColor} border ${act.borderColor}`}
            >
              <Icon size={22} color={act.iconColor} strokeWidth={2.2} />
            </View>
            <Text className="mt-2 text-[11px] font-semibold text-slate-300 font-sans text-center">
              {act.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    marginHorizontal: 16,
    marginVertical: 12,
    flexDirection: 'row',
    justifyContent: 'space-between',
    backgroundColor: '#020617',
  },
  actionItem: {
    flex: 1,
    alignItems: 'center',
    marginHorizontal: 4,
  },
});
