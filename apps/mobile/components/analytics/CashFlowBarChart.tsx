import React, { useState } from 'react';
import { View, Text, Pressable, ScrollView, StyleSheet } from 'react-native';
import Svg, { Rect, G, Line, Text as SvgText } from 'react-native-svg';
import { BarChart3 } from '../icons';
import { IntegerMoney } from '@/domain/models/types';
import { formatAdaptiveCardCurrency } from '@/domain/engine/moneyUtils';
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

export const CashFlowBarChart: React.FC<CashFlowBarChartProps> = ({
  data,
  hideBalances = false,
  timeframeLabel = 'Monthly Cash Flow',
  subtitle = 'Inflow & Outflow Analysis',
}) => {
  const { colors, isDark } = useTheme();
  const [activeIdx, setActiveIdx] = useState<number | null>(null);
  const [viewMode, setViewMode] = useState<'SPLIT' | 'NET'>('SPLIT');

  if (!data || data.length === 0) {
    return null;
  }

  const maxBarValue = Math.max(
    ...data.map((d) => Math.max(d.income, d.expense)),
    100000
  );

  const maxNetValue = Math.max(
    ...data.map((d) => Math.abs(d.income - d.expense)),
    100000
  );

  const defaultIdx = data.findIndex((d) => d.income > 0 || d.expense > 0);
  const currentIdx = activeIdx !== null
    ? activeIdx
    : (defaultIdx !== -1 ? defaultIdx : data.length - 1);

  const activeItem = data[currentIdx] || data[0];
  const activeNet = activeItem.income - activeItem.expense;
  const isNetPositive = activeNet >= 0;
  const retentionRate = activeItem.income > 0
    ? Math.max(0, Math.round((activeNet / activeItem.income) * 100))
    : 0;

  const chartHeight = 110;
  const barWidth = 10;
  const groupSpacing = 42;
  const totalChartWidth = Math.max(320, data.length * groupSpacing + 20);

  return (
    <View style={[styles.cardContainer, { backgroundColor: colors.bgCard, borderColor: colors.border }]}>
      {/* Header with View Mode Switcher */}
      <View style={styles.cardHeader}>
        <View style={styles.headerTitleRow}>
          <View style={[styles.headerIconWrapper, { backgroundColor: colors.primaryBg }]}>
            <BarChart3 size={16} color={colors.primaryLight || colors.primary} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={[styles.cardTitle, { color: colors.textPrimary }]}>{timeframeLabel}</Text>
            <Text style={[styles.cardSubtitle, { color: colors.textSecondary }]} numberOfLines={1}>{subtitle}</Text>
          </View>
        </View>

        {/* Split vs Net Mode Toggle */}
        <View style={[styles.modeToggleContainer, { backgroundColor: colors.bgApp, borderColor: colors.border }]}>
          <Pressable
            onPress={() => setViewMode('SPLIT')}
            style={[styles.toggleBtn, viewMode === 'SPLIT' && [styles.toggleBtnActive, { backgroundColor: colors.primary }]]}
          >
            <Text style={[styles.toggleText, viewMode === 'SPLIT' && styles.toggleTextActive]}>
              Split
            </Text>
          </Pressable>
          <Pressable
            onPress={() => setViewMode('NET')}
            style={[styles.toggleBtn, viewMode === 'NET' && [styles.toggleBtnActive, { backgroundColor: colors.primary }]]}
          >
            <Text style={[styles.toggleText, viewMode === 'NET' && styles.toggleTextActive]}>
              Net
            </Text>
          </Pressable>
        </View>
      </View>

      {/* Legend & Selected Period Inspection */}
      <View style={[styles.inspectionHeader, { borderBottomColor: colors.borderDivider || colors.border }]}>
        <View style={styles.legendRow}>
          {viewMode === 'SPLIT' ? (
            <>
              <View style={styles.legendItem}>
                <View style={[styles.legendDot, { backgroundColor: '#10b981' }]} />
                <Text style={[styles.legendText, { color: colors.textSecondary }]}>Inflow</Text>
              </View>
              <View style={styles.legendItem}>
                <View style={[styles.legendDot, { backgroundColor: '#f43f5e' }]} />
                <Text style={[styles.legendText, { color: colors.textSecondary }]}>Outflow</Text>
              </View>
            </>
          ) : (
            <>
              <View style={styles.legendItem}>
                <View style={[styles.legendDot, { backgroundColor: '#10b981' }]} />
                <Text style={[styles.legendText, { color: colors.textSecondary }]}>Surplus (+Net)</Text>
              </View>
              <View style={styles.legendItem}>
                <View style={[styles.legendDot, { backgroundColor: '#f59e0b' }]} />
                <Text style={[styles.legendText, { color: colors.textSecondary }]}>Deficit (-Net)</Text>
              </View>
            </>
          )}
        </View>

        <View style={styles.retentionBadge}>
          <Text style={[styles.retentionLabel, { color: colors.textSecondary }]}>Retention: </Text>
          <Text style={[styles.retentionVal, { color: isNetPositive ? colors.income : colors.expense }]}>
            {retentionRate}%
          </Text>
        </View>
      </View>

      {/* Bar Chart Canvas with Horizontal Scrolling for Large Periods */}
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.scrollWrapper}>
        <View style={{ width: totalChartWidth, height: chartHeight + 35 }}>
          <Svg width={totalChartWidth} height={chartHeight + 35}>
            {/* Baseline guideline */}
            <Line
              x1={10}
              y1={chartHeight}
              x2={totalChartWidth - 10}
              y2={chartHeight}
              stroke={colors.border}
              strokeWidth={1}
            />

            {data.map((item, idx) => {
              const groupX = 20 + idx * groupSpacing;
              const isHovered = currentIdx === idx;
              const net = item.income - item.expense;

              const incomeH = item.income > 0 ? Math.max(6, Math.round((item.income / maxBarValue) * chartHeight)) : 0;
              const expenseH = item.expense > 0 ? Math.max(6, Math.round((item.expense / maxBarValue) * chartHeight)) : 0;
              const netH = Math.abs(net) > 0 ? Math.max(6, Math.round((Math.abs(net) / maxNetValue) * chartHeight)) : 0;

              return (
                <G key={item.label + idx} onPress={() => setActiveIdx(idx)}>
                  {viewMode === 'SPLIT' ? (
                    <>
                      {/* Income Bar */}
                      {incomeH > 0 && (
                        <Rect
                          x={groupX}
                          y={chartHeight - incomeH}
                          width={barWidth}
                          height={incomeH}
                          rx={3}
                          fill="#10b981"
                          opacity={isHovered ? 1 : 0.45}
                        />
                      )}
                      {/* Expense Bar */}
                      {expenseH > 0 && (
                        <Rect
                          x={groupX + barWidth + 3}
                          y={chartHeight - expenseH}
                          width={barWidth}
                          height={expenseH}
                          rx={3}
                          fill="#f43f5e"
                          opacity={isHovered ? 1 : 0.45}
                        />
                      )}
                    </>
                  ) : (
                    /* Net Bar */
                    netH > 0 && (
                      <Rect
                        x={groupX}
                        y={chartHeight - netH}
                        width={barWidth + 4}
                        height={netH}
                        rx={3}
                        fill={net >= 0 ? '#10b981' : '#f59e0b'}
                        opacity={isHovered ? 1 : 0.45}
                      />
                    )
                  )}

                  {/* X-axis Label */}
                  <SvgText
                    x={groupX + (viewMode === 'SPLIT' ? barWidth + 1.5 : (barWidth + 4) / 2)}
                    y={chartHeight + 18}
                    fill={isHovered ? (isDark ? '#ffffff' : colors.primary) : colors.textMuted}
                    fontSize={10}
                    fontFamily="JetBrainsMono-Bold"
                    textAnchor="middle"
                  >
                    {item.label}
                  </SvgText>
                </G>
              );
            })}
          </Svg>
        </View>
      </ScrollView>

      {/* Active Period Readout Card */}
      <View style={[styles.activeReadoutCard, { backgroundColor: colors.bgApp, borderColor: colors.border }]}>
        <View>
          <Text style={[styles.activePeriodLabel, { color: colors.textSecondary }]}>{activeItem.fullLabel || activeItem.label}</Text>
          <Text style={[styles.activeNetText, { color: colors.textPrimary }]}>
            Net:{' '}
            <Text style={{ color: isNetPositive ? colors.income : colors.expense, fontFamily: 'JetBrainsMono-Bold' }}>
              {isNetPositive ? '+' : '-'}
              {hideBalances ? '••••' : formatAdaptiveCardCurrency(Math.abs(activeNet), true, undefined, true)}
            </Text>
          </Text>
        </View>

        <View style={styles.inflowOutflowSummary}>
          <Text style={[styles.summaryItemText, { color: colors.textSecondary }]}>
            In: <Text style={{ color: colors.income, fontFamily: 'JetBrainsMono-Bold' }}>{hideBalances ? '••••' : formatAdaptiveCardCurrency(activeItem.income, true, undefined, true)}</Text>
          </Text>
          <Text style={[styles.summaryItemText, { color: colors.textSecondary }]}>
            Out: <Text style={{ color: colors.expense, fontFamily: 'JetBrainsMono-Bold' }}>{hideBalances ? '••••' : formatAdaptiveCardCurrency(activeItem.expense, true, undefined, true)}</Text>
          </Text>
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
    marginRight: 8,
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
  modeToggleContainer: {
    flexDirection: 'row',
    backgroundColor: '#020617',
    borderRadius: 10,
    padding: 2,
    borderWidth: 1,
    borderColor: '#1e293b',
  },
  toggleBtn: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 8,
  },
  toggleBtnActive: {
    backgroundColor: '#8b5cf6',
  },
  toggleText: {
    color: '#94a3b8',
    fontSize: 11,
    fontWeight: '600',
  },
  toggleTextActive: {
    color: '#ffffff',
    fontWeight: '700',
  },
  inspectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: '#1e293b',
    marginBottom: 8,
  },
  legendRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  legendItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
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
  retentionBadge: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  retentionLabel: {
    color: '#64748b',
    fontSize: 11,
  },
  retentionVal: {
    fontSize: 11,
    fontWeight: '700',
    fontFamily: 'JetBrainsMono-Bold',
  },
  scrollWrapper: {
    marginVertical: 4,
  },
  activeReadoutCard: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#020617',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#1e293b',
    paddingHorizontal: 12,
    paddingVertical: 8,
    marginTop: 8,
  },
  activePeriodLabel: {
    color: '#94a3b8',
    fontSize: 11,
  },
  activeNetText: {
    color: '#ffffff',
    fontSize: 12,
    fontWeight: '600',
    marginTop: 1,
  },
  inflowOutflowSummary: {
    alignItems: 'flex-end',
    gap: 2,
  },
  summaryItemText: {
    color: '#94a3b8',
    fontSize: 10,
  },
});
