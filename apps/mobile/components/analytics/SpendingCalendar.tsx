import React, { useState, useEffect } from 'react';
import { View, Text, Pressable } from 'react-native';

export const SpendingCalendar: React.FC = () => {
  const [activeMetricIndex, setActiveMetricIndex] = useState(0);
  const [isPaused, setIsPaused] = useState(false);

  const metrics = [
    { label: 'Daily Avg', valuePaise: 666000 },   // ₹6,660 (Ceiled integer unit)
    { label: 'Weekday Avg', valuePaise: 712000 }, // ₹7,120
    { label: 'Weekend Avg', valuePaise: 540000 }, // ₹5,400
  ];

  // Cycling footer metrics every 4s, pausing on touch
  useEffect(() => {
    if (isPaused) return;
    const interval = setInterval(() => {
      setActiveMetricIndex((prev) => (prev + 1) % metrics.length);
    }, 4000);
    return () => clearInterval(interval);
  }, [isPaused]);

  const currentMetric = metrics[activeMetricIndex];
  const ceiledRupees = Math.ceil(currentMetric.valuePaise / 100);

  // Grid heat levels (dummy 30 days of Sep 2026)
  const days = Array.from({ length: 30 }, (_, i) => ({
    day: i + 1,
    level: (i * 7) % 4, // 0: zero, 1: low, 2: med, 3: high
  }));

  const getHeatColor = (level: number) => {
    switch (level) {
      case 1:
        return 'bg-violet-900/40 border-violet-800/40';
      case 2:
        return 'bg-violet-600/60 border-violet-500/60';
      case 3:
        return 'bg-violet-500 border-violet-400';
      default:
        return 'bg-slate-950/60 border-slate-800/60';
    }
  };

  return (
    <View
      className="p-4 rounded-3xl bg-slate-900 border border-slate-800 my-2"
      onTouchStart={() => setIsPaused(true)}
      onTouchEnd={() => setIsPaused(false)}
    >
      {/* Clean Card Title Invariant: Spending Calendar & whitespace-nowrap date badge */}
      <View className="flex-row items-center justify-between mb-3">
        <Text className="text-white text-base font-bold font-sans">
          Spending Calendar
        </Text>
        <Text className="text-slate-400 text-[11px] font-mono whitespace-nowrap shrink-0 bg-slate-950 px-2 py-1 rounded-md border border-slate-800">
          01-09-2026 – 30-09-2026
        </Text>
      </View>

      {/* Heatmap 7-Column Grid */}
      <View className="flex-row flex-wrap justify-between my-2">
        {days.map((d) => (
          <View
            key={d.day}
            className={`w-[13%] aspect-square rounded-lg border items-center justify-center mb-2 ${getHeatColor(
              d.level
            )}`}
          >
            <Text className="text-slate-300 text-[10px] font-mono">
              {d.day}
            </Text>
          </View>
        ))}
      </View>

      {/* Cycling Footer Metrics Invariant:
          Ceiled integer values (Math.ceil) without decimals, full word labels */}
      <View className="mt-2 pt-3 border-t border-slate-800 flex-row items-center justify-between">
        <Text className="text-slate-400 text-xs font-sans">
          {currentMetric.label}
        </Text>
        <Text className="text-violet-400 text-sm font-bold font-mono">
          ₹{ceiledRupees.toLocaleString('en-IN')}
        </Text>
      </View>
    </View>
  );
};
