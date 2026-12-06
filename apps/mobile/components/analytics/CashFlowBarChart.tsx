import React, { useState, useMemo } from 'react';
import { View, Text, ScrollView, StyleSheet } from 'react-native';
import Svg, { Rect, G, Line, Text as SvgText } from 'react-native-svg';
import { BarChart3 } from '../icons';
import { IntegerMoney } from '@/domain/models/types';
import { formatAdaptiveCardCurrency } from '@/domain/engine/moneyUtils';
import { COPY } from '@/constants/copy';
import { useTheme } from '../../context/ThemeContext';

export interface MonthlyCashFlowPoint {
  label: string;
  fullLabel?: string;
  income: IntegerMoney;
  expense: IntegerMoney;
}

interface CashFlowBarChartProps {
  data: MonthlyCashFlowPoint[];
  hideBalances?: boolean;
  timeframeLabel?: string;
  subtitle?: string;
}

const getPeriodTitle = (item: MonthlyCashFlowPoint): string => {
  if (!item) return '';
  if (!item.fullLabel) return item.label;

  const parts = item.fullLabel.split(' – ');
  if (parts.length === 2) {
    const [start, end] = parts;
    const [sD, sM, sY] = start.split('-');
    const [eD, eM, eY] = end.split('-');
    if (sM && eM && sY) {
      const monthNames = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
      const fullMonthNames = [
        'January', 'February', 'March', 'April', 'May', 'June',
        'July', 'August', 'September', 'October', 'November', 'December',
      ];
      const sMIdx = parseInt(sM, 10) - 1;
      const eMIdx = parseInt(eM, 10) - 1;

      // Full calendar month (e.g. 01-12-2026 – 31-12-2026)
      if (sM === eM && sY === eY && sD === '01') {
        const fullMName = fullMonthNames[sMIdx] || monthNames[sMIdx] || sM;
        return `${fullMName} ${sY}`;
      }

      // Multi-day / multi-week range
      const sMName = monthNames[sMIdx] || sM;
      const eMName = monthNames[eMIdx] || eM;
      const prefix = item.label ? `${item.label} • ` : '';
      if (sM === eM) {
        return `${prefix}${sD} – ${eD} ${sMName} ${sY}`;
      }
      return `${prefix}${sD} ${sMName} – ${eD} ${eMName} ${eY}`;
    }
  } else {
    // Single date (e.g. 29-11-2026)
    const [d, m, y] = item.fullLabel.split('-');
    if (m && y) {
      const monthNames = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
      const mIdx = parseInt(m, 10) - 1;
      const mName = monthNames[mIdx] || m;
      const prefix = item.label ? `${item.label} • ` : '';
      return `${prefix}${d} ${mName} ${y}`;
    }
  }

  return item.fullLabel;
};

