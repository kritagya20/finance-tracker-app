import React from 'react';
import { View, Text, Modal, Pressable, ScrollView, StyleSheet, Platform } from 'react-native';
import { X, Pencil, Trash2, Tag, Building2, Calendar, FileText } from '../icons';
import { Transaction, Category, Account } from '@/domain/models/types';
import { formatDateTimeDDMMYYYY } from '@/domain/engine/dateUtils';

interface TransactionDetailDrawerProps {
  visible: boolean;
  transaction: Transaction | null;
  categories?: Category[];
  accounts?: Account[];
  onClose: () => void;
  onEdit?: (transaction: Transaction) => void;
  onDelete?: (id: string) => void;
}

export const TransactionDetailDrawer: React.FC<TransactionDetailDrawerProps> = ({
  visible,
  transaction,
  categories = [],
  accounts = [],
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

  const getCategoryName = () => {
    const matched = categories.find((c) => c.id === transaction.categoryId);
    if (matched) return matched.name;
    // Fallback format from id e.g. cat_fuel -> Fuel & Transport
    const raw = transaction.categoryId || '';
    if (raw.toLowerCase().includes('fuel')) return 'Fuel & Transport';
    if (raw.toLowerCase().includes('food') || raw.toLowerCase().includes('dining')) return 'Food & Dining';
    if (raw.toLowerCase().includes('groc')) return 'Groceries';
    if (raw.toLowerCase().includes('shop')) return 'Shopping';
    if (raw.toLowerCase().includes('sal')) return 'Salary';
    return raw.replace(/^cat_/, '').replace(/_/g, ' ').replace(/\b\w/g, (l) => l.toUpperCase()) || 'General';
  };

  const getAccountName = () => {
    const matched = accounts.find((a) => a.id === transaction.accountId);
    if (matched) return matched.name;
    // Fallback format from id e.g. acc_hdfc -> HDFC Bank
    const raw = transaction.accountId || '';
    if (raw.toLowerCase().includes('hdfc')) return 'HDFC Bank';
    if (raw.toLowerCase().includes('icici')) return 'ICICI Bank';
    if (raw.toLowerCase().includes('sbi')) return 'State Bank of India';
    if (raw.toLowerCase().includes('axis')) return 'Axis Bank';
    return raw.replace(/^acc_/, '').replace(/_/g, ' ').toUpperCase() || 'Primary Account';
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
            <View style={styles.metadataCard}>
              <View style={styles.metadataRow}>
                <View style={styles.metadataLabelGroup}>
                  <Tag size={16} color="#94a3b8" />
                  <Text style={styles.metadataLabelText}>Category</Text>
                </View>
                <Text style={styles.metadataValueText} numberOfLines={1}>
                  {getCategoryName()}
                </Text>
              </View>

              <View style={styles.metadataRow}>
                <View style={styles.metadataLabelGroup}>
                  <Building2 size={16} color="#94a3b8" />
                  <Text style={styles.metadataLabelText}>Account</Text>
                </View>
                <Text style={styles.metadataValueText} numberOfLines={1}>
                  {getAccountName()}
                </Text>
              </View>

              <View style={styles.metadataRow}>
                <View style={styles.metadataLabelGroup}>
                  <Calendar size={16} color="#94a3b8" />
                  <Text style={styles.metadataLabelText}>Timestamp</Text>
                </View>
                {/* Date display format invariant: DD-MM-YYYY, hh:mm A in font-mono */}
                <Text style={styles.metadataValueMono}>
                  {formatDateTimeDDMMYYYY(transaction.date)}
                </Text>
              </View>

              {transaction.notes ? (
                <View style={styles.notesRow}>
                  <View style={styles.metadataLabelGroup}>
                    <FileText size={16} color="#94a3b8" />
                    <Text style={styles.metadataLabelText}>Notes</Text>
                  </View>
                  <Text style={styles.notesValueText}>
                    {transaction.notes}
                  </Text>
                </View>
              ) : null}
            </View>

            {/* Stepper Timeline & Audit Trail Invariant:
                Left rail must use strictly uniform dots (size-2.5 rounded-full bg-violet-500 ring-4 ring-slate-800).
                Top state is strictly titled "Current State". */}
            <View className="p-4 rounded-2xl bg-slate-950/60 border border-slate-800/80 mb-5">
              <Text className="text-slate-400 text-xs font-sans font-semibold uppercase tracking-wider mb-3">
                Timeline & Audit Trail
              </Text>
              
              <View className="pl-3 gap-y-4 border-l border-slate-800 relative">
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
          <View className="flex-row gap-x-3 pt-2">
            <Pressable
              onPress={() => {
                onClose();
                if (onEdit) onEdit(transaction);
              }}
              className="flex-1 h-12 rounded-xl bg-slate-800 border border-slate-700 flex-row items-center justify-center gap-x-2 active:scale-[0.98]"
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
              className="h-12 px-5 rounded-xl bg-rose-500/10 border border-rose-500/30 flex-row items-center justify-center gap-x-2 active:scale-[0.98]"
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
  },
  metadataCard: {
    backgroundColor: '#020617',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#1e293b',
    paddingHorizontal: 16,
    paddingVertical: 4,
    marginBottom: 20,
  },
  metadataRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(30, 41, 59, 0.6)',
  },
  metadataLabelGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  metadataLabelText: {
    fontSize: 13,
    color: '#94a3b8',
    fontFamily: 'Inter-Medium',
  },
  metadataValueText: {
    fontSize: 13,
    fontWeight: '600',
    color: '#f8fafc',
    fontFamily: 'Inter-SemiBold',
    maxWidth: '55%',
    textAlign: 'right',
  },
  metadataValueMono: {
    fontSize: 12,
    fontWeight: '600',
    color: '#e2e8f0',
    fontFamily: 'JetBrainsMono-Medium',
  },
  notesRow: {
    paddingVertical: 12,
  },
  notesValueText: {
    fontSize: 13,
    color: '#cbd5e1',
    fontFamily: 'Inter-Regular',
    marginTop: 6,
    paddingLeft: 26,
    lineHeight: 18,
  },
});
