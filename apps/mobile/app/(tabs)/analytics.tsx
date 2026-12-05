import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { View, Text, SafeAreaView, ScrollView, Pressable, TouchableOpacity, StyleSheet, Modal, Platform } from 'react-native';
import Svg, { Defs, LinearGradient, Stop, Rect } from 'react-native-svg';
import {
  PieChart,
  TrendingUp,
  Activity,
  Calendar,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  X,
  Wallet,
  Sparkles,
} from '../../components/icons';
import * as Haptics from 'expo-haptics';
import { GPaySheetWrapper } from '../../components/activity/GPayFilterSheets';
import { SegmentedTabs } from '../../components/ui/SegmentedTabs';
import { CategoryDonutDial, CategorySpendItem } from '../../components/analytics/CategoryDonutDial';
import { CashFlowBarChart, MonthlyCashFlowPoint } from '../../components/analytics/CashFlowBarChart';
import { SpendingVelocityCard } from '../../components/analytics/SpendingVelocityCard';
import { SpendingCalendar } from '../../components/analytics/SpendingCalendar';
import { TopMerchantsCard, MerchantSpendItem } from '../../components/analytics/TopMerchantsCard';
import { NeedsWantsCapsule } from '../../components/analytics/NeedsWantsCapsule';
import { SpendingPaceCard } from '../../components/analytics/SpendingPaceCard';
import { BudgetEnvelopesSection } from '../../components/analytics/BudgetEnvelopesSection';
import { SavingsRateRing } from '../../components/analytics/SavingsRateRing';
import { CategorySpendDrawer } from '../../components/analytics/CategorySpendDrawer';
import { CategoryBreakdownDrawer } from '../../components/analytics/CategoryBreakdownDrawer';
import { DateSpendDrawer } from '../../components/analytics/DateSpendDrawer';
import { TopMerchantsDrawer } from '../../components/analytics/TopMerchantsDrawer';
import { useTheme } from '../../context/ThemeContext';
import { usePrivacy } from '../../context/PrivacyContext';
import { TransactionDetailDrawer } from '../../components/activity/TransactionDetailDrawer';
import { EditTransactionDrawer } from '../../components/activity/EditTransactionDrawer';
import { FinanceService } from '@/services/FinanceService';
import { Category, Budget, Transaction, IntegerMoney } from '@/domain/models/types';
import { formatCurrency } from '@/domain/engine/moneyUtils';
import {
  getEffectiveExpenseAmount,
  getEffectiveIncomeAmount,
  getTransactionPeerSplits,
} from '@/domain/engine/splitUtils';
import { formatDateDDMMYYYY, formatDateRangeDDMMYYYY } from '@/domain/engine/dateUtils';
import { router, useFocusEffect } from 'expo-router';
import { getSecureItem } from '../../lib/secureStorage';

export type AnalyticsTimeframe = 'WEEK' | 'MONTH' | 'QUARTER' | 'YEAR';
export type DomainTab = 'spending' | 'income' | 'trends' | 'habits';

interface TimeframeModeTheme {
  modeWord: string;
  accent: string;
  tabFill: string;
  glowOpacity: number;
  pillBg: string;
  border: string;
  headerBorder: string;
}

const TIMEFRAME_MODE_THEMES: Record<
  AnalyticsTimeframe,
  { light: TimeframeModeTheme; dark: TimeframeModeTheme }
> = {
  WEEK: {
    light: {
      modeWord: 'Weekly',
      accent: '#0284c7',
      tabFill: '#0284c7',
      glowOpacity: 0.08,
      pillBg: 'rgba(2, 132, 199, 0.10)',
      border: 'rgba(2, 132, 199, 0.42)',
      headerBorder: 'rgba(2, 132, 199, 0.25)',
    },
    dark: {
      modeWord: 'Weekly',
      accent: '#38bdf8',
      tabFill: '#0369a1',
      glowOpacity: 0.2,
      pillBg: 'rgba(56, 189, 248, 0.14)',
      border: 'rgba(56, 189, 248, 0.55)',
      headerBorder: 'rgba(56, 189, 248, 0.35)',
    },
  },
  MONTH: {
    light: {
      modeWord: 'Monthly',
      accent: '#7c3aed',
      tabFill: '#7c3aed',
      glowOpacity: 0.08,
      pillBg: 'rgba(124, 58, 237, 0.10)',
      border: 'rgba(124, 58, 237, 0.42)',
      headerBorder: 'rgba(124, 58, 237, 0.25)',
    },
    dark: {
      modeWord: 'Monthly',
      accent: '#a78bfa',
      tabFill: '#7c3aed',
      glowOpacity: 0.2,
      pillBg: 'rgba(167, 139, 250, 0.14)',
      border: 'rgba(167, 139, 250, 0.55)',
      headerBorder: 'rgba(167, 139, 250, 0.35)',
    },
  },
  QUARTER: {
    light: {
      modeWord: 'Quarterly',
      accent: '#b45309',
      tabFill: '#b45309',
      glowOpacity: 0.09,
      pillBg: 'rgba(217, 119, 6, 0.11)',
      border: 'rgba(217, 119, 6, 0.45)',
      headerBorder: 'rgba(217, 119, 6, 0.28)',
    },
    dark: {
      modeWord: 'Quarterly',
      accent: '#fbbf24',
      tabFill: '#b45309',
      glowOpacity: 0.2,
      pillBg: 'rgba(251, 191, 36, 0.15)',
      border: 'rgba(251, 191, 36, 0.55)',
      headerBorder: 'rgba(251, 191, 36, 0.35)',
    },
  },
  YEAR: {
    light: {
      modeWord: 'Yearly',
      accent: '#4338ca',
      tabFill: '#4338ca',
      glowOpacity: 0.08,
      pillBg: 'rgba(67, 56, 202, 0.10)',
      border: 'rgba(67, 56, 202, 0.42)',
      headerBorder: 'rgba(67, 56, 202, 0.25)',
    },
    dark: {
      modeWord: 'Yearly',
      accent: '#818cf8',
      tabFill: '#4338ca',
      glowOpacity: 0.2,
      pillBg: 'rgba(129, 140, 248, 0.15)',
      border: 'rgba(129, 140, 248, 0.55)',
      headerBorder: 'rgba(129, 140, 248, 0.35)',
    },
  },
};

interface PeriodDetails {
  start: Date;
  end: Date;
  label: string;
  prevStart: Date;
  prevEnd: Date;
}

