'use strict';

const path = require('path');
const Module = require('module');

require('sucrase/register');

const projectRoot = path.resolve(__dirname, '..');
const originalLoad = Module._load;
const noopProxy = new Proxy({}, { get: () => () => null });

Module._load = function patchedLoad(request, parent, isMain) {
  if (request === 'react-native') {
    return {
      Platform: { OS: 'ios', Version: 0, select: (obj) => obj.ios ?? obj.default },
      Touchable: { Mixin: {} },
      Linking: { canOpenURL: async () => true, openURL: async () => {}, openSettings: async () => {} },
      PermissionsAndroid: {
        PERMISSIONS: {
          RECEIVE_SMS: 'android.permission.RECEIVE_SMS',
          POST_NOTIFICATIONS: 'android.permission.POST_NOTIFICATIONS',
        },
        RESULTS: {
          GRANTED: 'granted',
          DENIED: 'denied',
          NEVER_ASK_AGAIN: 'never_ask_again',
        },
        check: async () => false,
        request: async () => 'denied',
      },
      NativeModules: {},
      processColor: () => 0,
    };
  }
  if (request === 'react-native-svg' || request === 'lucide-react-native' || request === 'react-native-safe-area-context') {
    return noopProxy;
  }
  if (request === 'expo-notifications') {
    return {
      SchedulableTriggerInputTypes: { DATE: 'date' },
      getPermissionsAsync: async () => ({ status: 'granted', canAskAgain: true }),
      requestPermissionsAsync: async () => ({ status: 'granted', canAskAgain: true }),
      setNotificationChannelAsync: async () => {},
      scheduleNotificationAsync: async () => 'stub-notif-id',
      cancelScheduledNotificationAsync: async () => {},
      getAllScheduledNotificationsAsync: async () => [],
      setNotificationHandler: () => {},
    };
  }
  if (request === 'expo-clipboard') {
    return {
      getStringAsync: async () => '',
      setStringAsync: async () => {},
    };
  }
  if (request === 'expo-document-picker' || request === 'expo-intent-launcher' || request === 'expo-file-system') {
    return noopProxy;
  }
  if (request.startsWith('expo-')) {
    return {};
  }
  if (request.startsWith('@/')) {
    return originalLoad(path.join(projectRoot, request.slice(2)), parent, isMain);
  }
  return originalLoad(request, parent, isMain);
};

async function main() {
  const smsRes = require(path.join(projectRoot, 'domain/parsers/smsParser.test.ts')).runSmsParserTests();
  if (smsRes.failed > 0) process.exit(1);

  require(path.join(projectRoot, 'domain/parsers/csvStatementParser.test.ts'));

  const splitRes = require(path.join(projectRoot, 'domain/engine/splitUtils.test.ts')).runSplitUtilsTests();
  if (splitRes.failed > 0) process.exit(1);

  const catRes = require(path.join(projectRoot, 'domain/engine/categoryBreakdown.test.ts')).runCategoryBreakdownTests();
  if (catRes.failed > 0) process.exit(1);

  const dateRes = require(path.join(projectRoot, 'domain/engine/dateUtils.test.ts')).runDateUtilsTests();
  if (dateRes.failed > 0) process.exit(1);

  const feedRes = require(path.join(projectRoot, 'domain/engine/feedUtils.test.ts')).runFeedUtilsTests();
  if (feedRes.failed > 0) process.exit(1);

  const recRes = require(path.join(projectRoot, 'domain/engine/recurringUtils.test.ts')).runRecurringUtilsTests();
  if (recRes.failed > 0) process.exit(1);

  require(path.join(projectRoot, 'services/reportExportService.test.ts'));
  const smsSvcRes = await require(path.join(projectRoot, 'services/smsService.test.ts')).runSmsServiceTests();
  if (smsSvcRes.failed > 0) process.exit(1);

  const permRes = await require(path.join(projectRoot, 'services/PermissionService.test.ts')).runPermissionServiceTests();
  if (permRes.failed > 0) process.exit(1);

  const schedRes = await require(path.join(projectRoot, 'services/NotificationSchedulerService.test.ts')).runNotificationSchedulerTests();
  if (schedRes.failed > 0) process.exit(1);

  const bridgeRes = await require(path.join(projectRoot, 'services/SmsBackgroundBridge.test.ts')).runSmsBackgroundBridgeTests();
  if (bridgeRes.failed > 0) process.exit(1);

  const e2eRes = await require(path.join(projectRoot, 'services/smsPipelineE2E.test.ts')).runSmsPipelineE2ETests();
  if (e2eRes.failed > 0) process.exit(1);

  require(path.join(projectRoot, 'lib/apiClient.test.ts'));

  const debounceRes = require(path.join(projectRoot, 'lib/debounce.test.ts')).runDebounceTests();
  if (debounceRes.failed > 0) process.exit(1);

  const copyRes = require(path.join(projectRoot, 'constants/copy.test.ts')).runCopyTests();
  if (copyRes.failed > 0) process.exit(1);

  const toastRes = require(path.join(projectRoot, 'context/toastUtils.test.ts')).runToastUtilsTests();
  if (toastRes.failed > 0) process.exit(1);

  const mutRes = require(path.join(projectRoot, 'lib/mutationUtils.test.ts')).runMutationUtilsTests();
  if (mutRes.failed > 0) process.exit(1);

  const cacheRes = await require(path.join(projectRoot, 'lib/queryCache.test.ts')).runQueryCacheTests();
  if (cacheRes.failed > 0) process.exit(1);

  const bal = await require(path.join(projectRoot, 'services/balanceReconciliation.test.ts')).runBalanceReconciliationTests();
  if (bal.failed > 0) {
    process.exit(1);
  }
}

main().catch((err) => {
  console.error('Mobile test runner failed:', err);
  process.exit(1);
});
