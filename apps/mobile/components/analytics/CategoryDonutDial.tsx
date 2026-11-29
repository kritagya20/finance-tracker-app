import React, { useState, useMemo } from 'react';
import { View, Text, Pressable, StyleSheet, useWindowDimensions } from 'react-native';
import Svg, { Path, G, Circle, Rect } from 'react-native-svg';
import { ChevronRight, PieChart } from '../icons';
import { useTheme } from '../../context/ThemeContext';
import { Transaction } from '@/domain/models/types';
import { formatAdaptiveCardCurrency } from '@/domain/engine/moneyUtils';
import { CategorySpendDrawer } from './CategorySpendDrawer';

export interface CategorySpendItem {
  id: string;
  name: string;
  total: number;
  colorHex?: string;
  isIncome?: boolean;
}

export interface CategoryDonutDialProps {
  categorySpending: CategorySpendItem[];
  totalExpense: number;
  transactions?: Transaction[];
  periodLabel?: string;
  hideBalances?: boolean;
  categoryDeltas?: Map<string, { deltaAmount: number; deltaPercent: number; isIncrease: boolean; isNew?: boolean }>;
  selectedCategoryId?: string | null;
  onSelectCategory?: (id: string | null) => void;
  onSelectTransaction?: (tx: Transaction) => void;
  onEditTransaction?: (tx: Transaction) => void;
  onDeleteTransaction?: (id: string) => void;
}

const REFERENCE_PALETTE = [
  '#f43f5e', // Coral / Rose
  '#8b5cf6', // Violet / Purple
  '#38bdf8', // Sky / Cyan
  '#f59e0b', // Amber / Orange
];

interface DonutArcPath {
  id: string;
  ids?: string[]; // Multiple IDs for 'Other' group
  name: string;
  total: number;
  percent: number;
  color: string;
  d: string;
  dx: number;
  dy: number;
}

/**
 * Generates an SVG path for a true 2D annular sector (donut wedge)
 * with circular outer/inner arcs, straight radial divider cuts,
 * and smooth corner fillets on all four corners.
 */
function describeAnnularSector({
  cx,
  cy,
  r,
  R,
  a1,
  a2,
  rc = 5,
}: {
  cx: number;
  cy: number;
  r: number;
  R: number;
  a1: number;
  a2: number;
  rc?: number;
}): string {
  const span = a2 - a1;
  if (span <= 0.001) return '';

  const maxRc = Math.min(rc, (R - r) / 2.2, (r * span) / 3.2);
  const effectiveRc = Math.max(0.5, maxRc);

  const dThetaOuter = Math.asin(effectiveRc / (R - effectiveRc));
  const dThetaInner = Math.asin(effectiveRc / (r + effectiveRc));

  const dRadOuter = (R - effectiveRc) * Math.cos(dThetaOuter);
  const dRadInner = (r + effectiveRc) * Math.cos(dThetaInner);

  const toCartesian = (angle: number, radius: number) => ({
    x: cx + radius * Math.sin(angle),
    y: cy - radius * Math.cos(angle),
  });

  const pOuterStart = toCartesian(a1 + dThetaOuter, R);
  const pOuterEnd = toCartesian(a2 - dThetaOuter, R);
  const pRadOuterEnd = toCartesian(a2, dRadOuter);
  const pRadInnerEnd = toCartesian(a2, dRadInner);
  const pInnerEnd = toCartesian(a2 - dThetaInner, r);
  const pInnerStart = toCartesian(a1 + dThetaInner, r);
  const pRadInnerStart = toCartesian(a1, dRadInner);
  const pRadOuterStart = toCartesian(a1, dRadOuter);

  const largeArcOuter = a2 - dThetaOuter - (a1 + dThetaOuter) > Math.PI ? 1 : 0;
  const largeArcInner = a2 - dThetaInner - (a1 + dThetaInner) > Math.PI ? 1 : 0;

  return [
    `M ${pOuterStart.x.toFixed(2)} ${pOuterStart.y.toFixed(2)}`,
    `A ${R} ${R} 0 ${largeArcOuter} 1 ${pOuterEnd.x.toFixed(2)} ${pOuterEnd.y.toFixed(2)}`,
    `A ${effectiveRc.toFixed(2)} ${effectiveRc.toFixed(2)} 0 0 1 ${pRadOuterEnd.x.toFixed(2)} ${pRadOuterEnd.y.toFixed(2)}`,
    `L ${pRadInnerEnd.x.toFixed(2)} ${pRadInnerEnd.y.toFixed(2)}`,
    `A ${effectiveRc.toFixed(2)} ${effectiveRc.toFixed(2)} 0 0 1 ${pInnerEnd.x.toFixed(2)} ${pInnerEnd.y.toFixed(2)}`,
    `A ${r} ${r} 0 ${largeArcInner} 0 ${pInnerStart.x.toFixed(2)} ${pInnerStart.y.toFixed(2)}`,
    `A ${effectiveRc.toFixed(2)} ${effectiveRc.toFixed(2)} 0 0 1 ${pRadInnerStart.x.toFixed(2)} ${pRadInnerStart.y.toFixed(2)}`,
    `L ${pRadOuterStart.x.toFixed(2)} ${pRadOuterStart.y.toFixed(2)}`,
    `A ${effectiveRc.toFixed(2)} ${effectiveRc.toFixed(2)} 0 0 1 ${pOuterStart.x.toFixed(2)} ${pOuterStart.y.toFixed(2)}`,
    'Z',
  ].join(' ');
}

