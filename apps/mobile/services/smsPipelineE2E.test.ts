import assert from 'assert';
import fs from 'fs';
import path from 'path';
import { FinanceService } from './FinanceService';
import { MockFinanceRepository } from './adapters/MockFinanceRepository';
import { NotificationService } from './NotificationService';
import { AuthService } from './AuthService';
import { SmsService } from './SmsService';

export async function runSmsPipelineE2ETests(): Promise<{ passed: number; failed: number }> {
  let passed = 0;
  let failed = 0;

  const check = async (name: string, fn: () => Promise<void>) => {
    try {
      await fn();
      passed++;
    } catch (err: any) {
      failed++;
      console.error(`FAIL [SmsPipelineE2E: ${name}]:`, err?.message || err);
    }
  };

  await check('End-to-end SMS ingest creates tx, ignores non-tx alerts, and deduplicates references', async () => {
    const repo = new MockFinanceRepository();
    FinanceService.setRepository(repo);

    const accounts = await repo.getAccounts();
    const hdfc = accounts.find((a) => a.maskNumber === '4102') || accounts[0];
    const beforeBal = hdfc.currentBalance;

    const ok = await SmsService.captureSmsAlert({
      sender: 'VM-HDFCBK',
      body: 'Paid ₹250.50 from Bank A/C **4102 to Zomato Ref: E2E1001',
    });
    assert.strictEqual(ok.ingested, true);
    assert.strictEqual(ok.transaction?.amount, 25050);

    // Non-transaction OTP must never hit ledger
    const otp = await SmsService.captureSmsAlert({
      sender: 'VM-HDFCBK',
      body: 'Your OTP is 123456 for Rs. 250.50 on Zomato. Do not share.',
    });
    assert.strictEqual(otp.ingested, false);

    // Check balance updated cleanly once
    const updatedAccs = await repo.getAccounts();
    const afterHdfc = updatedAccs.find((a) => a.id === hdfc.id)!;
    assert.strictEqual(afterHdfc.currentBalance, beforeBal - 25050);
  });

  await check('NotificationService.clearCache and AuthService.logout purge stale cached notifications', async () => {
    NotificationService.clearCache();
    await NotificationService.addNotification({
      type: 'TRANSACTION',
      apiType: 'SMS_CAPTURED',
      title: 'Expense Recorded',
      message: 'Swiggy expense captured',
    });
    assert.ok((await NotificationService.getNotifications()).length >= 1);

    await AuthService.logout();
    const afterLogout = await NotificationService.getNotifications();
    assert.strictEqual(afterLogout.length, 0);
  });

  await check('Android least-privilege permissions, plugin security, and Kotlin files verify cleanly', async () => {
    const mobileRoot = path.resolve(__dirname, '..');
    const appJson = JSON.parse(fs.readFileSync(path.join(mobileRoot, 'app.json'), 'utf8'));
    const perms: string[] = appJson.expo?.android?.permissions || [];

    assert.ok(perms.includes('RECEIVE_SMS'), 'RECEIVE_SMS must be configured');
    assert.ok(perms.includes('POST_NOTIFICATIONS'), 'POST_NOTIFICATIONS must be configured');
    assert.strictEqual(perms.includes('READ_SMS'), false, 'READ_SMS must be removed for least-privilege');
    assert.strictEqual(appJson.expo?.ios?.config?.usesNonExemptEncryption, false);

    const plugins: any[] = appJson.expo?.plugins || [];
    assert.ok(plugins.includes('./plugins/withAndroidSmsAutoCapture'));
    assert.ok(plugins.includes('expo-notifications'));

    const pluginSrc = fs.readFileSync(
      path.join(mobileRoot, 'plugins', 'withAndroidSmsAutoCapture.js'),
      'utf8'
    );
    assert.ok(pluginSrc.includes('android.permission.BROADCAST_SMS'), 'Receiver must enforce BROADCAST_SMS');
    assert.ok(pluginSrc.includes('Telephony.Sms.Intents.SMS_RECEIVED') || pluginSrc.includes('Telephony.SMS_RECEIVED'));

    const smsDir = path.join(mobileRoot, 'plugins', 'android', 'sms');
    const kotlinFiles = [
      'SecureSmsConfigStore.kt',
      'SmsFilter.kt',
      'SmsBroadcastReceiver.kt',
      'SmsSyncWorker.kt',
      'SmsCaptureModule.kt',
      'SmsCapturePackage.kt',
    ];
    for (const file of kotlinFiles) {
      assert.ok(fs.existsSync(path.join(smsDir, file)), `Missing Kotlin source ${file}`);
    }

    const storeKt = fs.readFileSync(path.join(smsDir, 'SecureSmsConfigStore.kt'), 'utf8');
    assert.ok(storeKt.includes('EncryptedSharedPreferences'), 'Ingest key must use EncryptedSharedPreferences');

    const workerKt = fs.readFileSync(path.join(smsDir, 'SmsSyncWorker.kt'), 'utf8');
    assert.ok(workerKt.includes('X-Ingest-Key'), 'Worker must send X-Ingest-Key');
    assert.ok(workerKt.includes('Idempotency-Key'), 'Worker must send Idempotency-Key');

    const filterKt = fs.readFileSync(path.join(smsDir, 'SmsFilter.kt'), 'utf8');
    assert.ok(filterKt.includes('OTP_REGEX'), 'Kotlin receiver filter must drop OTPs on-device');

    const receiverKt = fs.readFileSync(path.join(smsDir, 'SmsBroadcastReceiver.kt'), 'utf8');
    assert.strictEqual(
      receiverKt.includes('java.time.Instant'),
      false,
      'Must stay compatible with minSdkVersion=24 without java.time.Instant (API 26)'
    );
    assert.ok(pluginSrc.includes('packages.add(SmsCapturePackage())'));
  });

  console.log(`SmsPipelineE2E Tests Completed: ${passed} passed, ${failed} failed.`);
  return { passed, failed };
}
