import React, { useState, useEffect } from 'react';
import {
  Modal,
  View,
  Text,
  Pressable,
  ScrollView,
  StyleSheet,
  Platform,
  KeyboardAvoidingView,
} from 'react-native';
import * as Haptics from 'expo-haptics';
import {
  X,
  Check,
  CheckCircle2,
  Clock,
  ArrowUpRight,
  ArrowDownLeft,
  ArrowLeftRight,
  TrendingUp,
  Building2,
  Wallet,
  Tag,
  CircleDollarSign,
  Coffee,
  Box,
  Car,
  Receipt,
  Film,
  ShoppingBag,
  Briefcase,
  DollarSign,
  Sparkles,
  BellRing,
  Pencil,
} from '../icons';
import { Account, Category } from '@/domain/models/types';
import { useTheme } from '../../context/ThemeContext';
import { useReferenceData } from '../../context/ReferenceDataContext';
import { COPY } from '@/constants/copy';

// ============================================================================
// COMMON BOTTOM SHEET CONTAINER (GPay Look & Feel)
// ============================================================================
interface GPaySheetWrapperProps {
  visible: boolean;
  title: string;
  onClose: () => void;
  onApply: () => void;
  onClearAll?: () => void;
  showClearAll?: boolean;
  children: React.ReactNode;
}

export const GPaySheetWrapper: React.FC<GPaySheetWrapperProps> = ({
  visible,
  title,
  onClose,
  onApply,
  onClearAll,
  showClearAll = false,
  children,
}) => {
  const { colors } = useTheme();

  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      onRequestClose={onClose}
    >
      <View style={styles.backdrop}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} />

        <View style={[styles.sheetContainer, { backgroundColor: colors.bgCard, borderColor: colors.border }]}>
          {/* Pull Handle */}
          <View style={[styles.handle, { backgroundColor: colors.borderSubtle }]} />

          {/* Header Row: Title */}
          <View style={[styles.sheetHeader, { borderBottomColor: colors.borderDivider }]}>
            <Text style={[styles.sheetTitle, { color: colors.textPrimary }]}>
              {title}
            </Text>
          </View>

          {/* Body Content - flexShrink: 1 ensures it scrolls internally on small mobile screens without pushing action buttons off screen */}
          <ScrollView
            showsVerticalScrollIndicator={true}
            style={styles.scrollArea}
            contentContainerStyle={styles.scrollContent}
            bounces={false}
          >
            {children}
          </ScrollView>

          {/* Fixed Pinned Actions Footer: Apply & (Optional Multi-Select Only) Clear All */}
          <View style={[styles.footerActions, { borderTopColor: colors.borderDivider }]}>
            <Pressable
              onPress={() => {
                Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
                onApply();
              }}
              style={[styles.applyBtn, { backgroundColor: colors.primary }]}
              accessibilityRole="button"
            >
              <Text style={styles.applyBtnText}>
                {COPY.common.actions.apply}
              </Text>
            </Pressable>

            {showClearAll && onClearAll ? (
              <Pressable
                onPress={() => {
                  Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
                  onClearAll();
                }}
                style={[
                  styles.clearBtn,
                  { borderColor: colors.borderSubtle, backgroundColor: colors.bgCardSubtle },
                ]}
                accessibilityRole="button"
              >
                <Text style={[styles.clearBtnText, { color: colors.textSecondary }]}>
                  {COPY.activity.filterSheets.clearAll}
                </Text>
              </Pressable>
            ) : null}
          </View>
        </View>
      </View>
    </Modal>
  );
};

// ============================================================================
// 1. PAYMENT TYPE FILTER SHEET (Money Sent, Money Received, Investment, Self Transfer)
// ============================================================================
export type PaymentTypeOption = 'ALL' | 'MONEY_SENT' | 'MONEY_RECEIVED' | 'INVESTMENT' | 'SELF_TRANSFER';

interface PaymentTypeFilterSheetProps {
  visible: boolean;
  value: PaymentTypeOption;
  onClose: () => void;
  onSelect: (val: PaymentTypeOption) => void;
}

