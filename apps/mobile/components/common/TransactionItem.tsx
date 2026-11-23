import React, { useState, useRef } from 'react';
import { View, Text, Pressable, StyleSheet, Animated, PanResponder } from 'react-native';
import * as Haptics from 'expo-haptics';
import {
  Pencil,
  Trash2,
  Coffee,
  Car,
  Box,
  Receipt,
  Film,
  ShoppingBag,
  Briefcase,
  DollarSign,
  CircleDollarSign,
  Split,
  ChevronDown,
  IconComponent,
} from '../icons';
import { Transaction, Category } from '@/domain/models/types';
import { getCategoryById } from '@/domain/engine/categories';
import { formatCurrency } from '@/domain/engine/moneyUtils';
import { formatDateDDMMYYYY } from '@/domain/engine/dateUtils';

const CATEGORY_ICON_MAP: Record<string, IconComponent> = {
  UtensilsCrossed: Coffee,
  ShoppingCart: Box,
  Fuel: Car,
  Receipt: Receipt,
  Film: Film,
  ShoppingBag: ShoppingBag,
  Briefcase: Briefcase,
  DollarSign: DollarSign,
  CircleDollarSign: CircleDollarSign,
};

const CATEGORY_COLOR_MAP: Record<string, { bg: string; text: string; border: string }> = {
  cat_dining: { bg: 'rgba(245, 158, 11, 0.15)', text: '#f59e0b', border: 'rgba(245, 158, 11, 0.3)' },
  cat_groceries: { bg: 'rgba(16, 185, 129, 0.15)', text: '#10b981', border: 'rgba(16, 185, 129, 0.3)' },
  cat_fuel: { bg: 'rgba(56, 189, 248, 0.15)', text: '#38bdf8', border: 'rgba(56, 189, 248, 0.3)' },
  cat_bills: { bg: 'rgba(168, 85, 247, 0.15)', text: '#a855f7', border: 'rgba(168, 85, 247, 0.3)' },
  cat_entertainment: { bg: 'rgba(236, 72, 153, 0.15)', text: '#ec4899', border: 'rgba(236, 72, 153, 0.3)' },
  cat_shopping: { bg: 'rgba(249, 115, 22, 0.15)', text: '#f97316', border: 'rgba(249, 115, 22, 0.3)' },
  cat_salary: { bg: 'rgba(16, 185, 129, 0.15)', text: '#10b981', border: 'rgba(16, 185, 129, 0.3)' },
};

export interface TransactionItemProps {
  transaction: Transaction;
  category?: Category;
  hideBalances?: boolean;
  variant?: 'activity' | 'home' | 'compact';
  showCategory?: boolean;
  showSourceBadge?: boolean;
  showTimeOrDate?: 'time' | 'date' | 'both' | 'auto';
  onDelete?: (id: string) => void;
  onEdit?: (tx: Transaction) => void;
  onClick?: (tx: Transaction) => void;
}

function formatTimestamp(
  dateStr: string,
  mode: 'time' | 'date' | 'both' | 'auto',
  variant: 'activity' | 'home' | 'compact'
): string {
  const d = new Date(dateStr);
  const effectiveMode =
    mode === 'auto' ? (variant === 'activity' ? 'time' : 'date') : mode;

  if (effectiveMode === 'time') {
    return d.toLocaleTimeString('en-IN', {
      hour: '2-digit',
      minute: '2-digit',
      hour12: true,
    });
  }

  if (effectiveMode === 'date') {
    return formatDateDDMMYYYY(d);
  }

  const datePart = formatDateDDMMYYYY(d);
  const timePart = d.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', hour12: true });
  return `${datePart} • ${timePart}`;
}

