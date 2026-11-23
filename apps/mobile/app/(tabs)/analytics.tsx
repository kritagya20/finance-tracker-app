import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { View, Text, SafeAreaView, ScrollView, Pressable } from 'react-native';
import { DateCapsulePopover } from '../../components/analytics/DateCapsulePopover';
import { CategoryDonutDial } from '../../components/analytics/CategoryDonutDial';
import { CashFlowBarChart } from '../../components/analytics/CashFlowBarChart';
import { SpendingVelocityCard } from '../../components/analytics/SpendingVelocityCard';
import { SpendingCalendar } from '../../components/analytics/SpendingCalendar';
import { TopMerchantsCard } from '../../components/analytics/TopMerchantsCard';
import { NeedsWantsCapsule } from '../../components/analytics/NeedsWantsCapsule';
import { SpendingPaceCard } from '../../components/analytics/SpendingPaceCard';
import { BudgetEnvelopesSection } from '../../components/analytics/BudgetEnvelopesSection';
import { SavingsRateRing } from '../../components/analytics/SavingsRateRing';
import { CategoryBreakdownDrawer } from '../../components/analytics/CategoryBreakdownDrawer';
import { DateSpendDrawer } from '../../components/analytics/DateSpendDrawer';
import { TopMerchantsDrawer } from '../../components/analytics/TopMerchantsDrawer';
import { VelocitySpendDrawer } from '../../components/analytics/VelocitySpendDrawer';
import { SqliteFinanceRepository } from '../../services/SqliteFinanceRepository';
import { DatePreset, Category, Budget, Transaction } from '@/domain/models/types';
import { router } from 'expo-router';