export const GPayPaymentTypeFilterSheet: React.FC<PaymentTypeFilterSheetProps> = ({
  visible,
  value,
  onClose,
  onSelect,
}) => {
  const { colors } = useTheme();
  const { getOptions } = useReferenceData();
  const [tempVal, setTempVal] = useState<PaymentTypeOption>(value);

  useEffect(() => {
    if (visible) setTempVal(value);
  }, [visible, value]);

  const iconForKey: Record<string, React.ReactNode> = {
    ALL: <CircleDollarSign size={18} color="#94a3b8" />,
    MONEY_SENT: <ArrowUpRight size={18} color="#f43f5e" strokeWidth={2.2} />,
    MONEY_RECEIVED: <ArrowDownLeft size={18} color="#10b981" strokeWidth={2.2} />,
    INVESTMENT: <TrendingUp size={18} color="#8b5cf6" strokeWidth={2.2} />,
    SELF_TRANSFER: <ArrowLeftRight size={18} color="#38bdf8" strokeWidth={2.2} />,
  };

  const OPTIONS: { key: PaymentTypeOption; label: string; icon: React.ReactNode }[] =
    getOptions('payment_type_filter').map((opt) => ({
      key: opt.value as PaymentTypeOption,
      label: opt.label,
      icon: iconForKey[opt.value] || <CircleDollarSign size={18} color="#94a3b8" />,
    }));

  return (
    <GPaySheetWrapper
      visible={visible}
      title={COPY.activity.filterSheets.titles.paymentType}
      onClose={onClose}
      onApply={() => {
        onSelect(tempVal);
        onClose();
      }}
    >
      {/* Single-column list matching Category & Date filter sheets */}
      <View className="gap-y-2">
        {OPTIONS.map((opt) => {
          const isSelected = value === opt.key;
          return (
            <Pressable
              key={opt.key}
              onPress={() => {
                Haptics.selectionAsync().catch(() => {});
                onSelect(opt.key);
                onClose();
              }}
              style={[
                {
                  backgroundColor: isSelected ? colors.primaryBg : colors.bgApp,
                  borderColor: isSelected ? colors.primaryBorder : colors.border,
                },
              ]}
              className="flex-row items-center justify-between p-3.5 rounded-2xl border active:opacity-80"
            >
              <View className="flex-row items-center gap-x-3.5">
                <View
                  style={{ backgroundColor: colors.bgCardSubtle }}
                  className="size-8 rounded-full items-center justify-center"
                >
                  {opt.icon}
                </View>
                <Text style={{ color: colors.textPrimary }} className="text-[15px] font-sans font-medium">
                  {opt.label}
                </Text>
              </View>

              {/* Radio Indicator */}
              <View
                style={{
                  borderColor: isSelected ? colors.primary : colors.borderSubtle,
                }}
                className="size-5 rounded-full border-2 items-center justify-center"
              >
                {isSelected && (
                  <View style={{ backgroundColor: colors.primary }} className="size-2.5 rounded-full" />
                )}
              </View>
            </Pressable>
          );
        })}
      </View>
    </GPaySheetWrapper>
  );
};

// ============================================================================
// 2. CATEGORY FILTER SHEET (App Dataset Specific)
// ============================================================================
interface CategoryFilterSheetProps {
  visible: boolean;
  categories: Category[];
  selectedCategoryId: string; // 'ALL' or category.id
  onClose: () => void;
  onSelect: (catId: string) => void;
}