export const TransactionItem: React.FC<TransactionItemProps> = ({
  transaction: tx,
  category: propCategory,
  hideBalances = false,
  variant = 'activity',
  showCategory = true,
  showSourceBadge = true,
  showTimeOrDate = 'auto',
  onDelete,
  onEdit,
  onClick,
}) => {
  const [isAccordionOpen, setIsAccordionOpen] = useState(false);
  const category = propCategory || getCategoryById(tx.categoryId);
  const isIncome = tx.type === 'INCOME';

  const IconComp = (category?.iconName && CATEGORY_ICON_MAP[category.iconName]) || CircleDollarSign;
  const colorScheme = (category?.id && CATEGORY_COLOR_MAP[category.id]) || {
    bg: 'rgba(139, 92, 246, 0.15)',
    text: '#a78bfa',
    border: 'rgba(139, 92, 246, 0.25)',
  };

  const timestampStr = formatTimestamp(tx.date, showTimeOrDate, variant);

  // Swipe animation state
  const translateX = useRef(new Animated.Value(0)).current;
  const isSwipeEnabled = variant === 'activity' && (!!onEdit || !!onDelete);

  const panResponder = useRef(
    PanResponder.create({
      onMoveShouldSetPanResponder: (_, gestureState) => {
        if (!isSwipeEnabled) return false;
        return Math.abs(gestureState.dx) > 12 && Math.abs(gestureState.dx) > Math.abs(gestureState.dy);
      },
      onPanResponderMove: (_, gestureState) => {
        // Apply resistance beyond 80px
        let dx = gestureState.dx;
        if (dx > 80) dx = 80 + (dx - 80) * 0.25;
        if (dx < -80) dx = -80 + (dx + 80) * 0.25;
        translateX.setValue(dx);
      },
      onPanResponderRelease: (_, gestureState) => {
        if (gestureState.dx > 60 && onEdit) {
          Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
          Animated.spring(translateX, { toValue: 0, useNativeDriver: true }).start();
          onEdit(tx);
        } else if (gestureState.dx < -60 && onDelete) {
          Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
          Animated.spring(translateX, { toValue: 0, useNativeDriver: true }).start();
          onDelete(tx.id);
        } else {
          Animated.spring(translateX, { toValue: 0, useNativeDriver: true }).start();
        }
      },
      onPanResponderTerminate: () => {
        Animated.spring(translateX, { toValue: 0, useNativeDriver: true }).start();
      },
    })
  ).current;

  const handlePress = () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    onClick?.(tx);
  };

  return (
    <View style={styles.cardContainer}>
      {/* Swipe Action Backgrounds */}
      {isSwipeEnabled && (
        <View style={StyleSheet.absoluteFill}>
          {/* Edit Reveal (Left) */}
          <View style={styles.swipeEditBackground}>
            <View style={styles.swipeActionCircleBlue}>
              <Pencil size={15} color="#60a5fa" />
            </View>
            <Text style={styles.swipeEditText}>Edit</Text>
          </View>

          {/* Delete Reveal (Right) */}
          <View style={styles.swipeDeleteBackground}>
            <Text style={styles.swipeDeleteText}>Delete</Text>
            <View style={styles.swipeActionCircleRed}>
              <Trash2 size={15} color="#fb7185" />
            </View>
          </View>
        </View>
      )}

      {/* Foreground Interactive Card */}
      <Animated.View
        style={[
          styles.animatedCard,
          { transform: [{ translateX }] },
        ]}
        {...(isSwipeEnabled ? panResponder.panHandlers : {})}
      >
        <Pressable
          onPress={handlePress}
          accessibilityRole="button"
          accessibilityLabel={`Transaction ${tx.merchantName}`}
          style={styles.cardInner}
          className="active:bg-slate-800/60"
        >
          {/* Primary Row */}
          <View style={styles.primaryRow}>
            {/* Category Icon Container */}
            <View
              style={[
                styles.iconBox,
                { backgroundColor: colorScheme.bg, borderColor: colorScheme.border },
              ]}
            >
              <IconComp size={18} color={colorScheme.text} />
            </View>

            {/* Title & Metadata */}
            <View style={styles.metaContainer}>
              <Text style={styles.merchantName} numberOfLines={1}>
                {tx.merchantName}
              </Text>
              <View style={styles.metaSubRow}>
                {showCategory && (
                  <Text style={styles.categoryName} numberOfLines={1}>
                    {category?.name || 'General'}
                  </Text>
                )}

                {showCategory && showSourceBadge && (
                  <View style={styles.dotSeparator} />
                )}

                {showSourceBadge && (
                  <View
                    style={[
                      styles.sourceBadge,
                      tx.source === 'AUTO_SMS' ? styles.smsBadge : styles.manualBadge,
                    ]}
                  >
                    <Text
                      style={[
                        styles.sourceBadgeText,
                        tx.source === 'AUTO_SMS' ? styles.smsText : styles.manualText,
                      ]}
                    >
                      {tx.source === 'AUTO_SMS' ? 'SMS' : 'MANUAL'}
                    </Text>
                  </View>
                )}

                {/* Split Accordion Toggle Pill */}
                {tx.isSplit && tx.splits && tx.splits.length > 0 && (
                  <Pressable
                    onPress={(e) => {
                      e.stopPropagation();
                      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
                      setIsAccordionOpen((prev) => !prev);
                    }}
                    style={styles.splitPill}
                  >
                    <Split size={10} color="#c084fc" />
                    <Text style={styles.splitPillText}>Split ({tx.splits.length})</Text>
                    <ChevronDown
                      size={10}
                      color="#c084fc"
                      style={{ transform: [{ rotate: isAccordionOpen ? '180deg' : '0deg' }] }}
                    />
                  </Pressable>
                )}
              </View>
            </View>

            {/* Amount Display */}
            <View style={styles.amountContainer}>
              <Text
                style={[
                  styles.amountText,
                  isIncome ? styles.incomeText : styles.expenseText,
                ]}
              >
                {hideBalances
                  ? '••••••'
                  : `${isIncome ? '+' : '-'}${formatCurrency(tx.amount)}`}
              </Text>
              <Text style={styles.timestampText}>{timestampStr}</Text>
            </View>
          </View>

          {/* Accordion Content for Split Categories */}
          {isAccordionOpen && tx.isSplit && tx.splits && tx.splits.length > 0 && (
            <View style={styles.splitSection}>
              <View style={styles.splitHeaderRow}>
                <Text style={styles.splitHeaderLabel}>Category Breakdown</Text>
                <Text style={styles.splitHeaderLabel}>Allocated</Text>
              </View>
              {tx.splits.map((s, idx) => {
                const cat = getCategoryById(s.categoryId);
                const CatIcon = (cat?.iconName && CATEGORY_ICON_MAP[cat.iconName]) || CircleDollarSign;
                return (
                  <View key={`${s.categoryId}-${idx}`} style={styles.splitItemRow}>
                    <View style={styles.splitItemLeft}>
                      <View
                        style={[
                          styles.splitMiniIcon,
                          {
                            backgroundColor: colorScheme.bg,
                            borderColor: colorScheme.border,
                          },
                        ]}
                      >
                        <CatIcon size={11} color={colorScheme.text} />
                      </View>
                      <Text style={styles.splitCatName}>{cat?.name || 'Category'}</Text>
                    </View>
                    <Text style={styles.splitAmountText}>
                      {hideBalances ? '••••' : formatCurrency(s.amount)}
                    </Text>
                  </View>
                );
              })}
            </View>
          )}
        </Pressable>
      </Animated.View>
    </View>
  );
};

