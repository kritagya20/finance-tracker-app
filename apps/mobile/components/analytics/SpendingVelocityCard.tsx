import React, { useState, useMemo, useCallback } from 'react';
import { View, Text, Pressable, StyleSheet } from 'react-native';
import Svg, { Path, Line, Circle, Defs, LinearGradient, Stop, Text as SvgText, G } from 'react-native-svg';
import { Activity, Calendar, ChevronRight } from '../icons';
import { Category, Transaction } from '@/domain/models/types';
import { formatAdaptiveCardCurrency } from '@/domain/engine/moneyUtils';
import { getEffectiveExpenseAmount } from '@/domain/engine/splitUtils';
import { formatDateDDMMYYYY, toLocalYMD } from '@/domain/engine/dateUtils';
import { VelocitySpendDrawer } from './VelocitySpendDrawer';
import { useTheme } from '../../context/ThemeContext';

interface SpendingVelocityCardProps {
  transactions: Transaction[];
  categories?: Category[];
  totalExpense: number;
  totalBudget?: number;
  periodStart: Date;
  periodEnd: Date;
  hideBalances?: boolean;
  timeframe?: 'WEEK' | 'MONTH' | 'QUARTER' | 'YEAR';
  periodLabel?: string;
  onSelectTransaction?: (tx: Transaction) => void;
}

interface DataPoint {
  day: number;
  dateStr: string;
  isoDate: string;
  cumulative: number;
  daily: number;
}

interface XTick {
  day: number;
  label: string;
  x: number;
}

/**
 * Calculates a clean Y-axis scale where:
 * 1. maxScale is slightly more than the highest value reached (~8% to 15% headroom).
 * 2. Divided into numIntervals equal intervals with round rupee increments.
 */
function calculateNiceYScale(highestPaise: number, numIntervals: number = 4): {
  maxScalePaise: number;
  stepPaise: number;
} {
  if (highestPaise <= 0) {
    const defaultTopInRupees = 10000;
    const stepInRupees = defaultTopInRupees / numIntervals;
    return {
      maxScalePaise: defaultTopInRupees * 100,
      stepPaise: stepInRupees * 100,
    };
  }

  const highestInRupees = highestPaise / 100;
  // Ensure the top has at least 8% to 15% headroom above the highest value
  const minCeiling = highestInRupees * 1.08;
  const minStep = minCeiling / numIntervals;

  const exponent = Math.floor(Math.log10(minStep));
  const base = Math.pow(10, exponent);

  // Candidate multipliers for steps
  const multipliers = [1, 1.25, 1.5, 2, 2.5, 3, 4, 5, 6, 7.5, 10];
  let chosenStep = 10 * base;

  for (const m of multipliers) {
    const candStep = Math.ceil(m * base);
    if (candStep * numIntervals >= minCeiling) {
      chosenStep = candStep;
      break;
    }
  }

  const maxScaleInRupees = chosenStep * numIntervals;
  return {
    maxScalePaise: maxScaleInRupees * 100,
    stepPaise: chosenStep * 100,
  };
}

