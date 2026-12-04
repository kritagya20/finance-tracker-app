declare const process: any;

import { SqliteFinanceRepository } from './SqliteFinanceRepository';
import { NotificationService } from './NotificationService';

export async function runBalanceReconciliationTests(): Promise<{ passed: number; failed: number }> {
  let passed = 0;
  let failed = 0;

  function assert(condition: boolean, description: string) {
    if (condition) {
      passed++;
    } else {
      failed++;
      console.error(`[FAIL] ${description}`);
    }
  }

  const repo = new SqliteFinanceRepository();

  // 1. Initial State verification
  const initialAccounts = await repo.getAccounts();
  assert(initialAccounts.length >= 3, 'Should have initial fallback accounts');
  const hdfc = initialAccounts.find((a) => a.id === 'acc_hdfc');
  assert(hdfc?.isBalanceCalibrated === true, 'Default seeded accounts should be calibrated');

  // 2. Summary with calibrated accounts
  const summary1 = await repo.getSummary();
  assert(summary1.isBalanceCalibrated === true, 'Summary should report isBalanceCalibrated true');
  assert(summary1.totalBalance > 0, 'Total balance should be positive');

  // 3. Adding an uncalibrated account (user did not enter initial balance)
  const uncalibratedAcc = await repo.addAccount({
    name: 'Test Uncalibrated Account',
    type: 'SAVINGS',
    currency: 'INR',
    currentBalance: 0,
    isBalanceCalibrated: false,
    isActive: true,
  });
  assert(uncalibratedAcc.isBalanceCalibrated === false, 'Account should be uncalibrated');

  // 4. Calibrating the account
  const calibratedAcc = await repo.reconcileAccountBalance(uncalibratedAcc.id, 5000000, 'Calibrated via test');
  assert(calibratedAcc.currentBalance === 5000000, 'Balance should be updated to ₹50,000.00');
  assert(calibratedAcc.isBalanceCalibrated === true, 'Account should now be calibrated');
  assert(calibratedAcc.lastReconciledAt !== undefined, 'Account should have lastReconciledAt timestamp');

  // 5. Auto-sync calibration via SMS with available balance
  const smsTx = await repo.addTransaction({
    accountId: uncalibratedAcc.id,
    categoryId: 'cat_dining',
    type: 'EXPENSE',
    amount: 32000,
    currency: 'INR',
    merchantName: 'Uber India',
    date: new Date().toISOString(),
    source: 'AUTO_SMS',
    rawSmsText: 'Debited Rs.320.00 from HDFC Bank A/C **4102 at UBER INDIA. Avl Bal: Rs.75,000.',
  });

  const updatedAcc = (await repo.getAccounts()).find((a) => a.id === uncalibratedAcc.id);
  assert(updatedAcc?.currentBalance === 7500000, 'Account balance should be auto-synced from SMS Avl Bal to ₹75,000.00');
  assert(updatedAcc?.isBalanceCalibrated === true, 'Account should remain calibrated');

  // Clean up test account
  await repo.deleteAccount(uncalibratedAcc.id);

  // 6. Auto-detect new bank/card from SMS and trigger notification
  const beforeNotifs = await NotificationService.getNotifications();
  const beforeCount = beforeNotifs.length;

  const newCardTx = await repo.addTransaction({
    accountId: 'acc_cash',
    categoryId: 'cat_shopping',
    type: 'EXPENSE',
    amount: 150000,
    currency: 'INR',
    merchantName: 'Zara India',
    date: new Date().toISOString(),
    source: 'AUTO_SMS',
    rawSmsText: 'Spent Rs.1,500.00 on Axis Bank Card ending 7733 at ZARA. Avl Lmt: Rs.65,000.',
  });

  // Verify new account was created
  const allAccounts = await repo.getAccounts();
  const autoCreatedAcc = allAccounts.find((a) => a.maskNumber === '7733');
  assert(autoCreatedAcc !== undefined, 'Axis Bank Card should be auto-created from SMS');
  assert(autoCreatedAcc?.type === 'CREDIT_CARD', 'Auto-created account type should be CREDIT_CARD');
  assert(autoCreatedAcc?.institutionName === 'Axis Bank', 'Institution should be Axis Bank');
  assert(autoCreatedAcc?.currentBalance === 6500000, 'Initial balance should be calibrated from Avl Lmt to ₹65,000.00');
  assert(newCardTx.accountId === autoCreatedAcc?.id, 'Transaction should be linked to the newly created account');

  // Verify notification was dispatched
  const afterNotifs = await NotificationService.getNotifications();
  assert(afterNotifs.length === beforeCount + 1, 'A new notification should be added');
  const latestNotif = afterNotifs[0];
  assert(latestNotif.title === 'New Card Detected', 'Notification title should be New Card Detected');
  assert(latestNotif.message.includes('Axis Bank'), 'Notification message should mention Axis Bank');
  assert(latestNotif.message.includes('7733'), 'Notification message should mention mask 7733');

  // Clean up auto-created account
  if (autoCreatedAcc) {
    await repo.deleteAccount(autoCreatedAcc.id);
  }

  console.log(`BalanceReconciliation Tests Completed: ${passed} passed, ${failed} failed.`);
  return { passed, failed };
}

if (typeof process !== 'undefined' && process.argv && process.argv[1]?.includes('balanceReconciliation.test')) {
  runBalanceReconciliationTests().catch(console.error);
}