const styles = StyleSheet.create({
  cardContainer: {
    width: '100%',
    marginBottom: 8,
    borderRadius: 20,
    overflow: 'hidden',
    position: 'relative',
    backgroundColor: '#020617', // Slate-950 base
  },
  animatedCard: {
    width: '100%',
    backgroundColor: '#0f172a', // Slate-900 surface
    borderRadius: 20,
    borderWidth: 1,
    borderColor: 'rgba(30, 41, 59, 0.8)',
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.25,
    shadowRadius: 4,
    elevation: 2,
  },
  cardInner: {
    padding: 14,
    borderRadius: 20,
  },
  swipeEditBackground: {
    position: 'absolute',
    left: 0,
    top: 0,
    bottom: 0,
    width: '50%',
    backgroundColor: 'rgba(37, 99, 235, 0.15)',
    borderWidth: 1,
    borderColor: 'rgba(59, 130, 246, 0.3)',
    borderRadius: 20,
    flexDirection: 'row',
    alignItems: 'center',
    paddingLeft: 18,
    gap: 8,
  },
  swipeActionCircleBlue: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: 'rgba(59, 130, 246, 0.25)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  swipeEditText: {
    color: '#60a5fa',
    fontSize: 12,
    fontWeight: '700',
  },
  swipeDeleteBackground: {
    position: 'absolute',
    right: 0,
    top: 0,
    bottom: 0,
    width: '50%',
    backgroundColor: 'rgba(225, 29, 72, 0.15)',
    borderWidth: 1,
    borderColor: 'rgba(244, 63, 94, 0.3)',
    borderRadius: 20,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-end',
    paddingRight: 18,
    gap: 8,
  },
  swipeActionCircleRed: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: 'rgba(244, 63, 94, 0.25)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  swipeDeleteText: {
    color: '#fb7185',
    fontSize: 12,
    fontWeight: '700',
  },
  primaryRow: {
    flexDirection: 'row',
    alignItems: 'center',
    width: '100%',
  },
  iconBox: {
    width: 42,
    height: 42,
    borderRadius: 14,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
    flexShrink: 0,
  },
  metaContainer: {
    flex: 1,
    justifyContent: 'center',
    minWidth: 0,
    marginRight: 8,
  },
  merchantName: {
    fontSize: 14,
    fontWeight: '700',
    color: '#f8fafc',
    letterSpacing: -0.2,
  },
  metaSubRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 4,
    flexWrap: 'wrap',
    gap: 6,
  },
  categoryName: {
    fontSize: 11,
    fontWeight: '500',
    color: '#94a3b8',
  },
  dotSeparator: {
    width: 3,
    height: 3,
    borderRadius: 1.5,
    backgroundColor: '#475569',
  },
  sourceBadge: {
    paddingHorizontal: 6,
    paddingVertical: 1.5,
    borderRadius: 8,
    borderWidth: 1,
  },
  smsBadge: {
    backgroundColor: 'rgba(139, 92, 246, 0.15)',
    borderColor: 'rgba(139, 92, 246, 0.3)',
  },
  manualBadge: {
    backgroundColor: 'rgba(30, 41, 59, 0.6)',
    borderColor: 'rgba(51, 65, 85, 0.6)',
  },
  sourceBadgeText: {
    fontSize: 9,
    fontWeight: '700',
    letterSpacing: 0.5,
    textTransform: 'uppercase',
  },
  smsText: {
    color: '#c084fc',
  },
  manualText: {
    color: '#94a3b8',
  },
  splitPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 10,
    backgroundColor: 'rgba(139, 92, 246, 0.15)',
    borderWidth: 1,
    borderColor: 'rgba(139, 92, 246, 0.25)',
  },
  splitPillText: {
    color: '#c084fc',
    fontSize: 9,
    fontWeight: '700',
  },
  amountContainer: {
    alignItems: 'flex-end',
    flexShrink: 0,
    minWidth: 70,
  },
  amountText: {
    fontSize: 15,
    fontWeight: '700',
    fontFamily: 'JetBrainsMono-Bold',
    letterSpacing: -0.4,
  },
  incomeText: {
    color: '#34d399',
  },
  expenseText: {
    color: '#f8fafc',
  },
  timestampText: {
    fontSize: 11,
    fontWeight: '500',
    fontFamily: 'JetBrainsMono-Regular',
    color: '#64748b',
    marginTop: 2,
  },
  splitSection: {
    marginTop: 10,
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: 'rgba(30, 41, 59, 0.7)',
    gap: 6,
  },
  splitHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingHorizontal: 2,
    marginBottom: 2,
  },
  splitHeaderLabel: {
    fontSize: 9,
    fontWeight: '700',
    color: '#64748b',
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  splitItemRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 5,
    paddingHorizontal: 10,
    borderRadius: 8,
    backgroundColor: 'rgba(15, 23, 42, 0.8)',
    borderWidth: 1,
    borderColor: 'rgba(30, 41, 59, 0.6)',
  },
  splitItemLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flex: 1,
  },
  splitMiniIcon: {
    width: 20,
    height: 20,
    borderRadius: 6,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  splitCatName: {
    color: '#cbd5e1',
    fontSize: 11,
    fontWeight: '500',
  },
  splitAmountText: {
    fontFamily: 'JetBrainsMono-Bold',
    fontSize: 11,
    color: '#f8fafc',
    fontWeight: '700',
  },
});