export const CategoryDonutDial: React.FC<CategoryDonutDialProps> = ({
  categorySpending,
  totalExpense,
  transactions = [],
  periodLabel = 'Sep 2026',
  hideBalances = false,
  categoryDeltas,
  selectedCategoryId,
  onSelectCategory,
  onSelectTransaction,
  onEditTransaction,
  onDeleteTransaction,
}) => {
  const { colors, isDark } = useTheme();
  const { width: windowWidth } = useWindowDimensions();
  const [internalSelectedId, setInternalSelectedId] = useState<string | null>(null);

  const selectedId = selectedCategoryId !== undefined ? selectedCategoryId : internalSelectedId;
  const setSelectedId = (id: string | null) => {
    if (onSelectCategory) {
      onSelectCategory(id);
    }
    setInternalSelectedId(id);
  };
  const [drawerCategory, setDrawerCategory] = useState<DonutArcPath | null>(null);

  // Responsive chart sizing based on screen width
  const chartSize = useMemo(() => {
    // 16px screen padding on each side (32px) + 18px card padding on each side (36px) = 68px
    const availableWidth = windowWidth - 72;
    return Math.max(200, Math.min(availableWidth, 220));
  }, [windowWidth]);

  const otherCategoryIds = useMemo(() => {
    const active = categorySpending.filter((c) => c.total > 0 && !c.isIncome);
    if (active.length <= 4) return [];
    return active.slice(3).map((c) => c.id);
  }, [categorySpending]);

  const { arcs, primaryCategories, innerRadius } = useMemo(() => {
    const active = categorySpending.filter((c) => c.total > 0 && !c.isIncome);
    if (active.length === 0 || totalExpense === 0) {
      return { arcs: [], primaryCategories: [], innerRadius: 0 };
    }

    const items: Array<{ id: string; ids?: string[]; name: string; total: number; color: string }> = [];

    if (active.length <= 4) {
      active.forEach((cat, idx) => {
        items.push({
          id: cat.id,
          name: cat.name,
          total: cat.total,
          color: cat.colorHex || REFERENCE_PALETTE[idx % REFERENCE_PALETTE.length],
        });
      });
    } else {
      active.slice(0, 3).forEach((cat, idx) => {
        items.push({
          id: cat.id,
          name: cat.name,
          total: cat.total,
          color: cat.colorHex || REFERENCE_PALETTE[idx],
        });
      });

      const remaining = active.slice(3);
      const otherTotal = remaining.reduce((sum, c) => sum + c.total, 0);
      items.push({
        id: 'other',
        ids: remaining.map((c) => c.id),
        name: 'Other',
        total: otherTotal,
        color: REFERENCE_PALETTE[3],
      });
    }

    const cx = chartSize / 2;
    const cy = chartSize / 2;
    // Clearance margin for pop-out displacement so sector is never clipped
    const margin = 12;
    const R = Math.round(cx - margin);
    const ringThickness = Math.round(R * 0.36);
    const r = R - ringThickness;
    const gapRad = items.length > 1 ? 0.04 : 0;

    let currentAngle = 0;
    const arcList: DonutArcPath[] = [];

    // Calculate sum of active chart items to guarantee complete 360-degree circle
    const chartTotal = items.reduce((sum, item) => sum + item.total, 0);
    const effectiveTotal = chartTotal > 0 ? chartTotal : totalExpense;

    items.forEach((item) => {
      const sliceFraction = effectiveTotal > 0 ? item.total / effectiveTotal : 0;
      const sliceAngle = sliceFraction * (2 * Math.PI);
      const effectiveGap = Math.min(gapRad, sliceAngle * 0.3);
      const a1 = currentAngle + effectiveGap / 2;
      const a2 = currentAngle + sliceAngle - effectiveGap / 2;

      const pathString = describeAnnularSector({ cx, cy, r, R, a1, a2, rc: 2.5 });
      const midAngle = (a1 + a2) / 2;

      // Pop-out radial displacement vector
      const displaceDist = 6;
      const dx = Math.sin(midAngle) * displaceDist;
      const dy = -Math.cos(midAngle) * displaceDist;

      arcList.push({
        id: item.id,
        ids: item.ids,
        name: item.name,
        total: item.total,
        percent: Math.round(sliceFraction * 100),
        color: item.color,
        d: pathString,
        dx,
        dy,
      });

      currentAngle += sliceAngle;
    });

    return { arcs: arcList, primaryCategories: items, innerRadius: r };
  }, [categorySpending, totalExpense, chartSize]);

  const activeArc = useMemo(() => {
    return arcs.find((a) => a.id === selectedId) || null;
  }, [arcs, selectedId]);

  const chartTotal = useMemo(() => {
    return arcs.reduce((sum, a) => sum + a.total, 0);
  }, [arcs]);

  const displayTotal = totalExpense > 0 ? totalExpense : chartTotal;

  const formattedTotal = hideBalances
    ? '••••••'
    : formatAdaptiveCardCurrency(displayTotal, true, undefined, true);

  if (categorySpending.length === 0 || totalExpense === 0) {
    return (
      <View style={[styles.cardContainer, { backgroundColor: colors.bgCard, borderColor: colors.border }]}>
        <View style={styles.cardHeader}>
          <View style={styles.headerTitleRow}>
            <View style={[styles.headerIconWrapper, { backgroundColor: colors.primaryBg }]}>
              <PieChart size={16} color={colors.primaryLight || colors.primary} />
            </View>
            <Text style={[styles.cardTitle, { color: colors.textPrimary }]}>Category Breakdown</Text>
          </View>
        </View>
        <Text style={[styles.emptyText, { color: colors.textSecondary }]}>No categorized expenses in this period.</Text>
      </View>
    );
  }

  return (
    <>
      <Pressable
      style={[styles.cardContainer, { backgroundColor: colors.bgCard, borderColor: colors.border }]}
      onPress={() => {
        if (selectedId) setSelectedId(null);
      }}
      disabled={!selectedId}
    >
      {/* Header */}
      <View style={styles.cardHeader}>
        <View style={styles.headerTitleRow}>
          <View style={[styles.headerIconWrapper, { backgroundColor: colors.primaryBg }]}>
            <PieChart size={16} color={colors.primaryLight || colors.primary} />
          </View>
          <Text style={[styles.cardTitle, { color: colors.textPrimary }]}>Category Breakdown</Text>
        </View>
        <Text style={[styles.headerBadge, { backgroundColor: colors.bgApp, borderColor: colors.border, color: colors.textSecondary }]}>
          {periodLabel}
        </Text>
      </View>

      {/* 2D Donut Dial with Interactive Pop-Out Geometry */}
      <View style={[styles.dialCanvasContainer, { width: chartSize, height: chartSize }]}>
        <Svg width={chartSize} height={chartSize} viewBox={`0 0 ${chartSize} ${chartSize}`}>
          {selectedId ? (
            <Rect
              x={0}
              y={0}
              width={chartSize}
              height={chartSize}
              fill="transparent"
              onPress={() => setSelectedId(null)}
            />
          ) : null}
          <G>
            {arcs.map((arc) => {
              const isSelected = selectedId === arc.id;
              const transform = isSelected ? `translate(${arc.dx}, ${arc.dy})` : undefined;

              return (
                <Path
                  key={arc.id}
                  d={arc.d}
                  fill={arc.color}
                  opacity={selectedId ? (isSelected ? 1 : 0.45) : 0.95}
                  transform={transform}
                  onPress={() => setSelectedId(selectedId === arc.id ? null : arc.id)}
                />
              );
            })}
          </G>
        </Svg>

        {/* Transparent tap target in center hole to clear selection */}
        {selectedId && innerRadius > 0 ? (
          <Pressable
            style={[
              styles.centerTouchTarget,
              {
                width: innerRadius * 2,
                height: innerRadius * 2,
                borderRadius: innerRadius,
              },
            ]}
            onPress={() => setSelectedId(null)}
          />
        ) : null}
      </View>

      {/* Total Outflow Heading & Summary Bar (Heading for both graph and table) */}
      <Pressable
        style={styles.outflowHeaderContainer}
        onPress={() => {
          if (selectedId) setSelectedId(null);
        }}
        disabled={!selectedId}
      >
        <View style={styles.outflowHeaderLeft}>
          <Text style={[styles.outflowHeadingTitle, { color: colors.textSecondary }]}>
            TOTAL OUTFLOW
          </Text>
          <Text style={[styles.outflowHeadingSubtitle, { color: colors.textMuted }]}>
            {activeArc ? `${activeArc.name} • ${activeArc.percent}% of total` : `${arcs.length} categories`}
          </Text>
        </View>

        <View style={styles.outflowHeaderRight}>
          <Text
            style={[
              styles.outflowHeadingAmount,
              { color: activeArc ? activeArc.color : colors.textPrimary },
            ]}
          >
            {hideBalances
              ? activeArc
                ? `${activeArc.percent}%`
                : '100% Outflow'
              : activeArc
                ? formatAdaptiveCardCurrency(activeArc.total, true, undefined, true)
                : formattedTotal}
          </Text>
        </View>
      </Pressable>

      {/* Category List Rows with Percentage Pills & MoM Deltas */}
      <View style={[styles.categoryRowsContainer, { backgroundColor: colors.bgApp, borderColor: colors.border }]}>
        {arcs.map((arc, idx) => {
          const isSelected = selectedId === arc.id;
          const isLast = idx === arcs.length - 1;

          return (
            <Pressable
              key={arc.id}
              style={[
                styles.categoryRow,
                isLast && { borderBottomWidth: 0 },
                { borderBottomColor: colors.borderDivider || colors.border },
                isSelected && { backgroundColor: isDark ? 'rgba(139, 92, 246, 0.15)' : 'rgba(124, 58, 237, 0.08)' },
              ]}
              onPress={() => {
                if (selectedId === arc.id) {
                  setSelectedId(null);
                } else {
                  setSelectedId(arc.id);
                  setDrawerCategory(arc);
                }
              }}
            >
              {/* Left Column: Color Dot + Category Name */}
              <View style={styles.categoryLeft}>
                <View style={[styles.colorDot, { backgroundColor: arc.color }]} />
                <Text style={[styles.categoryRowName, { color: colors.textPrimary }]}>{arc.name}</Text>
              </View>

              {/* Right Column: Amount + Percent Pill + Chevron */}
              <View style={styles.categoryRight}>
                <Text style={[styles.categoryRowAmount, { color: colors.textPrimary }]}>
                  {hideBalances ? '••••••' : formatAdaptiveCardCurrency(arc.total, true, undefined, true)}
                </Text>
                <View style={[styles.percentagePill, { backgroundColor: colors.bgCard, borderColor: colors.border, borderWidth: 1 }]}>
                  <Text style={[styles.percentagePillText, { color: colors.textSecondary }]}>{arc.percent}%</Text>
                </View>
                <ChevronRight size={14} color={colors.textMuted} />
              </View>
            </Pressable>
          );
        })}
      </View>
    </Pressable>

    {/* Drill-down Drawer for Clicked Category */}
    {drawerCategory && (
      <CategorySpendDrawer
        visible={!!drawerCategory}
        onClose={() => setDrawerCategory(null)}
        categoryId={drawerCategory.ids || drawerCategory.id}
        categoryName={drawerCategory.name}
        categoryColor={drawerCategory.color}
        totalSpent={drawerCategory.total}
        periodLabel={periodLabel}
        transactions={transactions}
        hideBalances={hideBalances}
        onSelectTransaction={onSelectTransaction}
        onEditTransaction={onEditTransaction}
        onDeleteTransaction={onDeleteTransaction}
      />
    )}
  </>
  );
};

