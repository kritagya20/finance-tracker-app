import React from 'react';
import { View, Text, Modal, Pressable, ScrollView, StyleSheet } from 'react-native';
import { X, Pencil, Trash2, Copy, Tag, Building2, Calendar, FileText } from '../icons';
import { Transaction } from '@/domain/models/types';
import { formatDateTimeDDMMYYYY } from '@/domain/engine/dateUtils';

interface TransactionDetailDrawerProps {
  visible: boolean;
  transaction: Transaction | null;
  onClose: () => void;
  onEdit?: (transaction: Transaction) => void;
  onDelete?: (id: string) => void;
}

export const TransactionDetailDrawer: React.FC<TransactionDetailDrawerProps> = ({
  visible,
  transaction,
  onClose,
  onEdit,
  onDelete,
}) => {
  if (!transaction) return null;

  const isIncome = transaction.type === 'INCOME';

  const formatRupees = (paise: number) => {
    return `₹${(paise / 100).toLocaleString('en-IN', {
      minimumFractionDigits: 2,
    })}`;
  };

  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      onRequestClose={onClose}
    >
      <View style={styles.backdrop}>
        {/* Backdrop dismissal */}
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} />

        {/* Sheet Container */}
        <View style={styles.sheetContainer}>
          {/* Pull Handle */}
          <View className="w-9 h-1 bg-slate-700/60 rounded-full mx-auto mb-4" />

          {/* Clean Title Bar Invariant: Solely title & close button, zero decorative header icons */}
          <View className="flex-row items-center justify-between pb-4 border-b border-slate-800">
            <View>
              <Text className="text-white text-lg font-bold font-sans">
                Transaction Details
              </Text>
              <Text className="text-slate-400 text-xs font-mono mt-0.5">
                ID: {transaction.id}
              </Text>
            </View>
            <Pressable
              onPress={onClose}
              className="size-9 rounded-full bg-slate-800 items-center justify-center active:scale-95"
            >
              <X size={18} color="#94a3b8" />
            </Pressable>
          </View>

          <ScrollView showsVerticalScrollIndicator={false} className="my-4">
            {/* Big Amount Card */}
            <View className="p-4 rounded-2xl bg-slate-950 border border-slate-800 items-center mb-5">
              <Text className="text-slate-400 text-xs font-sans uppercase tracking-wider mb-1">
                {transaction.type} AMOUNT
              </Text>
              <Text
                className={`text-3xl font-bold font-mono ${
                  isIncome ? 'text-emerald-400' : 'text-white'
                }`}
              >
                {isIncome ? '+' : '-'}{formatRupees(transaction.amount)}
              </Text>
              <Text className="text-slate-500 text-xs font-mono mt-1">
                {transaction.merchantName}
              </Text>
            </View>

            {/* Metadata Rows */}
            <View className="space-y-3 bg-slate-950/60 p-4 rounded-2xl border border-slate-800/80 mb-5">
              <View className="flex-row items-center justify-between">
                <View className="flex-row items-center space-x-2">
                  <Tag size={16} color="#94a3b8" />
                  <Text className="text-slate-400 text-xs font-sans">Category</Text>
                </View>
                <Text className="text-slate-200 text-xs font-semibold font-sans">
                  {transaction.categoryId}
                </Text>
              </View>

              <View className="flex-row items-center justify-between">
                <View className="flex-row items-center space-x-2">
                  <Building2 size={16} color="#94a3b8" />
                  <Text className="text-slate-400 text-xs font-sans">Account</Text>
                </View>
                <Text className="text-slate-200 text-xs font-semibold font-sans">
                  {transaction.accountId}
                </Text>
              </View>

              <View className="flex-row items-center justify-between">
                <View className="flex-row items-center space-x-2">
                  <Calendar size={16} color="#94a3b8" />
                  <Text className="text-slate-400 text-xs font-sans">Timestamp</Text>
                </View>
                {/* Date display format invariant: DD-MM-YYYY, hh:mm A in font-mono */}
                <Text className="text-slate-200 text-xs font-semibold font-mono">
                  {formatDateTimeDDMMYYYY(transaction.date)}
                </Text>
              </View>

              {transaction.notes && (
                <View className="pt-2 border-t border-slate-800">
                  <View className="flex-row items-center space-x-2 mb-1">
                    <FileText size={16} color="#94a3b8" />
                    <Text className="text-slate-400 text-xs font-sans">Notes</Text>
                  </View>
                  <Text className="text-slate-300 text-xs font-sans pl-6">
                    {transaction.notes}
                  </Text>
                </View>
              )}
            </View>

            {/* Stepper Timeline & Audit Trail Invariant:
                Left rail must use strictly uniform dots (size-2.5 rounded-full bg-violet-500 ring-4 ring-slate-800).
                Top state is strictly titled "Current State". */}
            <View className="p-4 rounded-2xl bg-slate-950/60 border border-slate-800/80 mb-5">
              <Text className="text-slate-400 text-xs font-sans font-semibold uppercase tracking-wider mb-3">
                Timeline & Audit Trail
              </Text>
              
              <View className="pl-3 space-y-4 border-l border-slate-800 relative">
                {/* Top active state: Current State */}
                <View className="relative pl-4">
                  <View className="absolute -left-[17px] top-1 size-2.5 rounded-full bg-violet-500 ring-4 ring-slate-900" />
                  <Text className="text-white text-xs font-bold font-sans">
                    Current State
                  </Text>
                  <Text className="text-slate-400 text-[11px] font-mono mt-0.5">
                    {formatDateTimeDDMMYYYY(transaction.updatedAt || transaction.createdAt)}
                  </Text>
                </View>

                {/* Created state */}
                <View className="relative pl-4">
                  <View className="absolute -left-[17px] top-1 size-2.5 rounded-full bg-slate-600 ring-4 ring-slate-900" />
                  <Text className="text-slate-300 text-xs font-semibold font-sans">
                    Created via {transaction.source}
                  </Text>
                  <Text className="text-slate-500 text-[11px] font-mono mt-0.5">
                    {formatDateTimeDDMMYYYY(transaction.createdAt)}
                  </Text>
                </View>
              </View>
            </View>
          </ScrollView>

          {/* Action CTAs */}
          <View className="flex-row space-x-3 pt-2">
            <Pressable
              onPress={() => {
                onClose();
                if (onEdit) onEdit(transaction);
              }}
              className="flex-1 h-12 rounded-xl bg-slate-800 border border-slate-700 flex-row items-center justify-center space-x-2 active:scale-[0.98]"
            >
              <Pencil size={16} color="#a7f3d0" />
              <Text className="text-slate-100 font-semibold font-sans text-sm">
                Edit
              </Text>
            </Pressable>

            <Pressable
              onPress={() => {
                onClose();
                if (onDelete) onDelete(transaction.id);
              }}
              className="h-12 px-5 rounded-xl bg-rose-500/10 border border-rose-500/30 flex-row items-center justify-center space-x-2 active:scale-[0.98]"
            >
              <Trash2 size={16} color="#fb7185" />
              <Text className="text-rose-400 font-semibold font-sans text-sm">
                Delete
              </Text>
            </Pressable>
          </View>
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
    width: '100%',
    maxWidth: 500,
    alignSelf: 'center',
    backgroundColor: '#0f172a', // Slate-900
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    borderTopWidth: 1,
    borderLeftWidth: 1,
    borderRightWidth: 1,
    borderColor: '#1e293b', // Slate-800
    padding: 20,
    maxHeight: '85%',
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: -10 },
    shadowOpacity: 0.5,
    shadowRadius: 20,
    elevation: 24,
  },
});