export default function AnalyticsScreen() {
  const [activeDomainTab, setActiveDomainTab] = useState<'SPENDING' | 'INCOME' | 'TRENDS' | 'HABITS'>('SPENDING');
  const [timeframe, setTimeframe] = useState<DatePreset>('THIS_MONTH');
  const [headerLabel, setHeaderLabel] = useState('Sep 2026');

  // Drill-down drawers state
  const [isCategoryDrawerOpen, setIsCategoryDrawerOpen] = useState(false);
  const [isDateDrawerOpen, setIsDateDrawerOpen] = useState(false);
  const [selectedDateStr, setSelectedDateStr] = useState<string | null>(null);
  const [isMerchantDrawerOpen, setIsMerchantDrawerOpen] = useState(false);
  const [selectedMerchantName, setSelectedMerchantName] = useState<string | null>(null);
  const [isVelocityDrawerOpen, setIsVelocityDrawerOpen] = useState(false);

  const [categories, setCategories] = useState<Category[]>([]);
  const [budgets, setBudgets] = useState<Budget[]>([]);
  const [transactions, setTransactions] = useState<Transaction[]>([]);

  const repo = useMemo(() => new SqliteFinanceRepository(), []);

  const loadData = useCallback(async () => {
    try {
      const [cats, bdgts, txs] = await Promise.all([
        repo.getCategories(),
        repo.getBudgets(),
        repo.getTransactions(),
      ]);
      setCategories(cats);
      setBudgets(bdgts);
      setTransactions(txs);
    } catch {
      // fallback
    }
  }, [repo]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  // Derived live metrics
  const totalExpensePaise = useMemo(() => {
    return transactions
      .filter((t) => t.type === 'EXPENSE')
      .reduce((sum, t) => sum + t.amount, 0);
  }, [transactions]);

  const totalIncomePaise = useMemo(() => {
    return transactions
      .filter((t) => t.type === 'INCOME')
      .reduce((sum, t) => sum + t.amount, 0);
  }, [transactions]);

  const totalBudgetPaise = useMemo(() => {
    if (!budgets || budgets.length === 0) return 5000000; // default ₹50,000
    return budgets.reduce((sum, b) => sum + b.limitAmount, 0);
  }, [budgets]);

  const categorySpending = useMemo(() => {
    return categories
      .map((cat) => {
        const total = transactions
          .filter((t) => t.type === 'EXPENSE' && t.categoryId === cat.id)
          .reduce((sum, t) => sum + t.amount, 0);
        return {
          id: cat.id,
          name: cat.name,
          total,
          colorHex: cat.colorHex,
        };
      })
      .filter((c) => c.total > 0);
  }, [categories, transactions]);

  const domainTabs = [
    { id: 'SPENDING', label: 'Spending' },
    { id: 'INCOME', label: 'Income' },
    { id: 'TRENDS', label: 'Trends' },
    { id: 'HABITS', label: 'Habits' },
  ];

  const handleTimeframeApply = (preset: DatePreset) => {
    setTimeframe(preset);
    switch (preset) {
      case 'THIS_WEEK':
        setHeaderLabel('This Week');
        break;
      case 'THIS_MONTH':
        setHeaderLabel('Sep 2026');
        break;
      case 'LAST_MONTH':
        setHeaderLabel('Aug 2026');
        break;
      case 'THIS_YEAR':
        setHeaderLabel('Year 2026');
        break;
      default:
        setHeaderLabel('Sep 2026');
    }
  };

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: '#020617' }}>
      <View style={{ flex: 1, width: '100%', maxWidth: 500, alignSelf: 'center', backgroundColor: '#020617' }}>
        {/* Header Bar */}
        <View className="px-4 py-3 border-b border-slate-800 flex-row items-center justify-between">
        <View>
          <Text className="text-white text-xl font-bold font-sans">
            Analytics & Insights
          </Text>
          <Text className="text-slate-400 text-xs font-sans mt-0.5">
            Financial velocity & cash flow breakdown
          </Text>
        </View>

        <DateCapsulePopover
          timeframe={timeframe}
          label={headerLabel}
          onApply={handleTimeframeApply}
        />
      </View>

      {/* Primary 4 Domain Tab Bar ([ Spending | Income | Trends | Habits ]) */}
      <View className="px-4 pt-3 pb-1 bg-slate-950">
        <View className="flex-row p-1 rounded-2xl bg-slate-900 border border-slate-800">
          {domainTabs.map((tab) => {
            const isSelected = activeDomainTab === tab.id;
            return (
              <Pressable
                key={tab.id}
                onPress={() => setActiveDomainTab(tab.id as any)}
                accessibilityRole="button"
                accessibilityLabel={tab.label}
                className={`flex-1 py-2.5 rounded-xl items-center active:scale-95 ${
                  isSelected ? 'bg-violet-600 shadow-sm' : ''
                }`}
              >
                <Text
                  className={`text-xs font-sans font-bold ${
                    isSelected ? 'text-white' : 'text-slate-400'
                  }`}
                >
                  {tab.label}
                </Text>
              </Pressable>
            );
          })}
        </View>
      </View>

      {/* Body Analytics Widgets */}
      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 32 }}
        className="flex-1"
      >
        {/* TAB 1: SPENDING DOMAIN */}
        {activeDomainTab === 'SPENDING' && (
          <>
            {/* Safe-to-Spend Hero Pace Gauge */}
            <SpendingPaceCard
              monthlyBudget={totalBudgetPaise}
              monthToDateSpending={totalExpensePaise}
              remainingDays={12}
              totalDaysInPeriod={30}
              timeframeLabel={headerLabel}
              onConfigureBudget={() => router.push('/(tabs)/profile')}
            />

            {/* Category Breakdown Donut Dial */}
            <Pressable onPress={() => setIsCategoryDrawerOpen(true)}>
              <CategoryDonutDial totalPaise={totalExpensePaise} />
            </Pressable>

            {/* 50 / 30 / 20 Allocation Capsule */}
            <NeedsWantsCapsule />

            {/* Category Budget Envelopes */}
            <BudgetEnvelopesSection
              categorySpending={categorySpending}
              categories={categories}
              budgets={budgets}
              transactions={transactions}
              onSelectCategory={(catId) => {
                setIsCategoryDrawerOpen(true);
              }}
            />
          </>
        )}

        {/* TAB 2: INCOME DOMAIN */}
        {activeDomainTab === 'INCOME' && (
          <>
            {/* Savings Rate Progress Ring */}
            <SavingsRateRing
              totalIncome={totalIncomePaise}
              totalExpense={totalExpensePaise}
              previousPeriodRate={35}
            />

            <CashFlowBarChart isYearly={timeframe === 'THIS_YEAR'} />
            <TopMerchantsCard />
          </>
        )}

        {/* TAB 3: TRENDS DOMAIN */}
        {activeDomainTab === 'TRENDS' && (
          <>
            <Pressable onPress={() => setIsVelocityDrawerOpen(true)}>
              <SpendingVelocityCard />
            </Pressable>

            <Pressable
              onPress={() => {
                setSelectedMerchantName('Top Spending Destinations');
                setIsMerchantDrawerOpen(true);
              }}
            >
              <TopMerchantsCard />
            </Pressable>
          </>
        )}

        {/* TAB 4: HABITS DOMAIN */}
        {activeDomainTab === 'HABITS' && (
          <>
            <View className="rounded-3xl border border-slate-800 bg-slate-900 p-5 my-3">
              <Text className="text-slate-400 text-xs font-sans font-medium uppercase tracking-wider mb-1">
                Spending Streaks & Consistency
              </Text>
              <View className="flex-row items-center justify-between mt-3">
                <View className="items-center">
                  <Text className="text-violet-400 font-mono text-2xl font-bold">14</Text>
                  <Text className="text-slate-400 text-xs font-sans">No-Spend Days</Text>
                </View>
                <View className="h-8 w-px bg-slate-800" />
                <View className="items-center">
                  <Text className="text-emerald-400 font-mono text-2xl font-bold">₹1,081</Text>
                  <Text className="text-slate-400 text-xs font-sans">Daily Avg</Text>
                </View>
                <View className="h-8 w-px bg-slate-800" />
                <View className="items-center">
                  <Text className="text-amber-400 font-mono text-2xl font-bold">₹2,140</Text>
                  <Text className="text-slate-400 text-xs font-sans">Weekend Avg</Text>
                </View>
              </View>
            </View>
            <SpendingCalendar />
          </>
        )}
      </ScrollView>
      </View>

      {/* Drill-down Drawers */}
      <CategoryBreakdownDrawer
        visible={isCategoryDrawerOpen}
        onClose={() => setIsCategoryDrawerOpen(false)}
        categories={categories}
        budgets={budgets}
        transactions={transactions}
        periodLabel={headerLabel}
      />

      <DateSpendDrawer
        visible={isDateDrawerOpen}
        onClose={() => setIsDateDrawerOpen(false)}
        dateStr={selectedDateStr}
        transactions={transactions}
      />

      <TopMerchantsDrawer
        visible={isMerchantDrawerOpen}
        onClose={() => setIsMerchantDrawerOpen(false)}
        merchantName={selectedMerchantName}
        transactions={transactions}
      />

      <VelocitySpendDrawer
        visible={isVelocityDrawerOpen}
        onClose={() => setIsVelocityDrawerOpen(false)}
        dayPoint={{
          day: 27,
          dateStr: new Date().toISOString(),
          cumulative: totalExpensePaise,
          daily: Math.round(totalExpensePaise / 30),
        }}
        transactions={transactions}
      />
    </SafeAreaView>
  );
}
