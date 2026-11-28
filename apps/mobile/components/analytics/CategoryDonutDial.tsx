import React, { useState, useMemo } from 'react';
import { View, Text, Pressable, StyleSheet } from 'react-native';
import Svg, { Path, G, Circle } from 'react-native-svg';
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
  onSelectTransaction,
  onEditTransaction,
  onDeleteTransaction,
}) => {
  const { colors, isDark } = useTheme();
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [drawerCategory, setDrawerCategory] = useState<DonutArcPath | null>(null);

  const otherCategoryIds = useMemo(() => {
    const active = categorySpending.filter((c) => c.total > 0 && !c.isIncome);
    if (active.length <= 4) return [];
    return active.slice(3).map((c) => c.id);
  }, [categorySpending]);

  const { arcs, primaryCategories } = useMemo(() => {
    const active = categorySpending.filter((c) => c.total > 0 && !c.isIncome);
    if (active.length === 0 || totalExpense === 0) {
      return { arcs: [], primaryCategories: [] };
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

    const cx = 95;
    const cy = 95;
    const r = 54;
    const R = 86;
    const gapRad = 0.045;

    let currentAngle = 0;
    const arcList: DonutArcPath[] = [];

    items.forEach((item) => {
      const sliceFraction = item.total / totalExpense;
      const sliceAngle = sliceFraction * (2 * Math.PI);
      const a1 = currentAngle + gapRad / 2;
      const a2 = currentAngle + sliceAngle - gapRad / 2;

      const pathString = describeAnnularSector({ cx, cy, r, R, a1, a2, rc: 5 });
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

    return { arcs: arcList, primaryCategories: items };
  }, [categorySpending, totalExpense]);

  const activeArc = useMemo(() => {
    return arcs.find((a) => a.id === selectedId) || null;
  }, [arcs, selectedId]);

  const formattedTotal = hideBalances
    ? '••••••'
    : formatAdaptiveCardCurrency(totalExpense, true, undefined, true);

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
    <View style={[styles.cardContainer, { backgroundColor: colors.bgCard, borderColor: colors.border }]}>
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
      <View style={styles.dialCanvasContainer}>
        <Svg width={190} height={190} viewBox="0 0 190 190">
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

        {/* Center Spotlight Readout */}
        <Pressable
          style={[
            styles.centerSpotlight,
            { backgroundColor: isDark ? '#020617' : '#ffffff', borderColor: colors.border },
          ]}
          onPress={() => setSelectedId(null)}
        >
          {activeArc ? (
            <View style={styles.centerContent}>
              <View style={[styles.centerColorPill, { backgroundColor: activeArc.color }]}>
                <Text style={styles.centerPillText}>{activeArc.percent}%</Text>
              </View>
              <Text style={[styles.centerCategoryName, { color: colors.textPrimary }]} numberOfLines={1}>
                {activeArc.name}
              </Text>
              <Text style={[styles.centerAmount, { color: colors.primaryLight || colors.primary }]}>
                {hideBalances ? '••••' : formatAdaptiveCardCurrency(activeArc.total, true, undefined, true)}
              </Text>
            </View>
          ) : (
            <View style={styles.centerContent}>
              <Text style={[styles.centerOutflowLabel, { color: colors.textSecondary }]}>TOTAL OUTFLOW</Text>
              <Text style={[styles.centerMainAmount, { color: colors.textPrimary }]}>{formattedTotal}</Text>
              <Text style={[styles.centerSubLabel, { color: colors.textMuted }]}>{arcs.length} categories</Text>
            </View>
          )}
        </Pressable>
      </View>

      {/* Category List Rows with Percentage Pills & MoM Deltas */}
      <View style={[styles.categoryRowsContainer, { backgroundColor: colors.bgApp, borderColor: colors.border }]}>
        {arcs.map((arc, idx) => {
          const isSelected = selectedId === arc.id;
          const delta = categoryDeltas?.get(arc.id);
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
                setSelectedId(arc.id);
                setDrawerCategory(arc);
              }}
            >
              {/* Left Column: Color Dot + Category Name */}
              <View style={styles.categoryLeft}>
                <View style={[styles.colorDot, { backgroundColor: arc.color }]} />
                <View>
                  <Text style={[styles.categoryRowName, { color: colors.textPrimary }]}>{arc.name}</Text>
                  {delta && (
                    <Text
                      style={[
                        styles.categoryDeltaText,
                        { color: delta.isIncrease ? colors.expense : colors.income },
                      ]}
                    >
                      {delta.isNew ? 'New this month' : `${delta.isIncrease ? '+' : ''}${delta.deltaPercent}% MoM`}
                    </Text>
                  )}
                </View>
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
    </View>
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
    marginVertical: 12,
  },
  centerSpotlight: {
    position: 'absolute',
    width: 96,
    height: 96,
    borderRadius: 48,
    backgroundColor: '#020617',
    borderWidth: 1,
    borderColor: '#1e293b',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 6,
  },
  centerContent: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  centerOutflowLabel: {
    color: '#64748b',
    fontSize: 9,
    fontWeight: '700',
    letterSpacing: 0.6,
  },
  centerMainAmount: {
    color: '#ffffff',
    fontSize: 15,
    fontWeight: '700',
    fontFamily: 'JetBrainsMono-Bold',
    marginVertical: 2,
  },
  centerSubLabel: {
    color: '#64748b',
    fontSize: 9,
  },
  centerColorPill: {
    paddingHorizontal: 6,
    paddingVertical: 1,
    borderRadius: 6,
    marginBottom: 2,
  },
  centerPillText: {
    color: '#ffffff',
    fontSize: 9,
    fontWeight: '700',
    fontFamily: 'JetBrainsMono-Bold',
  },
  centerCategoryName: {
    color: '#f8fafc',
    fontSize: 11,
    fontWeight: '600',
  },
  centerAmount: {
    color: '#c4b5fd',
    fontSize: 12,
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
  categoryDeltaText: {
    fontSize: 10,
    fontFamily: 'JetBrainsMono-Bold',
    marginTop: 1,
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
