import React from 'react';
import { View, Text, Pressable, StyleSheet } from 'react-native';
import { useRouter } from 'expo-router';
import * as Haptics from 'expo-haptics';
import { Receipt } from '../icons';
import { Category, Transaction } from '@/domain/models/types';
import { TransactionItem } from '../common/TransactionItem';
import { EmptyState } from '../common/EmptyState';
import { useTheme } from '../../context/ThemeContext';
import { COPY } from '@/constants/copy';

interface RecentActivityProps {
  transactions?: Transaction[];
  categories?: Category[];
  hideBalances: boolean;
  onSeeAll?: () => void;
  onSelectTransaction?: (tx: Transaction) => void;
  onOpenAddModal?: () => void;
}

export const RecentActivity: React.FC<RecentActivityProps> = ({
  transactions = [],
  categories = [],
  hideBalances,
  onSeeAll,
  onSelectTransaction,
  onOpenAddModal,
}) => {
  const router = useRouter();
  const { colors } = useTheme();

  const handleSeeAll = () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    if (onSeeAll) {
      onSeeAll();
    } else {
      router.push('/(tabs)/activity');
    }
  };

  const handleSelect = (tx: Transaction) => {
    if (onSelectTransaction) {
      onSelectTransaction(tx);
    } else {
      handleSeeAll();
    }
  };

  return (
    <View style={styles.container}>
      {/* Header Row */}
      <View style={styles.headerRow}>
        <Text style={[styles.title, { color: colors.textPrimary }]}>{COPY.dashboard.recentActivity.title}</Text>
        {transactions.length > 0 && (
          <Pressable
            onPress={handleSeeAll}
            style={styles.seeAllBtn}
            className="active:opacity-70"
            hitSlop={8}
          >
            <Text style={[styles.seeAllText, { color: colors.primaryLight }]}>{COPY.dashboard.recentActivity.seeAllCta}</Text>
          </Pressable>
        )}
      </View>

      {/* Transactions Feed */}
      {transactions.length === 0 ? (
        <EmptyState
          icon={Receipt}
          title={COPY.dashboard.recentActivity.emptyTitle}
          description={COPY.dashboard.recentActivity.emptyDescription}
          actionLabel={onOpenAddModal ? COPY.dashboard.recentActivity.emptyCta : undefined}
          onAction={onOpenAddModal}
        />
      ) : (
        <View style={[styles.list, { backgroundColor: colors.bgCard, borderColor: colors.border }]}>
          {transactions.slice(0, 5).map((tx) => (
            <TransactionItem
              key={tx.id}
              transaction={tx}
              category={categories.find((c) => c.id === tx.categoryId)}
              categories={categories}
              variant="activity"
              hideBalances={hideBalances}
              onClick={handleSelect}
              containerBg={colors.bgCard}
            />
          ))}
        </View>
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    marginHorizontal: 16,
    marginVertical: 12,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 12,
    paddingHorizontal: 2,
  },
  title: {
    fontSize: 18,
    fontWeight: '700',
    color: '#f8fafc',
    letterSpacing: -0.3,
  },
  seeAllBtn: {
    paddingVertical: 4,
    paddingHorizontal: 8,
  },
  seeAllText: {
    fontSize: 13,
    fontWeight: '600',
    color: '#a78bfa',
  },
  list: {
    backgroundColor: '#0f172a',
    borderRadius: 24,
    borderWidth: 1,
    borderColor: '#1e293b',
    overflow: 'hidden',
    paddingVertical: 2,
  },
});
