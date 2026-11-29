import React, { useState } from 'react';
import {
  View,
  Text,
  SafeAreaView,
  ScrollView,
  Pressable,
  StyleSheet,
  Platform,
} from 'react-native';
import * as Haptics from 'expo-haptics';
import {
  Bell,
  BellRing,
  Check,
  Trash2,
  AlertTriangle,
  CheckCircle2,
  CreditCard,
  TrendingUp,
  Sparkles,
  ShieldCheck,
} from '../components/icons';
import { useTheme } from '../context/ThemeContext';

interface NotificationItem {
  id: string;
  type: 'TRANSACTION' | 'ALERT' | 'SYSTEM';
  title: string;
  message: string;
  time: string;
  read: boolean;
  icon: any;
  color: string;
  bgColor: string;
}

const INITIAL_NOTIFICATIONS: NotificationItem[] = [
  {
    id: 'n-1',
    type: 'TRANSACTION',
    title: 'Salary Credited',
    message: 'Monthly salary of ₹85,000.00 has been credited to your HDFC account.',
    time: '24 Nov, 10:00 AM',
    read: false,
    icon: CheckCircle2,
    color: '#10b981',
    bgColor: 'rgba(16, 185, 129, 0.14)',
  },
  {
    id: 'n-2',
    type: 'ALERT',
    title: 'Budget Threshold Reached',
    message: 'You have spent 88% of your monthly Dining Out limit.',
    time: '26 Nov, 08:30 PM',
    read: false,
    icon: AlertTriangle,
    color: '#f59e0b',
    bgColor: 'rgba(245, 158, 11, 0.14)',
  },
  {
    id: 'n-3',
    type: 'SYSTEM',
    title: 'Weekly Wealth Insight',
    message: 'Great job! Your savings rate is at 90%, beating your baseline target.',
    time: '27 Nov, 09:00 AM',
    read: true,
    icon: Sparkles,
    color: '#8b5cf6',
    bgColor: 'rgba(139, 92, 246, 0.14)',
  },
  {
    id: 'n-4',
    type: 'TRANSACTION',
    title: 'Large Expense Detected',
    message: 'Payment of ₹4,500.00 was recorded for Apartment Maintenance.',
    time: '22 Nov, 02:15 PM',
    read: true,
    icon: CreditCard,
    color: '#f43f5e',
    bgColor: 'rgba(244, 63, 94, 0.14)',
  },
  {
    id: 'n-5',
    type: 'SYSTEM',
    title: 'Local Vault Encrypted',
    message: 'Your SQLite financial database was backed up and encrypted safely.',
    time: '20 Nov, 11:30 PM',
    read: true,
    icon: ShieldCheck,
    color: '#38bdf8',
    bgColor: 'rgba(56, 189, 248, 0.14)',
  },
];

