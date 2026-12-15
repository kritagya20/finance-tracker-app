import { Platform } from 'react-native';
import { RecurringFrequency, RecurringStatus } from '@/domain/models/types';
import { getSecureItem, setSecureItem } from '@/lib/secureStorage';
import {
  NOTIFICATION_CHANNEL_BILLS,
  PermissionService,
  PermissionStatus,
} from './PermissionService';

export interface RecurringScheduleTarget {
  id: string;
  title: string;
  seriesKind: 'TRACKED_GROUP' | 'SCHEDULED_BILL';
  remindWhenDue?: boolean;
  frequency?: RecurringFrequency;
  dayOfMonth?: number;
  nextDueDate?: string;
  status: RecurringStatus;
}

export interface SyncReminderResult {
  scheduled: boolean;
  permissionDenied?: boolean;
  notificationId?: string;
  triggerAt?: string;
}

export interface NotificationSchedulerDeps {
  os: 'android' | 'ios' | 'web';
  now: () => Date;
  requestPermission: () => Promise<PermissionStatus>;
  scheduleNotificationAsync: (input: {
    content: {
      title: string;
      body: string;
      data?: Record<string, any>;
      sound?: boolean;
    };
    trigger: {
      type?: any;
      date: Date;
      channelId?: string;
    };
  }) => Promise<string>;
  cancelScheduledNotificationAsync: (identifier: string) => Promise<void>;
  getAllScheduledNotificationsAsync: () => Promise<
    Array<{
      identifier: string;
      content?: { data?: Record<string, any> };
    }>
  >;
  loadScheduleMap: () => Promise<Record<string, string>>;
  saveScheduleMap: (next: Record<string, string>) => Promise<void>;
}

const SCHEDULE_MAP_STORAGE_KEY = 'bill_reminder_notification_ids_v1';

function daysInMonth(year: number, monthIndexZeroBased: number): number {
  return new Date(year, monthIndexZeroBased + 1, 0).getDate();
}

/**
 * Computes the next 09:00 local trigger Date for a scheduled recurring bill.
 * Clamps invalid dayOfMonth values cleanly to short months (e.g., 31 -> 28/29 in Feb).
 */
export function computeNextBillReminderDate(
  target: Pick<RecurringScheduleTarget, 'frequency' | 'dayOfMonth' | 'nextDueDate'>,
  now: Date = new Date()
): Date | null {
  if (target.nextDueDate) {
    const parsed = new Date(target.nextDueDate);
    if (!Number.isNaN(parsed.getTime())) {
      const candidate = new Date(
        parsed.getFullYear(),
        parsed.getMonth(),
        parsed.getDate(),
        9,
        0,
        0,
        0
      );
      if (candidate.getTime() > now.getTime() + 60_000) {
        return candidate;
      }
    }
  }

  const dom =
    typeof target.dayOfMonth === 'number' && target.dayOfMonth >= 1 && target.dayOfMonth <= 31
      ? target.dayOfMonth
      : 1;

  const year = now.getFullYear();
  const month = now.getMonth();
  const clampedCurrent = Math.min(dom, daysInMonth(year, month));
  let candidate = new Date(year, month, clampedCurrent, 9, 0, 0, 0);

  if (candidate.getTime() <= now.getTime() + 60_000) {
    const stepMonths =
      target.frequency === 'QUARTERLY' ? 3 : target.frequency === 'YEARLY' ? 12 : 1;
    if (target.frequency === 'WEEKLY') {
      candidate = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 7, 9, 0, 0, 0);
    } else {
      const targetMonthTotal = month + stepMonths;
      const nextYear = year + Math.floor(targetMonthTotal / 12);
      const nextMonth = targetMonthTotal % 12;
      const clampedNext = Math.min(dom, daysInMonth(nextYear, nextMonth));
      candidate = new Date(nextYear, nextMonth, clampedNext, 9, 0, 0, 0);
    }
  }

  return candidate;
}

function createDefaultDeps(): NotificationSchedulerDeps {
  return {
    os: Platform.OS === 'android' ? 'android' : Platform.OS === 'ios' ? 'ios' : 'web',
    now: () => new Date(),
    requestPermission: () => PermissionService.requestNotificationPermission(),
    scheduleNotificationAsync: async (input) => {
      const Notifications = require('expo-notifications');
      return Notifications.scheduleNotificationAsync({
        content: input.content,
        trigger: {
          type: Notifications.SchedulableTriggerInputTypes?.DATE ?? 'date',
          date: input.trigger.date,
          channelId: input.trigger.channelId,
        },
      });
    },
    cancelScheduledNotificationAsync: async (identifier: string) => {
      const Notifications = require('expo-notifications');
      await Notifications.cancelScheduledNotificationAsync(identifier);
    },
    getAllScheduledNotificationsAsync: async () => {
      const Notifications = require('expo-notifications');
      if (typeof Notifications.getAllScheduledNotificationsAsync !== 'function') {
        return [];
      }
      return Notifications.getAllScheduledNotificationsAsync();
    },
    loadScheduleMap: async () => {
      try {
        const raw = await getSecureItem(SCHEDULE_MAP_STORAGE_KEY);
        if (!raw) return {};
        const parsed = JSON.parse(raw);
        return parsed && typeof parsed === 'object' ? parsed : {};
      } catch {
        return {};
      }
    },
    saveScheduleMap: async (next: Record<string, string>) => {
      await setSecureItem(SCHEDULE_MAP_STORAGE_KEY, JSON.stringify(next));
    },
  };
}