function getPeriodDetails(
  timeframe: AnalyticsTimeframe,
  referenceDate: Date = new Date()
): PeriodDetails {
  const d = new Date(referenceDate);

  if (timeframe === 'WEEK') {
    const day = d.getDay();
    const diffToMon = (day === 0 ? -6 : 1) - day;
    const start = new Date(d);
    start.setDate(d.getDate() + diffToMon);
    start.setHours(0, 0, 0, 0);

    const end = new Date(start);
    end.setDate(start.getDate() + 6);
    end.setHours(23, 59, 59, 999);

    const sDDMM = `${String(start.getDate()).padStart(2, '0')}/${String(start.getMonth() + 1).padStart(2, '0')}`;
    const eDDMM = `${String(end.getDate()).padStart(2, '0')}/${String(end.getMonth() + 1).padStart(2, '0')}`;
    const label = `${sDDMM} – ${eDDMM}`;

    const prevStart = new Date(start);
    prevStart.setDate(start.getDate() - 7);
    const prevEnd = new Date(end);
    prevEnd.setDate(end.getDate() - 7);

    return { start, end, label, prevStart, prevEnd };
  }

  if (timeframe === 'QUARTER') {
    const quarterIdx = Math.floor(d.getMonth() / 3);
    const startMonth = quarterIdx * 3;
    const endMonth = startMonth + 2;

    const start = new Date(d.getFullYear(), startMonth, 1, 0, 0, 0, 0);
    const end = new Date(d.getFullYear(), endMonth + 1, 0, 23, 59, 59, 999);
    const label = `Q${quarterIdx + 1} ${d.getFullYear()}`;

    const prevStart = new Date(d.getFullYear(), startMonth - 3, 1, 0, 0, 0, 0);
    const prevEnd = new Date(d.getFullYear(), startMonth, 0, 23, 59, 59, 999);

    return { start, end, label, prevStart, prevEnd };
  }

  if (timeframe === 'YEAR') {
    const start = new Date(d.getFullYear(), 0, 1, 0, 0, 0, 0);
    const end = new Date(d.getFullYear(), 11, 31, 23, 59, 59, 999);
    const label = `${d.getFullYear()}`;

    const prevStart = new Date(d.getFullYear() - 1, 0, 1, 0, 0, 0, 0);
    const prevEnd = new Date(d.getFullYear() - 1, 11, 31, 23, 59, 59, 999);

    return { start, end, label, prevStart, prevEnd };
  }

  // MONTH
  const start = new Date(d.getFullYear(), d.getMonth(), 1, 0, 0, 0, 0);
  const end = new Date(d.getFullYear(), d.getMonth() + 1, 0, 23, 59, 59, 999);
  const monthNames = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const label = `${monthNames[d.getMonth()]} ${d.getFullYear()}`;

  const prevStart = new Date(d.getFullYear(), d.getMonth() - 1, 1, 0, 0, 0, 0);
  const prevEnd = new Date(d.getFullYear(), d.getMonth(), 0, 23, 59, 59, 999);

  return { start, end, label, prevStart, prevEnd };
}

