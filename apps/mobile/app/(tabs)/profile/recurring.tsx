import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Platform,
  Pressable,
  SafeAreaView,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import * as Haptics from 'expo-haptics';
import {
  ChevronRight,
  Plus,
  Repeat,
  Search,
  TrendingDown,
  TrendingUp,
} from '../../../components/icons';
import { EmptyState } from '../../../components/common/EmptyState';
import { RecurringRuleDrawer } from '../../../components/recurring/RecurringRuleDrawer';
import { RecurringSeriesDrawer } from '../../../components/recurring/RecurringSeriesDrawer';
import { TransactionDetailDrawer } from '../../../components/activity/TransactionDetailDrawer';
import {
  Account,
  Category,
  RecurringSeriesDetail,
  RecurringSeriesKind,
  RecurringSeriesWithStats,
  Transaction,
} from '@/domain/models/types';
import { FinanceService } from '@/services/FinanceService';
import { NotificationSchedulerService } from '@/services/NotificationSchedulerService';
import { formatCurrency } from '@/domain/engine/moneyUtils';
import { computeMonthOverMonthDiff } from '@/domain/engine/recurringUtils';
import { useTheme } from '../../../context/ThemeContext';
import { useToast } from '../../../context/ToastContext';
import { usePrivacy } from '../../../context/PrivacyContext';
import { COPY } from '@/constants/copy';

type KindFilter = 'ALL' | RecurringSeriesKind;