export const GPayCategoryFilterSheet: React.FC<CategoryFilterSheetProps> = ({
  visible,
  categories,
  selectedCategoryId,
  onClose,
  onSelect,
}) => {
  const { colors } = useTheme();
  const [tempId, setTempId] = useState<string>(selectedCategoryId);

  useEffect(() => {
    if (visible) setTempId(selectedCategoryId);
  }, [visible, selectedCategoryId]);

  return (
    <GPaySheetWrapper
      visible={visible}
      title={COPY.activity.filterSheets.titles.category}
      onClose={onClose}
      onApply={() => {
        onSelect(tempId);
        onClose();
      }}
    >
      <View className="gap-y-2">
        {/* All Categories Option */}
        <Pressable
          onPress={() => {
            Haptics.selectionAsync().catch(() => {});
            onSelect('ALL');
            onClose();
          }}
          style={[
            {
              backgroundColor: selectedCategoryId === 'ALL' ? colors.primaryBg : colors.bgApp,
              borderColor: selectedCategoryId === 'ALL' ? colors.primaryBorder : colors.border,
            },
          ]}
          className="flex-row items-center justify-between p-3.5 rounded-2xl border active:opacity-80"
        >
          <View className="flex-row items-center gap-x-3.5">
            <View style={{ backgroundColor: colors.bgCardSubtle }} className="size-8 rounded-full items-center justify-center">
              <Tag size={16} color={colors.textSecondary} />
            </View>
            <Text style={{ color: colors.textPrimary }} className="text-[15px] font-sans font-medium">
              {COPY.activity.filterSheets.allCategories}
            </Text>
          </View>
          <View
            style={{
              borderColor: selectedCategoryId === 'ALL' ? colors.primary : colors.borderSubtle,
            }}
            className="size-5 rounded-full border-2 items-center justify-center"
          >
            {selectedCategoryId === 'ALL' && (
              <View style={{ backgroundColor: colors.primary }} className="size-2.5 rounded-full" />
            )}
          </View>
        </Pressable>

        {/* Specific Categories from app repository */}
        {categories.map((cat) => {
          const isSelected = selectedCategoryId === cat.id;
          return (
            <Pressable
              key={cat.id}
              onPress={() => {
                Haptics.selectionAsync().catch(() => {});
                onSelect(cat.id);
                onClose();
              }}
              style={[
                {
                  backgroundColor: isSelected ? colors.primaryBg : colors.bgApp,
                  borderColor: isSelected ? colors.primaryBorder : colors.border,
                },
              ]}
              className="flex-row items-center justify-between p-3.5 rounded-2xl border active:opacity-80"
            >
              <View className="flex-row items-center gap-x-3.5">
                <View
                  style={{ backgroundColor: `${cat.colorHex || '#8b5cf6'}25`, borderColor: colors.borderSubtle }}
                  className="size-8 rounded-full items-center justify-center border"
                >
                  <Tag size={15} color={cat.colorHex || '#8b5cf6'} />
                </View>
                <Text style={{ color: colors.textPrimary }} className="text-[15px] font-sans font-medium">
                  {cat.name}
                </Text>
              </View>

              <View
                style={{
                  borderColor: isSelected ? colors.primary : colors.borderSubtle,
                }}
                className="size-5 rounded-full border-2 items-center justify-center"
              >
                {isSelected && (
                  <View style={{ backgroundColor: colors.primary }} className="size-2.5 rounded-full" />
                )}
              </View>
            </Pressable>
          );
        })}
      </View>
    </GPaySheetWrapper>
  );
};

// ============================================================================
// 3. SOURCE FILTER SHEET (SMS Detected vs Manual Entry)
// ============================================================================
export type SourceFilterOption = 'ALL' | 'AUTO_SMS' | 'MANUAL';

interface SourceFilterSheetProps {
  visible: boolean;
  value: SourceFilterOption;
  onClose: () => void;
  onSelect: (val: SourceFilterOption) => void;
}

export const GPaySourceFilterSheet: React.FC<SourceFilterSheetProps> = ({
  visible,
  value,
  onClose,
  onSelect,
}) => {
  const { colors } = useTheme();
  const { getOptions } = useReferenceData();
  const [tempVal, setTempVal] = useState<SourceFilterOption>(value);

  useEffect(() => {
    if (visible) setTempVal(value);
  }, [visible, value]);

  const iconForSource: Record<string, React.ReactNode> = {
    ALL: <CircleDollarSign size={18} color="#94a3b8" />,
    AUTO_SMS: <BellRing size={18} color="#c084fc" />,
    MANUAL: <Pencil size={18} color="#38bdf8" />,
  };

  const OPTIONS: { key: SourceFilterOption; label: string; desc: string; icon: React.ReactNode }[] =
    getOptions('transaction_source_filter').map((opt) => ({
      key: opt.value as SourceFilterOption,
      label: opt.label,
      desc: opt.description || '',
      icon: iconForSource[opt.value] || <CircleDollarSign size={18} color="#94a3b8" />,
    }));

  return (
    <GPaySheetWrapper
      visible={visible}
      title={COPY.activity.filterSheets.titles.source}
      onClose={onClose}
      onApply={() => {
        onSelect(tempVal);
        onClose();
      }}
    >
      <View className="gap-y-2">
        {OPTIONS.map((opt) => {
          const isSelected = value === opt.key;
          return (
            <Pressable
              key={opt.key}
              onPress={() => {
                Haptics.selectionAsync().catch(() => {});
                onSelect(opt.key);
                onClose();
              }}
              style={[
                {
                  backgroundColor: isSelected ? colors.primaryBg : colors.bgApp,
                  borderColor: isSelected ? colors.primaryBorder : colors.border,
                },
              ]}
              className="flex-row items-center justify-between p-3.5 rounded-2xl border active:opacity-80"
            >
              <View className="flex-row items-center gap-x-3.5">
                <View
                  style={{ backgroundColor: colors.bgCardSubtle }}
                  className="size-8 rounded-full items-center justify-center"
                >
                  {opt.icon}
                </View>
                <View>
                  <Text style={{ color: colors.textPrimary }} className="text-[15px] font-sans font-medium">
                    {opt.label}
                  </Text>
                  <Text style={{ color: colors.textSecondary }} className="text-xs font-sans">
                    {opt.desc}
                  </Text>
                </View>
              </View>

              <View
                style={{
                  borderColor: isSelected ? colors.primary : colors.borderSubtle,
                }}
                className="size-5 rounded-full border-2 items-center justify-center"
              >
                {isSelected && (
                  <View style={{ backgroundColor: colors.primary }} className="size-2.5 rounded-full" />
                )}
              </View>
            </Pressable>
          );
        })}
      </View>
    </GPaySheetWrapper>
  );
};