export default function AnalyticsScreen() {
  const { colors, isDark } = useTheme();
  const { hideBalances } = usePrivacy();
  const [activeTab, setActiveTab] = useState<DomainTab>('spending');
  const [timeframe, setTimeframe] = useState<AnalyticsTimeframe>('MONTH');
  const [referenceDate, setReferenceDate] = useState<Date>(() => new Date());
  const [isTimeframeModalOpen, setIsTimeframeModalOpen] = useState(false);
  const [selectedCategoryDialId, setSelectedCategoryDialId] = useState<string | null>(null);

  // Drill-down drawers state
  const [selectedCalendarDate, setSelectedCalendarDate] = useState<string | null>(null);
  const [isDateDrawerOpen, setIsDateDrawerOpen] = useState(false);

  const [selectedMerchantName, setSelectedMerchantName] = useState<string | null>(null);
  const [selectedMerchantIsIncome, setSelectedMerchantIsIncome] = useState(false);
  const [isMerchantDrawerOpen, setIsMerchantDrawerOpen] = useState(false);

  const [inspectingTx, setInspectingTx] = useState<Transaction | null>(null);
  const [editingTx, setEditingTx] = useState<Transaction | null>(null);

  const [categories, setCategories] = useState<Category[]>([]);
  const [budgets, setBudgets] = useState<Budget[]>([]);
  const [transactions, setTransactions] = useState<Transaction[]>([]);

  // User-configured Baseline Allocation Limits
  const [targetNeedsPct, setTargetNeedsPct] = useState(50);
  const [targetWantsPct, setTargetWantsPct] = useState(30);
  const [targetSavingsPct, setTargetSavingsPct] = useState(20);

  const repo = useMemo(() => FinanceService.getRepo(), []);

  const loadData = useCallback(async () => {
    try {
      const [cats, bdgts, txs] = await Promise.all([
        repo.getCategories(),
        repo.getBudgets(),
        repo.getTransactions(),
      ]);
      if (cats && cats.length > 0) setCategories(cats);
      if (bdgts) setBudgets(bdgts);
      if (txs) setTransactions(txs);
    } catch {
      // fallback
    }

    try {
      const [storedNeeds, storedWants, storedSavings] = await Promise.all([
        getSecureItem('user_target_needs_pct'),
        getSecureItem('user_target_wants_pct'),
        getSecureItem('user_target_savings_pct'),
      ]);
      if (storedNeeds) setTargetNeedsPct(parseInt(storedNeeds, 10) || 50);
      if (storedWants) setTargetWantsPct(parseInt(storedWants, 10) || 30);
      if (storedSavings) setTargetSavingsPct(parseInt(storedSavings, 10) || 20);
    } catch {
      // fallback
    }
  }, [repo]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  useFocusEffect(
    useCallback(() => {
      loadData();
    }, [loadData])
  );

  // Period details (Habits domain displays current year spending month-wise)
  const effectiveTimeframe: AnalyticsTimeframe = activeTab === 'habits' ? 'MONTH' : timeframe;
  const modeTheme = TIMEFRAME_MODE_THEMES[effectiveTimeframe][isDark ? 'dark' : 'light'];

  const period = useMemo(
    () => getPeriodDetails(effectiveTimeframe, referenceDate),
    [effectiveTimeframe, referenceDate]
  );

  // Period transactions
  const periodTransactions = useMemo(() => {
    return transactions.filter((t) => {
      const txDate = new Date(t.date);
      return txDate >= period.start && txDate <= period.end;
    });
  }, [transactions, period]);

  const prevPeriodTransactions = useMemo(() => {
    return transactions.filter((t) => {
      const txDate = new Date(t.date);
      return txDate >= period.prevStart && txDate <= period.prevEnd;
    });
  }, [transactions, period]);

  // Outflow & Inflow (respecting personalShareAmount for peer splits & excluding settlements)
  const totalExpense = useMemo(() => {
    return periodTransactions
      .filter((t) => t.type === 'EXPENSE')
      .reduce((sum, t) => sum + getEffectiveExpenseAmount(t), 0);
  }, [periodTransactions]);

  const totalIncome = useMemo(() => {
    return periodTransactions
      .filter((t) => t.type === 'INCOME')
      .reduce((sum, t) => sum + getEffectiveIncomeAmount(t), 0);
  }, [periodTransactions]);

  const periodPendingReceivables = useMemo(() => {
    return periodTransactions.reduce((sum, t) => {
      if (t.type !== 'EXPENSE' || t.isSettlement) return sum;
      const splits = getTransactionPeerSplits(t);
      const owed = splits.reduce((inner, s) => {
        if (s.direction !== 'OWED_TO_YOU' || s.status === 'SETTLED') return inner;
        return inner + Math.max(0, s.owedAmount - (s.settledAmount || 0));
      }, 0);
      return sum + owed;
    }, 0);
  }, [periodTransactions]);

  const prevTotalExpense = useMemo(() => {
    return prevPeriodTransactions
      .filter((t) => t.type === 'EXPENSE')
      .reduce((sum, t) => sum + getEffectiveExpenseAmount(t), 0);
  }, [prevPeriodTransactions]);

  const prevTotalIncome = useMemo(() => {
    return prevPeriodTransactions
      .filter((t) => t.type === 'INCOME')
      .reduce((sum, t) => sum + getEffectiveIncomeAmount(t), 0);
  }, [prevPeriodTransactions]);

  const prevSavingsRate = useMemo(() => {
    if (prevTotalIncome <= 0) return null;
    return Math.round(((prevTotalIncome - prevTotalExpense) / prevTotalIncome) * 100);
  }, [prevTotalIncome, prevTotalExpense]);

  // Total Budget
  const totalBudget = useMemo(() => {
    const overall = budgets.find((b) => b.categoryId === 'ALL');
    let base = 5000000;
    if (overall && overall.limitAmount > 0) {
      base = overall.limitAmount;
    } else {
      const categoryTotal = budgets
        .filter((b) => b.categoryId !== 'ALL' && b.limitAmount > 0)
        .reduce((sum, b) => sum + b.limitAmount, 0);
      if (categoryTotal > 0) base = categoryTotal;
    }
    if (timeframe === 'YEAR') return base * 12;
    if (timeframe === 'QUARTER') return base * 3;
    if (timeframe === 'WEEK') return Math.round(base / 4);
    return base;
  }, [budgets, timeframe]);

  const totalDaysInPeriod = useMemo(() => {
    const diffTime = Math.abs(period.end.getTime() - period.start.getTime());
    return Math.max(1, Math.ceil(diffTime / (1000 * 60 * 60 * 24)));
  }, [period.start, period.end]);

  const remainingDays = useMemo(() => {
    const today = new Date();
    if (today > period.end) return 1;
    if (today < period.start) return totalDaysInPeriod;
    const diffTime = Math.abs(period.end.getTime() - today.getTime());
    return Math.max(1, Math.ceil(diffTime / (1000 * 60 * 60 * 24)));
  }, [period.start, period.end, totalDaysInPeriod]);

  // Category Spending Breakdown
  const categorySpending = useMemo<CategorySpendItem[]>(() => {
    const knownExpenseCategories = categories.filter((c) => !c.isIncome);
    const knownExpenseIds = new Set(knownExpenseCategories.map((c) => c.id));
    let otherExpenseTotal = 0;

    const list: CategorySpendItem[] = knownExpenseCategories
      .map((cat) => {
        let total = 0;
        for (const t of periodTransactions) {
          const effAmt = getEffectiveExpenseAmount(t);
          if (t.type !== 'EXPENSE' || effAmt <= 0) continue;
          if (t.isSplit && t.splits && t.splits.length > 0 && t.personalShareAmount === undefined) {
            for (const s of t.splits) {
              if (s.categoryId === cat.id) total += s.amount;
            }
          } else if (t.categoryId === cat.id) {
            total += effAmt;
          }
        }
        return {
          id: cat.id,
          name: cat.name,
          total,
          colorHex: cat.colorHex,
          isIncome: false,
        };
      })
      .filter((c) => c.total > 0);

    // Capture any expenses assigned to non-expense/unknown/deleted categories
    for (const t of periodTransactions) {
      const effAmt = getEffectiveExpenseAmount(t);
      if (t.type !== 'EXPENSE' || effAmt <= 0) continue;
      if (t.isSplit && t.splits && t.splits.length > 0 && t.personalShareAmount === undefined) {
        for (const s of t.splits) {
          if (!s.categoryId || !knownExpenseIds.has(s.categoryId)) {
            otherExpenseTotal += s.amount;
          }
        }
      } else if (!t.categoryId || !knownExpenseIds.has(t.categoryId)) {
        otherExpenseTotal += effAmt;
      }
    }

    if (otherExpenseTotal > 0) {
      const existingOther = list.find((c) => c.id === 'cat_other' || c.name.toLowerCase() === 'other');
      if (existingOther) {
        existingOther.total += otherExpenseTotal;
      } else {
        list.push({
          id: 'cat_other',
          name: 'Other',
          total: otherExpenseTotal,
          colorHex: '#94a3b8',
          isIncome: false,
        });
      }
    }

    return list.sort((a, b) => b.total - a.total);
  }, [categories, periodTransactions]);

  // Month-over-Month Category Deltas vs 3-month trailing average
  const categoryDeltas = useMemo(() => {
    const deltas = new Map<string, { deltaAmount: number; deltaPercent: number; isIncrease: boolean; isNew?: boolean }>();

    const threeMonthsAgo = new Date(period.start);
    threeMonthsAgo.setMonth(threeMonthsAgo.getMonth() - 3);

    const pastTransactions = transactions.filter((t) => {
      const d = new Date(t.date);
      return d >= threeMonthsAgo && d < period.start && t.type === 'EXPENSE';
    });

    categorySpending.forEach((curCat) => {
      let pastSum = 0;
      const pastMonthsWithSpend = new Set<string>();

      for (const t of pastTransactions) {
        const effAmt = getEffectiveExpenseAmount(t);
        if (effAmt <= 0) continue;
        let amt = 0;
        if (t.isSplit && t.splits && t.personalShareAmount === undefined) {
          const split = t.splits.find((s) => s.categoryId === curCat.id);
          if (split) amt = split.amount;
        } else if (t.categoryId === curCat.id) {
          amt = effAmt;
        }

        if (amt > 0) {
          pastSum += amt;
          pastMonthsWithSpend.add(t.date.slice(0, 7));
        }
      }

      if (pastSum === 0) {
        deltas.set(curCat.id, { deltaAmount: curCat.total, deltaPercent: 100, isIncrease: true, isNew: true });
        return;
      }

      const denominatorMonths = Math.max(1, pastMonthsWithSpend.size);
      const monthlyAvg = Math.round(pastSum / denominatorMonths);
      const deltaAmount = curCat.total - monthlyAvg;
      const deltaPercent = Math.round((deltaAmount / monthlyAvg) * 100);

      deltas.set(curCat.id, {
        deltaAmount,
        deltaPercent,
        isIncrease: deltaAmount >= 0,
      });
    });

    return deltas;
  }, [categorySpending, transactions, period.start]);

  // 50/30/20 Needs vs Wants vs Savings Breakdown based on Category Type
  const { needsAmount, wantsAmount, savingsAmount } = useMemo(() => {
    let needs = 0;
    let wants = 0;
    let explicitSavings = 0;

    const categoryMap = new Map(categories.map((c) => [c.id, c]));

    const classifyCategory = (catId: string): 'NEED' | 'WANT' | 'SAVING' => {
      const cat = categoryMap.get(catId);
      if (cat?.categoryType) return cat.categoryType;
      if (cat?.isInvestment) return 'SAVING';

      const catName = (cat?.name || '').toLowerCase();
      if (
        catId === 'cat_groceries' ||
        catId === 'cat_bills' ||
        catId === 'cat_fuel' ||
        catName.includes('rent') ||
        catName.includes('bill') ||
        catName.includes('utility') ||
        catName.includes('grocery') ||
        catName.includes('fuel') ||
        catName.includes('emi')
      ) {
        return 'NEED';
      }
      if (
        catName.includes('invest') ||
        catName.includes('saving') ||
        catName.includes('deposit') ||
        catName.includes('mutual') ||
        catName.includes('stock')
      ) {
        return 'SAVING';
      }
      return 'WANT';
    };

    for (const t of periodTransactions) {
      if (t.type === 'TRANSFER') {
        // Only investment transfers count as explicit savings; internal account transfers do not inflate savings
        if (
          t.categoryId === 'cat_investment' ||
          classifyCategory(t.categoryId) === 'SAVING'
        ) {
          explicitSavings += t.amount;
        }
        continue;
      }
      const effAmt = getEffectiveExpenseAmount(t);
      if (t.type !== 'EXPENSE' || effAmt <= 0) continue;

      if (t.isSplit && t.splits && t.splits.length > 0 && t.personalShareAmount === undefined) {
        for (const s of t.splits) {
          const type = classifyCategory(s.categoryId);
          if (type === 'NEED') needs += s.amount;
          else if (type === 'SAVING') explicitSavings += s.amount;
          else wants += s.amount;
        }
      } else {
        const type = classifyCategory(t.categoryId);
        if (type === 'NEED') needs += effAmt;
        else if (type === 'SAVING') explicitSavings += effAmt;
        else wants += effAmt;
      }
    }

    const netRetainedIncome = totalIncome > totalExpense ? totalIncome - totalExpense : 0;
    const totalSavings = explicitSavings + netRetainedIncome;

    return {
      needsAmount: needs,
      wantsAmount: wants,
      savingsAmount: totalSavings,
    };
  }, [periodTransactions, categories, totalIncome, totalExpense]);

  // Top Merchants (Expense)
  const topMerchants = useMemo<MerchantSpendItem[]>(() => {
    const merchantMap = new Map<string, { amount: IntegerMoney; count: number }>();

    for (const t of periodTransactions) {
      const effAmt = getEffectiveExpenseAmount(t);
      if (t.type !== 'EXPENSE' || effAmt <= 0) continue;
      const rawName = (t.merchantName || 'Unnamed Expense').trim();
      const current = merchantMap.get(rawName) || { amount: 0, count: 0 };
      current.amount += effAmt;
      current.count += 1;
      merchantMap.set(rawName, current);
    }

    return Array.from(merchantMap.entries())
      .map(([name, data]) => ({
        name,
        amount: data.amount,
        transactionCount: data.count,
      }))
      .sort((a, b) => b.amount - a.amount)
      .slice(0, 5);
  }, [periodTransactions]);

  // Top Income Sources (Inflow)
  const topIncomeSources = useMemo<MerchantSpendItem[]>(() => {
    const sourceMap = new Map<string, { amount: IntegerMoney; count: number }>();

    for (const t of periodTransactions) {
      const effIncome = getEffectiveIncomeAmount(t);
      if (t.type !== 'INCOME' || effIncome <= 0) continue;
      const rawName = (t.merchantName || 'Unnamed Income Source').trim();
      const current = sourceMap.get(rawName) || { amount: 0, count: 0 };
      current.amount += effIncome;
      current.count += 1;
      sourceMap.set(rawName, current);
    }

    return Array.from(sourceMap.entries())
      .map(([name, data]) => ({
        name,
        amount: data.amount,
        transactionCount: data.count,
      }))
      .sort((a, b) => b.amount - a.amount)
      .slice(0, 5);
  }, [periodTransactions]);

  // Historical Cash Flow Points
  const cashFlowData = useMemo<MonthlyCashFlowPoint[]>(() => {
    const points: MonthlyCashFlowPoint[] = [];

    if (timeframe === 'MONTH') {
      const year = period.start.getFullYear();
      const month = period.start.getMonth();
      const daysInMonth = new Date(year, month + 1, 0).getDate();

      const weekRanges = [
        { startDay: 1, endDay: Math.min(7, daysInMonth), label: 'W1' },
        { startDay: 8, endDay: Math.min(14, daysInMonth), label: 'W2' },
        { startDay: 15, endDay: Math.min(21, daysInMonth), label: 'W3' },
        { startDay: 22, endDay: Math.min(28, daysInMonth), label: 'W4' },
      ];
      if (daysInMonth > 28) {
        weekRanges.push({ startDay: 29, endDay: daysInMonth, label: 'W5' });
      }

      for (const range of weekRanges) {
        const wStart = new Date(year, month, range.startDay, 0, 0, 0, 0);
        const wEnd = new Date(year, month, range.endDay, 23, 59, 59, 999);

        let income = 0;
        let expense = 0;
        for (const t of transactions) {
          const d = new Date(t.date);
          if (d >= wStart && d <= wEnd) {
            if (t.type === 'INCOME') income += getEffectiveIncomeAmount(t);
            if (t.type === 'EXPENSE') expense += getEffectiveExpenseAmount(t);
          }
        }
        points.push({
          label: range.label,
          fullLabel: formatDateRangeDDMMYYYY(wStart, wEnd),
          income,
          expense,
        });
      }
    } else if (timeframe === 'YEAR') {
      const yearNum = period.start.getFullYear();
      const monthNames = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
      for (let m = 0; m < 12; m++) {
        const mStart = new Date(yearNum, m, 1, 0, 0, 0);
        const mEnd = new Date(yearNum, m + 1, 0, 23, 59, 59);

        let income = 0;
        let expense = 0;
        for (const t of transactions) {
          const d = new Date(t.date);
          if (d >= mStart && d <= mEnd) {
            if (t.type === 'INCOME') income += getEffectiveIncomeAmount(t);
            if (t.type === 'EXPENSE') expense += getEffectiveExpenseAmount(t);
          }
        }
        points.push({
          label: monthNames[m],
          fullLabel: formatDateRangeDDMMYYYY(mStart, mEnd),
          income,
          expense,
        });
      }
    } else if (timeframe === 'QUARTER') {
      const yearNum = period.start.getFullYear();
      const startMonth = period.start.getMonth();
      const monthNames = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
      for (let i = 0; i < 3; i++) {
        const m = startMonth + i;
        const mStart = new Date(yearNum, m, 1, 0, 0, 0, 0);
        const mEnd = new Date(yearNum, m + 1, 0, 23, 59, 59, 999);

        let income = 0;
        let expense = 0;
        for (const t of transactions) {
          const d = new Date(t.date);
          if (d >= mStart && d <= mEnd) {
            if (t.type === 'INCOME') income += getEffectiveIncomeAmount(t);
            if (t.type === 'EXPENSE') expense += getEffectiveExpenseAmount(t);
          }
        }
        points.push({
          label: monthNames[m],
          fullLabel: formatDateRangeDDMMYYYY(mStart, mEnd),
          income,
          expense,
        });
      }
    } else {
      // WEEK
      const ref = new Date(period.start);
      const dayNames = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
      for (let i = 0; i < 7; i++) {
        const dStart = new Date(ref.getFullYear(), ref.getMonth(), ref.getDate() + i, 0, 0, 0, 0);
        const dEnd = new Date(ref.getFullYear(), ref.getMonth(), ref.getDate() + i, 23, 59, 59, 999);

        let income = 0;
        let expense = 0;
        for (const t of transactions) {
          const d = new Date(t.date);
          if (d >= dStart && d <= dEnd) {
            if (t.type === 'INCOME') income += getEffectiveIncomeAmount(t);
            if (t.type === 'EXPENSE') expense += getEffectiveExpenseAmount(t);
          }
        }
        points.push({
          label: dayNames[dStart.getDay()],
          fullLabel: formatDateDDMMYYYY(dStart),
          income,
          expense,
        });
      }
    }

    return points;
  }, [transactions, period.start, timeframe]);

  // Daily Spending Map for Calendar Grid
  const dailySpendingMap = useMemo(() => {
    const map = new Map<string, IntegerMoney>();
    for (const t of periodTransactions) {
      const effAmt = getEffectiveExpenseAmount(t);
      if (t.type !== 'EXPENSE' || effAmt <= 0) continue;
      const dateKey = t.date.slice(0, 10);
      map.set(dateKey, (map.get(dateKey) || 0) + effAmt);
    }
    return map;
  }, [periodTransactions]);

  const domainTabs: Array<{ id: DomainTab; label: string; icon: any }> = [
    { id: 'spending', label: 'Spending', icon: PieChart },
    { id: 'income', label: 'Income', icon: TrendingUp },
    { id: 'trends', label: 'Trends', icon: Activity },
    { id: 'habits', label: 'Habits', icon: Calendar },
  ];

  return (
    <SafeAreaView style={[styles.safeArea, { backgroundColor: colors.bgApp }]}>
      <View style={[styles.appContainer, { backgroundColor: colors.bgApp }]}>
        {/* Header & Tab Strip with Luminous Overhead Horizon Accent */}
        <View style={styles.topModeZone}>
          <View style={StyleSheet.absoluteFill} pointerEvents="none">
            <Svg width="100%" height="100%" preserveAspectRatio="none" viewBox="0 0 100 100">
              <Defs>
                <LinearGradient id="analyticsModeGlow" x1="0" y1="0" x2="0" y2="1">
                  <Stop offset="0%" stopColor={modeTheme.accent} stopOpacity={modeTheme.glowOpacity} />
                  <Stop offset="100%" stopColor={modeTheme.accent} stopOpacity={0} />
                </LinearGradient>
              </Defs>
              <Rect x="0" y="0" width="100" height="100" fill="url(#analyticsModeGlow)" />
            </Svg>
          </View>

          {/* Crisp 2.5px Top Overhead Light Edge */}
          <View style={[styles.topHorizonStripe, { backgroundColor: modeTheme.accent }]} />

          {/* Screen Header Bar */}
          <View style={[styles.headerBar, { borderBottomColor: modeTheme.headerBorder }]}>
            <View style={styles.headerTitleCol}>
              <Text
                style={[styles.headerTitle, { color: colors.textPrimary }]}
                numberOfLines={1}
                adjustsFontSizeToFit
                minimumFontScale={0.82}
              >
                <Text style={{ color: modeTheme.accent }}>{modeTheme.modeWord}</Text> Analytics
              </Text>
            </View>

            {activeTab !== 'habits' && (
              <TouchableOpacity
                onPress={() => {
                  if (selectedCategoryDialId) setSelectedCategoryDialId(null);
                  setIsTimeframeModalOpen(true);
                }}
                activeOpacity={0.8}
                style={[styles.timeframeButton, { backgroundColor: modeTheme.pillBg, borderColor: modeTheme.border }]}
                accessibilityRole="button"
                accessibilityLabel={`Select timeframe: currently ${modeTheme.modeWord} (${period.label})`}
              >
                <View style={[styles.modeDot, { backgroundColor: modeTheme.accent }]} />
                <Text style={[styles.timeframeButtonText, { color: colors.textPrimary }]}>{period.label}</Text>
                <View style={styles.timeframeChevronWrapper}>
                  <ChevronDown size={12} color={modeTheme.accent} strokeWidth={2.4} />
                </View>
              </TouchableOpacity>
            )}
          </View>

          {/* 4 In-Page Domain Segmented Tabs (Spending | Income | Trends | Habits) */}
          <View style={styles.tabBarContainer}>
            <SegmentedTabs
              tabs={[
                { key: 'spending', label: 'Spending', icon: PieChart },
                { key: 'income', label: 'Income', icon: TrendingUp },
                { key: 'trends', label: 'Trends', icon: Activity },
                { key: 'habits', label: 'Habits', icon: Calendar },
              ]}
              activeTab={activeTab}
              onTabChange={(tab) => {
                if (selectedCategoryDialId) setSelectedCategoryDialId(null);
                setActiveTab(tab as DomainTab);
              }}
              showIcons={false}
              size="md"
              accentColor={modeTheme.tabFill}
              containerBorderColor={modeTheme.headerBorder}
            />
          </View>
        </View>

        {/* Body Analytics Widgets Scroll Area */}
        <ScrollView
          showsVerticalScrollIndicator={false}
          contentContainerStyle={styles.scrollContent}
          onScrollBeginDrag={() => {
            if (selectedCategoryDialId) setSelectedCategoryDialId(null);
          }}
        >
          {/* TAB 1: SPENDING DOMAIN */}
          {activeTab === 'spending' && (
            <>
              {/* 1. Daily Safe-to-Spend Hero Pace Gauge */}
              <Pressable
                disabled={!selectedCategoryDialId}
                onPress={() => setSelectedCategoryDialId(null)}
              >
                <SpendingPaceCard
                  monthlyBudget={totalBudget}
                  monthToDateSpending={totalExpense}
                  remainingDays={remainingDays}
                  totalDaysInPeriod={totalDaysInPeriod}
                  timeframeLabel={period.label}
                  hideBalances={hideBalances}
                  onConfigureBudget={() => router.push('/(tabs)/profile')}
                />
              </Pressable>

              {/* 2. Category Breakdown Donut Dial & MoM Deltas */}
              <CategoryDonutDial
                categorySpending={categorySpending}
                totalExpense={totalExpense}
                transactions={periodTransactions}
                periodLabel={period.label}
                categoryDeltas={categoryDeltas}
                hideBalances={hideBalances}
                selectedCategoryId={selectedCategoryDialId}
                onSelectCategory={setSelectedCategoryDialId}
                onSelectTransaction={(tx) => setInspectingTx(tx)}
                onEditTransaction={(tx) => setEditingTx(tx)}
                onDeleteTransaction={async (id) => {
                  await repo.deleteTransaction(id);
                  await loadData();
                }}
              />

              {/* 3. Top Spending Destinations Ranking */}
              <Pressable
                disabled={!selectedCategoryDialId}
                onPress={() => setSelectedCategoryDialId(null)}
              >
                <TopMerchantsCard
                  title="Top Spending Destinations"
                  isIncome={false}
                  merchants={topMerchants}
                  hideBalances={hideBalances}
                  onSelectMerchant={(merchantName) => {
                    setSelectedMerchantName(merchantName);
                    setSelectedMerchantIsIncome(false);
                    setIsMerchantDrawerOpen(true);
                  }}
                />
              </Pressable>

              {/* 4. Category Budget Envelopes Section */}
              <Pressable
                disabled={!selectedCategoryDialId}
                onPress={() => setSelectedCategoryDialId(null)}
              >
                <BudgetEnvelopesSection
                  categorySpending={categorySpending}
                  categories={categories}
                  budgets={budgets}
                  transactions={periodTransactions}
                  periodLabel={period.label}
                  categoryDeltas={categoryDeltas}
                  hideBalances={hideBalances}
                  onSelectTransaction={(tx) => setInspectingTx(tx)}
                  onEditTransaction={(tx) => setEditingTx(tx)}
                  onDeleteTransaction={async (id) => {
                    await repo.deleteTransaction(id);
                    await loadData();
                  }}
                />
              </Pressable>
            </>
          )}

          {/* TAB 2: INCOME DOMAIN */}
          {activeTab === 'income' && (
            <>
              {/* 1. Savings Rate Progress Ring */}
              <SavingsRateRing
                totalIncome={totalIncome}
                totalExpense={totalExpense}
                pendingReceivables={periodPendingReceivables}
                savingsTargetPercent={targetSavingsPct}
                previousPeriodRate={prevSavingsRate}
                hideBalances={hideBalances}
              />

              {/* 2. 50 / 30 / 20 Rule Allocation Capsule */}
              <NeedsWantsCapsule
                needsAmount={needsAmount}
                wantsAmount={wantsAmount}
                savingsAmount={savingsAmount}
                totalSpending={totalExpense}
                hideBalances={hideBalances}
                targetNeedsPct={targetNeedsPct}
                targetWantsPct={targetWantsPct}
                targetSavingsPct={targetSavingsPct}
              />

              {/* 3. Top Income Sources */}
              <TopMerchantsCard
                title="Top Income Sources"
                isIncome={true}
                merchants={topIncomeSources}
                hideBalances={hideBalances}
                onSelectMerchant={(sourceName) => {
                  setSelectedMerchantName(sourceName);
                  setSelectedMerchantIsIncome(true);
                  setIsMerchantDrawerOpen(true);
                }}
              />
            </>
          )}

          {/* TAB 3: TRENDS DOMAIN */}
          {activeTab === 'trends' && (
            <>
              {/* 1. Side-by-Side Cash Flow Bar Chart (Inflow vs Outflow over Time) */}
              <CashFlowBarChart
                data={cashFlowData}
                hideBalances={hideBalances}
                timeframeLabel={
                  timeframe === 'WEEK'
                    ? 'Daily Cash Flow'
                    : timeframe === 'MONTH'
                      ? 'Weekly Cash Flow'
                      : 'Monthly Cash Flow'
                }
                subtitle={
                  timeframe === 'WEEK'
                    ? 'Inflow & Outflow by Day'
                    : timeframe === 'MONTH'
                      ? 'Inflow & Outflow by Week'
                      : timeframe === 'QUARTER'
                        ? 'Inflow & Outflow across 3 months'
                        : 'Inflow & Outflow by Month'
                }
              />

              {/* 2. Spending Velocity Spline Curve */}
              <SpendingVelocityCard
                transactions={periodTransactions}
                totalExpense={totalExpense}
                totalBudget={totalBudget}
                periodStart={period.start}
                periodEnd={period.end}
                timeframe={timeframe}
                periodLabel={period.label}
                hideBalances={hideBalances}
                onSelectTransaction={(tx) => setInspectingTx(tx)}
              />
            </>
          )}

          {/* TAB 4: HABITS DOMAIN */}
          {activeTab === 'habits' && (
            <>
              {/* Monthly Spending Heatmap Calendar with Swipe Gestures & Highlights */}
              <SpendingCalendar
                year={period.start.getFullYear()}
                month={period.start.getMonth()}
                dailySpending={dailySpendingMap}
                transactions={transactions}
                hideBalances={hideBalances}
                onSelectTransaction={(tx) => setInspectingTx(tx)}
                onLongPressDate={(dateStr) => {
                  setSelectedCalendarDate(dateStr);
                  setIsDateDrawerOpen(true);
                }}
                onPrevMonth={() => {
                  setReferenceDate((prev) => {
                    const curYear = new Date().getFullYear();
                    const prevMonth = prev.getMonth() - 1;
                    if (prevMonth < 0) return prev;
                    return new Date(curYear, prevMonth, 1);
                  });
                }}
                onNextMonth={() => {
                  setReferenceDate((prev) => {
                    const curYear = new Date().getFullYear();
                    const nextMonth = prev.getMonth() + 1;
                    if (nextMonth > 11) return prev;
                    return new Date(curYear, nextMonth, 1);
                  });
                }}
              />
            </>
          )}
        </ScrollView>
      </View>

      {/* Date Spend Drawer */}
      <DateSpendDrawer
        visible={isDateDrawerOpen}
        onClose={() => setIsDateDrawerOpen(false)}
        dateStr={selectedCalendarDate}
        transactions={transactions}
        onSelectTransaction={(tx) => setInspectingTx(tx)}
      />

      {/* Top Merchants / Sources Drawer */}
      <TopMerchantsDrawer
        visible={isMerchantDrawerOpen}
        onClose={() => {
          setIsMerchantDrawerOpen(false);
          setSelectedMerchantName(null);
        }}
        merchantName={selectedMerchantName}
        isIncome={selectedMerchantIsIncome}
        transactions={periodTransactions}
        onSelectTransaction={(tx) => setInspectingTx(tx)}
      />

      {/* Transaction Detail Drawer */}
      <TransactionDetailDrawer
        visible={!!inspectingTx}
        transaction={inspectingTx}
        categories={categories}
        onClose={() => setInspectingTx(null)}
        onTransactionUpdated={loadData}
        onEdit={(tx) => {
          setEditingTx(tx);
          setInspectingTx(null);
        }}
        onDelete={async (id) => {
          await repo.deleteTransaction(id);
          await loadData();
          setInspectingTx(null);
        }}
      />

      {/* Edit Transaction Drawer */}
      <EditTransactionDrawer
        visible={!!editingTx}
        transaction={editingTx}
        onClose={() => setEditingTx(null)}
        onSave={async (updated) => {
          await repo.updateTransaction(updated.id, updated);
          await loadData();
          setEditingTx(null);
        }}
      />

      {/* Native Timeframe Bottom Sheet Modal (Instant selection) */}
      <Modal
        visible={isTimeframeModalOpen}
        transparent
        animationType="slide"
        onRequestClose={() => setIsTimeframeModalOpen(false)}
      >
        <View style={[styles.modalBackdrop, { backgroundColor: colors.modalBackdrop }]}>
          <Pressable
            style={StyleSheet.absoluteFill}
            onPress={() => setIsTimeframeModalOpen(false)}
            accessibilityRole="button"
            accessibilityLabel="Dismiss timeframe options"
          />

          <View style={[styles.timeframeSheetContainer, { backgroundColor: colors.bgCard, borderColor: colors.border }]}>
            {/* Pull Handle */}
            <View style={[styles.handle, { backgroundColor: colors.borderSubtle || colors.border }]} />

            {/* Header */}
            <View style={[styles.modalHeaderRow, { borderBottomColor: colors.borderDivider || colors.border }]}>
              <Text style={[styles.modalTitle, { color: colors.textPrimary }]}>Select Timeframe</Text>
            </View>

            {/* Presets List */}
            <View style={styles.presetList}>
              {[
                { key: 'WEEK', tf: 'WEEK' as AnalyticsTimeframe, label: 'This Week', desc: 'Current calendar week (Mon – Sun)' },
                { key: 'MONTH', tf: 'MONTH' as AnalyticsTimeframe, label: 'This Month', desc: 'Current calendar month' },
                { key: 'LAST_MONTH', tf: 'MONTH' as AnalyticsTimeframe, label: 'Last Month', desc: 'Previous month performance' },
                { key: 'QUARTER', tf: 'QUARTER' as AnalyticsTimeframe, label: 'This Quarter', desc: 'Current calendar quarter' },
                { key: 'YEAR', tf: 'YEAR' as AnalyticsTimeframe, label: 'This Year', desc: 'Full annual financial cycle' },
              ].map((preset) => {
                const now = new Date();
                const isThisMonth =
                  timeframe === 'MONTH' &&
                  referenceDate.getMonth() === now.getMonth() &&
                  referenceDate.getFullYear() === now.getFullYear();
                const isLastMonth = timeframe === 'MONTH' && !isThisMonth;
                const isSelected =
                  (preset.key === 'WEEK' && timeframe === 'WEEK') ||
                  (preset.key === 'MONTH' && isThisMonth) ||
                  (preset.key === 'LAST_MONTH' && isLastMonth) ||
                  (preset.key === 'QUARTER' && timeframe === 'QUARTER') ||
                  (preset.key === 'YEAR' && timeframe === 'YEAR');
                const presetTheme = TIMEFRAME_MODE_THEMES[preset.tf][isDark ? 'dark' : 'light'];

                return (
                  <Pressable
                    key={preset.key}
                    onPress={() => {
                      Haptics.selectionAsync().catch(() => { });
                      if (preset.key === 'WEEK') {
                        setTimeframe('WEEK');
                        setReferenceDate(now);
                      } else if (preset.key === 'MONTH') {
                        setTimeframe('MONTH');
                        setReferenceDate(now);
                      } else if (preset.key === 'LAST_MONTH') {
                        setTimeframe('MONTH');
                        setReferenceDate(new Date(now.getFullYear(), now.getMonth() - 1, 1));
                      } else if (preset.key === 'QUARTER') {
                        setTimeframe('QUARTER');
                        setReferenceDate(now);
                      } else if (preset.key === 'YEAR') {
                        setTimeframe('YEAR');
                        setReferenceDate(now);
                      }
                      setIsTimeframeModalOpen(false);
                    }}
                    style={[
                      styles.presetItem,
                      { backgroundColor: colors.bgApp, borderColor: colors.border },
                      isSelected && {
                        backgroundColor: presetTheme.pillBg,
                        borderColor: presetTheme.border,
                      },
                    ]}
                  >
                    <View style={styles.presetTextCol}>
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                        <View style={[styles.modeDot, { backgroundColor: presetTheme.accent, marginRight: 0 }]} />
                        <Text
                          style={[
                            styles.presetText,
                            {
                              color: isSelected
                                ? (isDark ? '#ffffff' : presetTheme.accent)
                                : colors.textPrimary,
                              fontFamily: isSelected ? 'Inter-Bold' : 'Inter-SemiBold',
                            },
                          ]}
                        >
                          {preset.label}
                        </Text>
                      </View>
                      <Text style={[styles.presetDesc, { color: colors.textSecondary }]}>{preset.desc}</Text>
                    </View>

                    {/* Radio Indicator */}
                    <View
                      style={[
                        styles.radioIndicator,
                        { borderColor: isSelected ? presetTheme.accent : (isDark ? '#475569' : colors.border) },
                      ]}
                    >
                      {isSelected && <View style={[styles.radioDot, { backgroundColor: presetTheme.accent }]} />}
                    </View>
                  </Pressable>
                );
              })}
            </View>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: 'transparent',
  },
  appContainer: {
    flex: 1,
    width: '100%',
    maxWidth: 500,
    alignSelf: 'center',
    backgroundColor: 'transparent',
  },
  topModeZone: {
    position: 'relative',
    overflow: 'hidden',
  },
  topHorizonStripe: {
    height: 2.5,
    width: '100%',
  },
  headerBar: {
    minHeight: 64,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: '#1e293b',
  },
  headerTitleCol: {
    flex: 1,
    marginRight: 12,
  },
  headerTitle: {
    color: '#ffffff',
    fontSize: 26,
    fontFamily: 'Inter-Bold',
    letterSpacing: -0.5,
  },
  timeframeButton: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'transparent',
    borderWidth: 1,
    borderColor: '#334155',
    borderRadius: 9999,
    height: 36,
    paddingHorizontal: 13,
    flexShrink: 0,
    flexWrap: 'nowrap',
  },
  timeframeButtonText: {
    color: '#cbd5e1',
    fontSize: 12,
    fontFamily: 'Inter-SemiBold',
    fontWeight: '600',
  },
  modeDot: {
    width: 7,
    height: 7,
    borderRadius: 4,
    marginRight: 7,
  },
  timeframeChevronWrapper: {
    marginLeft: 5,
    flexShrink: 0,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tabBarContainer: {
    width: '100%',
    paddingHorizontal: 16,
    paddingVertical: 8,
    backgroundColor: 'transparent',
  },
  scrollContent: {
    paddingHorizontal: 16,
    paddingBottom: 40,
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.75)',
    justifyContent: 'flex-end',
    alignItems: 'center',
    width: '100%',
  },
  timeframeSheetContainer: {
    width: '100%',
    maxWidth: 500,
    backgroundColor: 'transparent',
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    borderTopWidth: 1,
    borderLeftWidth: 1,
    borderRightWidth: 1,
    borderColor: '#1e293b',
    paddingHorizontal: 20,
    paddingTop: 12,
    paddingBottom: Platform.OS === 'ios' ? 32 : 24,
    ...Platform.select({
      ios: {
        shadowColor: '#000',
        shadowOffset: { width: 0, height: -8 },
        shadowOpacity: 0.4,
        shadowRadius: 16,
      },
      android: {
        elevation: 24,
      },
      web: {
        boxShadow: '0 -10px 20px rgba(0, 0, 0, 0.5)',
      },
    }),
  },
  handle: {
    width: 36,
    height: 4,
    borderRadius: 2,
    backgroundColor: '#334155',
    alignSelf: 'center',
    marginBottom: 14,
  },
  modalHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingBottom: 14,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(30, 41, 59, 0.8)',
    marginBottom: 12,
  },
  modalTitle: {
    color: '#ffffff',
    fontSize: 18,
    fontFamily: 'Inter-Bold',
    letterSpacing: -0.3,
  },
  modalCloseBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: '#1e293b',
    alignItems: 'center',
    justifyContent: 'center',
  },
  presetList: {
    paddingVertical: 2,
  },
  presetItem: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderRadius: 16,
    backgroundColor: 'transparent',
    borderWidth: 1,
    borderColor: '#1e293b',
    marginBottom: 8,
  },
  presetItemActive: {
    borderColor: 'rgba(139, 92, 246, 0.5)',
    backgroundColor: 'rgba(124, 58, 237, 0.12)',
  },
  presetTextCol: {
    flex: 1,
    marginRight: 12,
  },
  presetText: {
    color: '#cbd5e1',
    fontSize: 14,
    fontFamily: 'Inter-SemiBold',
    fontWeight: '600',
  },
  presetTextActive: {
    fontFamily: 'Inter-Bold',
  },
  presetDesc: {
    color: '#64748b',
    fontSize: 11,
    fontFamily: 'Inter-Regular',
    marginTop: 2,
  },
  radioIndicator: {
    width: 20,
    height: 20,
    borderRadius: 10,
    borderWidth: 2,
    borderColor: '#475569',
    alignItems: 'center',
    justifyContent: 'center',
  },
  radioIndicatorSelected: {
    borderColor: '#8b5cf6',
  },
  radioDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: '#8b5cf6',
  },
});
