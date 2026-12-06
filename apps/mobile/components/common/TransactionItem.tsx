import React, { useState, useRef } from 'react';
import { View, Text, Pressable, StyleSheet, Animated, PanResponder, Platform } from 'react-native';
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
  ArrowLeftRight,
  IconComponent,
} from '../icons';
import { Transaction, Category } from '@/domain/models/types';
import { formatCurrency } from '@/domain/engine/moneyUtils';
import {
  getEffectiveExpenseAmount,
  getRemainingSplitAmount,
  getTransactionPeerSplits,
} from '@/domain/engine/splitUtils';
import { formatDateDDMMYYYY } from '@/domain/engine/dateUtils';
import { useTheme } from '../../context/ThemeContext';
import { COPY } from '@/constants/copy';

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
  ArrowLeftRight: ArrowLeftRight,
};

export interface TransactionItemProps {
  transaction: Transaction;
  category?: Category;
  categories?: Category[];
  hideBalances?: boolean;
  variant?: 'activity' | 'home' | 'compact';
  showCategory?: boolean;
  showSourceBadge?: boolean;
  showTimeOrDate?: 'time' | 'date' | 'both' | 'auto';
  onDelete?: (id: string) => void;
  onEdit?: (tx: Transaction) => void;
  onClick?: (tx: Transaction) => void;
  containerBg?: string;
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

export function getAvatarColor(name: string): string {
  const colors = [
    '#0284c7', // Sky-600
    '#16a34a', // Emerald-600
    '#d97706', // Amber-600
    '#7c3aed', // Violet-600
    '#e11d48', // Rose-600
    '#0d9488', // Teal-600
    '#4f46e5', // Indigo-600
    '#ea580c', // Orange-600
  ];
  let hash = 0;
  for (let i = 0; i < name.length; i++) {
    hash = (hash << 5) - hash + name.charCodeAt(i);
    hash |= 0;
  }
  return colors[Math.abs(hash) % colors.length];
}

export function formatGPayDate(dateStr: string): string {
  const d = new Date(dateStr);
  const months = [
    'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
    'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec',
  ];
  return `${d.getDate()} ${months[d.getMonth()]}`;
}

export const TransactionItem: React.FC<TransactionItemProps> = ({
  transaction: tx,
  category: propCategory,
  categories = [],
  hideBalances = false,
  variant = 'activity',
  showCategory = true,
  showSourceBadge = true,
  showTimeOrDate = 'auto',
  onDelete,
  onEdit,
  onClick,
  containerBg,
}) => {
  const { colors } = useTheme();
  const [isAccordionOpen, setIsAccordionOpen] = useState(false);
  const category = propCategory || categories.find((c) => c.id === tx.categoryId);
  const isIncome = tx.type === 'INCOME';
  const isGPay = variant === 'activity';
  const itemBg = containerBg || (isGPay ? colors.bgApp : colors.bgCard);
  const avatarLetter = (tx.merchantName.trim().charAt(0) || '?').toUpperCase();
  const gpayAvatarBg = getAvatarColor(tx.merchantName);
  const gpayDateStr = formatGPayDate(tx.date);

  const IconComp = (category?.iconName && CATEGORY_ICON_MAP[category.iconName]) || CircleDollarSign;
  const catColor = category?.colorHex || '#a78bfa';
  const colorScheme = {
    bg: `${catColor}26`,
    text: catColor,
    border: `${catColor}4D`,
  };

  const timestampStr = formatTimestamp(tx.date, showTimeOrDate, variant);
  const displayPaise =
    tx.type === 'EXPENSE' && !tx.isSettlement && tx.personalShareAmount !== undefined
      ? getEffectiveExpenseAmount(tx)
      : tx.amount;
  const peerSplits = getTransactionPeerSplits(tx);
  const hasPeerSplit = peerSplits.length > 0;
  const remainingOwed = getRemainingSplitAmount(tx);
  const allPeerSettled = hasPeerSplit && peerSplits.every((s) => s.status === 'SETTLED');
  const isYouOweAny = hasPeerSplit && peerSplits.some((s) => s.direction === 'YOU_OWE');
  const peerSplitBadgeText = tx.isSettlement
    ? COPY.common.transactionCard.settlementBadge
    : hasPeerSplit
    ? peerSplits.length > 1
      ? allPeerSettled
        ? COPY.common.transactionCard.splitManySettled(peerSplits.length)
        : COPY.common.transactionCard.splitManyOwed(
            peerSplits.length,
            formatCurrency(remainingOwed, tx.currency, 'auto')
          )
      : allPeerSettled
      ? COPY.common.transactionCard.splitOneSettled(peerSplits[0].contactName)
      : isYouOweAny
      ? COPY.common.transactionCard.splitOneYouOwe(
          peerSplits[0].contactName,
          formatCurrency(remainingOwed, tx.currency, 'auto')
        )
      : COPY.common.transactionCard.splitOneOwesYou(
          peerSplits[0].contactName,
          formatCurrency(remainingOwed, tx.currency, 'auto')
        )
    : null;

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
    <View style={[isGPay ? styles.gpayCardContainer : styles.cardContainer, { backgroundColor: itemBg }]}>
      {/* Swipe Action Backgrounds */}
      {isSwipeEnabled && (
        <View style={StyleSheet.absoluteFill}>
          {/* Edit Reveal (Left) */}
          <View style={styles.swipeEditBackground}>
            <View style={styles.swipeActionCircleBlue}>
              <Pencil size={15} color="#60a5fa" />
            </View>
            <Text style={styles.swipeEditText}>{COPY.common.actions.edit}</Text>
          </View>

          {/* Delete Reveal (Right) */}
          <View style={styles.swipeDeleteBackground}>
            <Text style={styles.swipeDeleteText}>{COPY.common.actions.delete}</Text>
            <View style={styles.swipeActionCircleRed}>
              <Trash2 size={15} color="#fb7185" />
            </View>
          </View>
        </View>
      )}

      {/* Foreground Interactive Card */}
      <Animated.View
        style={[
          isGPay
            ? [styles.gpayAnimatedCard, { backgroundColor: itemBg, borderBottomColor: colors.borderDivider }]
            : [styles.animatedCard, { backgroundColor: itemBg, borderColor: colors.border }],
          { transform: [{ translateX }] },
        ]}
        {...(isSwipeEnabled ? panResponder.panHandlers : {})}
      >
        <Pressable
          onPress={handlePress}
          accessibilityRole="button"
          accessibilityLabel={COPY.common.transactionCard.transactionA11y(tx.merchantName)}
          style={isGPay ? styles.gpayCardInner : styles.cardInner}
          className="active:opacity-80"
        >
          {isGPay ? (
            /* GPay Modern Item Row */
            <View style={styles.primaryRow}>
              {/* Vibrant Circular Avatar with Initial Letter */}
              <View style={[styles.gpayAvatar, { backgroundColor: gpayAvatarBg }]}>
                <Text style={styles.gpayAvatarLetter}>{avatarLetter}</Text>
              </View>

              {/* Merchant Title & Clean Date Subtitle */}
              <View style={styles.metaContainer}>
                <Text style={[styles.gpayMerchantName, { color: colors.textPrimary }]} numberOfLines={1}>
                  {tx.merchantName}
                </Text>
                <Text style={[styles.gpayDateSubtitle, { color: colors.textSecondary }]} numberOfLines={1}>
                  {gpayDateStr}
                  {peerSplitBadgeText ? (
                    <Text
                      style={{
                        color:
                          tx.isSettlement || allPeerSettled
                            ? colors.income
                            : isYouOweAny
                            ? colors.expense
                            : colors.investment,
                        fontWeight: '600',
                      }}
                    >
                      {` • ${peerSplitBadgeText}`}
                    </Text>
                  ) : null}
                </Text>
              </View>

              {/* Amount Display: Green +₹ for Income/Surplus, Clean White for Deducted (No Minus) */}
              <View style={styles.amountContainer}>
                <Text
                  style={[
                    styles.gpayAmountText,
                    isIncome ? styles.gpayIncomeText : [styles.gpayExpenseText, { color: colors.textPrimary }],
                  ]}
                >
                  {hideBalances
                    ? COPY.common.privacy.maskedAmount
                    : isIncome
                    ? `+ ₹${(displayPaise / 100).toLocaleString('en-IN', {
                        minimumFractionDigits: displayPaise % 100 !== 0 ? 2 : 0,
                        maximumFractionDigits: 2,
                      })}`
                    : `₹${(displayPaise / 100).toLocaleString('en-IN', {
                        minimumFractionDigits: displayPaise % 100 !== 0 ? 2 : 0,
                        maximumFractionDigits: 2,
                      })}`}
                </Text>
                {!hideBalances && hasPeerSplit && displayPaise !== tx.amount ? (
                  <Text style={{ color: colors.textMuted, fontSize: 10, fontFamily: 'JetBrainsMono-Regular', marginTop: 1 }}>
                    {COPY.common.transactionCard.ofAmount(
                      `₹${(tx.amount / 100).toLocaleString('en-IN', {
                        minimumFractionDigits: tx.amount % 100 !== 0 ? 2 : 0,
                        maximumFractionDigits: 2,
                      })}`
                    )}
                  </Text>
                ) : null}
              </View>
            </View>
          ) : (
            /* Standard Non-Activity Variant */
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
                <Text style={[styles.merchantName, { color: colors.textPrimary }]} numberOfLines={1}>
                  {tx.merchantName}
                </Text>
                <View style={styles.metaSubRow}>
                  {showCategory && (
                    <Text style={[styles.categoryName, { color: colors.textSecondary }]} numberOfLines={1}>
                      {category?.name || COPY.common.transactionCard.generalCategory}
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
                        {tx.source === 'AUTO_SMS'
                          ? COPY.common.transactionCard.sourceSms
                          : COPY.common.transactionCard.sourceManual}
                      </Text>
                    </View>
                  )}

                  {/* Peer Split Status Pill */}
                  {peerSplitBadgeText && (
                    <View
                      style={{
                        paddingHorizontal: 7,
                        paddingVertical: 2,
                        borderRadius: 10,
                        backgroundColor:
                          tx.isSettlement || allPeerSettled
                            ? colors.incomeBg
                            : isYouOweAny
                            ? colors.expenseBg
                            : colors.investmentBg,
                        borderWidth: 1,
                        borderColor:
                          tx.isSettlement || allPeerSettled
                            ? colors.incomeBorder
                            : isYouOweAny
                            ? colors.expenseBorder
                            : colors.investmentBorder,
                      }}
                    >
                      <Text
                        style={{
                          fontSize: 9,
                          fontWeight: '700',
                          color:
                            tx.isSettlement || allPeerSettled
                              ? colors.income
                              : isYouOweAny
                              ? colors.expense
                              : colors.investment,
                        }}
                      >
                        {tx.isSettlement
                          ? COPY.common.transactionCard.settlementBadge
                          : allPeerSettled
                          ? COPY.common.transactionCard.pillSettled(
                              peerSplits.length > 1
                                ? COPY.common.transactionCard.peopleCount(peerSplits.length)
                                : peerSplits[0].contactName
                            )
                          : isYouOweAny
                          ? COPY.common.transactionCard.pillYouOwe(peerSplits[0].contactName)
                          : COPY.common.transactionCard.pillSplit(
                              peerSplits.length > 1
                                ? COPY.common.transactionCard.peopleCount(peerSplits.length)
                                : peerSplits[0].contactName
                            )}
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
                      <Text style={styles.splitPillText}>
                        {COPY.common.transactionCard.splitToggleCount(tx.splits.length)}
                      </Text>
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
                    isIncome ? styles.incomeText : [styles.expenseText, { color: colors.textPrimary }],
                  ]}
                >
                  {hideBalances
                    ? COPY.common.privacy.maskedAmount
                    : `${isIncome ? '+' : '-'}${formatCurrency(displayPaise)}`}
                </Text>
                {!hideBalances && hasPeerSplit && displayPaise !== tx.amount ? (
                  <Text style={[styles.timestampText, { color: colors.textMuted }]}>
                    {COPY.common.transactionCard.ofAmount(formatCurrency(tx.amount))}
                  </Text>
                ) : (
                  <Text style={[styles.timestampText, { color: colors.textMuted }]}>{timestampStr}</Text>
                )}
              </View>
            </View>
          )}

          {/* Accordion Content for Split Categories */}
          {isAccordionOpen && tx.isSplit && tx.splits && tx.splits.length > 0 && (
            <View style={styles.splitSection}>
              <View style={styles.splitHeaderRow}>
                <Text style={styles.splitHeaderLabel}>{COPY.common.transactionCard.categoryBreakdownHeader}</Text>
                <Text style={styles.splitHeaderLabel}>{COPY.common.transactionCard.allocatedHeader}</Text>
              </View>
              {tx.splits.map((s, idx) => {
                const cat = categories.find((c) => c.id === s.categoryId);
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
                      <Text style={styles.splitCatName}>{cat?.name || COPY.common.transactionCard.categoryFallback}</Text>
                    </View>
                    <Text style={styles.splitAmountText}>
                      {hideBalances ? COPY.common.privacy.maskedShort : formatCurrency(s.amount)}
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
  gpayCardContainer: {
    width: '100%',
    marginBottom: 0,
    overflow: 'hidden',
    position: 'relative',
    backgroundColor: '#020617',
  },
  gpayAnimatedCard: {
    width: '100%',
    backgroundColor: '#020617',
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(51, 65, 85, 0.4)',
  },
  gpayCardInner: {
    paddingVertical: 14,
    paddingHorizontal: 16,
  },
  gpayAvatar: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 14,
    flexShrink: 0,
  },
  gpayAvatarLetter: {
    color: '#ffffff',
    fontSize: 18,
    fontWeight: '700',
    fontFamily: 'Inter-Bold',
  },
  gpayMerchantName: {
    fontSize: 15,
    fontWeight: '600',
    color: '#ffffff',
    letterSpacing: -0.2,
    fontFamily: 'Inter-SemiBold',
  },
  gpayDateSubtitle: {
    fontSize: 12,
    fontWeight: '500',
    color: '#94a3b8',
    marginTop: 2.5,
    fontFamily: 'Inter-Medium',
  },
  gpayAmountText: {
    fontSize: 16,
    fontWeight: '700',
    fontFamily: 'JetBrainsMono-Bold',
    letterSpacing: -0.3,
  },
  gpayIncomeText: {
    color: '#4ade80', // Emerald-400 (GPay vibrant surplus green)
  },
  gpayExpenseText: {
    color: '#ffffff', // Crisp white (GPay deducted)
  },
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
    ...Platform.select({
      ios: {
        shadowColor: '#000000',
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.25,
        shadowRadius: 4,
      },
      android: {
        elevation: 2,
      },
      web: {
        boxShadow: '0 2px 4px rgba(0, 0, 0, 0.25)',
      },
    }),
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