export const SpendingVelocityCard: React.FC<SpendingVelocityCardProps> = ({
  transactions,
  categories,
  totalExpense,
  totalBudget = 0,
  periodStart,
  periodEnd,
  hideBalances = false,
  timeframe = 'MONTH',
  periodLabel,
  onSelectTransaction,
}) => {
  const { colors, isDark } = useTheme();
  const [selectedPoint, setSelectedPoint] = useState<DataPoint | null>(null);
  const [isDrawerOpen, setIsDrawerOpen] = useState(false);

  const timePrefix = useMemo(() => {
    const monthNames = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    if (periodLabel) {
      const parts = periodLabel.split(' ');
      if (parts.length === 2 && parts[1].length === 4) {
        return `${parts[0]} '${parts[1].slice(2)}`;
      }
      return periodLabel;
    }
    if (timeframe === 'MONTH' || !timeframe) {
      const m = monthNames[periodStart.getMonth()];
      const yr = periodStart.getFullYear().toString().slice(-2);
      return `${m} '${yr}`;
    }
    if (timeframe === 'YEAR') {
      return `${periodStart.getFullYear()}`;
    }
    if (timeframe === 'QUARTER') {
      const q = Math.floor(periodStart.getMonth() / 3) + 1;
      return `Q${q} '${periodStart.getFullYear().toString().slice(-2)}`;
    }
    return `${periodStart.getDate()} ${monthNames[periodStart.getMonth()]} - ${periodEnd.getDate()} ${monthNames[periodEnd.getMonth()]}`;
  }, [periodLabel, timeframe, periodStart, periodEnd]);

  const { totalDays, activeDays, isCurrentPeriod } = useMemo(() => {
    const diffTime = Math.abs(periodEnd.getTime() - periodStart.getTime());
    const fullDays = Math.max(1, Math.ceil(diffTime / (1000 * 60 * 60 * 24)));

    const now = new Date();
    const todayMidnight = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59, 999);
    const startMidnight = new Date(periodStart.getFullYear(), periodStart.getMonth(), periodStart.getDate(), 0, 0, 0, 0);
    const endMidnight = new Date(periodEnd.getFullYear(), periodEnd.getMonth(), periodEnd.getDate(), 23, 59, 59, 999);

    const isCurrent = todayMidnight >= startMidnight && todayMidnight <= endMidnight;
    const isPast = todayMidnight > endMidnight;

    let elapsed = fullDays;
    if (isCurrent) {
      const elapsedMs = todayMidnight.getTime() - startMidnight.getTime();
      const elapsedDaysCount = Math.floor(elapsedMs / (1000 * 60 * 60 * 24)) + 1;
      elapsed = Math.max(1, Math.min(fullDays, elapsedDaysCount));
    } else if (!isPast) {
      // Future period
      elapsed = 1;
    }

    return {
      totalDays: fullDays,
      activeDays: elapsed,
      isCurrentPeriod: isCurrent,
    };
  }, [periodStart, periodEnd]);

  const { dataPoints, maxScale, step } = useMemo(() => {
    const dailyMap = new Map<number, number>();

    transactions.forEach((tx) => {
      const effAmt = getEffectiveExpenseAmount(tx);
      if (tx.type !== 'EXPENSE' || effAmt <= 0) return;
      const txDate = new Date(tx.date);
      if (txDate >= periodStart && txDate <= periodEnd) {
        const dayIndex = Math.min(
          totalDays,
          Math.max(1, Math.floor((txDate.getTime() - periodStart.getTime()) / (1000 * 60 * 60 * 24)) + 1)
        );
        if (dayIndex >= 1 && dayIndex <= activeDays) {
          dailyMap.set(dayIndex, (dailyMap.get(dayIndex) || 0) + effAmt);
        }
      }
    });

    const points: DataPoint[] = [];
    let running = 0;
    for (let day = 1; day <= activeDays; day++) {
      const pointDate = new Date(periodStart);
      pointDate.setDate(periodStart.getDate() + (day - 1));
      const dateStr = formatDateDDMMYYYY(pointDate);
      const isoDate = toLocalYMD(pointDate);
      const dayAmount = dailyMap.get(day) || 0;
      running += dayAmount;

      points.push({
        day,
        dateStr,
        isoDate,
        cumulative: running,
        daily: dayAmount,
      });
    }

    const highestVal = points.length > 0 ? points[points.length - 1].cumulative : totalExpense;
    const { maxScalePaise, stepPaise } = calculateNiceYScale(highestVal, 4);

    return {
      dataPoints: points,
      maxScale: maxScalePaise,
      step: stepPaise,
    };
  }, [transactions, periodStart, periodEnd, totalDays, activeDays, totalExpense]);

  const [containerWidth, setContainerWidth] = useState(0);

  const chartWidth = containerWidth > 100 ? containerWidth : 350;
  const chartHeight = 220;
  const paddingLeft = 34;
  const paddingRight = 6;
  const paddingTop = 14;
  const paddingBottom = 26;

  const plotWidth = Math.max(100, chartWidth - paddingLeft - paddingRight);
  const plotHeight = chartHeight - paddingTop - paddingBottom;

  const getX = useCallback(
    (day: number) => {
      if (activeDays <= 1) return paddingLeft + plotWidth / 2;
      return paddingLeft + ((day - 1) / (activeDays - 1)) * plotWidth;
    },
    [activeDays, plotWidth, paddingLeft]
  );

  const getY = useCallback(
    (amount: number) => {
      if (maxScale === 0) return paddingTop + plotHeight;
      const ratio = Math.min(1, Math.max(0, amount / maxScale));
      return paddingTop + plotHeight - ratio * plotHeight;
    },
    [maxScale, paddingTop, plotHeight]
  );

  const curvePoints = useMemo(() => {
    return dataPoints.map((p) => ({
      x: getX(p.day),
      y: getY(p.cumulative),
      point: p,
    }));
  }, [dataPoints, getX, getY]);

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
    const numIntervals = 4;
    const ticks: Array<{ y: number; label: string; value: number }> = [];
    for (let i = numIntervals; i >= 0; i--) {
      const value = i * step;
      const y = paddingTop + ((numIntervals - i) / numIntervals) * plotHeight;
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
      ticks.push({ y, label, value });
    }
    return ticks;
  }, [step, paddingTop, plotHeight]);

  const xTicks = useMemo<XTick[]>(() => {
    if (activeDays <= 1) {
      const d = new Date(periodStart);
      const label =
        timeframe === 'WEEK'
          ? d.toLocaleDateString('en-US', { weekday: 'short' })
          : timeframe === 'YEAR'
            ? d.toLocaleDateString('en-US', { month: 'short' })
            : `${d.getDate()}`;
      return [{ day: 1, label, x: paddingLeft + plotWidth / 2 }];
    }

    if (timeframe === 'WEEK' || totalDays <= 7) {
      // Days that have occurred up to activeDays
      const allDays = Array.from({ length: activeDays }, (_, i) => i + 1);
      const stepInterval = activeDays > 4 ? 2 : 1;
      const selectedDays = allDays.filter((d, i) => i % stepInterval === 0 || d === activeDays);
      const uniqueDays = Array.from(new Set(selectedDays)).sort((a, b) => a - b);

      return uniqueDays.map((day) => {
        const d = new Date(periodStart);
        d.setDate(periodStart.getDate() + (day - 1));
        const label = d.toLocaleDateString('en-US', { weekday: 'short' });
        return { day, label, x: getX(day) };
      });
    }

    if (timeframe === 'MONTH' || (totalDays >= 8 && totalDays <= 35)) {
      // Strictly up to activeDays (present date)
      const dayCandidates: number[] = [1];
      if (activeDays >= 24) {
        dayCandidates.push(10, 20);
      } else if (activeDays >= 14) {
        dayCandidates.push(Math.round(activeDays / 2));
      } else if (activeDays >= 6) {
        dayCandidates.push(Math.round(activeDays / 2));
      }
      dayCandidates.push(activeDays);

      const uniqueDays = Array.from(new Set(dayCandidates)).sort((a, b) => a - b);
      return uniqueDays.map((day) => ({
        day,
        label: `${day}`,
        x: getX(day),
      }));
    }

    if (timeframe === 'QUARTER' || (totalDays >= 36 && totalDays <= 110)) {
      // Up to the current month in the quarter
      const candDays = [1];
      if (activeDays > 45) {
        candDays.push(Math.round(activeDays / 2));
      }
      candDays.push(activeDays);
      const uniqueDays = Array.from(new Set(candDays)).sort((a, b) => a - b);

      return uniqueDays.map((day) => {
        const d = new Date(periodStart);
        d.setDate(periodStart.getDate() + (day - 1));
        const label = d.toLocaleDateString('en-US', { month: 'short' });
        return { day, label, x: getX(day) };
      });
    }

    if (timeframe === 'YEAR' || totalDays >= 120) {
      // Up to the current month in the year
      const candDays = [1];
      if (activeDays > 180) {
        candDays.push(Math.round(activeDays * 0.33), Math.round(activeDays * 0.66));
      } else if (activeDays > 60) {
        candDays.push(Math.round(activeDays / 2));
      }
      candDays.push(activeDays);
      const uniqueDays = Array.from(new Set(candDays)).sort((a, b) => a - b);

      return uniqueDays.map((day) => {
        const d = new Date(periodStart);
        d.setDate(periodStart.getDate() + (day - 1));
        const label = d.toLocaleDateString('en-US', { month: 'short' });
        return { day, label, x: getX(day) };
      });
    }

    const count = Math.min(4, activeDays);
    const ticks: XTick[] = [];
    for (let i = 0; i < count; i++) {
      const ratio = count > 1 ? i / (count - 1) : 0;
      const day = Math.max(1, Math.min(activeDays, Math.round(1 + ratio * (activeDays - 1))));
      const d = new Date(periodStart);
      d.setDate(periodStart.getDate() + (day - 1));
      ticks.push({ day, label: formatDateDDMMYYYY(d).slice(0, 5), x: getX(day) });
    }
    return ticks;
  }, [timeframe, activeDays, totalDays, periodStart, plotWidth, paddingLeft, getX]);

  return (
    <View style={[styles.cardContainer, { backgroundColor: colors.bgCard, borderColor: colors.border }]}>
      {/* Header */}
      <View style={styles.cardHeader}>
        <View style={[styles.headerTitleRow, { flex: 1, marginRight: 8 }]}>
          <View style={[styles.headerIconWrapper, { backgroundColor: colors.primaryBg }]}>
            <Activity size={16} color={colors.primaryLight || colors.primary} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={[styles.cardTitle, { color: colors.textPrimary }]} numberOfLines={1}>
              Spending Velocity
            </Text>
            <Text style={[styles.cardSubtitle, { color: colors.textSecondary }]} numberOfLines={1}>
              {timePrefix} (Cumulative trajectory & pace)
            </Text>
          </View>
        </View>

        <Text style={[styles.headerAmount, { color: colors.textPrimary }]}>
          {hideBalances ? '••••••' : formatAdaptiveCardCurrency(totalExpense, true, undefined, true)}
        </Text>
      </View>

      {/* SVG Chart Container */}
      <View
        style={styles.chartWrapper}
        onLayout={(e) => setContainerWidth(e.nativeEvent.layout.width)}
      >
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
              textAnchor={idx === 0 ? 'start' : idx === xTicks.length - 1 ? 'end' : 'middle'}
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
                  r={isSelected ? 6.5 : 4.5}
                  fill={isSelected ? '#c4b5fd' : '#8b5cf6'}
                  stroke={colors.bgCard}
                  strokeWidth={2}
                />
                <Circle
                  cx={cp.x}
                  cy={cp.y}
                  r={18}
                  fill="transparent"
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
                Day Spend: {hideBalances ? `${totalExpense > 0 ? Math.round((selectedPoint.daily / totalExpense) * 100) : 0}%` : formatAdaptiveCardCurrency(selectedPoint.daily, true, undefined, true)} • Cumulative: {hideBalances ? `${totalExpense > 0 ? Math.round((selectedPoint.cumulative / totalExpense) * 100) : 0}%` : formatAdaptiveCardCurrency(selectedPoint.cumulative, true, undefined, true)}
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
          categories={categories}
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
    paddingHorizontal: 12,
    paddingVertical: 16,
    marginVertical: 8,
  },
  cardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 4,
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
    width: '100%',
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
