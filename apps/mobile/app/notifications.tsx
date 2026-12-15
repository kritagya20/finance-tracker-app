import React, { useState, useEffect, useCallback } from 'react';
import {
  View,
  Text,
  FlatList,
  Pressable,
  StyleSheet,
  Platform,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import * as Haptics from 'expo-haptics';
import {
  Bell,
  BellRing,
  Check,
  Trash2,
  AlertTriangle,
  CheckCircle2,
  CreditCard,
  Sparkles,
  Landmark,
} from '../components/icons';
import { useTheme } from '../context/ThemeContext';
import { useToast } from '../context/ToastContext';
import { useGuardedMutation } from '../hooks/useGuardedMutation';
import { NotificationService, NotificationItem } from '../services/NotificationService';
import { ConfirmDeleteModal } from '../components/common/ConfirmDeleteModal';
import { COPY } from '@/constants/copy';

function resolveNotificationVisuals(item: NotificationItem) {
  if (item.apiType === 'BILL_DUE_REMINDER') {
    return {
      Icon: BellRing,
      color: '#f59e0b',
      bgColor: 'rgba(245, 158, 11, 0.14)',
    };
  }
  if (item.type === 'ALERT') {
    return {
      Icon: AlertTriangle,
      color: '#f59e0b',
      bgColor: 'rgba(245, 158, 11, 0.14)',
    };
  }
  if (item.apiType === 'SALARY_CREDITED') {
    return {
      Icon: CheckCircle2,
      color: '#10b981',
      bgColor: 'rgba(16, 185, 129, 0.14)',
    };
  }
  if (item.apiType === 'NEW_ACCOUNT') {
    return {
      Icon: Landmark,
      color: '#38bdf8',
      bgColor: 'rgba(56, 189, 248, 0.14)',
    };
  }
  if (item.type === 'TRANSACTION' || item.apiType === 'NEW_CARD') {
    return {
      Icon: CreditCard,
      color: '#f43f5e',
      bgColor: 'rgba(244, 63, 94, 0.14)',
    };
  }
  return {
    Icon: Sparkles,
    color: '#8b5cf6',
    bgColor: 'rgba(139, 92, 246, 0.14)',
  };
}

export default function NotificationsScreen() {
  const { colors, isDark } = useTheme();
  const toast = useToast();
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [isClearConfirmOpen, setIsClearConfirmOpen] = useState(false);

  useEffect(() => {
    let mounted = true;
    const fetchNotifs = async () => {
      try {
        const list = await NotificationService.getNotifications();
        if (mounted) setNotifications(list);
      } catch {
        // Keep current cached state when offline
      }
    };
    fetchNotifs();
    const unsubscribe = NotificationService.subscribe(fetchNotifs);
    return () => {
      mounted = false;
      unsubscribe();
    };
  }, []);

  const unreadCount = notifications.filter((n) => !n.read).length;

  const { execute: runMarkAllAsRead, isSubmitting: isMarkingAll } = useGuardedMutation(async () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    try {
      await NotificationService.markAllAsRead();
    } catch (err) {
      toast.fromError(err);
    }
  });

  const { execute: runClearAll, isSubmitting: isClearingAll } = useGuardedMutation(async () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
    try {
      await NotificationService.clearAll();
    } catch (err) {
      toast.fromError(err);
    }
  });

  const handleToggleRead = useCallback(async (id: string) => {
    Haptics.selectionAsync().catch(() => {});
    try {
      await NotificationService.markAsRead(id);
    } catch {
      // ignore offline error; service already rolled back optimistically
    }
  }, []);

  return (
    <SafeAreaView style={[styles.safeArea, { backgroundColor: colors.bgApp }]} edges={['top', 'left', 'right']}>
      {/* Header Bar without Back Button */}
      <View style={[styles.header, { borderBottomColor: colors.borderDivider || colors.border }]}>
        <View style={styles.headerLeft}>
          <View style={styles.titleRow}>
            <Text style={[styles.title, { color: colors.textPrimary }]}>{COPY.activity.notifications.title}</Text>
            {unreadCount > 0 && (
              <View style={[styles.unreadBadge, { backgroundColor: colors.primary }]}>
                <Text style={styles.unreadBadgeText}>{COPY.activity.notifications.unreadBadge(unreadCount)}</Text>
              </View>
            )}
          </View>
        </View>

        <View style={styles.headerActions}>
          {unreadCount > 0 && (
            <Pressable
              onPress={() => void runMarkAllAsRead()}
              disabled={isMarkingAll}
              style={[styles.actionBtn, { backgroundColor: colors.primaryBg, borderColor: colors.primaryBorder, opacity: isMarkingAll ? 0.6 : 1 }]}
              className="active:scale-95"
              hitSlop={6}
            >
              <Check size={14} color={colors.primaryLight || colors.primary} />
              <Text style={[styles.actionBtnText, { color: colors.primaryLight || colors.primary }]}>
                {COPY.activity.notifications.readAllCta}
              </Text>
            </Pressable>
          )}

          {notifications.length > 0 && (
            <Pressable
              onPress={() => setIsClearConfirmOpen(true)}
              disabled={isClearingAll}
              style={[styles.iconActionBtn, { backgroundColor: colors.bgCard, borderColor: colors.border }]}
              className="active:scale-95"
              hitSlop={6}
              accessibilityRole="button"
              accessibilityLabel={COPY.activity.notifications.clearAllA11y}
            >
              <Trash2 size={16} color={colors.textMuted} />
            </Pressable>
          )}
        </View>
      </View>

      <FlatList
        data={notifications}
        keyExtractor={(item) => item.id}
        contentContainerStyle={[styles.listContainer, notifications.length === 0 ? { flexGrow: 1 } : null]}
        showsVerticalScrollIndicator={false}
        ListEmptyComponent={
          <View style={styles.emptyContainer}>
            <View style={[styles.emptyIconCircle, { backgroundColor: colors.bgCard, borderColor: colors.border }]}>
              <Bell size={32} color={colors.textMuted} />
            </View>
            <Text style={[styles.emptyTitle, { color: colors.textPrimary }]}>{COPY.activity.notifications.emptyTitle}</Text>
            <Text style={[styles.emptyText, { color: colors.textSecondary }]}>
              {COPY.activity.notifications.emptyBody}
            </Text>
          </View>
        }
        renderItem={({ item }) => {
          const { Icon, color, bgColor } = resolveNotificationVisuals(item);
          return (
            <Pressable
              onPress={() => void handleToggleRead(item.id)}
              style={[
                styles.card,
                {
                  backgroundColor: item.read ? colors.bgCard : (isDark ? '#141d33' : '#f0f4ff'),
                  borderColor: item.read ? colors.border : (isDark ? '#2a3b60' : '#c7d7fe'),
                },
              ]}
              className="active:opacity-85"
            >
              <View style={[styles.iconBox, { backgroundColor: bgColor }]}>
                <Icon size={20} color={color} />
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
        }}
      />

      <ConfirmDeleteModal
        visible={isClearConfirmOpen}
        title={COPY.activity.notifications.clearModalTitle}
        description={COPY.activity.notifications.clearModalDescription}
        confirmLabel={COPY.activity.notifications.clearModalConfirm}
        onConfirm={async () => {
          setIsClearConfirmOpen(false);
          await runClearAll();
        }}
        onCancel={() => setIsClearConfirmOpen(false)}
      />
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
