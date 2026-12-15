import React from 'react';
import { View, Text, Pressable, StyleSheet } from 'react-native';
import * as Haptics from 'expo-haptics';
import { PlusCircle, ArrowDownLeft, ArrowUpRight, Scan } from '../icons';
import { useReferenceData } from '../../context/ReferenceDataContext';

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
  const { getOptions } = useReferenceData();
  const options = getOptions('quick_action');

  const styleByAction: Record<string, { icon: any; iconColor: string; bgColor: string; borderColor: string; handler?: () => void }> = {
    expense: { icon: PlusCircle, iconColor: '#fb7185', bgColor: 'bg-rose-500/15', borderColor: 'border-rose-500/30', handler: onAddExpense },
    income: { icon: ArrowDownLeft, iconColor: '#34d399', bgColor: 'bg-emerald-500/15', borderColor: 'border-emerald-500/30', handler: onAddIncome },
    transfer: { icon: ArrowUpRight, iconColor: '#a78bfa', bgColor: 'bg-violet-500/15', borderColor: 'border-violet-500/30', handler: onTransfer },
    scan: { icon: Scan, iconColor: '#38bdf8', bgColor: 'bg-sky-500/15', borderColor: 'border-sky-500/30', handler: onScanReceipt },
  };

  const actions = options.map((opt) => {
    const cfg = styleByAction[opt.value] || styleByAction.expense;
    return {
      id: opt.value,
      label: opt.label,
      icon: cfg.icon,
      iconColor: cfg.iconColor,
      bgColor: cfg.bgColor,
      borderColor: cfg.borderColor,
      onPress: () => {
        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
        cfg.handler?.();
      },
    };
  });

  return (
    <View style={styles.container}>
      {actions.map((act) => {
        const Icon = act.icon;
        return (
          <Pressable
            key={act.id}
            onPress={act.onPress}
            style={styles.actionItem}
            className="active:scale-95"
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
