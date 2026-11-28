import React, { useState, useMemo } from 'react';
import { View, Text, Pressable, StyleSheet } from 'react-native';
import Svg, { Path, Line, Circle, Defs, LinearGradient, Stop, Text as SvgText, G } from 'react-native-svg';
import { Activity, Calendar, ChevronRight } from '../icons';
import { Transaction } from '@/domain/models/types';
import { formatAdaptiveCardCurrency } from '@/domain/engine/moneyUtils';
import { formatDateDDMMYYYY } from '@/domain/engine/dateUtils';
import { VelocitySpendDrawer } from './VelocitySpendDrawer';
import { useTheme } from '../../context/ThemeContext';

interface SpendingVelocityCardProps {
  transactions: Transaction[];
  totalExpense: number;
  totalBudget?: number;
  periodStart: Date;
  periodEnd: Date;
  hideBalances?: boolean;
  timeframe?: 'WEEK' | 'MONTH' | 'YEAR';
  onSelectTransaction?: (tx: Transaction) => void;
}

interface DataPoint {
  day: number;
  dateStr: string;
  cumulative: number;
  daily: number;
}

interface XTick {
  day: number;
  label: string;
  x: number;
}

export const SpendingVelocityCard: React.FC<SpendingVelocityCardProps> = ({
  transactions,
  totalExpense,
  totalBudget = 0,
  periodStart,
  periodEnd,
  hideBalances = false,
  timeframe = 'MONTH',
  onSelectTransaction,
}) => {
  const { colors, isDark } = useTheme();
  const [selectedPoint, setSelectedPoint] = useState<DataPoint | null>(null);
  const [isDrawerOpen, setIsDrawerOpen] = useState(false);

  const totalDays = useMemo(() => {
    const diffTime = Math.abs(periodEnd.getTime() - periodStart.getTime());
    const days = Math.ceil(diffTime / (1000 * 60 * 60 * 24));
    return Math.max(days, 1);
  }, [periodStart, periodEnd]);

  const { dataPoints, maxScale } = useMemo(() => {
    const dailyMap = new Map<number, number>();

    transactions.forEach((tx) => {
      if (tx.type !== 'EXPENSE') return;
      const txDate = new Date(tx.date);
      if (txDate >= periodStart && txDate <= periodEnd) {
        const dayIndex = Math.min(
          totalDays,
          Math.max(1, Math.floor((txDate.getTime() - periodStart.getTime()) / (1000 * 60 * 60 * 24)) + 1)
        );
        dailyMap.set(dayIndex, (dailyMap.get(dayIndex) || 0) + tx.amount);
      }
    });

    const rawCumulatives: number[] = [];
    let running = 0;
    for (let day = 1; day <= totalDays; day++) {
      running += dailyMap.get(day) || 0;
      rawCumulatives.push(running);
    }

    const points: DataPoint[] = [];
    for (let day = 1; day <= totalDays; day++) {
      const pointDate = new Date(periodStart);
      pointDate.setDate(periodStart.getDate() + (day - 1));
      const dateStr = formatDateDDMMYYYY(pointDate);

      points.push({
        day,
        dateStr,
        cumulative: rawCumulatives[day - 1],
        daily: dailyMap.get(day) || 0,
      });
    }

    const effectiveSpend = Math.max(totalExpense, 100000);
    const targetCeiling = effectiveSpend * 1.05;
    const rawStep = targetCeiling / 4;
    let step = 50000;
    if (rawStep > 500000) {
      step = Math.ceil(rawStep / 50000) * 50000;
    } else {
      step = Math.ceil(rawStep / 25000) * 25000;
    }
    const maxScaleVal = Math.max(step * 4, 100000);

    return { dataPoints: points, maxScale: maxScaleVal };
  }, [transactions, periodStart, periodEnd, totalDays, totalExpense]);

  const chartWidth = 340;
  const chartHeight = 160;
  const paddingLeft = 48;
  const paddingRight = 14;
  const paddingTop = 16;
  const paddingBottom = 24;

  const plotWidth = chartWidth - paddingLeft - paddingRight;
  const plotHeight = chartHeight - paddingTop - paddingBottom;

  const getX = (day: number) => {
    if (totalDays <= 1) return paddingLeft + plotWidth / 2;
    return paddingLeft + ((day - 1) / (totalDays - 1)) * plotWidth;
  };

  const getY = (amount: number) => {
    if (maxScale === 0) return paddingTop + plotHeight;
    const ratio = Math.min(1, Math.max(0, amount / maxScale));
    return paddingTop + plotHeight - ratio * plotHeight;
  };

  const curvePoints = useMemo(() => {
    return dataPoints.map((p) => ({
      x: getX(p.day),
      y: getY(p.cumulative),
      point: p,
    }));
  }, [dataPoints, maxScale]);

  // Monotone Cubic Hermite Spline (Fritsch-Carlson algorithm)
  const pathD = useMemo(() => {
    const n = curvePoints.length;
    if (n === 0) return '';
    if (n === 1) return `M ${curvePoints[0].x.toFixed(2)} ${curvePoints[0].y.toFixed(2)}`;
    if (n === 2) {
      return `M ${curvePoints[0].x.toFixed(2)} ${curvePoints[0].y.toFixed(2)} L ${curvePoints[1].x.toFixed(2)} ${curvePoints[1].y.toFixed(2)}`;
    }

    const dxs: number[] = new Array(n - 1);
    const dys: number[] = new Array(n - 1);
    const slopes: number[] = new Array(n - 1);

    for (let i = 0; i < n - 1; i++) {
      const dx = curvePoints[i + 1].x - curvePoints[i].x;
      const dy = curvePoints[i + 1].y - curvePoints[i].y;
      dxs[i] = dx;
      dys[i] = dy;
      slopes[i] = dx !== 0 ? dy / dx : 0;
    }

    const m: number[] = new Array(n);
    m[0] = slopes[0];
    m[n - 1] = slopes[n - 2];

    for (let i = 1; i < n - 1; i++) {
      if (slopes[i - 1] * slopes[i] <= 0) {
        m[i] = 0;
      } else {
        m[i] = (slopes[i - 1] + slopes[i]) / 2;
      }
    }

    for (let i = 0; i < n - 1; i++) {
      if (slopes[i] === 0) {
        m[i] = 0;
        m[i + 1] = 0;
      } else {
        const alpha = m[i] / slopes[i];
        const beta = m[i + 1] / slopes[i];
        const hyp = alpha * alpha + beta * beta;
        if (hyp > 9) {
          const tau = 3 / Math.sqrt(hyp);
          m[i] = tau * alpha * slopes[i];
          m[i + 1] = tau * beta * slopes[i];
        }
      }
    }

    let d = `M ${curvePoints[0].x.toFixed(2)} ${curvePoints[0].y.toFixed(2)}`;
    for (let i = 0; i < n - 1; i++) {
      const p0 = curvePoints[i];
      const p1 = curvePoints[i + 1];
      const dx = dxs[i];

      const cp1x = p0.x + dx / 3;
      const cp1y = p0.y + (m[i] * dx) / 3;
      const cp2x = p1.x - dx / 3;
      const cp2y = p1.y - (m[i + 1] * dx) / 3;

      d += ` C ${cp1x.toFixed(2)} ${cp1y.toFixed(2)}, ${cp2x.toFixed(2)} ${cp2y.toFixed(2)}, ${p1.x.toFixed(2)} ${p1.y.toFixed(2)}`;
    }
    return d;
  }, [curvePoints]);

  const areaD = useMemo(() => {
    if (curvePoints.length < 2 || !pathD) return '';
    const first = curvePoints[0];
    const last = curvePoints[curvePoints.length - 1];
    const bottomY = paddingTop + plotHeight;
    return `${pathD} L ${last.x.toFixed(2)} ${bottomY} L ${first.x.toFixed(2)} ${bottomY} Z`;
  }, [curvePoints, pathD, paddingTop, plotHeight]);

  const yTicks = useMemo(() => {
    const tiers = [1, 0.75, 0.5, 0.25, 0];
    return tiers.map((ratio) => {
      const value = maxScale * ratio;
      const y = paddingTop + plotHeight - ratio * plotHeight;
      const inRupees = value / 100;
      let label = '0';
      if (inRupees >= 10000000) {
        const crVal = inRupees / 10000000;
        label = crVal % 1 === 0 ? `${crVal}Cr` : `${crVal.toFixed(1)}Cr`;
      } else if (inRupees >= 100000) {
        const lVal = inRupees / 100000;
        label = lVal % 1 === 0 ? `${lVal}L` : `${lVal.toFixed(1)}L`;
      } else if (inRupees >= 1000) {
        const kVal = inRupees / 1000;
        label = kVal % 1 === 0 ? `${kVal}k` : `${kVal.toFixed(1)}k`;
      } else if (inRupees > 0) {
        label = `${Math.round(inRupees)}`;
      }
      return { y, label, value };
    });
  }, [maxScale, paddingTop, plotHeight]);

  const xTicks = useMemo<XTick[]>(() => {
    if (totalDays <= 1) {
      return [{ day: 1, label: '1', x: paddingLeft + plotWidth / 2 }];
    }

    if (timeframe === 'WEEK' || totalDays <= 7) {
      const days = [1, 3, 5, 7].filter((d) => d <= totalDays);
      if (days[days.length - 1] !== totalDays) days.push(totalDays);
      return days.map((day) => {
        const d = new Date(periodStart);
        d.setDate(periodStart.getDate() + (day - 1));
        const label = d.toLocaleDateString('en-US', { weekday: 'short' });
        return { day, label, x: getX(day) };
      });
    }

    if (timeframe === 'MONTH' || (totalDays >= 8 && totalDays <= 35)) {
      const dayCandidates = [1, 10, 20, totalDays];
      const uniqueDays = Array.from(new Set(dayCandidates)).sort((a, b) => a - b);
      return uniqueDays.map((day) => ({
        day,
        label: `${day}`,
        x: getX(day),
      }));
    }

    if (timeframe === 'YEAR' || totalDays >= 120) {
      const ratios = [0, 0.25, 0.5, 0.75, 1];
      return ratios.map((ratio) => {
        const day = Math.max(1, Math.min(totalDays, Math.round(1 + ratio * (totalDays - 1))));
        const d = new Date(periodStart);
        d.setDate(periodStart.getDate() + (day - 1));
        const label = d.toLocaleDateString('en-US', { month: 'short' });
        return { day, label, x: getX(day) };
      });
    }

    const count = 4;
    const ticks: XTick[] = [];
    for (let i = 0; i < count; i++) {
      const ratio = i / (count - 1);
      const day = Math.max(1, Math.min(totalDays, Math.round(1 + ratio * (totalDays - 1))));
      const d = new Date(periodStart);
      d.setDate(periodStart.getDate() + (day - 1));
      ticks.push({ day, label: formatDateDDMMYYYY(d).slice(0, 5), x: getX(day) });
    }
    return ticks;
  }, [timeframe, totalDays, periodStart, plotWidth, paddingLeft]);

  return (
    <View style={[styles.cardContainer, { backgroundColor: colors.bgCard, borderColor: colors.border }]}>
      {/* Header */}
      <View style={styles.cardHeader}>
        <View style={styles.headerTitleRow}>
          <View style={[styles.headerIconWrapper, { backgroundColor: colors.primaryBg }]}>
            <Activity size={16} color={colors.primaryLight || colors.primary} />
          </View>
          <View>
            <Text style={[styles.cardTitle, { color: colors.textPrimary }]}>Spending Velocity</Text>
            <Text style={[styles.cardSubtitle, { color: colors.textSecondary }]}>Cumulative trajectory & pace</Text>
          </View>
        </View>

        <Text style={[styles.headerAmount, { color: colors.textPrimary }]}>
          {hideBalances ? '••••••' : formatAdaptiveCardCurrency(totalExpense, true, undefined, true)}
        </Text>
      </View>

      {/* SVG Chart Container */}
      <View style={styles.chartWrapper}>
        <Svg width={chartWidth} height={chartHeight} viewBox={`0 0 ${chartWidth} ${chartHeight}`}>
          <Defs>
            <LinearGradient id="velocityGrad" x1="0" y1="0" x2="0" y2="1">
              <Stop offset="0%" stopColor="#8b5cf6" stopOpacity="0.35" />
              <Stop offset="100%" stopColor="#8b5cf6" stopOpacity="0.0" />
            </LinearGradient>
          </Defs>

          {/* Horizontal Grid Lines & Y-axis labels */}
          {yTicks.map((tick, idx) => (
            <G key={`ytick-${idx}`}>
              <Line
                x1={paddingLeft}
                y1={tick.y}
                x2={chartWidth - paddingRight}
                y2={tick.y}
                stroke={colors.border}
                strokeWidth={1}
                strokeDasharray={idx === yTicks.length - 1 ? undefined : '3,3'}
              />
              <SvgText
                x={paddingLeft - 8}
                y={tick.y + 3.5}
                fill={colors.textSecondary}
                fontSize={10}
                fontFamily="JetBrainsMono-Bold"
                textAnchor="end"
              >
                {tick.label}
              </SvgText>
            </G>
          ))}

          {/* X-axis labels */}
          {xTicks.map((xt, idx) => (
            <SvgText
              key={`xtick-${idx}`}
              x={xt.x}
              y={chartHeight - 6}
              fill={colors.textSecondary}
              fontSize={10}
              fontFamily="JetBrainsMono-Bold"
              textAnchor="middle"
            >
              {xt.label}
            </SvgText>
          ))}

          {/* Gradient Underfill Area */}
          {areaD ? <Path d={areaD} fill="url(#velocityGrad)" /> : null}

          {/* Smooth Hermite Spline Line */}
          {pathD ? <Path d={pathD} fill="none" stroke="#8b5cf6" strokeWidth={2.5} /> : null}

          {/* Interactive Clickable Nodes for Milestone Days */}
          {curvePoints.map((cp) => {
            const isSelected = selectedPoint?.day === cp.point.day;
            const hasSpend = cp.point.daily > 0;

            if (!hasSpend && !isSelected) return null;

            return (
              <G key={`pt-${cp.point.day}`}>
                <Circle
                  cx={cp.x}
                  cy={cp.y}
                  r={isSelected ? 6 : 4}
                  fill={isSelected ? '#c4b5fd' : '#8b5cf6'}
                  stroke={colors.bgCard}
                  strokeWidth={2}
                  onPress={() => setSelectedPoint(isSelected ? null : cp.point)}
                />
              </G>
            );
          })}
        </Svg>
      </View>

      {/* Selected Day Point Details Banner */}
      {selectedPoint && (
        <Pressable
          style={[styles.selectedBanner, { backgroundColor: colors.bgApp, borderColor: colors.primary }]}
          onPress={() => setIsDrawerOpen(true)}
        >
          <View style={styles.bannerLeft}>
            <View style={[styles.calendarIconCircle, { backgroundColor: colors.primaryBg }]}>
              <Calendar size={14} color={colors.primaryLight || colors.primary} />
            </View>
            <View>
              <Text style={[styles.bannerDateText, { color: colors.textPrimary }]}>{selectedPoint.dateStr}</Text>
              <Text style={[styles.bannerSpendText, { color: colors.textSecondary }]}>
                Day Spend: {hideBalances ? '••••' : formatAdaptiveCardCurrency(selectedPoint.daily, true, undefined, true)} • Cumulative: {hideBalances ? '••••••' : formatAdaptiveCardCurrency(selectedPoint.cumulative, true, undefined, true)}
              </Text>
            </View>
          </View>

          <View style={styles.bannerRight}>
            <Text style={[styles.bannerActionText, { color: colors.primaryLight || colors.primary }]}>View Day</Text>
            <ChevronRight size={14} color={colors.primaryLight || colors.primary} />
          </View>
        </Pressable>
      )}

      {/* Velocity Day Point Drill-down Drawer */}
      {isDrawerOpen && selectedPoint && (
        <VelocitySpendDrawer
          visible={isDrawerOpen}
          onClose={() => setIsDrawerOpen(false)}
          dayPoint={selectedPoint}
          transactions={transactions}
          onSelectTransaction={onSelectTransaction}
        />
      )}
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
    marginBottom: 6,
  },
  headerTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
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
  headerAmount: {
    color: '#ffffff',
    fontSize: 16,
    fontWeight: '700',
    fontFamily: 'JetBrainsMono-Bold',
  },
  chartWrapper: {
    alignItems: 'center',
    justifyContent: 'center',
    marginVertical: 4,
  },
  selectedBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#020617',
    borderWidth: 1,
    borderColor: '#8b5cf6',
    borderRadius: 16,
    paddingHorizontal: 12,
    paddingVertical: 10,
    marginTop: 8,
  },
  bannerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    flex: 1,
  },
  calendarIconCircle: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: 'rgba(139, 92, 246, 0.15)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  bannerDateText: {
    color: '#ffffff',
    fontSize: 12,
    fontWeight: '700',
    fontFamily: 'JetBrainsMono-Bold',
  },
  bannerSpendText: {
    color: '#94a3b8',
    fontSize: 10,
    marginTop: 1,
  },
  bannerRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  bannerActionText: {
    color: '#a78bfa',
    fontSize: 12,
    fontWeight: '600',
  },
});
