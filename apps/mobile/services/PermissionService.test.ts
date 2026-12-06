import assert from 'assert';
import { createPermissionService } from './PermissionService';

export async function runPermissionServiceTests(): Promise<{ passed: number; failed: number }> {
  let passed = 0;
  let failed = 0;

  const check = async (name: string, fn: () => Promise<void>) => {
    try {
      await fn();
      passed++;
    } catch (err: any) {
      failed++;
      console.error(`FAIL [PermissionService: ${name}]:`, err?.message || err);
    }
  };

  await check('Android API 34 requests ONLY RECEIVE_SMS (never READ_SMS) and creates channels', async () => {
    const requested: string[] = [];
    const channels: string[] = [];
    const svc = createPermissionService({
      os: 'android',
      apiLevel: 34,
      requestAndroidPermission: async (perm) => {
        requested.push(perm);
        return 'granted';
      },
      checkAndroidPermission: async () => true,
      setNotificationChannel: async (id) => {
        channels.push(id);
      },
    });

    const smsRes = await svc.requestReceiveSmsPermission();
    const notifRes = await svc.requestNotificationPermission();
    assert.strictEqual(smsRes, 'granted');
    assert.strictEqual(notifRes, 'granted');
    assert.ok(requested.includes('android.permission.RECEIVE_SMS'));
    assert.ok(requested.includes('android.permission.POST_NOTIFICATIONS'));
    assert.strictEqual(requested.some((p) => p.includes('READ_SMS')), false);
    assert.ok(channels.includes('finance-transactions'));
    assert.ok(channels.includes('finance-bills'));
  });

  await check('Android API 31 (below Android 13) treats POST_NOTIFICATIONS as granted without prompting', async () => {
    const requested: string[] = [];
    const svc = createPermissionService({
      os: 'android',
      apiLevel: 31,
      requestAndroidPermission: async (perm) => {
        requested.push(perm);
        return 'granted';
      },
      setNotificationChannel: async () => {},
    });

    const status = await svc.getNotificationPermissionStatus();
    const reqStatus = await svc.requestNotificationPermission();
    assert.strictEqual(status, 'granted');
    assert.strictEqual(reqStatus, 'granted');
    assert.strictEqual(requested.length, 0);
  });

  await check('Android never_ask_again maps to blocked and denied maps to denied', async () => {
    const svcBlocked = createPermissionService({
      os: 'android',
      apiLevel: 34,
      requestAndroidPermission: async () => 'never_ask_again',
      setNotificationChannel: async () => {},
    });
    assert.strictEqual(await svcBlocked.requestReceiveSmsPermission(), 'blocked');

    const svcDenied = createPermissionService({
      os: 'android',
      apiLevel: 34,
      requestAndroidPermission: async () => 'denied',
      setNotificationChannel: async () => {},
    });
    assert.strictEqual(await svcDenied.requestReceiveSmsPermission(), 'denied');
  });

  await check('iOS marks RECEIVE_SMS unavailable and maps provisional notification auth as granted', async () => {
    const svc = createPermissionService({
      os: 'ios',
      apiLevel: 0,
      getExpoNotificationsPermission: async () => ({ status: 'undetermined', ios: { status: 3 } }),
      requestExpoNotificationsPermission: async () => ({ status: 'denied', canAskAgain: false }),
    });

    const state = await svc.getSmsCapturePermissionState();
    assert.strictEqual(state.supported, false);
    assert.strictEqual(state.receiveSms, 'unavailable');
    assert.strictEqual(state.postNotifications, 'granted');

    const blocked = await svc.requestNotificationPermission();
    assert.strictEqual(blocked, 'blocked');
  });

  await check('Battery optimization settings launches Android intent and falls back to openSettings', async () => {
    let settingsOpened = false;
    const svc = createPermissionService({
      os: 'android',
      apiLevel: 34,
      startAndroidActivity: async () => {
        throw new Error('Intent unavailable');
      },
      openSettings: async () => {
        settingsOpened = true;
      },
    });
    await svc.openBatteryOptimizationSettings();
    assert.strictEqual(settingsOpened, true);
  });

  console.log(`PermissionService Tests Completed: ${passed} passed, ${failed} failed.`);
  return { passed, failed };
}
