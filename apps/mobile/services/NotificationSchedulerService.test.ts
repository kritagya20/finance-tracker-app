import assert from 'assert';
import {
  computeNextBillReminderDate,
  createNotificationSchedulerService,
} from './NotificationSchedulerService';

export async function runNotificationSchedulerTests(): Promise<{ passed: number; failed: number }> {
  let passed = 0;
  let failed = 0;

  const check = async (name: string, fn: () => Promise<void>) => {
    try {
      await fn();
      passed++;
    } catch (err: any) {
      failed++;
      console.error(`FAIL [NotificationSchedulerService: ${name}]:`, err?.message || err);
    }
  };

  await check('Clamps dayOfMonth=31 safely for Feb non-leap and leap years', async () => {
    const nonLeapNow = new Date(2025, 0, 31, 10, 0, 0); // Jan 31, 10:00 -> next is Feb 28
    const feb2025 = computeNextBillReminderDate(
      { frequency: 'MONTHLY', dayOfMonth: 31 },
      nonLeapNow
    );
    assert.strictEqual(feb2025?.getFullYear(), 2025);
    assert.strictEqual(feb2025?.getMonth(), 1);
    assert.strictEqual(feb2025?.getDate(), 28);

    const leapNow = new Date(2024, 0, 31, 10, 0, 0); // Jan 31, 2024 -> next is Feb 29
    const feb2024 = computeNextBillReminderDate(
      { frequency: 'MONTHLY', dayOfMonth: 31 },
      leapNow
    );
    assert.strictEqual(feb2024?.getFullYear(), 2024);
    assert.strictEqual(feb2024?.getMonth(), 1);
    assert.strictEqual(feb2024?.getDate(), 29);
  });

  await check('Cancels old schedule when updating or turning remindWhenDue OFF (no duplicate alarms)', async () => {
    let store: Record<string, string> = {};
    const scheduledIds: string[] = [];
    const cancelledIds: string[] = [];
    let counter = 0;

    const svc = createNotificationSchedulerService({
      os: 'android',
      now: () => new Date(2026, 2, 1, 8, 0, 0),
      requestPermission: async () => 'granted',
      scheduleNotificationAsync: async (input) => {
        // Privacy check: no ₹ currency balance leaked in lockscreen body
        assert.strictEqual(input.content.body.includes('₹'), false);
        const id = `notif-${++counter}`;
        scheduledIds.push(id);
        return id;
      },
      cancelScheduledNotificationAsync: async (id) => {
        cancelledIds.push(id);
      },
      getAllScheduledNotificationsAsync: async () => [],
      loadScheduleMap: async () => ({ ...store }),
      saveScheduleMap: async (next) => {
        store = { ...next };
      },
    });

    const first = await svc.syncBillReminder({
      id: 'bill-1',
      title: 'HDFC Rent',
      seriesKind: 'SCHEDULED_BILL',
      remindWhenDue: true,
      frequency: 'MONTHLY',
      dayOfMonth: 5,
      status: 'ACTIVE',
    });
    assert.strictEqual(first.scheduled, true);
    assert.strictEqual(first.notificationId, 'notif-1');

    // Editing bill cancels notif-1 before scheduling notif-2
    const second = await svc.syncBillReminder({
      id: 'bill-1',
      title: 'HDFC Rent Updated',
      seriesKind: 'SCHEDULED_BILL',
      remindWhenDue: true,
      frequency: 'MONTHLY',
      dayOfMonth: 10,
      status: 'ACTIVE',
    });
    assert.strictEqual(second.scheduled, true);
    assert.strictEqual(second.notificationId, 'notif-2');
    assert.ok(cancelledIds.includes('notif-1'));

    // Toggling OFF cancels notif-2 without scheduling another
    const off = await svc.syncBillReminder({
      id: 'bill-1',
      title: 'HDFC Rent Updated',
      seriesKind: 'SCHEDULED_BILL',
      remindWhenDue: false,
      frequency: 'MONTHLY',
      dayOfMonth: 10,
      status: 'ACTIVE',
    });
    assert.strictEqual(off.scheduled, false);
    assert.ok(cancelledIds.includes('notif-2'));
    assert.strictEqual(scheduledIds.length, 2);
  });

  await check('Permission denial reports permissionDenied=true without throwing', async () => {
    let store: Record<string, string> = {};
    const svc = createPermissionDeniedScheduler(() => store, (n) => (store = n));
    const res = await svc.syncBillReminder({
      id: 'bill-2',
      title: 'Broadband',
      seriesKind: 'SCHEDULED_BILL',
      remindWhenDue: true,
      frequency: 'MONTHLY',
      dayOfMonth: 12,
      status: 'ACTIVE',
    });
    assert.strictEqual(res.scheduled, false);
    assert.strictEqual(res.permissionDenied, true);
  });

  await check('cancelAllScheduledReminders clears persisted map and OS items', async () => {
    let store: Record<string, string> = { 'bill-1': 'os-1', 'bill-2': 'os-2' };
    const cancelled: string[] = [];
    const svc = createNotificationSchedulerService({
      os: 'ios',
      now: () => new Date(),
      requestPermission: async () => 'granted',
      scheduleNotificationAsync: async () => 'x',
      cancelScheduledNotificationAsync: async (id) => {
        cancelled.push(id);
      },
      getAllScheduledNotificationsAsync: async () => [
        { identifier: 'os-3', content: { data: { kind: 'BILL_DUE_REMINDER' } } },
      ],
      loadScheduleMap: async () => ({ ...store }),
      saveScheduleMap: async (n) => {
        store = { ...n };
      },
    });

    await svc.cancelAllScheduledReminders();
    assert.deepStrictEqual(store, {});
    assert.ok(cancelled.includes('os-1'));
    assert.ok(cancelled.includes('os-2'));
    assert.ok(cancelled.includes('os-3'));
  });

  console.log(`NotificationSchedulerService Tests Completed: ${passed} passed, ${failed} failed.`);
  return { passed, failed };
}

function createPermissionDeniedScheduler(
  getStore: () => Record<string, string>,
  setStore: (next: Record<string, string>) => void
) {
  return createNotificationSchedulerService({
    os: 'android',
    now: () => new Date(),
    requestPermission: async () => 'denied',
    scheduleNotificationAsync: async () => 'never-called',
    cancelScheduledNotificationAsync: async () => {},
    getAllScheduledNotificationsAsync: async () => [],
    loadScheduleMap: async () => ({ ...getStore() }),
    saveScheduleMap: async (n) => setStore(n),
  });
}