export default function NotificationsScreen() {
  const { colors, isDark } = useTheme();
  const [notifications, setNotifications] = useState<NotificationItem[]>(INITIAL_NOTIFICATIONS);

  const unreadCount = notifications.filter((n) => !n.read).length;

  const handleMarkAllAsRead = () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    setNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
  };

  const handleClearAll = () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
    setNotifications([]);
  };

  const handleToggleRead = (id: string) => {
    Haptics.selectionAsync().catch(() => {});
    setNotifications((prev) =>
      prev.map((n) => (n.id === id ? { ...n, read: !n.read } : n))
    );
  };

  return (
    <SafeAreaView style={[styles.safeArea, { backgroundColor: colors.bgApp }]}>
      {/* Header Bar without Back Button */}
      <View style={[styles.header, { borderBottomColor: colors.borderDivider || colors.border }]}>
        <View style={styles.headerLeft}>
          <View style={styles.titleRow}>
            <Text style={[styles.title, { color: colors.textPrimary }]}>Notifications</Text>
            {unreadCount > 0 && (
              <View style={[styles.unreadBadge, { backgroundColor: colors.primary }]}>
                <Text style={styles.unreadBadgeText}>{unreadCount} new</Text>
              </View>
            )}
          </View>
        </View>

        <View style={styles.headerActions}>
          {unreadCount > 0 && (
            <Pressable
              onPress={handleMarkAllAsRead}
              style={[styles.actionBtn, { backgroundColor: colors.primaryBg, borderColor: colors.primaryBorder }]}
              className="active:scale-95"
              hitSlop={6}
            >
              <Check size={14} color={colors.primaryLight || colors.primary} />
              <Text style={[styles.actionBtnText, { color: colors.primaryLight || colors.primary }]}>
                Read All
              </Text>
            </Pressable>
          )}

          {notifications.length > 0 && (
            <Pressable
              onPress={handleClearAll}
              style={[styles.iconActionBtn, { backgroundColor: colors.bgCard, borderColor: colors.border }]}
              className="active:scale-95"
              hitSlop={6}
            >
              <Trash2 size={16} color={colors.textMuted} />
            </Pressable>
          )}
        </View>
      </View>

      {/* Notifications List (Direct list without filter chips bar) */}
      <ScrollView
        contentContainerStyle={styles.listContainer}
        showsVerticalScrollIndicator={false}
      >
        {notifications.length === 0 ? (
          <View style={styles.emptyContainer}>
            <View style={[styles.emptyIconCircle, { backgroundColor: colors.bgCard, borderColor: colors.border }]}>
              <Bell size={32} color={colors.textMuted} />
            </View>
            <Text style={[styles.emptyTitle, { color: colors.textPrimary }]}>All caught up!</Text>
            <Text style={[styles.emptyText, { color: colors.textSecondary }]}>
              No notifications right now. We'll alert you on important updates.
            </Text>
          </View>
        ) : (
          notifications.map((item) => {
            const Icon = item.icon;
            return (
              <Pressable
                key={item.id}
                onPress={() => handleToggleRead(item.id)}
                style={[
                  styles.card,
                  {
                    backgroundColor: item.read ? colors.bgCard : (isDark ? '#141d33' : '#f0f4ff'),
                    borderColor: item.read ? colors.border : (isDark ? '#2a3b60' : '#c7d7fe'),
                  },
                ]}
                className="active:opacity-85"
              >
                <View style={[styles.iconBox, { backgroundColor: item.bgColor }]}>
                  <Icon size={20} color={item.color} />
                </View>

                <View style={styles.contentCol}>
                  <View style={styles.cardHeaderRow}>
                    <Text
                      style={[
                        styles.cardTitle,
                        { color: colors.textPrimary, fontWeight: item.read ? '600' : '700' },
                      ]}
                      numberOfLines={1}
                    >
                      {item.title}
                    </Text>
                    <Text style={[styles.timeText, { color: colors.textMuted }]}>
                      {item.time}
                    </Text>
                  </View>

                  <Text
                    style={[styles.messageText, { color: colors.textSecondary }]}
                    numberOfLines={2}
                  >
                    {item.message}
                  </Text>
                </View>

                {!item.read && (
                  <View style={[styles.unreadDot, { backgroundColor: colors.primary }]} />
                )}
              </Pressable>
            );
          })
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 14,
    borderBottomWidth: 1,
  },
  headerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  title: {
    fontSize: 18,
    fontFamily: 'Inter-Bold',
    fontWeight: '700',
  },
  subtitle: {
    fontSize: 11,
    fontFamily: 'Inter-Regular',
    marginTop: 1,
  },
  unreadBadge: {
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 8,
  },
  unreadBadgeText: {
    fontSize: 10,
    fontFamily: 'Inter-SemiBold',
    fontWeight: '600',
    color: '#ffffff',
  },
  headerActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  actionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 10,
    borderWidth: 1,
  },
  actionBtnText: {
    fontSize: 11,
    fontFamily: 'Inter-SemiBold',
    fontWeight: '600',
  },
  iconActionBtn: {
    width: 34,
    height: 34,
    borderRadius: 10,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  listContainer: {
    padding: 16,
    gap: 10,
    paddingBottom: 40,
  },
  card: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    padding: 14,
    borderRadius: 16,
    borderWidth: 1,
    gap: 12,
  },
  iconBox: {
    width: 40,
    height: 40,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 2,
  },
  contentCol: {
    flex: 1,
  },
  cardHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 4,
  },
  cardTitle: {
    fontSize: 14,
    fontFamily: 'Inter-SemiBold',
    flex: 1,
    marginRight: 6,
  },
  timeText: {
    fontSize: 11,
    fontFamily: 'JetBrainsMono-Regular',
  },
  messageText: {
    fontSize: 12,
    fontFamily: 'Inter-Regular',
    lineHeight: 17,
  },
  unreadDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    marginTop: 6,
  },
  emptyContainer: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 60,
    paddingHorizontal: 24,
  },
  emptyIconCircle: {
    width: 64,
    height: 64,
    borderRadius: 32,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 16,
  },
  emptyTitle: {
    fontSize: 16,
    fontFamily: 'Inter-SemiBold',
    fontWeight: '600',
    marginBottom: 6,
  },
  emptyText: {
    fontSize: 13,
    fontFamily: 'Inter-Regular',
    textAlign: 'center',
    lineHeight: 18,
  },
});