// ============================================================================
// 4. DATE FILTER SHEET (Last 30 days, Last 3 months, Last 6 months, etc.)
// ============================================================================
export type DateFilterOption =
  | 'ALL'
  | 'LAST_30_DAYS'
  | 'LAST_3_MONTHS'
  | 'LAST_6_MONTHS'
  | 'THIS_MONTH'
  | 'THIS_YEAR';

interface DateFilterSheetProps {
  visible: boolean;
  value: DateFilterOption;
  onClose: () => void;
  onSelect: (val: DateFilterOption) => void;
}

export const GPayDateFilterSheet: React.FC<DateFilterSheetProps> = ({
  visible,
  value,
  onClose,
  onSelect,
}) => {
  const { colors } = useTheme();
  const { getOptions } = useReferenceData();
  const [tempVal, setTempVal] = useState<DateFilterOption>(value);

  useEffect(() => {
    if (visible) setTempVal(value);
  }, [visible, value]);

  const OPTIONS: { key: DateFilterOption; label: string }[] =
    getOptions('date_filter_preset').map((opt) => ({
      key: opt.value as DateFilterOption,
      label: opt.label,
    }));

  return (
    <GPaySheetWrapper
      visible={visible}
      title={COPY.activity.filterSheets.titles.dateRange}
      onClose={onClose}
      onApply={() => {
        onSelect(tempVal);
        onClose();
      }}
    >
      <View className="gap-y-2">
        {OPTIONS.map((opt) => {
          const isSelected = value === opt.key;
          return (
            <Pressable
              key={opt.key}
              onPress={() => {
                Haptics.selectionAsync().catch(() => {});
                onSelect(opt.key);
                onClose();
              }}
              style={[
                {
                  backgroundColor: isSelected ? colors.primaryBg : colors.bgApp,
                  borderColor: isSelected ? colors.primaryBorder : colors.border,
                },
              ]}
              className="flex-row items-center justify-between p-3.5 rounded-2xl border active:opacity-80"
            >
              <Text style={{ color: colors.textPrimary }} className="text-[15px] font-sans font-medium">
                {opt.label}
              </Text>

              {/* Radio Indicator */}
              <View
                style={{
                  borderColor: isSelected ? colors.primary : colors.borderSubtle,
                }}
                className="size-5 rounded-full border-2 items-center justify-center"
              >
                {isSelected && (
                  <View style={{ backgroundColor: colors.primary }} className="size-2.5 rounded-full" />
                )}
              </View>
            </Pressable>
          );
        })}
      </View>
    </GPaySheetWrapper>
  );
};

// ============================================================================
// 5. AMOUNT FILTER SHEET (MULTI-SELECT CHECKBOXES)
// ============================================================================
export type AmountBucket =
  | 'UP_TO_200'
  | '200_TO_500'
  | '500_TO_2000'
  | '2000_TO_5000'
  | 'ABOVE_5000';