export default function RecurringSeriesScreen() {
  const { colors } = useTheme();
  const { hideBalances } = usePrivacy();
  const toast = useToast();
  const repo = useMemo(() => FinanceService.getRepo(), []);

  const [seriesList, setSeriesList] = useState<RecurringSeriesWithStats[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [loading, setLoading] = useState(true);
  const [filterKind, setFilterKind] = useState<KindFilter>('ALL');
  const [searchQuery, setSearchQuery] = useState('');

  const [isRuleDrawerOpen, setIsRuleDrawerOpen] = useState(false);
  const [editingSeries, setEditingSeries] = useState<RecurringSeriesWithStats | null>(null);

  const [detailDrawerOpen, setDetailDrawerOpen] = useState(false);
  const [detailLoading, setDetailLoading] = useState(false);
  const [activeDetail, setActiveDetail] = useState<RecurringSeriesDetail | null>(null);

  const [selectedTx, setSelectedTx] = useState<Transaction | null>(null);
  const [returnSeriesId, setReturnSeriesId] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    try {
      const [items, cats, accs] = await Promise.all([
        repo.getRecurringSeries(),
        repo.getCategories(),
        repo.getAccounts(),
      ]);
      setSeriesList(items || []);
      setCategories(cats || []);
      setAccounts(accs || []);
    } catch {
      // keep quiet empty/cached state on mount load failure
    } finally {
      setLoading(false);
    }
  }, [repo, toast]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const openSeriesDetail = async (id: string) => {
    setDetailDrawerOpen(true);
    setDetailLoading(true);
    try {
      const d = await repo.getRecurringSeriesDetail(id);
      setActiveDetail(d);
    } catch {
      toast.error(COPY.recurring.screen.toasts.loadDetailsFailed, COPY.recurring.screen.scopeTitle);
      setDetailDrawerOpen(false);
    } finally {
      setDetailLoading(false);
    }
  };

  const filteredSeries = useMemo(() => {
    return seriesList.filter((s) => {
      if (filterKind !== 'ALL' && s.seriesKind !== filterKind) return false;
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase().trim();
        const titleMatch = s.title.toLowerCase().includes(q);
        const kwMatch = (s.matchKeywords || []).some((k) => k.toLowerCase().includes(q));
        return titleMatch || kwMatch;
      }
      return true;
    });
  }, [seriesList, filterKind, searchQuery]);

  const totalThisMonth = useMemo(
    () => seriesList.reduce((acc, s) => acc + (s.type === 'EXPENSE' ? s.thisMonthAmount : 0), 0),
    [seriesList]
  );

  const handleSaveRule = async (payload: any, id?: string, opts?: { idempotencyKey?: string }) => {
    let savedDetail: RecurringSeriesDetail;
    if (id) {
      savedDetail = await repo.updateRecurringSeries(id, payload);
      setActiveDetail(savedDetail);
    } else {
      savedDetail = await repo.createRecurringSeries(payload, opts);
    }
    const syncRes = await NotificationSchedulerService.syncBillReminder(savedDetail.series);
    if (syncRes.permissionDenied) {
      toast.info(COPY.recurring.ruleDrawer.toasts.reminderPermissionDenied, COPY.recurring.screen.scopeTitle);
    }
    await loadData();
  };

  const handleDeleteSeries = async (id: string) => {
    await repo.deleteRecurringSeries(id, true);
    await NotificationSchedulerService.cancelBillReminder(id);
    setActiveDetail(null);
    await loadData();
  };

  const handleBackfill = async (id: string, opts?: { idempotencyKey?: string }) => {
    const res = await repo.backfillRecurringSeries(id, opts);
    setActiveDetail(res.detail);
    toast.success(
      COPY.recurring.screen.toasts.linkedEntries(res.linkedCount),
      COPY.recurring.screen.scopeTitle
    );
    await loadData();
  };

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.bgApp }}>
      <View style={styles.container}>
        {/* Clean Minimal Header matching Accounts & Categories */}
        <View
          style={{ borderBottomColor: colors.borderDivider, backgroundColor: colors.bgApp }}
          className="px-4 py-3 border-b"
        >
          <Text style={{ color: colors.textPrimary, fontFamily: 'Inter-Bold' }} className="text-lg">
            {COPY.recurring.screen.scopeTitle}
          </Text>
          <Text style={{ color: colors.textSecondary, fontFamily: 'Inter-Regular' }} className="text-xs mt-0.5">
            {COPY.recurring.screen.subtitle(
              seriesList.length,
              hideBalances ? COPY.common.privacy.maskedShort : formatCurrency(totalThisMonth, 'INR', 'auto')
            )}
          </Text>
        </View>

        {/* Compact Search & Filter Row */}
        <View className="px-4 pt-3 pb-1 gap-y-2.5">
          <View
            style={{ backgroundColor: colors.bgCardSubtle, borderColor: colors.border }}
            className="flex-row items-center px-4 py-2.5 rounded-full border"
          >
            <Search size={15} color={colors.textMuted} className="mr-2.5" />
            <TextInput
              value={searchQuery}
              onChangeText={setSearchQuery}
              placeholder={COPY.recurring.screen.searchPlaceholder}
              placeholderTextColor={colors.textMuted}
              autoComplete="off"
              style={[
                { color: colors.textPrimary, fontFamily: 'Inter-Regular', flex: 1 },
                Platform.select({ web: { outlineStyle: 'none' } as any }),
              ]}
              className="text-xs outline-none input-bg-subtle"
              clearButtonMode="while-editing"
            />
          </View>

          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            style={{ flexGrow: 0 }}
            contentContainerStyle={{ flexDirection: 'row', alignItems: 'center', paddingBottom: 4 }}
          >
            {[
              { id: 'ALL' as KindFilter, label: COPY.recurring.screen.filters.all },
              { id: 'TRACKED_GROUP' as KindFilter, label: COPY.recurring.screen.filters.frequent },
              { id: 'SCHEDULED_BILL' as KindFilter, label: COPY.recurring.screen.filters.bills },
            ].map((tab) => {
              const active = filterKind === tab.id;
              return (
                <TouchableOpacity
                  key={tab.id}
                  onPress={() => {
                    Haptics.selectionAsync().catch(() => {});
                    setFilterKind(tab.id);
                  }}
                  activeOpacity={0.8}
                  style={[
                    styles.filterPill,
                    active
                      ? styles.filterPillActive
                      : { backgroundColor: colors.bgCardSubtle, borderColor: colors.border },
                  ]}
                >
                  <Text
                    style={{
                      color: active ? '#ffffff' : colors.textSecondary,
                      fontFamily: 'Inter-SemiBold',
                      fontSize: 12,
                    }}
                  >
                    {tab.label}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </ScrollView>
        </View>

        {/* Series Cards List */}
        <ScrollView
          style={{ flex: 1 }}
          contentContainerStyle={{ padding: 16, paddingBottom: 96 }}
          showsVerticalScrollIndicator={false}
        >
          {loading ? (
            <View className="py-16 items-center">
              <ActivityIndicator size="small" color={colors.primaryLight} />
            </View>
          ) : filteredSeries.length === 0 ? (
            <EmptyState
              icon={Repeat}
              title={COPY.recurring.screen.emptyTitle}
              description={COPY.recurring.screen.emptyDescription}
              actionLabel={COPY.recurring.screen.addSeriesCta}
              onAction={() => {
                setEditingSeries(null);
                setIsRuleDrawerOpen(true);
              }}
            />
          ) : (
            <View className="gap-y-2">
              {filteredSeries.map((s) => {
                const mom = computeMonthOverMonthDiff(s.thisMonthAmount, s.prevMonthAmount);
                return (
                  <Pressable
                    key={s.id}
                    onPress={() => openSeriesDetail(s.id)}
                    onLongPress={() => {
                      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
                      setEditingSeries(s);
                      setIsRuleDrawerOpen(true);
                    }}
                    style={({ pressed }) => ({
                      backgroundColor: colors.bgCard,
                      borderColor: colors.border,
                      opacity: pressed ? 0.85 : 1,
                    })}
                    className="p-3.5 rounded-2xl border flex-row items-center justify-between"
                  >
                    <View className="flex-row items-center gap-x-3 flex-1 mr-3">
                      <View
                        style={{
                          backgroundColor: colors.primaryBg,
                          borderColor: colors.primaryBorder,
                        }}
                        className="size-10 rounded-xl border items-center justify-center flex-shrink-0"
                      >
                        <Repeat size={17} color={colors.primaryLight} />
                      </View>

                      <View className="flex-1 min-w-0">
                        <Text
                          numberOfLines={1}
                          style={{ color: colors.textPrimary, fontFamily: 'Inter-Bold' }}
                          className="text-sm"
                        >
                          {s.title}
                        </Text>
                        <Text
                          numberOfLines={1}
                          style={{ color: colors.textSecondary, fontFamily: 'Inter-Medium' }}
                          className="text-[11px] mt-0.5"
                        >
                          {COPY.recurring.screen.cardSubtitle(
                            s.allTimeCount,
                            hideBalances ? COPY.common.privacy.maskedShort : formatCurrency(s.allTimeAmount, 'INR', 'auto')
                          )}
                        </Text>
                      </View>
                    </View>

                    <View className="items-end flex-shrink-0">
                      <View className="flex-row items-center gap-x-1">
                        <Text
                          style={{ color: colors.textPrimary, fontFamily: 'JetBrainsMono-Bold' }}
                          className="text-sm"
                        >
                          {hideBalances ? COPY.common.privacy.maskedAmount : formatCurrency(s.thisMonthAmount, 'INR', 'auto')}
                        </Text>
                        <ChevronRight size={13} color={colors.textMuted} />
                      </View>
                      {s.prevMonthAmount > 0 && !hideBalances ? (
                        <View className="flex-row items-center gap-x-0.5 mt-0.5">
                          {mom.direction === 'up' ? (
                            <TrendingUp size={10} color={colors.expense} />
                          ) : mom.direction === 'down' ? (
                            <TrendingDown size={10} color={colors.income} />
                          ) : null}
                          <Text
                            style={{
                              color:
                                mom.direction === 'up'
                                  ? colors.expense
                                  : mom.direction === 'down'
                                  ? colors.income
                                  : colors.textMuted,
                              fontFamily: 'JetBrainsMono-Medium',
                            }}
                            className="text-[10px]"
                          >
                            {mom.deltaPaise >= 0 ? '+' : '−'}
                            {formatCurrency(mom.absDeltaPaise, 'INR', 'auto')}
                          </Text>
                        </View>
                      ) : null}
                    </View>
                  </Pressable>
                );
              })}
            </View>
          )}
        </ScrollView>

        {/* Clean Bottom Action Footer matching Accounts/Categories */}
        <View
          style={{ backgroundColor: colors.bgApp, borderTopColor: colors.borderDivider }}
          className="px-4 py-3 border-t"
        >
          <Pressable
            onPress={() => {
              Haptics.selectionAsync().catch(() => {});
              setEditingSeries(null);
              setIsRuleDrawerOpen(true);
            }}
            style={{ backgroundColor: colors.primary }}
            className="h-12 rounded-2xl flex-row items-center justify-center gap-x-2 active:scale-[0.98]"
          >
            <Plus size={18} color="#ffffff" />
            <Text style={{ color: '#ffffff', fontFamily: 'Inter-Bold' }} className="text-sm">
              {COPY.recurring.screen.addSeriesCta}
            </Text>
          </Pressable>
        </View>
      </View>

      <RecurringSeriesDrawer
        visible={detailDrawerOpen}
        detail={activeDetail}
        loading={detailLoading}
        categories={categories}
        accounts={accounts}
        hideBalances={hideBalances}
        onClose={() => {
          setDetailDrawerOpen(false);
          setActiveDetail(null);
        }}
        onBackfill={handleBackfill}
        onDeleteSeries={handleDeleteSeries}
        onEditRule={(s) => {
          setDetailDrawerOpen(false);
          setEditingSeries(s);
          setIsRuleDrawerOpen(true);
        }}
        onSelectTransaction={(tx) => {
          setReturnSeriesId(activeDetail?.series.id || null);
          setDetailDrawerOpen(false);
          setSelectedTx(tx);
        }}
      />

      <RecurringRuleDrawer
        visible={isRuleDrawerOpen}
        editingSeries={editingSeries}
        categories={categories}
        accounts={accounts}
        onClose={() => {
          setIsRuleDrawerOpen(false);
          setEditingSeries(null);
        }}
        onSave={handleSaveRule}
        onDelete={handleDeleteSeries}
      />

      <TransactionDetailDrawer
        visible={Boolean(selectedTx)}
        transaction={selectedTx}
        categories={categories}
        accounts={accounts}
        showBack={Boolean(returnSeriesId)}
        onBack={() => {
          const sid = returnSeriesId;
          setSelectedTx(null);
          setReturnSeriesId(null);
          if (sid) openSeriesDetail(sid);
        }}
        onClose={() => {
          setSelectedTx(null);
          setReturnSeriesId(null);
        }}
        onTransactionUpdated={(updated) => {
          if (updated) setSelectedTx(updated);
          loadData();
        }}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    width: '100%',
    maxWidth: 500,
    alignSelf: 'center',
  },
  filterPill: {
    height: 32,
    paddingHorizontal: 14,
    borderRadius: 999,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 8,
  },
  filterPillActive: {
    backgroundColor: '#7c3aed',
    borderColor: '#8b5cf6',
  },
});
