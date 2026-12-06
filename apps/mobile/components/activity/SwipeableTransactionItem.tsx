import React from 'react';
import { View, Text, Pressable } from 'react-native';
import {
  ShoppingBag,
  Coffee,
  Home,
  Utensils,
  ArrowUpRight,
  ArrowDownLeft,
  ArrowLeftRight,
  Trash2,
  Pencil,
  ArrowRight,
  ArrowLeft,
} from '../icons';
import { Category, Transaction } from '@/domain/models/types';
import { formatCurrency } from '@/domain/engine/moneyUtils';
import { getEffectiveExpenseAmount } from '@/domain/engine/splitUtils';
import { COPY } from '@/constants/copy';

interface SwipeableTransactionItemProps {
  transaction: Transaction;
  categories?: Category[];
  onPress: (transaction: Transaction) => void;
  onDelete?: (id: string) => void;
  onEdit?: (transaction: Transaction) => void;
}

export const SwipeableTransactionItem: React.FC<SwipeableTransactionItemProps> = ({
  transaction,
  categories = [],
  onPress,
  onDelete,
  onEdit,
}) => {
  const isIncome = transaction.type === 'INCOME';
  const isTransfer = transaction.type === 'TRANSFER';
  const categoryName =
    categories.find((c) => c.id === transaction.categoryId)?.name || COPY.common.transactionCard.uncategorized;

  const getIcon = (catName: string, type: string) => {
    if (type === 'INCOME') return <ArrowDownLeft size={18} color="#34d399" />;
    if (type === 'TRANSFER') return <ArrowLeftRight size={18} color="#818cf8" />;
    const lower = catName.toLowerCase();
    if (lower.includes('grocer')) return <ShoppingBag size={18} color="#fb7185" />;
    if (lower.includes('dining') || lower.includes('food')) return <Utensils size={18} color="#f59e0b" />;
    if (lower.includes('housing') || lower.includes('rent')) return <Home size={18} color="#38bdf8" />;
    return <ArrowUpRight size={18} color="#fb7185" />;
  };

  const formatRupees = (paise: number) => {
    return formatCurrency(paise, undefined, true);
  };

  return (
    <View className="mb-2 rounded-2xl bg-slate-900 border border-slate-800/80 overflow-hidden">
      <Pressable
        onPress={() => onPress(transaction)}
        className="flex-row items-center justify-between p-3.5 active:bg-slate-800/50"
      >
        {/* Left: Category Icon + Details */}
        <View className="flex-row items-center gap-x-3 flex-1 mr-2">
          <View
            className={`size-10 rounded-xl ${
              isIncome
                ? 'bg-emerald-500/10 border border-emerald-500/20'
                : 'bg-slate-800 border border-slate-700/60'
            } items-center justify-center`}
          >
            {getIcon(categoryName, transaction.type)}
          </View>
          <View className="flex-1">
            <Text
              className="text-slate-100 text-sm font-semibold font-sans"
              numberOfLines={1}
            >
              {transaction.merchantName}
            </Text>
            <Text className="text-slate-400 text-xs font-sans mt-0.5">
              {categoryName} • {transaction.source}
            </Text>
          </View>
        </View>

        {/* Right: Amount (Font Mono) + Action Buttons */}
        <View className="items-end flex-row gap-x-2">
          <View className="items-end mr-1">
            <Text
              className={`text-sm font-bold font-mono ${
                isIncome
                  ? 'text-emerald-400'
                  : isTransfer
                  ? 'text-indigo-400'
                  : 'text-slate-100'
              }`}
            >
              {isIncome
                ? '+'
                : isTransfer
                ? ''
                : '-'}
              {formatRupees(
                transaction.type === 'EXPENSE' && !transaction.isSettlement && transaction.personalShareAmount !== undefined
                  ? getEffectiveExpenseAmount(transaction)
                  : transaction.amount
              )}
            </Text>
            <Text className="text-slate-500 text-[11px] font-mono mt-0.5">
              {transaction.currency}
            </Text>
          </View>

          {/* Quick Action Icons */}
          <Pressable
            onPress={() => onEdit && onEdit(transaction)}
            className="size-8 rounded-lg bg-violet-500/10 border border-violet-500/20 items-center justify-center active:scale-95"
            hitSlop={4}
          >
            <Pencil size={14} color="#a7f3d0" />
          </Pressable>
          <Pressable
            onPress={() => onDelete && onDelete(transaction.id)}
            className="size-8 rounded-lg bg-rose-500/10 border border-rose-500/20 items-center justify-center active:scale-95"
            hitSlop={4}
          >
            <Trash2 size={14} color="#fb7185" />
          </Pressable>
        </View>
      </Pressable>
    </View>
  );
};