interface AmountFilterSheetProps {
  visible: boolean;
  selectedBuckets: AmountBucket[];
  onClose: () => void;
  onApply: (buckets: AmountBucket[]) => void;
}

export const GPayAmountFilterSheet: React.FC<AmountFilterSheetProps> = ({
  visible,
  selectedBuckets,
  onClose,
  onApply,
}) => {
  const { colors } = useTheme();
  const { getOptions } = useReferenceData();
  const [tempBuckets, setTempBuckets] = useState<AmountBucket[]>(selectedBuckets);

  useEffect(() => {
    if (visible) setTempBuckets(selectedBuckets);
  }, [visible, selectedBuckets]);

  const OPTIONS: { key: AmountBucket; label: string }[] =
    getOptions('amount_filter_bucket').map((opt) => ({
      key: opt.value as AmountBucket,
      label: opt.label,
    }));

  const toggleBucket = (bucket: AmountBucket) => {
    Haptics.selectionAsync().catch(() => {});
    setTempBuckets((prev) =>
      prev.includes(bucket) ? prev.filter((b) => b !== bucket) : [...prev, bucket]
    );
  };

  return (
    <GPaySheetWrapper
      visible={visible}
      title={COPY.activity.filterSheets.titles.amount}
      onClose={onClose}
      onApply={() => {
        onApply(tempBuckets);
        onClose();
      }}
      showClearAll={true}
      onClearAll={() => {
        setTempBuckets([]);
        onApply([]);
        onClose();
      }}
    >
      <View className="gap-y-2">
        {OPTIONS.map((opt) => {
          const isChecked = tempBuckets.includes(opt.key);
          return (
            <Pressable
              key={opt.key}
              onPress={() => toggleBucket(opt.key)}
              style={[
                {
                  backgroundColor: isChecked ? colors.primaryBg : colors.bgApp,
                  borderColor: isChecked ? colors.primaryBorder : colors.border,
                },
              ]}
              className="flex-row items-center justify-between p-3.5 rounded-2xl border active:opacity-80"
            >
              <Text style={{ color: colors.textPrimary }} className="text-[15px] font-sans font-medium">
                {opt.label}
              </Text>

              {/* Square Checkbox Indicator */}
              <View
                style={{
                  backgroundColor: isChecked ? colors.primary : 'transparent',
                  borderColor: isChecked ? colors.primary : colors.borderSubtle,
                }}
                className="size-5 rounded-md border-2 items-center justify-center"
              >
                {isChecked && <Check size={13} color="#ffffff" strokeWidth={3} />}
              </View>
            </Pressable>
          );
        })}
      </View>
    </GPaySheetWrapper>
  );
};

// ============================================================================
// 6. ACCOUNT / BANK FILTER SHEET
// ============================================================================
interface AccountFilterSheetProps {
  visible: boolean;
  accounts: Account[];
  selectedAccountId: string; // 'ALL' or account.id
  onClose: () => void;
  onSelect: (accId: string) => void;
}

