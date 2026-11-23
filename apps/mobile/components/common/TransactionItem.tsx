import React, { useState } from 'react';
import { View, Text, Pressable, StyleSheet } from 'react-native';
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

  const handlePress = () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    onClick?.(tx);
  };

  return (
    <View style={styles.cardContainer}>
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

          {/* Action buttons if in activity view and edit/delete provided */}
          {variant === 'activity' && (onEdit || onDelete) && (
            <View style={styles.actionsContainer}>
              {onEdit && (
                <Pressable
                  onPress={(e) => {
                    e.stopPropagation();
                    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
                    onEdit(tx);
                  }}
                  style={styles.actionBtn}
                  hitSlop={6}
                >
                  <Pencil size={13} color="#94a3b8" />
                </Pressable>
              )}
              {onDelete && (
                <Pressable
                  onPress={(e) => {
                    e.stopPropagation();
                    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
                    onDelete(tx.id);
                  }}
                  style={[styles.actionBtn, styles.deleteBtn]}
                  hitSlop={6}
                >
                  <Trash2 size={13} color="#fb7185" />
                </Pressable>
              )}
            </View>
          )}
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
              const catColor = (cat?.id && CATEGORY_COLOR_MAP[cat.id]) || {
                bg: 'rgba(139, 92, 246, 0.15)',
                text: '#a78bfa',
                border: 'rgba(139, 92, 246, 0.25)',
              };
              return (
                <View key={s.id || idx} style={styles.splitItemRow}>
                  <View style={styles.splitItemLeft}>
                    <View
                      style={[
                        styles.splitMiniIcon,
                        { backgroundColor: catColor.bg, borderColor: catColor.border },
                      ]}
                    >
                      <CatIcon size={11} color={catColor.text} />
                    </View>
                    <Text style={styles.splitCatName} numberOfLines={1}>
                      {cat?.name || 'Category'}
                    </Text>
                  </View>
                  <Text style={styles.splitAmountText}>
                    {formatCurrency(s.amount)}
                  </Text>
                </View>
              );
            })}
          </View>
        )}
      </Pressable>
    </View>
  );
};

const styles = StyleSheet.create({
  cardContainer: {
    borderRadius: 16,
    backgroundColor: '#0f172a',
    borderWidth: 1,
    borderColor: 'rgba(30, 41, 59, 0.8)',
    overflow: 'hidden',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.15,
    shadowRadius: 2,
    elevation: 1,
  },
  cardInner: {
    padding: 14,
  },
  primaryRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  iconBox: {
    width: 40,
    height: 40,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  metaContainer: {
    flex: 1,
    minWidth: 0,
  },
  merchantName: {
    color: '#f8fafc',
    fontSize: 14,
    fontWeight: '600',
    letterSpacing: -0.2,
  },
  metaSubRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 6,
    marginTop: 3,
  },
  categoryName: {
    color: '#94a3b8',
    fontSize: 11,
    fontWeight: '400',
  },
  dotSeparator: {
    width: 3,
    height: 3,
    borderRadius: 1.5,
    backgroundColor: '#64748b',
  },
  sourceBadge: {
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 10,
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
    paddingLeft: 4,
  },
  amountText: {
    fontSize: 14,
    fontWeight: '700',
    fontFamily: 'JetBrainsMono-Bold',
    letterSpacing: -0.3,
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
  actionsContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    marginLeft: 6,
  },
  actionBtn: {
    width: 28,
    height: 28,
    borderRadius: 8,
    backgroundColor: 'rgba(30, 41, 59, 0.8)',
    borderWidth: 1,
    borderColor: 'rgba(51, 65, 85, 0.6)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  deleteBtn: {
    backgroundColor: 'rgba(244, 63, 94, 0.1)',
    borderColor: 'rgba(244, 63, 94, 0.25)',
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
