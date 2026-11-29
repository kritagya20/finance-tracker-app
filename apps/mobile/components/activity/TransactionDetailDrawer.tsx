import React from 'react';
import { View, Text, Modal, Pressable, ScrollView, StyleSheet, Platform } from 'react-native';
import { X, Pencil, Trash2, Tag, Building2, Calendar, FileText } from '../icons';
import { Transaction, Category, Account } from '@/domain/models/types';
import { formatDateTimeDDMMYYYY } from '@/domain/engine/dateUtils';
import { getCategoryById } from '@/domain/engine/categories';
import { useTheme } from '../../context/ThemeContext';
import { usePrivacy } from '../../context/PrivacyContext';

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
  const { colors, isDark } = useTheme();
  const { hideBalances } = usePrivacy();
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
    const fromDomain = getCategoryById(transaction.categoryId);
    if (fromDomain && fromDomain.name && fromDomain.id !== 'cat_other') return fromDomain.name;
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

  const getDestinationAccountName = () => {
    if (!transaction.destinationAccountId) return null;
    const matched = accounts.find((a) => a.id === transaction.destinationAccountId);
    if (matched) return matched.name;
    const raw = transaction.destinationAccountId || '';
    if (raw.toLowerCase().includes('hdfc')) return 'HDFC Bank';
    if (raw.toLowerCase().includes('icici')) return 'ICICI Bank';
    if (raw.toLowerCase().includes('sbi')) return 'State Bank of India';
    if (raw.toLowerCase().includes('axis')) return 'Axis Bank';
    return raw.replace(/^acc_/, '').replace(/_/g, ' ').toUpperCase() || 'Target Account';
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
        <View style={[styles.sheetContainer, { backgroundColor: colors.bgCard, borderColor: colors.border }]}>
          {/* Pull Handle */}
          <View style={{ backgroundColor: colors.borderSubtle }} className="w-9 h-1 rounded-full mx-auto mb-4" />

          {/* Clean Title Bar */}
          <View style={{ borderBottomColor: colors.borderDivider }} className="pb-4 border-b">
            <Text style={{ color: colors.textPrimary }} className="text-lg font-bold font-sans">
              Transaction Details
            </Text>
          </View>

          <ScrollView showsVerticalScrollIndicator={false} className="my-4">
            {/* Amount Summary Card */}
            <View style={[styles.amountCard, { backgroundColor: colors.bgCardSubtle, borderColor: colors.border }]}>
              <View style={styles.amountLeftCol}>
                <Text style={[styles.amountLabelText, { color: colors.textPrimary }]}>
                  {isIncome ? 'Income' : transaction.type === 'TRANSFER' ? 'Transfer' : 'Expense'}
                </Text>
              </View>
              <View style={styles.amountRightCol}>
                <Text
                  style={[
                    styles.amountValueText,
                    isIncome
                      ? styles.amountIncomeText
                      : transaction.type === 'TRANSFER'
                      ? { color: colors.primaryLight }
                      : { color: colors.textPrimary },
                  ]}
                >
                  {hideBalances
                    ? '••••••'
                    : transaction.type === 'TRANSFER'
                    ? formatRupees(transaction.amount)
                    : `${isIncome ? '+' : '-'}${formatRupees(transaction.amount)}`}
                </Text>
                <Text style={[styles.amountMerchantText, { color: colors.textSecondary }]} numberOfLines={1}>
                  {transaction.merchantName}
                </Text>
              </View>
            </View>

            {/* Metadata Rows */}
            <View style={[styles.metadataCard, { backgroundColor: colors.bgCardSubtle, borderColor: colors.border }]}>
              {transaction.type === 'TRANSFER' ? (
                <>
                  <View style={[styles.metadataRow, { borderBottomColor: colors.borderDivider }]}>
                    <View style={styles.metadataLabelGroup}>
                      <Building2 size={16} color={colors.textSecondary} />
                      <Text style={[styles.metadataLabelText, { color: colors.textSecondary }]}>From Account</Text>
                    </View>
                    <Text style={[styles.metadataValueText, { color: colors.textPrimary }]} numberOfLines={1}>
                      {getAccountName()}
                    </Text>
                  </View>

                  <View style={[styles.metadataRow, { borderBottomColor: colors.borderDivider }]}>
                    <View style={styles.metadataLabelGroup}>
                      <Building2 size={16} color={colors.textSecondary} />
                      <Text style={[styles.metadataLabelText, { color: colors.textSecondary }]}>To Account</Text>
                    </View>
                    <Text style={[styles.metadataValueText, { color: colors.textPrimary }]} numberOfLines={1}>
                      {getDestinationAccountName() || 'Destination Account'}
                    </Text>
                  </View>
                </>
              ) : (
                <>
                  <View style={[styles.metadataRow, { borderBottomColor: colors.borderDivider }]}>
                    <View style={styles.metadataLabelGroup}>
                      <Tag size={16} color={colors.textSecondary} />
                      <Text style={[styles.metadataLabelText, { color: colors.textSecondary }]}>Category</Text>
                    </View>
                    <Text style={[styles.metadataValueText, { color: colors.textPrimary }]} numberOfLines={1}>
                      {getCategoryName()}
                    </Text>
                  </View>

                  <View style={[styles.metadataRow, { borderBottomColor: colors.borderDivider }]}>
                    <View style={styles.metadataLabelGroup}>
                      <Building2 size={16} color={colors.textSecondary} />
                      <Text style={[styles.metadataLabelText, { color: colors.textSecondary }]}>Account</Text>
                    </View>
                    <Text style={[styles.metadataValueText, { color: colors.textPrimary }]} numberOfLines={1}>
                      {getAccountName()}
                    </Text>
                  </View>
                </>
              )}

              <View style={[styles.metadataRow, { borderBottomColor: colors.borderDivider }, !transaction.notes && { borderBottomWidth: 0 }]}>
                <View style={styles.metadataLabelGroup}>
                  <Calendar size={16} color={colors.textSecondary} />
                  <Text style={[styles.metadataLabelText, { color: colors.textSecondary }]}>Timestamp</Text>
                </View>
                {/* Date display format invariant: DD-MM-YYYY, hh:mm A in font-mono */}
                <Text style={[styles.metadataValueMono, { color: colors.textPrimary }]}>
                  {formatDateTimeDDMMYYYY(transaction.date)}
                </Text>
              </View>

              {transaction.notes ? (
                <View
                  style={[
                    styles.metadataRow,
                    {
                      borderBottomWidth: 0,
                      alignItems: 'flex-start',
                      paddingVertical: 12,
                    },
                  ]}
                >
                  <View style={[styles.metadataLabelGroup, { paddingTop: 2 }]}>
                    <FileText size={16} color={colors.textSecondary} />
                    <Text style={[styles.metadataLabelText, { color: colors.textSecondary }]}>Notes</Text>
                  </View>
                  <View style={{ flex: 1, paddingLeft: 24, alignItems: 'flex-start' }}>
                    <Text
                      style={[
                        styles.metadataValueText,
                        {
                          color: colors.textPrimary,
                          textAlign: 'left',
                          maxWidth: '100%',
                          lineHeight: 20,
                        },
                        Platform.select({
                          web: { wordBreak: 'break-word', overflowWrap: 'anywhere' } as any,
                        }),
                      ]}
                      selectable
                    >
                      {transaction.notes}
                    </Text>
                  </View>
                </View>
              ) : null}
            </View>

            {/* Stepper Timeline & Audit Trail (Mathematically Centered Rail) */}
            <View style={[styles.timelineCard, { backgroundColor: colors.bgCardSubtle, borderColor: colors.border }]}>
              <Text style={[styles.timelineTitle, { color: colors.textSecondary }]}>
                Timeline & Audit Trail
              </Text>
              
              <View style={styles.timelineContainer}>
                {/* Top active state: Current State */}
                <View style={styles.timelineItem}>
                  <View style={styles.timelineRail}>
                    <View style={[styles.timelineLine, { backgroundColor: isDark ? '#475569' : '#cbd5e1' }]} />
                    <View style={styles.timelineDotActive} />
                  </View>
                  <View style={styles.timelineContent}>
                    <Text style={[styles.timelineStateTitle, { color: colors.textPrimary }]}>
                      Current State
                    </Text>
                    <Text style={[styles.timelineStateTime, { color: colors.textSecondary }]}>
                      {formatDateTimeDDMMYYYY(transaction.updatedAt || transaction.createdAt)}
                    </Text>
                  </View>
                </View>

                {/* Created state */}
                <View style={[styles.timelineItem, { minHeight: 0 }]}>
                  <View style={styles.timelineRail}>
                    <View style={styles.timelineDotPast} />
                  </View>
                  <View style={styles.timelineContent}>
                    <Text style={[styles.timelineStatePastTitle, { color: colors.textSecondary }]}>
                      Created via {transaction.source}
                    </Text>
                    <Text style={[styles.timelineStatePastTime, { color: colors.textMuted }]}>
                      {formatDateTimeDDMMYYYY(transaction.createdAt)}
                    </Text>
                  </View>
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
              style={{ backgroundColor: colors.bgCardSubtle, borderColor: colors.borderSubtle }}
              className="flex-1 h-12 rounded-xl border flex-row items-center justify-center gap-x-2 active:scale-[0.98]"
            >
              <Pencil size={16} color={colors.primaryLight} />
              <Text style={{ color: colors.textPrimary }} className="font-semibold font-sans text-sm">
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
  amountCard: {
    backgroundColor: '#020617', // Slate-950
    borderRadius: 18,
    borderWidth: 1,
    borderColor: '#1e293b', // Slate-800
    paddingHorizontal: 16,
    paddingVertical: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 16,
  },
  amountLeftCol: {
    justifyContent: 'center',
  },
  amountLabelText: {
    fontSize: 20,
    fontFamily: 'JetBrainsMono-Bold',
    fontWeight: '700',
    letterSpacing: -0.3,
  },
  amountRightCol: {
    alignItems: 'flex-end',
    justifyContent: 'center',
  },
  amountValueText: {
    fontSize: 20,
    fontFamily: 'JetBrainsMono-Bold',
    fontWeight: '700',
    letterSpacing: -0.3,
    textAlign: 'right',
  },
  amountExpenseText: {
    color: '#ffffff',
  },
  amountIncomeText: {
    color: '#34d399',
  },
  amountMerchantText: {
    fontSize: 12,
    fontFamily: 'Inter-Medium',
    fontWeight: '500',
    color: '#64748b',
    marginTop: 2,
    textAlign: 'right',
  },
  metadataCard: {
    backgroundColor: '#020617',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#1e293b',
    paddingHorizontal: 16,
    paddingVertical: 4,
    marginBottom: 16,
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
  timelineCard: {
    backgroundColor: 'rgba(2, 6, 23, 0.6)',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#1e293b',
    padding: 16,
    marginBottom: 20,
  },
  timelineTitle: {
    fontSize: 11,
    fontFamily: 'Inter-SemiBold',
    fontWeight: '600',
    color: '#94a3b8',
    textTransform: 'uppercase',
    letterSpacing: 0.8,
    marginBottom: 14,
  },
  timelineContainer: {
    paddingLeft: 4,
  },
  timelineItem: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    minHeight: 46,
  },
  timelineRail: {
    width: 24,
    alignItems: 'center',
    height: '100%',
    position: 'relative',
  },
  timelineLine: {
    position: 'absolute',
    top: 8,
    bottom: -8,
    left: 11,
    width: 2,
    zIndex: 1,
  },
  timelineDotActive: {
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: '#8b5cf6',
    zIndex: 2,
    marginTop: 3,
  },
  timelineDotPast: {
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: '#64748b',
    zIndex: 2,
    marginTop: 3,
  },
  timelineContent: {
    flex: 1,
    paddingLeft: 12,
    paddingBottom: 12,
  },
  timelineStateTitle: {
    fontSize: 12,
    fontFamily: 'Inter-Bold',
    fontWeight: '700',
    color: '#ffffff',
  },
  timelineStateTime: {
    fontSize: 11,
    fontFamily: 'JetBrainsMono-Regular',
    color: '#94a3b8',
    marginTop: 2,
  },
  timelineStatePastTitle: {
    fontSize: 12,
    fontFamily: 'Inter-SemiBold',
    fontWeight: '600',
    color: '#cbd5e1',
  },
  timelineStatePastTime: {
    fontSize: 11,
    fontFamily: 'JetBrainsMono-Regular',
    color: '#64748b',
    marginTop: 2,
  },
});
