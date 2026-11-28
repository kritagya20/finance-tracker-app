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

// ============================================================================
// COMMON BOTTOM SHEET CONTAINER (GPay Look & Feel)
// ============================================================================
interface GPaySheetWrapperProps {
  visible: boolean;
  title: string;
  onClose: () => void;
  onApply: () => void;
  onClearAll: () => void;
  children: React.ReactNode;
}

export const GPaySheetWrapper: React.FC<GPaySheetWrapperProps> = ({
  visible,
  title,
  onClose,
  onApply,
  onClearAll,
  children,
}) => {
  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      onRequestClose={onClose}
    >
      <View style={styles.backdrop}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} />

        <View style={styles.sheetContainer}>
          {/* Pull Handle */}
          <View style={styles.handle} />

          {/* Header Row: Title on Left, Close X on Right */}
          <View style={styles.sheetHeader}>
            <Text style={styles.sheetTitle}>
              {title}
            </Text>
            <Pressable
              onPress={onClose}
              style={styles.closeBtn}
              hitSlop={8}
              accessibilityLabel="Close filter"
            >
              <X size={18} color="#94a3b8" />
            </Pressable>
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

          {/* Fixed Pinned Actions Footer: Apply & Clear All */}
          <View style={styles.footerActions}>
            <Pressable
              onPress={() => {
                Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
                onApply();
              }}
              style={styles.applyBtn}
              accessibilityRole="button"
            >
              <Text style={styles.applyBtnText}>
                Apply
              </Text>
            </Pressable>

            <Pressable
              onPress={() => {
                Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
                onClearAll();
              }}
              style={styles.clearBtn}
              accessibilityRole="button"
            >
              <Text style={styles.clearBtnText}>
                Clear all
              </Text>
            </Pressable>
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
  const [tempVal, setTempVal] = useState<PaymentTypeOption>(value);

  useEffect(() => {
    if (visible) setTempVal(value);
  }, [visible, value]);

  const CARDS: { key: PaymentTypeOption; label: string; icon: React.ReactNode; desc: string }[] = [
    {
      key: 'MONEY_SENT',
      label: 'Money sent',
      desc: 'Expenses & debits',
      icon: <ArrowUpRight size={22} color="#f43f5e" strokeWidth={2.2} />,
    },
    {
      key: 'MONEY_RECEIVED',
      label: 'Money received',
      desc: 'Salary & income',
      icon: <ArrowDownLeft size={22} color="#10b981" strokeWidth={2.2} />,
    },
    {
      key: 'INVESTMENT',
      label: 'Investment',
      desc: 'SIPs, Stocks & Wealth',
      icon: <TrendingUp size={22} color="#8b5cf6" strokeWidth={2.2} />,
    },
    {
      key: 'SELF_TRANSFER',
      label: 'Self transfer',
      desc: 'Between accounts',
      icon: <ArrowLeftRight size={22} color="#38bdf8" strokeWidth={2.2} />,
    },
  ];

  return (
    <GPaySheetWrapper
      visible={visible}
      title="Payment type"
      onClose={onClose}
      onApply={() => {
        onSelect(tempVal);
        onClose();
      }}
      onClearAll={() => {
        setTempVal('ALL');
        onSelect('ALL');
        onClose();
      }}
    >
      {/* 2x2 Grid of cards (GPay Pattern) */}
      <View className="flex-row flex-wrap gap-3">
        {CARDS.map((card) => {
          const isSelected = value === card.key;
          return (
            <Pressable
              key={card.key}
              onPress={() => {
                Haptics.selectionAsync().catch(() => {});
                onSelect(card.key);
                onClose();
              }}
              style={styles.gridCard}
              className={`p-3.5 rounded-2xl border active:scale-98 ${
                isSelected
                  ? 'bg-violet-950/40 border-violet-500'
                  : 'bg-slate-950/60 border-slate-800'
              }`}
            >
              <View className="size-10 rounded-xl bg-slate-900 border border-slate-800 items-center justify-center mb-2">
                {card.icon}
              </View>
              <Text className="text-white text-sm font-semibold font-sans">
                {card.label}
              </Text>
              <Text className="text-slate-400 text-[11px] font-sans mt-0.5">
                {card.desc}
              </Text>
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
  const [tempId, setTempId] = useState<string>(selectedCategoryId);

  useEffect(() => {
    if (visible) setTempId(selectedCategoryId);
  }, [visible, selectedCategoryId]);

  return (
    <GPaySheetWrapper
      visible={visible}
      title="Category"
      onClose={onClose}
      onApply={() => {
        onSelect(tempId);
        onClose();
      }}
      onClearAll={() => {
        setTempId('ALL');
        onSelect('ALL');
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
          className={`flex-row items-center justify-between p-3.5 rounded-2xl active:bg-slate-800/40 ${
            selectedCategoryId === 'ALL' ? 'bg-violet-950/25 border border-violet-500/30' : ''
          }`}
        >
          <View className="flex-row items-center gap-x-3.5">
            <View className="size-8 rounded-full bg-slate-800 items-center justify-center">
              <Tag size={16} color="#94a3b8" />
            </View>
            <Text className="text-white text-[15px] font-sans font-medium">
              All Categories
            </Text>
          </View>
          <View
            className={`size-5 rounded-full border-2 items-center justify-center ${
              selectedCategoryId === 'ALL' ? 'border-violet-500' : 'border-slate-600'
            }`}
          >
            {selectedCategoryId === 'ALL' && <View className="size-2.5 rounded-full bg-violet-400" />}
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
              className={`flex-row items-center justify-between p-3.5 rounded-2xl active:bg-slate-800/40 ${
                isSelected ? 'bg-violet-950/25 border border-violet-500/30' : ''
              }`}
            >
              <View className="flex-row items-center gap-x-3.5">
                <View
                  style={{ backgroundColor: `${cat.colorHex || '#8b5cf6'}25` }}
                  className="size-8 rounded-full items-center justify-center border border-slate-700/60"
                >
                  <Tag size={15} color={cat.colorHex || '#8b5cf6'} />
                </View>
                <Text className="text-white text-[15px] font-sans font-medium">
                  {cat.name}
                </Text>
              </View>

              <View
                className={`size-5 rounded-full border-2 items-center justify-center ${
                  isSelected ? 'border-violet-500' : 'border-slate-600'
                }`}
              >
                {isSelected && <View className="size-2.5 rounded-full bg-violet-400" />}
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
  const [tempVal, setTempVal] = useState<SourceFilterOption>(value);

  useEffect(() => {
    if (visible) setTempVal(value);
  }, [visible, value]);

  const OPTIONS: { key: SourceFilterOption; label: string; desc: string; icon: React.ReactNode }[] = [
    {
      key: 'ALL',
      label: 'All Sources',
      desc: 'Both SMS parsed and manually logged',
      icon: <CircleDollarSign size={18} color="#94a3b8" />,
    },
    {
      key: 'AUTO_SMS',
      label: 'SMS Auto-Detected',
      desc: 'Financial alerts parsed from device inbox',
      icon: <BellRing size={18} color="#c084fc" />,
    },
    {
      key: 'MANUAL',
      label: 'Manual Entry',
      desc: 'Manually logged transactions',
      icon: <Pencil size={18} color="#38bdf8" />,
    },
  ];

  return (
    <GPaySheetWrapper
      visible={visible}
      title="Transaction Source"
      onClose={onClose}
      onApply={() => {
        onSelect(tempVal);
        onClose();
      }}
      onClearAll={() => {
        setTempVal('ALL');
        onSelect('ALL');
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
              className={`flex-row items-center justify-between p-3.5 rounded-2xl active:bg-slate-800/40 ${
                isSelected ? 'bg-violet-950/25 border border-violet-500/30' : ''
              }`}
            >
              <View className="flex-row items-center gap-x-3.5">
                <View className="size-8 rounded-full bg-slate-800 items-center justify-center">
                  {opt.icon}
                </View>
                <View>
                  <Text className="text-white text-[15px] font-sans font-medium">
                    {opt.label}
                  </Text>
                  <Text className="text-slate-400 text-xs font-sans">
                    {opt.desc}
                  </Text>
                </View>
              </View>

              <View
                className={`size-5 rounded-full border-2 items-center justify-center ${
                  isSelected ? 'border-violet-500' : 'border-slate-600'
                }`}
              >
                {isSelected && <View className="size-2.5 rounded-full bg-violet-400" />}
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
  const [tempVal, setTempVal] = useState<DateFilterOption>(value);

  useEffect(() => {
    if (visible) setTempVal(value);
  }, [visible, value]);

  const OPTIONS: { key: DateFilterOption; label: string }[] = [
    { key: 'LAST_30_DAYS', label: 'Last 30 days' },
    { key: 'LAST_3_MONTHS', label: 'Last 3 months' },
    { key: 'LAST_6_MONTHS', label: 'Last 6 months' },
    { key: 'THIS_MONTH', label: 'This Month' },
    { key: 'THIS_YEAR', label: 'This Year' },
    { key: 'ALL', label: 'All time' },
  ];

  return (
    <GPaySheetWrapper
      visible={visible}
      title="Date Range"
      onClose={onClose}
      onApply={() => {
        onSelect(tempVal);
        onClose();
      }}
      onClearAll={() => {
        setTempVal('ALL');
        onSelect('ALL');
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
              className={`flex-row items-center justify-between p-3.5 rounded-2xl active:bg-slate-800/40 ${
                isSelected ? 'bg-violet-950/25 border border-violet-500/30' : ''
              }`}
            >
              <Text className="text-white text-[15px] font-sans font-medium">
                {opt.label}
              </Text>

              {/* Radio Indicator */}
              <View
                className={`size-5 rounded-full border-2 items-center justify-center ${
                  isSelected ? 'border-violet-500' : 'border-slate-600'
                }`}
              >
                {isSelected && <View className="size-2.5 rounded-full bg-violet-400" />}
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
export type AmountBucket = 'UP_TO_200' | '200_TO_500' | '500_TO_2000' | 'ABOVE_2000';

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
  const [tempBuckets, setTempBuckets] = useState<AmountBucket[]>(selectedBuckets);

  useEffect(() => {
    if (visible) setTempBuckets(selectedBuckets);
  }, [visible, selectedBuckets]);

  const OPTIONS: { key: AmountBucket; label: string }[] = [
    { key: 'UP_TO_200', label: 'Up to ₹200' },
    { key: '200_TO_500', label: '₹200 - ₹500' },
    { key: '500_TO_2000', label: '₹500 - ₹2,000' },
    { key: 'ABOVE_2000', label: 'Above ₹2,000' },
  ];

  const toggleBucket = (bucket: AmountBucket) => {
    Haptics.selectionAsync().catch(() => {});
    setTempBuckets((prev) =>
      prev.includes(bucket) ? prev.filter((b) => b !== bucket) : [...prev, bucket]
    );
  };

  return (
    <GPaySheetWrapper
      visible={visible}
      title="Amount"
      onClose={onClose}
      onApply={() => {
        onApply(tempBuckets);
        onClose();
      }}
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
              className={`flex-row items-center justify-between p-3.5 rounded-2xl active:bg-slate-800/40 ${
                isChecked ? 'bg-violet-950/25 border border-violet-500/30' : ''
              }`}
            >
              <Text className="text-white text-[15px] font-sans font-medium">
                {opt.label}
              </Text>

              {/* Square Checkbox Indicator (GPay Style) */}
              <View
                className={`size-5 rounded-md border-2 items-center justify-center ${
                  isChecked
                    ? 'bg-violet-600 border-violet-500'
                    : 'border-slate-600 bg-transparent'
                }`}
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
  const [tempId, setTempId] = useState<string>(selectedAccountId);

  useEffect(() => {
    if (visible) setTempId(selectedAccountId);
  }, [visible, selectedAccountId]);

  return (
    <GPaySheetWrapper
      visible={visible}
      title="Bank Account"
      onClose={onClose}
      onApply={() => {
        onSelect(tempId);
        onClose();
      }}
      onClearAll={() => {
        setTempId('ALL');
        onSelect('ALL');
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
          className={`flex-row items-center justify-between p-3.5 rounded-2xl active:bg-slate-800/40 ${
            selectedAccountId === 'ALL' ? 'bg-violet-950/25 border border-violet-500/30' : ''
          }`}
        >
          <View className="flex-row items-center gap-x-3.5">
            <View className="size-8 rounded-full bg-slate-800 items-center justify-center">
              <Wallet size={16} color="#94a3b8" />
            </View>
            <Text className="text-white text-[15px] font-sans font-medium">
              All Accounts
            </Text>
          </View>
          <View
            className={`size-5 rounded-full border-2 items-center justify-center ${
              selectedAccountId === 'ALL' ? 'border-violet-500' : 'border-slate-600'
            }`}
          >
            {selectedAccountId === 'ALL' && <View className="size-2.5 rounded-full bg-violet-400" />}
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
              className={`flex-row items-center justify-between p-3.5 rounded-2xl active:bg-slate-800/40 ${
                isSelected ? 'bg-violet-950/25 border border-violet-500/30' : ''
              }`}
            >
              <View className="flex-row items-center gap-x-3.5">
                <View className="size-8 rounded-full bg-violet-950/60 border border-violet-500/30 items-center justify-center">
                  <Building2 size={16} color="#a78bfa" />
                </View>
                <View>
                  <Text className="text-white text-[15px] font-sans font-medium">
                    {acc.institutionName || acc.name} {maskDisplay}
                  </Text>
                  <Text className="text-slate-400 text-xs font-sans">
                    {acc.type}
                  </Text>
                </View>
              </View>

              <View
                className={`size-5 rounded-full border-2 items-center justify-center ${
                  isSelected ? 'border-violet-500' : 'border-slate-600'
                }`}
              >
                {isSelected && <View className="size-2.5 rounded-full bg-violet-400" />}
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