const styles = StyleSheet.create({
  cardContainer: {
    backgroundColor: 'rgba(15, 23, 42, 0.75)',
    borderRadius: 24,
    borderWidth: 1,
    borderColor: 'rgba(30, 41, 59, 0.7)',
    padding: 18,
    marginVertical: 8,
  },
  cardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 8,
  },
  headerTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  headerIconWrapper: {
    width: 28,
    height: 28,
    borderRadius: 8,
    backgroundColor: 'rgba(139, 92, 246, 0.15)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  cardTitle: {
    color: '#f8fafc',
    fontSize: 15,
    fontWeight: '700',
    letterSpacing: -0.3,
  },
  headerBadge: {
    color: '#94a3b8',
    fontSize: 11,
    fontFamily: 'JetBrainsMono-Bold',
    backgroundColor: '#020617',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#1e293b',
  },
  emptyText: {
    color: '#64748b',
    fontSize: 13,
    textAlign: 'center',
    marginVertical: 24,
  },
  dialCanvasContainer: {
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
    alignSelf: 'center',
    marginTop: 8,
    marginBottom: 4,
  },
  centerTouchTarget: {
    position: 'absolute',
  },
  outflowHeaderContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 10,
    marginBottom: 8,
    paddingHorizontal: 4,
  },
  outflowHeaderLeft: {
    flex: 1,
  },
  outflowHeadingTitle: {
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 0.8,
    textTransform: 'uppercase',
  },
  outflowHeadingSubtitle: {
    fontSize: 12,
    marginTop: 2,
  },
  outflowHeaderRight: {
    alignItems: 'flex-end',
    gap: 4,
  },
  outflowHeadingAmount: {
    fontSize: 20,
    fontWeight: '700',
    fontFamily: 'JetBrainsMono-Bold',
  },
  categoryRowsContainer: {
    backgroundColor: 'rgba(2, 6, 23, 0.45)',
    borderRadius: 18,
    borderWidth: 1,
    borderColor: 'rgba(30, 41, 59, 0.6)',
    overflow: 'hidden',
    marginTop: 10,
  },
  categoryRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(30, 41, 59, 0.45)',
  },
  categoryRowSelected: {
    backgroundColor: 'rgba(139, 92, 246, 0.15)',
  },
  categoryLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    flex: 1,
  },
  colorDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
  },
  categoryRowName: {
    color: '#f8fafc',
    fontSize: 13,
    fontWeight: '600',
  },
  categoryRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  categoryRowAmount: {
    color: '#f8fafc',
    fontSize: 13,
    fontWeight: '700',
    fontFamily: 'JetBrainsMono-Bold',
  },
  percentagePill: {
    backgroundColor: '#1e293b',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 6,
  },
  percentagePillText: {
    color: '#94a3b8',
    fontSize: 11,
    fontFamily: 'JetBrainsMono-Bold',
  },
});
