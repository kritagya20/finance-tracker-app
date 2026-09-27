import React from 'react';
import { View, Text, Pressable } from 'react-native';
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
      bgColor: 'bg-rose-500/10',
      borderColor: 'border-rose-500/20',
      onPress: onAddExpense,
    },
    {
      id: 'income',
      label: 'Add Income',
      icon: ArrowDownLeft,
      iconColor: '#34d399', // emerald-400
      bgColor: 'bg-emerald-500/10',
      borderColor: 'border-emerald-500/20',
      onPress: onAddIncome,
    },
    {
      id: 'transfer',
      label: 'Transfer',
      icon: ArrowUpRight,
      iconColor: '#a7f3d0', // violet-400
      bgColor: 'bg-violet-500/10',
      borderColor: 'border-violet-500/20',
      onPress: onTransfer,
    },
    {
      id: 'scan',
      label: 'Scan Receipt',
      icon: Scan,
      iconColor: '#38bdf8', // sky-400
      bgColor: 'bg-sky-500/10',
      borderColor: 'border-sky-500/20',
      onPress: onScanReceipt,
    },
  ];

  return (
    <View className="mx-4 my-3 flex-row justify-between">
      {actions.map((act) => {
        const Icon = act.icon;
        return (
          <Pressable
            key={act.id}
            onPress={act.onPress}
            className="items-center flex-1 mx-1 active:scale-95"
          >
            <View
              className={`size-14 rounded-2xl ${act.bgColor} border ${act.borderColor} items-center justify-center mb-2 shadow-sm`}
            >
              <Icon size={22} color={act.iconColor} />
            </View>
            <Text className="text-slate-300 text-xs font-sans text-center font-medium">
              {act.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
};