export const GPayAccountFilterSheet: React.FC<AccountFilterSheetProps> = ({
  visible,
  accounts,
  selectedAccountId,
  onClose,
  onSelect,
}) => {
  const { colors } = useTheme();
  const [tempId, setTempId] = useState<string>(selectedAccountId);

  useEffect(() => {
    if (visible) setTempId(selectedAccountId);
  }, [visible, selectedAccountId]);

  return (
    <GPaySheetWrapper
      visible={visible}
      title={COPY.activity.filterSheets.titles.bankAccount}
      onClose={onClose}
      onApply={() => {
        onSelect(tempId);
        onClose();
      }}
    >
      <View className="gap-y-2">
        {/* All Accounts Option */}
        <Pressable
          onPress={() => {
            Haptics.selectionAsync().catch(() => {});
            onSelect('ALL');
            onClose();
          }}
          style={[
            {
              backgroundColor: selectedAccountId === 'ALL' ? colors.primaryBg : colors.bgApp,
              borderColor: selectedAccountId === 'ALL' ? colors.primaryBorder : colors.border,
            },
          ]}
          className="flex-row items-center justify-between p-3.5 rounded-2xl border active:opacity-80"
        >
          <View className="flex-row items-center gap-x-3.5">
            <View style={{ backgroundColor: colors.bgCardSubtle }} className="size-8 rounded-full items-center justify-center">
              <Wallet size={16} color={colors.textSecondary} />
            </View>
            <Text style={{ color: colors.textPrimary }} className="text-[15px] font-sans font-medium">
              {COPY.activity.filterSheets.allAccounts}
            </Text>
          </View>
          <View
            style={{
              borderColor: selectedAccountId === 'ALL' ? colors.primary : colors.borderSubtle,
            }}
            className="size-5 rounded-full border-2 items-center justify-center"
          >
            {selectedAccountId === 'ALL' && (
              <View style={{ backgroundColor: colors.primary }} className="size-2.5 rounded-full" />
            )}
          </View>
        </Pressable>

        {/* Specific Accounts */}
        {accounts.map((acc) => {
          const isSelected = selectedAccountId === acc.id;
          const maskDisplay = acc.maskNumber ? `••${acc.maskNumber}` : '';
          return (
            <Pressable
              key={acc.id}
              onPress={() => {
                Haptics.selectionAsync().catch(() => {});
                onSelect(acc.id);
                onClose();
              }}
              style={[
                {
                  backgroundColor: isSelected ? colors.primaryBg : colors.bgApp,
                  borderColor: isSelected ? colors.primaryBorder : colors.border,
                },
              ]}
              className="flex-row items-center justify-between p-3.5 rounded-2xl border active:opacity-80"
            >
              <View className="flex-row items-center gap-x-3.5">
                <View
                  style={{ backgroundColor: colors.primaryBg, borderColor: colors.primaryBorder }}
                  className="size-8 rounded-full border items-center justify-center"
                >
                  <Building2 size={16} color={colors.primaryLight} />
                </View>
                <View>
                  <Text style={{ color: colors.textPrimary }} className="text-[15px] font-sans font-medium">
                    {acc.institutionName || acc.name} {maskDisplay}
                  </Text>
                  <Text style={{ color: colors.textSecondary }} className="text-xs font-sans">
                    {acc.type}
                  </Text>
                </View>
              </View>

              <View
                style={{
                  borderColor: isSelected ? colors.primary : colors.borderSubtle,
                }}
                className="size-5 rounded-full border-2 items-center justify-center"
              >
                {isSelected && (
                  <View style={{ backgroundColor: colors.primary }} className="size-2.5 rounded-full" />
                )}
              </View>
            </Pressable>
          );
        })}
      </View>
    </GPaySheetWrapper>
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
    maxHeight: '85%',
    backgroundColor: '#0f172a', // Slate-900 surface
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    borderTopWidth: 1,
    borderLeftWidth: 1,
    borderRightWidth: 1,
    borderColor: '#1e293b', // Slate-800 border
    paddingHorizontal: 20,
    paddingTop: 12,
    paddingBottom: Platform.OS === 'ios' ? 28 : 20,
    flexDirection: 'column',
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
  handle: {
    width: 36,
    height: 4,
    borderRadius: 2,
    backgroundColor: '#334155',
    alignSelf: 'center',
    marginBottom: 12,
  },
  sheetHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingBottom: 12,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(30, 41, 59, 0.8)',
  },
  sheetTitle: {
    color: '#ffffff',
    fontSize: 18,
    fontFamily: 'Inter-Bold',
    letterSpacing: -0.3,
  },
  closeBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: '#1e293b',
    alignItems: 'center',
    justifyContent: 'center',
  },
  scrollArea: {
    flexShrink: 1,
    marginVertical: 10,
  },
  scrollContent: {
    paddingVertical: 4,
  },
  footerActions: {
    gap: 10,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: 'rgba(30, 41, 59, 0.8)',
  },
  applyBtn: {
    height: 48,
    width: '100%',
    borderRadius: 24,
    backgroundColor: '#7c3aed',
    alignItems: 'center',
    justifyContent: 'center',
  },
  applyBtnText: {
    color: '#ffffff',
    fontFamily: 'Inter-Bold',
    fontSize: 14,
  },
  clearBtn: {
    height: 48,
    width: '100%',
    borderRadius: 24,
    borderWidth: 1,
    borderColor: '#334155',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'transparent',
  },
  clearBtnText: {
    color: '#cbd5e1',
    fontFamily: 'Inter-SemiBold',
    fontSize: 14,
  },
  gridCard: {
    flexBasis: '47%',
    flexGrow: 1,
    minHeight: 100,
    justifyContent: 'space-between',
  },
});
