declare const process: any;

import { SqliteFinanceRepository } from './SqliteFinanceRepository';
import { NotificationService } from './NotificationService';
import { hydrateSmsParserCatalog } from '@/domain/parsers/smsParser';

hydrateSmsParserCatalog([
  { bank_code: 'HDFC', display_name: 'HDFC Bank', sms_regex: '\\bhdfc(?:\\s*bank)?\\b', csv_preset_enabled: true, csv_header_keywords: [], sort_order: 1 },
  { bank_code: 'ICICI', display_name: 'ICICI Bank', sms_regex: '\\bicici(?:\\s*bank)?\\b', csv_preset_enabled: true, csv_header_keywords: [], sort_order: 2 },
  { bank_code: 'AXIS', display_name: 'Axis Bank', sms_regex: '\\baxis(?:\\s*bank)?\\b', csv_preset_enabled: false, csv_header_keywords: [], sort_order: 3 },
]);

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

  // 3. Adding an uncalibrated account with distinct mask
  const uncalibratedAcc = await repo.addAccount({
    name: 'Test Uncalibrated Savings',
    type: 'SAVINGS',
    maskNumber: '5544',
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

  // 5. Auto-sync calibration via SMS with available balance on matching mask
  await repo.addTransaction({
    accountId: uncalibratedAcc.id,
    categoryId: 'cat_dining',
    type: 'EXPENSE',
    amount: 32000,
    currency: 'INR',
    merchantName: 'Uber India',
    date: new Date().toISOString(),
    source: 'AUTO_SMS',
    rawSmsText: 'Debited Rs.320.00 from Bank A/C **5544 at UBER INDIA. Avl Bal: Rs.75,000.',
  });

  const updatedAcc = (await repo.getAccounts()).find((a) => a.id === uncalibratedAcc.id);
  assert(updatedAcc?.currentBalance === 7500000, 'Account balance should be auto-synced from SMS Avl Bal to ₹75,000.00');
  assert(updatedAcc?.isBalanceCalibrated === true, 'Account should remain calibrated');

  // Clean up test account
  await repo.deleteAccount(uncalibratedAcc.id);

  // 6. Auto-detect new Credit Card from SMS without leaking Avl Lmt into cash balance
  const beforeNotifs = await NotificationService.getNotifications();
  const beforeCount = beforeNotifs.length;
  const summaryBeforeCard = await repo.getSummary();

  const newCardTx = await repo.addTransaction({
    accountId: 'acc_cash',
    categoryId: 'cat_shopping',
    type: 'EXPENSE',
    amount: 150000, // ₹1,500
    currency: 'INR',
    merchantName: 'Zara India',
    date: new Date().toISOString(),
    source: 'AUTO_SMS',
    rawSmsText: 'Spent Rs.1,500.00 on Axis Bank Card ending 7733 at ZARA. Avl Lmt: Rs.65,000. Ref: ZARA101.',
  });

  const allAccounts = await repo.getAccounts();
  const autoCreatedAcc = allAccounts.find((a) => a.maskNumber === '7733');
  assert(autoCreatedAcc !== undefined, 'Axis Bank Card should be auto-created from SMS');
  assert(autoCreatedAcc?.type === 'CREDIT_CARD', 'Auto-created account type should be CREDIT_CARD');
  assert(autoCreatedAcc?.institutionName === 'Axis Bank', 'Institution should be Axis Bank');
  assert(autoCreatedAcc?.currentBalance === -150000, 'Card currentBalance should reflect -₹1,500 dues, NOT Avl Lmt');
  assert(autoCreatedAcc?.availableCreditLimit === 6500000, 'Card availableCreditLimit should store ₹65,000 limit');
  assert(newCardTx.accountId === autoCreatedAcc?.id, 'Transaction should link to new card');

  const summaryAfterCard = await repo.getSummary();
  assert(
    summaryAfterCard.totalBalance === summaryBeforeCard.totalBalance,
    'Bank liquid totalBalance must NOT increase from Credit Card Avl Lmt'
  );
  assert(
    summaryAfterCard.totalCreditCardDues === (summaryBeforeCard.totalCreditCardDues || 0) + 150000,
    'Credit Card purchase should increase totalCreditCardDues by ₹1,500'
  );

  // Verify notification was dispatched
  const afterNotifs = await NotificationService.getNotifications();
  assert(afterNotifs.length === beforeCount + 1, 'A new notification should be added');
  const latestNotif = afterNotifs[0];
  assert(latestNotif.title === 'New Card Detected', 'Notification title should be New Card Detected');

  // 7. Duplicate SMS Reference ID should be ignored cleanly
  const dupCardTx = await repo.addTransaction({
    accountId: 'acc_cash',
    categoryId: 'cat_shopping',
    type: 'EXPENSE',
    amount: 150000,
    currency: 'INR',
    merchantName: 'Zara India',
    date: new Date().toISOString(),
    source: 'AUTO_SMS',
    rawSmsText: 'Spent Rs.1,500.00 on Axis Bank Card ending 7733 at ZARA. Avl Lmt: Rs.65,000. Ref: ZARA101.',
  });
  assert(dupCardTx.id === newCardTx.id, 'Duplicate SMS Ref should return existing tx without double charging');
  const accAfterDup = (await repo.getAccounts()).find((a) => a.id === autoCreatedAcc?.id);
  assert(accAfterDup?.currentBalance === -150000, 'Card dues should remain -₹1,500 after duplicate SMS');

  // 8. Pay Credit Card Bill from HDFC Bank -> TRANSFER + Two-leg receipt deduplication
  const hdfcBeforeBill = (await repo.getAccounts()).find((a) => a.id === 'acc_hdfc')!.currentBalance;
  const spentBeforeBill = (await repo.getSummary()).monthlySpent;

  const billPayTx = await repo.addTransaction({
    accountId: 'acc_hdfc',
    categoryId: 'cat_other',
    type: 'EXPENSE', // Even if passed raw as EXPENSE, AUTO_SMS parser promotes CC bill pay to TRANSFER
    amount: 150000,
    currency: 'INR',
    merchantName: 'CRED',
    date: new Date().toISOString(),
    source: 'AUTO_SMS',
    rawSmsText: 'Debited Rs.1,500.00 from HDFC Bank A/C **4102 towards CRED Axis Card **7733. UPI Ref: CRED8899.',
  });
  assert(billPayTx.type === 'TRANSFER', 'CC Bill payment must auto-classify as TRANSFER');
  assert(billPayTx.destinationAccountId === autoCreatedAcc?.id, 'Transfer should target Card **7733');

  const hdfcAfterBill = (await repo.getAccounts()).find((a) => a.id === 'acc_hdfc')!.currentBalance;
  const cardAfterBill = (await repo.getAccounts()).find((a) => a.id === autoCreatedAcc?.id)!.currentBalance;
  const spentAfterBill = (await repo.getSummary()).monthlySpent;
  assert(hdfcAfterBill === hdfcBeforeBill - 150000, 'Bank cash drops ₹1,500 on bill payment');
  assert(cardAfterBill === 0, 'Credit card dues clear from -₹1,500 to ₹0');
  assert(spentAfterBill === spentBeforeBill, 'CC Bill payment must NOT double-count monthlySpent');

  // Paired Card confirmation SMS within 72h deduplicates cleanly into existing TRANSFER
  const cardConfirmTx = await repo.addTransaction({
    accountId: autoCreatedAcc!.id,
    categoryId: 'cat_other',
    type: 'INCOME',
    amount: 150000,
    currency: 'INR',
    merchantName: 'Axis Card Payment',
    date: new Date().toISOString(),
    source: 'AUTO_SMS',
    rawSmsText: 'Thank you! Payment of Rs.1,500.00 received on your Axis Bank Credit Card **7733. Avl Lmt: Rs.66,500.',
  });
  assert(cardConfirmTx.id === billPayTx.id, 'Paired card receipt SMS merges into existing bill payment TRANSFER');

  // 9. Immutable Refund flow: links to original purchase, adjusts spent safely, records Timeline audit
  const origPurchase = await repo.addTransaction({
    accountId: 'acc_hdfc',
    categoryId: 'cat_shopping',
    type: 'EXPENSE',
    amount: 200000, // ₹2,000
    currency: 'INR',
    merchantName: 'Myntra Order',
    date: new Date().toISOString(),
    source: 'MANUAL',
  });
  const refundTx = await repo.addTransaction({
    accountId: 'acc_hdfc',
    categoryId: 'cat_shopping',
    type: 'INCOME',
    amount: 80000, // ₹800 partial refund
    currency: 'INR',
    merchantName: 'Refund Myntra Order',
    date: new Date().toISOString(),
    source: 'AUTO_SMS',
    rawSmsText: 'Refund of Rs.800.00 from MYNTRA ORDER credited to HDFC Bank A/C **4102. Ref: MYNREF1.',
  });
  assert(refundTx.isRefund === true, 'Refund SMS should flag isRefund');
  assert(refundTx.linkedTransactionId === origPurchase.id, 'Refund should link to original purchase');
  const refreshedOrig = await repo.getTransactionById(origPurchase.id);
  assert(refreshedOrig?.amount === 200000, 'Original gross bank debit stays untouched (₹2,000)');
  assert(refreshedOrig?.refundedAmount === 80000, 'Linked expense records refundedAmount ₹800');
  assert((refreshedOrig?.editHistory?.length || 0) >= 1, 'Linked expense records Timeline audit log');

  // Clean up test transactions & auto-created card
  await repo.deleteTransaction(refundTx.id);
  const afterRefundDelete = await repo.getTransactionById(origPurchase.id);
  assert(afterRefundDelete?.refundedAmount === 0, 'Deleting refund reverts refundedAmount cleanly');
  await repo.deleteTransaction(origPurchase.id);
  await repo.deleteTransaction(billPayTx.id);
  await repo.deleteTransaction(newCardTx.id);
  if (autoCreatedAcc) {
    await repo.deleteAccount(autoCreatedAcc.id);
  }

  console.log(`BalanceReconciliation Tests Completed: ${passed} passed, ${failed} failed.`);
  return { passed, failed };
}

if (typeof process !== 'undefined' && process.argv && process.argv[1]?.includes('balanceReconciliation.test')) {
  runBalanceReconciliationTests()
    .then((res) => {
      if (res.failed > 0) process.exit(1);
    })
    .catch((err) => {
      console.error(err);
      process.exit(1);
    });
}
