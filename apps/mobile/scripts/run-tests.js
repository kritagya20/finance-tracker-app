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
      Platform: { OS: 'ios', select: (obj) => obj.ios ?? obj.default },
      Touchable: { Mixin: {} },
      Linking: { canOpenURL: async () => true, openURL: async () => {} },
      processColor: () => 0,
    };
  }
  if (request === 'react-native-svg' || request === 'lucide-react-native') {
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
  require(path.join(projectRoot, 'services/smsService.test.ts'));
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
