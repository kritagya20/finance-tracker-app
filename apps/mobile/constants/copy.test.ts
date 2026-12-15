import assert from 'assert';
import { COPY, resolveCopyErrorMessage } from './copy';

export function runCopyTests() {
  let passed = 0;
  let failed = 0;

  const check = (name: string, fn: () => void) => {
    try {
      fn();
      passed++;
    } catch (err) {
      failed++;
      console.error(`❌ ${name}:`, err);
    }
  };

  check('COPY barrel exports common, errors, and auth slices', () => {
    assert.strictEqual(COPY.common.appName, 'Ledger');
    assert.strictEqual(COPY.auth.login.submitCta, 'Log In');
    assert.strictEqual(typeof COPY.errors.generic, 'string');
  });

  check('COPY barrel exports all nine domain namespaces safely', () => {
    assert.strictEqual(COPY.dashboard.screen.scopeTitle, 'Home');
    assert.strictEqual(COPY.activity.screen.searchPlaceholder, 'Search transactions, notes, categories');
    assert.strictEqual(COPY.analytics.screen.scopeTitle, 'Analytics');
    assert.strictEqual(COPY.splits.splitExpense.title, 'Split Expense');
    assert.strictEqual(COPY.recurring.screen.scopeTitle, 'Recurring Series');
    assert.strictEqual(COPY.profile.hub.title, 'Profile & Settings');
    assert.strictEqual(COPY.common.tabs.home, 'Home');
    assert.strictEqual(COPY.common.privacy.maskedAmount, '••••••');
  });

  check('dynamic auth copy helpers format singular and interpolated messages cleanly', () => {
    assert.strictEqual(COPY.auth.login.welcomeBackTitle('Kritagya'), 'Welcome back, Kritagya!');
    assert.strictEqual(COPY.auth.signup.step3.resendCountdown(12), 'Resend code in 12s');
    assert.strictEqual(COPY.auth.profileSetup.monthlyIncomeLabel('₹'), 'Monthly Net Income (₹)');
  });

  check('plural and parameterized domain copy helpers format counts and labels accurately', () => {
    assert.strictEqual(COPY.splits.splitExpense.validation.equalAcross(1), 'Split evenly across 1 person');
    assert.strictEqual(COPY.splits.splitExpense.validation.equalAcross(3), 'Split evenly across 3 people');
    assert.strictEqual(COPY.recurring.screen.cardSubtitle(1, '₹200'), '1 entry • All-time ₹200');
    assert.strictEqual(COPY.recurring.screen.cardSubtitle(4, '₹800'), '4 entries • All-time ₹800');
    assert.strictEqual(COPY.analytics.topMerchants.transactionCount(1), '1 transaction');
    assert.strictEqual(COPY.analytics.topMerchants.transactionCount(5), '5 transactions');
    assert.strictEqual(COPY.profile.reports.statementReady('stmt.pdf', 42), 'Statement ready: stmt.pdf (42 rows)');
    assert.strictEqual(COPY.profile.reports.statementReady('stmt.pdf'), 'Statement ready: stmt.pdf');
  });

  check('resolveCopyErrorMessage prefers mapped backend codes then error.message then fallback', () => {
    assert.strictEqual(
      resolveCopyErrorMessage({ code: 'INVALID_DATE_RANGE', message: 'raw server err' }),
      COPY.errors.byCode.INVALID_DATE_RANGE
    );
    assert.strictEqual(
      resolveCopyErrorMessage({ code: 'UNKNOWN_CODE', message: 'Custom API message' }),
      'Custom API message'
    );
    assert.strictEqual(resolveCopyErrorMessage(new Error('Network timeout')), 'Network timeout');
    assert.strictEqual(resolveCopyErrorMessage(null, 'Fallback msg'), 'Fallback msg');
  });

  check('SMS automation and bill reminder copy slices are complete and non-empty', () => {
    assert.ok(COPY.profile.hub.rows.smsAutomation.android.smsPermLabel.length > 5);
    assert.ok(COPY.profile.hub.rows.smsAutomation.ios.generateKeyCta.length > 5);
    assert.strictEqual(COPY.recurring.ruleDrawer.fields.remindDueToggle, 'Remind me on due date');
    assert.ok(COPY.profile.hub.rows.smsAutomation.ios.activeKeyPrefix('ft_ing_abc').includes('ft_ing_abc'));
  });

  console.log(`Copy Tests Completed: ${passed} passed, ${failed} failed.`);
  return { passed, failed };
}
