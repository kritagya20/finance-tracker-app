import assert from 'assert';
import { createSmsBackgroundBridge } from './SmsBackgroundBridge';

export async function runSmsBackgroundBridgeTests(): Promise<{ passed: number; failed: number }> {
  let passed = 0;
  let failed = 0;

  const check = async (name: string, fn: () => Promise<void>) => {
    try {
      await fn();
      passed++;
    } catch (err: any) {
      failed++;
      console.error(`FAIL [SmsBackgroundBridge: ${name}]:`, err?.message || err);
    }
  };

  await check('Android native module normalizes API URL and persists config', async () => {
    let savedConfig: { enabled: boolean; url: string; key: string } | null = null;
    const bridge = createSmsBackgroundBridge({
      os: 'android',
      nativeModule: {
        setConfig: async (enabled, apiBaseUrl, ingestKey) => {
          savedConfig = { enabled, url: apiBaseUrl, key: ingestKey };
        },
        clearConfig: async () => {
          savedConfig = null;
        },
        getStatus: async () => ({
          enabled: Boolean(savedConfig?.enabled),
          hasIngestKey: Boolean(savedConfig?.key),
          queueCount: 2,
          lastCapturedAt: 1700000000000,
        }),
      },
    });

    const configured = await bridge.configureBackgroundCapture({
      enabled: true,
      apiBaseUrl: 'https://api.example.com///',
      ingestKey: 'ft_ing_secret_123',
    });
    assert.strictEqual(configured, true);
    assert.deepStrictEqual(savedConfig, {
      enabled: true,
      url: 'https://api.example.com',
      key: 'ft_ing_secret_123',
    });

    const st = await bridge.getStatus();
    assert.strictEqual(st.nativeModuleAvailable, true);
    assert.strictEqual(st.enabled, true);
    assert.strictEqual(st.hasIngestKey, true);
    assert.strictEqual(st.queueCount, 2);

    await bridge.disableBackgroundCapture();
    assert.strictEqual(savedConfig, null);
  });

  await check('Rejects empty API URL or ingest key when configuring Android background capture', async () => {
    const bridge = createSmsBackgroundBridge({
      os: 'android',
      nativeModule: {
        setConfig: async () => {},
        clearConfig: async () => {},
        getStatus: async () => ({}),
      },
    });

    let threw = false;
    try {
      await bridge.configureBackgroundCapture({ enabled: true, apiBaseUrl: '', ingestKey: 'abc' });
    } catch {
      threw = true;
    }
    assert.strictEqual(threw, true);
  });

  await check('Gracefully degrades when running in Expo Go / iOS without native module', async () => {
    const androidNoMod = createSmsBackgroundBridge({ os: 'android', nativeModule: null });
    assert.strictEqual(androidNoMod.isSupported(), true);
    assert.strictEqual(androidNoMod.isNativeModuleAvailable(), false);
    assert.strictEqual(
      await androidNoMod.configureBackgroundCapture({
        enabled: true,
        apiBaseUrl: 'https://api.example.com',
        ingestKey: 'ft_ing_123',
      }),
      false
    );

    const ios = createSmsBackgroundBridge({ os: 'ios', nativeModule: null });
    const iosStatus = await ios.getStatus();
    assert.strictEqual(iosStatus.supported, false);
    assert.strictEqual(iosStatus.nativeModuleAvailable, false);
  });

  console.log(`SmsBackgroundBridge Tests Completed: ${passed} passed, ${failed} failed.`);
  return { passed, failed };
}