export const CashFlowBarChart: React.FC<CashFlowBarChartProps> = ({
  data,
  hideBalances = false,
  timeframeLabel = COPY.analytics.cashFlow.defaultTitle,
  subtitle = COPY.analytics.cashFlow.defaultSubtitle,
}) => {
  const { colors, isDark } = useTheme();
  const [activeIdx, setActiveIdx] = useState<number | null>(null);
  const [containerWidth, setContainerWidth] = useState(0);

  if (!data || data.length === 0) {
    return null;
  }

  const maxBarValue = Math.max(
    ...data.map((d) => Math.max(d.income, d.expense)),
    100000 // ₹1,000 in paise minimum baseline
  );

  // Default to the last period with non-zero activity, or the last period
  const defaultIdx = useMemo(() => {
    for (let i = data.length - 1; i >= 0; i--) {
      if (data[i].income > 0 || data[i].expense > 0) return i;
    }
    return data.length - 1;
  }, [data]);

  const currentIdx = activeIdx !== null && activeIdx < data.length
    ? activeIdx
    : defaultIdx;

  const activeItem = data[currentIdx] || data[0];
  const activeNet = activeItem.income - activeItem.expense;
  const isNetPositive = activeNet >= 0;

  // Chart layout dimensions
  const chartHeight = 160;
  const maxBarHeight = chartHeight - 16;
  const barWidth = 14;
  const barSpacing = 4;
  const groupWidth = barWidth * 2 + barSpacing;

  const chartInnerWidth = containerWidth > 40 ? containerWidth - 36 : 320;
  const groupSpacing = data.length <= 7
    ? Math.max(52, Math.floor(chartInnerWidth / data.length))
    : 52;
  const totalChartWidth = Math.max(chartInnerWidth, data.length * groupSpacing);

  return (
    <View
      style={[styles.cardContainer, { backgroundColor: colors.bgCard, borderColor: colors.border }]}
      onLayout={(e) => setContainerWidth(e.nativeEvent.layout.width)}
    >
      {/* Header */}
      <View style={styles.cardHeader}>
        <View style={styles.headerTitleRow}>
          <View style={[styles.headerIconWrapper, { backgroundColor: colors.primaryBg }]}>
            <BarChart3 size={16} color={colors.primaryLight || colors.primary} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={[styles.cardTitle, { color: colors.textPrimary }]}>{timeframeLabel}</Text>
            <Text style={[styles.cardSubtitle, { color: colors.textSecondary }]} numberOfLines={1}>
              {subtitle}
            </Text>
          </View>
        </View>
      </View>

      {/* Legend */}
      <View style={[styles.inspectionHeader, { borderBottomColor: colors.borderDivider || colors.border }]}>
        <View style={styles.legendRow}>
          <View style={styles.legendItem}>
            <View style={[styles.legendDot, { backgroundColor: '#10b981' }]} />
            <Text style={[styles.legendText, { color: colors.textSecondary }]}>{COPY.analytics.cashFlow.inflowLegend}</Text>
          </View>
          <View style={styles.legendItem}>
            <View style={[styles.legendDot, { backgroundColor: '#f43f5e' }]} />
            <Text style={[styles.legendText, { color: colors.textSecondary }]}>{COPY.analytics.cashFlow.outflowLegend}</Text>
          </View>
        </View>
      </View>

      {/* Bar Chart Canvas with Horizontal Scroll if needed */}
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        scrollEnabled={totalChartWidth > chartInnerWidth}
        style={styles.scrollWrapper}
      >
        <View style={{ width: totalChartWidth, height: chartHeight + 36 }}>
          <Svg width={totalChartWidth} height={chartHeight + 36}>
            {/* Midline guideline */}
            <Line
              x1={8}
              y1={chartHeight * 0.5}
              x2={totalChartWidth - 8}
              y2={chartHeight * 0.5}
              stroke={colors.border}
              strokeWidth={1}
              strokeDasharray="4,4"
              opacity={0.35}
            />

            {/* Baseline */}
            <Line
              x1={8}
              y1={chartHeight}
              x2={totalChartWidth - 8}
              y2={chartHeight}
              stroke={colors.border}
              strokeWidth={1}
            />

            {data.map((item, idx) => {
              const slotX = idx * groupSpacing;
              const groupX = slotX + (groupSpacing - groupWidth) / 2;
              const isHovered = currentIdx === idx;

              const incomeH = item.income > 0
                ? Math.max(8, Math.round((item.income / maxBarValue) * maxBarHeight))
                : 0;
              const expenseH = item.expense > 0
                ? Math.max(8, Math.round((item.expense / maxBarValue) * maxBarHeight))
                : 0;

              return (
                <G key={item.label + idx}>
                  {/* Column selection background highlight */}
                  {isHovered && (
                    <Rect
                      x={slotX + 4}
                      y={4}
                      width={groupSpacing - 8}
                      height={chartHeight - 4}
                      rx={8}
                      fill={isDark ? 'rgba(255, 255, 255, 0.06)' : 'rgba(0, 0, 0, 0.04)'}
                    />
                  )}

                  {/* Income Bar (Green) */}
                  {incomeH > 0 ? (
                    <Rect
                      x={groupX}
                      y={chartHeight - incomeH}
                      width={barWidth}
                      height={incomeH}
                      rx={4}
                      fill="#10b981"
                      opacity={isHovered ? 1 : 0.45}
                    />
                  ) : (
                    <Rect
                      x={groupX}
                      y={chartHeight - 2}
                      width={barWidth}
                      height={2}
                      rx={1}
                      fill="#10b981"
                      opacity={isHovered ? 0.6 : 0.2}
                    />
                  )}

                  {/* Expense Bar (Rose) */}
                  {expenseH > 0 ? (
                    <Rect
                      x={groupX + barWidth + barSpacing}
                      y={chartHeight - expenseH}
                      width={barWidth}
                      height={expenseH}
                      rx={4}
                      fill="#f43f5e"
                      opacity={isHovered ? 1 : 0.45}
                    />
                  ) : (
                    <Rect
                      x={groupX + barWidth + barSpacing}
                      y={chartHeight - 2}
                      width={barWidth}
                      height={2}
                      rx={1}
                      fill="#f43f5e"
                      opacity={isHovered ? 0.6 : 0.2}
                    />
                  )}

                  {/* X-axis Label */}
                  <SvgText
                    x={groupX + groupWidth / 2}
                    y={chartHeight + 20}
                    fill={isHovered ? (isDark ? '#ffffff' : colors.primary) : colors.textMuted}
                    fontSize={11}
                    fontFamily="JetBrainsMono-Bold"
                    fontWeight={isHovered ? '700' : '500'}
                    textAnchor="middle"
                  >
                    {item.label}
                  </SvgText>

                  {/* Full column tap target */}
                  <Rect
                    x={slotX}
                    y={0}
                    width={groupSpacing}
                    height={chartHeight + 36}
                    fill="transparent"
                    onPress={() => setActiveIdx(idx)}
                  />
                </G>
              );
            })}
          </Svg>
        </View>
      </ScrollView>

      {/* Active Period Readout Card */}
      <View style={[styles.activeReadoutCard, { backgroundColor: colors.bgApp, borderColor: colors.border }]}>
        {/* Readout Header: Period Title & Surplus/Deficit Status */}
        <View style={styles.readoutHeaderRow}>
          <View style={styles.periodTitleRow}>
            <View style={[styles.periodDot, { backgroundColor: colors.primary }]} />
            <Text style={[styles.activePeriodLabel, { color: colors.textPrimary }]} numberOfLines={1}>
              {getPeriodTitle(activeItem)}
            </Text>
          </View>

          <View
            style={[
              styles.statusBadge,
              {
                backgroundColor:
                  activeNet > 0
                    ? 'rgba(16, 185, 129, 0.12)'
                    : activeNet < 0
                    ? 'rgba(244, 63, 94, 0.12)'
                    : 'rgba(148, 163, 184, 0.12)',
                borderColor:
                  activeNet > 0
                    ? 'rgba(16, 185, 129, 0.28)'
                    : activeNet < 0
                    ? 'rgba(244, 63, 94, 0.28)'
                    : 'rgba(148, 163, 184, 0.28)',
              },
            ]}
          >
            <Text
              style={[
                styles.statusBadgeText,
                {
                  color:
                    activeNet > 0
                      ? '#10b981'
                      : activeNet < 0
                      ? '#f43f5e'
                      : colors.textSecondary,
                },
              ]}
            >
              {activeNet > 0
                ? COPY.analytics.cashFlow.surplusBadge
                : activeNet < 0
                ? COPY.analytics.cashFlow.deficitBadge
                : COPY.analytics.cashFlow.balancedBadge}
            </Text>
          </View>
        </View>

        {/* 3 Metric Columns: Inflow | Outflow | Net Flow */}
        <View style={[styles.metricsGrid, { borderTopColor: colors.borderDivider || colors.border }]}>
          {/* Column 1: Inflow */}
          <View style={styles.metricCol}>
            <View style={styles.metricLabelRow}>
              <View style={[styles.legendMiniDot, { backgroundColor: '#10b981' }]} />
              <Text style={[styles.metricLabel, { color: colors.textSecondary }]}>{COPY.analytics.cashFlow.inflowCol}</Text>
            </View>
            <Text
              style={[styles.metricValue, { color: colors.income }]}
              numberOfLines={1}
            >
              {hideBalances ? '100%' : formatAdaptiveCardCurrency(activeItem.income, true, undefined, true)}
            </Text>
          </View>

          <View style={[styles.metricDivider, { backgroundColor: colors.borderDivider || colors.border }]} />

          {/* Column 2: Outflow */}
          <View style={styles.metricCol}>
            <View style={styles.metricLabelRow}>
              <View style={[styles.legendMiniDot, { backgroundColor: '#f43f5e' }]} />
              <Text style={[styles.metricLabel, { color: colors.textSecondary }]}>{COPY.analytics.cashFlow.outflowCol}</Text>
            </View>
            <Text
              style={[styles.metricValue, { color: colors.expense }]}
              numberOfLines={1}
            >
              {hideBalances
                ? `${activeItem.income > 0 ? Math.round((activeItem.expense / activeItem.income) * 100) : 0}%`
                : formatAdaptiveCardCurrency(activeItem.expense, true, undefined, true)}
            </Text>
          </View>

          <View style={[styles.metricDivider, { backgroundColor: colors.borderDivider || colors.border }]} />

          {/* Column 3: Net Flow */}
          <View style={styles.metricCol}>
            <View style={styles.metricLabelRow}>
              <Text style={[styles.metricLabel, { color: colors.textSecondary }]}>{COPY.analytics.cashFlow.netFlowCol}</Text>
            </View>
            <Text
              style={[
                styles.metricValue,
                { color: activeNet >= 0 ? colors.income : colors.expense },
              ]}
              numberOfLines={1}
            >
              {hideBalances
                ? activeItem.income > 0
                  ? `${activeNet >= 0 ? '+' : ''}${Math.round((activeNet / activeItem.income) * 100)}%`
                  : '0%'
                : `${activeNet > 0 ? '+' : activeNet < 0 ? '-' : ''}${formatAdaptiveCardCurrency(Math.abs(activeNet), true, undefined, true)}`}
            </Text>
          </View>
        </View>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  cardContainer: {
    backgroundColor: '#0f172a',
    borderRadius: 24,
    borderWidth: 1,
    borderColor: '#1e293b',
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
    gap: 10,
    flex: 1,
  },
  headerIconWrapper: {
    width: 32,
    height: 32,
    borderRadius: 10,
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
  cardSubtitle: {
    color: '#94a3b8',
    fontSize: 11,
    marginTop: 1,
  },
  inspectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: '#1e293b',
    marginBottom: 8,
  },
  legendRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
  },
  legendItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  legendDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  legendText: {
    color: '#94a3b8',
    fontSize: 11,
    fontFamily: 'JetBrainsMono-Bold',
  },
  scrollWrapper: {
    marginVertical: 4,
  },
  activeReadoutCard: {
    backgroundColor: '#020617',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#1e293b',
    padding: 12,
    marginTop: 10,
  },
  readoutHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 10,
  },
  periodTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    flex: 1,
    marginRight: 8,
  },
  periodDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  activePeriodLabel: {
    fontSize: 13,
    fontWeight: '700',
    fontFamily: 'Inter-SemiBold',
    letterSpacing: -0.2,
  },
  statusBadge: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 8,
    borderWidth: 1,
  },
  statusBadgeText: {
    fontSize: 11,
    fontFamily: 'JetBrainsMono-Bold',
    fontWeight: '700',
  },
  metricsGrid: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: 10,
    borderTopWidth: 1,
  },
  metricCol: {
    flex: 1,
    alignItems: 'center',
  },
  metricLabelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    marginBottom: 3,
  },
  legendMiniDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  metricLabel: {
    fontSize: 10,
    fontWeight: '600',
    fontFamily: 'Inter-SemiBold',
    letterSpacing: 0.5,
  },
  metricValue: {
    fontSize: 14,
    fontWeight: '700',
    fontFamily: 'JetBrainsMono-Bold',
  },
  metricDivider: {
    width: 1,
    height: 26,
  },
});