export function createNotificationSchedulerService(
  overrides?: Partial<NotificationSchedulerDeps>
) {
  const getDeps = (): NotificationSchedulerDeps => ({
    ...createDefaultDeps(),
    ...(overrides || {}),
  });

  return {
    async cancelBillReminder(seriesId: string): Promise<void> {
      const deps = getDeps();
      if (deps.os === 'web' || !seriesId) return;

      const map = await deps.loadScheduleMap();
      const existingId = map[seriesId];
      if (existingId) {
        try {
          await deps.cancelScheduledNotificationAsync(existingId);
        } catch {
          // Ignore already-fired or cleared OS identifiers
        }
        delete map[seriesId];
        await deps.saveScheduleMap(map);
      }

      try {
        const scheduled = await deps.getAllScheduledNotificationsAsync();
        for (const item of scheduled || []) {
          if (item?.content?.data?.seriesId === seriesId && item.identifier !== existingId) {
            await deps.cancelScheduledNotificationAsync(item.identifier).catch(() => {});
          }
        }
      } catch {
        // Ignore query error
      }
    },

    async syncBillReminder(target: RecurringScheduleTarget): Promise<SyncReminderResult> {
      const deps = getDeps();
      if (deps.os === 'web') {
        return { scheduled: false };
      }

      await this.cancelBillReminder(target.id);

      const shouldSchedule =
        target.seriesKind === 'SCHEDULED_BILL' &&
        Boolean(target.remindWhenDue) &&
        target.status === 'ACTIVE';

      if (!shouldSchedule) {
        return { scheduled: false };
      }

      const perm = await deps.requestPermission();
      if (perm !== 'granted') {
        return { scheduled: false, permissionDenied: true };
      }

      const triggerDate = computeNextBillReminderDate(target, deps.now());
      if (!triggerDate) {
        return { scheduled: false };
      }

      // Privacy-safe lockscreen notification copy (no rupee balances or card masks exposed)
      const safeTitle = String(target.title || 'Recurring Bill').slice(0, 60);
      const id = await deps.scheduleNotificationAsync({
        content: {
          title: 'Upcoming Bill Reminder',
          body: `${safeTitle} is due today. Open app to review.`,
          sound: true,
          data: {
            kind: 'BILL_DUE_REMINDER',
            seriesId: target.id,
            route: '/(tabs)/profile/recurring',
          },
        },
        trigger: {
          date: triggerDate,
          channelId: deps.os === 'android' ? NOTIFICATION_CHANNEL_BILLS : undefined,
        },
      });

      const map = await deps.loadScheduleMap();
      map[target.id] = id;
      await deps.saveScheduleMap(map);

      return {
        scheduled: true,
        notificationId: id,
        triggerAt: triggerDate.toISOString(),
      };
    },

    async syncAllBillReminders(seriesList: RecurringScheduleTarget[]): Promise<void> {
      const deps = getDeps();
      if (deps.os === 'web') return;

      const activeIds = new Set(seriesList.map((s) => s.id));
      const map = await deps.loadScheduleMap();
      for (const staleSeriesId of Object.keys(map)) {
        if (!activeIds.has(staleSeriesId)) {
          await this.cancelBillReminder(staleSeriesId);
        }
      }

      for (const series of seriesList) {
        if (series.seriesKind === 'SCHEDULED_BILL' && series.remindWhenDue && series.status === 'ACTIVE') {
          await this.syncBillReminder(series);
        }
      }
    },

    async cancelAllScheduledReminders(): Promise<void> {
      const deps = getDeps();
      if (deps.os === 'web') return;

      const map = await deps.loadScheduleMap();
      for (const id of Object.values(map)) {
        if (id) {
          await deps.cancelScheduledNotificationAsync(id).catch(() => {});
        }
      }
      await deps.saveScheduleMap({});

      try {
        const scheduled = await deps.getAllScheduledNotificationsAsync();
        for (const item of scheduled || []) {
          if (item?.content?.data?.kind === 'BILL_DUE_REMINDER') {
            await deps.cancelScheduledNotificationAsync(item.identifier).catch(() => {});
          }
        }
      } catch {
        // Ignore cleanup failure during logout
      }
    },
  };
}

export const NotificationSchedulerService = createNotificationSchedulerService();
