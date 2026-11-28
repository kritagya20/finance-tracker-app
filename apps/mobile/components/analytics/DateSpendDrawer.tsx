import React, { useEffect, useRef, useMemo } from 'react';
import {
  View,
  Text,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Platform,
  Animated,
  Easing,
} from 'react-native';
import { ArrowLeft, X, Calendar, Sparkles } from '../icons';
import { Transaction } from '@/domain/models/types';
import { formatCurrency } from '@/domain/engine/moneyUtils';
import { formatDateDDMMYYYY } from '@/domain/engine/dateUtils';

interface DateSpendDrawerProps {
  visible: boolean;
  onClose: () => void;
  dateStr: string | null;
  transactions: Transaction[];
  onSelectTransaction?: (tx: Transaction) => void;
}

export const DateSpendDrawer: React.FC<DateSpendDrawerProps> = ({
  visible,
  onClose,
  dateStr,
  transactions,
  onSelectTransaction,
}) => {
  const dayTransactions = useMemo(() => {
    if (!visible || !dateStr) return [];
    const targetYMD = dateStr.slice(0, 10);
    return transactions.filter((t) => t.date.slice(0, 10) === targetYMD);
  }, [visible, dateStr, transactions]);

  const totalExpense = useMemo(() => {
    return dayTransactions
      .filter((t) => t.type === 'EXPENSE')
      .reduce((sum, t) => sum + t.amount, 0);
  }, [dayTransactions]);

  const totalIncome = useMemo(() => {
    return dayTransactions
      .filter((t) => t.type === 'INCOME')
      .reduce((sum, t) => sum + t.amount, 0);
  }, [dayTransactions]);

  const formattedDate = dateStr ? formatDateDDMMYYYY(dateStr) : '';
  const hasTransactions = dayTransactions.length > 0;

  // Animation drivers for empty state
  const animValue = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (!visible || hasTransactions) {
      animValue.setValue(0);
      return;
    }

    const loopAnimation = Animated.loop(
      Animated.sequence([
        Animated.timing(animValue, {
          toValue: 1,
          duration: 2000,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
        Animated.timing(animValue, {
          toValue: 0,
          duration: 2000,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
      ])
    );

    loopAnimation.start();

    return () => {
      loopAnimation.stop();
    };
  }, [visible, hasTransactions, animValue]);

  // Interpolated animation values
  const floatY = animValue.interpolate({
    inputRange: [0, 1],
    outputRange: [0, -8],
  });

  const orbScale = animValue.interpolate({
    inputRange: [0, 0.5, 1],
    outputRange: [1, 1.05, 1],
  });

  const haloScale = animValue.interpolate({
    inputRange: [0, 1],
    outputRange: [1, 1.35],
  });

  const haloOpacity = animValue.interpolate({
    inputRange: [0, 0.5, 1],
    outputRange: [0.6, 0.25, 0.05],
  });

  const sparkleRotate = animValue.interpolate({
    inputRange: [0, 1],
    outputRange: ['0deg', '20deg'],
  });

  const sparkleScale = animValue.interpolate({
    inputRange: [0, 0.5, 1],
    outputRange: [0.9, 1.15, 0.9],
  });

  return (
    <Modal visible={visible} animationType="slide" transparent>
      <View style={styles.backdrop}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} />
        <View style={styles.sheetContainer}>
          {/* Pull Handle */}
          <View className="w-9 h-1 rounded-full bg-slate-700/60 mx-auto my-2.5" />

          {/* Header */}
          <View className="flex-row items-center justify-between px-5 py-3 border-b border-slate-800">
            <View className="flex-row items-center gap-x-3">
              <Pressable
                onPress={onClose}
                className="size-10 rounded-full bg-slate-800/80 border border-slate-700 items-center justify-center active:scale-95"
              >
                <ArrowLeft size={18} color="#94a3b8" />
              </Pressable>
              <View>
                <Text className="text-white text-lg font-bold font-sans">
                  Daily Activity
                </Text>
                <Text className="text-slate-400 text-xs font-mono">
                  {formattedDate}
                </Text>
              </View>
            </View>

            <Pressable
              onPress={onClose}
              className="size-10 rounded-full bg-slate-800/80 border border-slate-700 items-center justify-center active:scale-95"
            >
              <X size={18} color="#94a3b8" />
            </Pressable>
          </View>

          {/* Summary Cards: ONLY displayed when transactions exist */}
          {hasTransactions && (
            <View className="p-4 flex-row gap-x-3 border-b border-slate-800/60">
              <View className="flex-1 p-3 rounded-2xl bg-rose-500/10 border border-rose-500/20">
                <Text className="text-rose-400 text-xs font-sans font-medium">Daily Outflow</Text>
                <Text className="text-rose-400 font-mono text-lg font-bold mt-0.5">
                  {formatCurrency(totalExpense)}
                </Text>
              </View>
              <View className="flex-1 p-3 rounded-2xl bg-emerald-500/10 border border-emerald-500/20">
                <Text className="text-emerald-400 text-xs font-sans font-medium">Daily Inflow</Text>
                <Text className="text-emerald-400 font-mono text-lg font-bold mt-0.5">
                  {formatCurrency(totalIncome)}
                </Text>
              </View>
            </View>
          )}

          {/* Feed or Animated Empty State */}
          <ScrollView
            className="flex-1"
            contentContainerStyle={hasTransactions ? styles.feedContainer : styles.emptyScrollContainer}
          >
            {!hasTransactions ? (
              <View style={styles.emptyContent}>
                {/* Animated Floating Halo & Calendar Orb */}
                <View style={styles.animationArea}>
                  <Animated.View
                    style={[
                      styles.haloRing,
                      {
                        transform: [{ scale: haloScale }],
                        opacity: haloOpacity,
                      },
                    ]}
                  />
                  <Animated.View
                    style={[
                      styles.iconOrb,
                      {
                        transform: [{ translateY: floatY }, { scale: orbScale }],
                      },
                    ]}
                  >
                    <Calendar size={34} color="#38bdf8" />
                    <Animated.View
                      style={[
                        styles.sparkleBadge,
                        {
                          transform: [{ rotate: sparkleRotate }, { scale: sparkleScale }],
                        },
                      ]}
                    >
                      <Sparkles size={13} color="#34d399" />
                    </Animated.View>
                  </Animated.View>
                </View>

                {/* Status Badge */}
                <View className="flex-row items-center gap-x-1.5 px-3 py-1 rounded-full bg-slate-800/80 border border-slate-700/60 mb-2.5">
                  <View className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
                  <Text className="text-slate-300 text-[11px] font-sans font-semibold uppercase tracking-wider">
                    Zero Spend Day
                  </Text>
                </View>

                {/* Primary Message */}
                <Text className="text-white text-lg font-bold font-sans text-center">
                  No Entry Logged
                </Text>

                {/* Date-specific explanation */}
                <Text className="text-slate-400 text-sm font-sans text-center mt-1.5 px-6 leading-5">
                  No transactions recorded for{' '}
                  <Text className="text-slate-200 font-mono font-medium">{formattedDate}</Text>
                </Text>

                {/* Motivational habit card */}
                <View className="mt-6 w-full max-w-[340px] p-3.5 rounded-2xl bg-slate-900/90 border border-slate-800/80 flex-row items-center gap-x-3">
                  <View className="w-8 h-8 rounded-full bg-emerald-500/10 border border-emerald-500/20 items-center justify-center">
                    <Sparkles size={14} color="#34d399" />
                  </View>
                  <View className="flex-1">
                    <Text className="text-emerald-400 text-xs font-sans font-semibold">
                      Disciplined Day • ₹0 Outflow
                    </Text>
                    <Text className="text-slate-400 text-xs font-sans mt-0.5 leading-4">
                      Maintaining zero-spend days allows your daily spending pace to adjust higher on weekends.
                    </Text>
                  </View>
                </View>
              </View>
            ) : (
              <View className="p-4 gap-y-2">
                {dayTransactions.map((tx) => (
                  <Pressable
                    key={tx.id}
                    onPress={() => onSelectTransaction?.(tx)}
                    className="p-3.5 rounded-2xl bg-slate-950 border border-slate-800 flex-row items-center justify-between active:bg-slate-800/40"
                  >
                    <View className="flex-1 mr-3">
                      <Text className="text-slate-100 font-semibold text-sm font-sans">
                        {tx.merchantName}
                      </Text>
                      <Text className="text-slate-400 text-xs font-sans mt-0.5">
                        {tx.categoryId} • {tx.source || 'MANUAL'}
                      </Text>
                    </View>
                    <Text
                      className={`font-mono text-sm font-bold ${
                        tx.type === 'INCOME' ? 'text-emerald-400' : 'text-slate-100'
                      }`}
                    >
                      {tx.type === 'INCOME' ? '+' : '-'}{formatCurrency(tx.amount)}
                    </Text>
                  </Pressable>
                ))}
              </View>
            )}
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.75)',
    justifyContent: 'flex-end',
    alignItems: 'center',
    width: '100%',
  },
  sheetContainer: {
    height: '80%',
    width: '100%',
    maxWidth: 500,
    alignSelf: 'center',
    backgroundColor: '#0f172a',
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    borderTopWidth: 1,
    borderLeftWidth: 1,
    borderRightWidth: 1,
    borderColor: '#1e293b',
    ...Platform.select({
      ios: {
        shadowColor: '#000000',
        shadowOffset: { width: 0, height: -10 },
        shadowOpacity: 0.5,
        shadowRadius: 20,
      },
      android: {
        elevation: 24,
      },
      web: {
        boxShadow: '0 -10px 20px rgba(0, 0, 0, 0.5)',
      },
    }),
    flexDirection: 'column',
  },
  feedContainer: {
    paddingBottom: 24,
  },
  emptyScrollContainer: {
    flexGrow: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingVertical: 32,
    paddingHorizontal: 20,
  },
  emptyContent: {
    alignItems: 'center',
    justifyContent: 'center',
    width: '100%',
  },
  animationArea: {
    width: 104,
    height: 104,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 20,
    position: 'relative',
  },
  haloRing: {
    position: 'absolute',
    width: 96,
    height: 96,
    borderRadius: 48,
    borderWidth: 1.5,
    borderColor: '#38bdf8',
    backgroundColor: 'rgba(56, 189, 248, 0.08)',
  },
  iconOrb: {
    width: 68,
    height: 68,
    borderRadius: 34,
    backgroundColor: '#1e293b',
    borderWidth: 1.5,
    borderColor: '#334155',
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
    shadowColor: '#38bdf8',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.25,
    shadowRadius: 10,
    elevation: 8,
  },
  sparkleBadge: {
    position: 'absolute',
    top: -2,
    right: -2,
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: '#0f172a',
    borderWidth: 1.5,
    borderColor: '#059669',
    alignItems: 'center',
    justifyContent: 'center',
  },
});
