import {
  autoAdjustRemainingAllocation,
  buildCustomPeerSplit,
  buildEqualPeerSplit,
  buildMultiPeerSplitPayload,
  calculateEqualMultiSplit,
  calculatePercentageMultiSplit,
  calculateSharesMultiSplit,
  computeContactLedgers,
  computeLiquidBankBalance,
  computeTotalCreditCardDues,
  findMatchingExpenseForRefund,
  findSuggestedSettlementMatch,
  formatLedgerShareSummary,
  getEffectiveExpenseAmount,
  getEffectiveIncomeAmount,
  planFifoSettlement,
  SELF_PARTICIPANT_ID,
} from './splitUtils';
import { Account, SplitContact, Transaction } from '../models/types';

declare const process: any;

export function runSplitUtilsTests(): { passed: number; failed: number } {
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

  const rahul: SplitContact = {
    id: 'contact_rahul',
    name: 'Rahul',
    isDefaultFlatmate: true,
    createdAt: 1700000000000,
  };

  // 1. Equal split (even & odd paise)
  const evenSplit = buildEqualPeerSplit(10000, rahul, false);
  assert(evenSplit.personalShareAmount === 5000, '₹100 50/50 split -> user share ₹50');
  assert(evenSplit.peerSplit.owedAmount === 5000, '₹100 50/50 split -> Rahul owes ₹50');
  assert(evenSplit.peerSplit.direction === 'OWED_TO_YOU', 'Direction should be OWED_TO_YOU');

  const oddSplit = buildEqualPeerSplit(10001, rahul, false);
  assert(
    oddSplit.personalShareAmount + oddSplit.peerSplit.owedAmount === 10001,
    'Odd paise split must preserve exact total without 1-paise drift'
  );

  // 2. Custom split & 100% reimbursable
  const customSplit = buildCustomPeerSplit(10000, 0, rahul, false);
  assert(customSplit.personalShareAmount === 0, '100% reimbursable has 0 personal share');
  assert(customSplit.peerSplit.owedAmount === 10000, '100% reimbursable puts ₹100 on Rahul');

  // 3. Reverse split (flatmate paid)
  const flatmatePaid = buildEqualPeerSplit(120000, rahul, true);
  assert(flatmatePaid.personalShareAmount === 60000, 'Flatmate paid ₹1,200 -> your share ₹600');
  assert(flatmatePaid.peerSplit.direction === 'YOU_OWE', 'Direction should be YOU_OWE');
  assert(flatmatePaid.peerSplit.owedAmount === 60000, 'You owe ₹600');

  // 4. Effective spend & income helpers
  const tx1: Transaction = {
    id: 'tx_1',
    accountId: 'acc_hdfc',
    categoryId: 'cat_food',
    type: 'EXPENSE',
    amount: 10000,
    currency: 'INR',
    merchantName: 'Blinkit',
    date: '2026-12-01T10:00:00.000Z',
    source: 'AUTO_SMS',
    createdAt: 1,
    updatedAt: 1,
    personalShareAmount: evenSplit.personalShareAmount,
    peerSplit: evenSplit.peerSplit,
  };

  const tx2: Transaction = {
    id: 'tx_2',
    accountId: 'acc_hdfc',
    categoryId: 'cat_food',
    type: 'EXPENSE',
    amount: 20000,
    currency: 'INR',
    merchantName: 'Zepto',
    date: '2026-12-02T10:00:00.000Z',
    source: 'AUTO_SMS',
    createdAt: 2,
    updatedAt: 2,
    personalShareAmount: 10000,
    peerSplit: buildEqualPeerSplit(20000, rahul, false).peerSplit,
  };

  const tx3Reverse: Transaction = {
    id: 'tx_3',
    accountId: 'acc_hdfc',
    categoryId: 'cat_bills',
    type: 'EXPENSE',
    amount: 8000,
    currency: 'INR',
    merchantName: 'JioFiber',
    date: '2026-12-03T10:00:00.000Z',
    source: 'MANUAL',
    createdAt: 3,
    updatedAt: 3,
    paidByContactId: rahul.id,
    personalShareAmount: 4000,
    peerSplit: buildEqualPeerSplit(8000, rahul, true).peerSplit,
  };

  const settlementTx: Transaction = {
    id: 'tx_settle_1',
    accountId: 'acc_hdfc',
    categoryId: 'cat_transfer',
    type: 'INCOME',
    amount: 11000,
    currency: 'INR',
    merchantName: 'Rahul UPI Settlement',
    date: '2026-12-04T10:00:00.000Z',
    source: 'AUTO_SMS',
    isSettlement: true,
    settlementContactId: rahul.id,
    createdAt: 4,
    updatedAt: 4,
  };

  assert(getEffectiveExpenseAmount(tx1) === 5000, 'Effective spend for ₹100 50/50 is ₹50');
  assert(getEffectiveIncomeAmount(settlementTx) === 0, 'Settlement credit should not count as Income');

  // 5. Ledger aggregation (₹50 + ₹100 owed to you, ₹40 you owe -> net ₹110 owed to you)
  const ledgers = computeContactLedgers([tx1, tx2, tx3Reverse], [rahul]);
  assert(ledgers.length === 1, 'Should compute 1 ledger for Rahul');
  assert(ledgers[0].owedToYouOpen === 15000, 'Owed to you should be ₹150');
  assert(ledgers[0].youOweOpen === 4000, 'You owe should be ₹40');
  assert(ledgers[0].netBalance === 11000, 'Net balance should be +₹110');
  assert(ledgers[0].unsettledCount === 3, 'Should have 3 unsettled items');

  // 6. Smart SMS match suggestion
  const incomingSmsCredit: Transaction = {
    ...settlementTx,
    isSettlement: false,
    settlementContactId: undefined,
  };
  const match = findSuggestedSettlementMatch(incomingSmsCredit, ledgers);
  assert(match !== null && match.exactMatch && match.contactId === rahul.id, 'Should exact-match ₹110 SMS credit to Rahul');

  // 7. Partial FIFO settlement (₹80 cash out of ₹110 net -> ₹30 remaining)
  const partialPlan = planFifoSettlement([tx1, tx2, tx3Reverse], rahul.id, 8000, 'tx_partial');
  const partiallyUpdated = [tx1, tx2, tx3Reverse].map((tx) => {
    const upd = partialPlan.updatedTransactions.find((u) => u.id === tx.id);
    return upd ? { ...tx, peerSplit: upd.peerSplit } : tx;
  });
  const afterPartialLedgers = computeContactLedgers(partiallyUpdated, [rahul]);
  assert(afterPartialLedgers[0].netBalance === 3000, 'After partial ₹80 settlement, net remaining must be ₹30');

  // 8. Full settlement of remaining ₹30 -> ₹0 & 0 unsettled
  const finalPlan = planFifoSettlement(partiallyUpdated, rahul.id, 3000, 'tx_final');
  const fullySettled = partiallyUpdated.map((tx) => {
    const upd = finalPlan.updatedTransactions.find((u) => u.id === tx.id);
    return upd ? { ...tx, peerSplit: upd.peerSplit } : tx;
  });
  const afterFullLedgers = computeContactLedgers(fullySettled, [rahul]);
  assert(afterFullLedgers[0].netBalance === 0, 'After settling remaining ₹30, netBalance must be 0');
  assert(afterFullLedgers[0].unsettledCount === 0, 'All split items must be settled');

  // 9. Share summary formatting
  const summaryText = formatLedgerShareSummary(ledgers[0]);
  assert(summaryText.includes('Blinkit') && summaryText.includes('110'), 'Share summary should list merchants and net payable');

  // 10. Multi-user splitting modes (Equal, Percentage, Pie/Shares)
  const yash: SplitContact = {
    id: 'contact_yash',
    name: 'Yash Rathore',
    createdAt: 1700000001000,
  };
  const threeWayIds = [SELF_PARTICIPANT_ID, rahul.id, yash.id];

  // Equal 3-way ₹100 (10000 paise) -> 3334, 3333, 3333 summing strictly to 10000
  const eq3 = calculateEqualMultiSplit(10000, threeWayIds);
  assert(
    eq3[SELF_PARTICIPANT_ID] + eq3[rahul.id] + eq3[yash.id] === 10000,
    '3-way equal split of ₹100 sums strictly to 10000 paise'
  );
  assert(eq3[SELF_PARTICIPANT_ID] === 3334 && eq3[rahul.id] === 3333, 'Odd remainder distributed cleanly');

  // Percentage 50% / 30% / 20% of ₹1,000 (100000 paise)
  const pctSplit = calculatePercentageMultiSplit(100000, threeWayIds, {
    [SELF_PARTICIPANT_ID]: 50,
    [rahul.id]: 30,
    [yash.id]: 20,
  });
  assert(
    pctSplit[SELF_PARTICIPANT_ID] === 50000 &&
    pctSplit[rahul.id] === 30000 &&
    pctSplit[yash.id] === 20000,
    'Percentage split 50/30/20 on ₹1,000 yields 500/300/200'
  );

  // Pie / Shares 1 : 2 : 1 of ₹1,200 (120000 paise) -> 300 / 600 / 300
  const pieSplit = calculateSharesMultiSplit(120000, threeWayIds, {
    [SELF_PARTICIPANT_ID]: 1,
    [rahul.id]: 2,
    [yash.id]: 1,
  });
  assert(
    pieSplit[SELF_PARTICIPANT_ID] === 30000 &&
    pieSplit[rahul.id] === 60000 &&
    pieSplit[yash.id] === 30000,
    'Pie shares 1:2:1 on ₹1,200 yields ₹300 / ₹600 / ₹300'
  );

  // Independent per-contact settlement on a single multi-user bill
  const multiPayload = buildMultiPeerSplitPayload({
    totalAmountPaise: 120000,
    contacts: [rahul, yash],
    allocationsByParticipantPaise: pieSplit,
    paidById: SELF_PARTICIPANT_ID,
  });
  const multiTx: Transaction = {
    id: 'tx_multi',
    accountId: 'acc_hdfc',
    categoryId: 'cat_dining',
    type: 'EXPENSE',
    amount: 120000,
    currency: 'INR',
    merchantName: 'Dinner Club',
    date: '2026-12-04T12:00:00.000Z',
    source: 'MANUAL',
    createdAt: 10,
    updatedAt: 10,
    ...multiPayload,
  };
  const multiLedgers = computeContactLedgers([multiTx], [rahul, yash]);
  const rLedger = multiLedgers.find((l) => l.contact.id === rahul.id)!;
  const yLedger = multiLedgers.find((l) => l.contact.id === yash.id)!;
  assert(rLedger.netBalance === 60000 && yLedger.netBalance === 30000, 'Each friend tracks their independent share');

  // Settle ONLY Rahul's ₹600 -> Yash must stay OPEN at ₹300
  const settleRahul = planFifoSettlement([multiTx], rahul.id, 60000, 'tx_s_rahul');
  const afterSettleRahul: Transaction = {
    ...multiTx,
    peerSplit: settleRahul.updatedTransactions[0].peerSplit,
    peerSplits: settleRahul.updatedTransactions[0].peerSplits,
  };
  const postLedgers = computeContactLedgers([afterSettleRahul], [rahul, yash]);
  assert(
    postLedgers.find((l) => l.contact.id === rahul.id)!.netBalance === 0,
    'Rahul should be settled to ₹0'
  );
  assert(
    postLedgers.find((l) => l.contact.id === yash.id)!.netBalance === 30000,
    'Yash should still owe ₹300 after Rahul settles'
  );

  // 11. Auto-adjust remaining allocation (Percent tenths & Exact paise)
  const twoIds = [SELF_PARTICIPANT_ID, rahul.id];
  const adj2Pct = autoAdjustRemainingAllocation({
    totalUnits: 1000,
    checkedIds: twoIds,
    editedId: SELF_PARTICIPANT_ID,
    editedUnits: 300, // 30%
    currentUnitsById: { [SELF_PARTICIPANT_ID]: 500, [rahul.id]: 500 },
    pinnedIds: [],
  });
  assert(
    adj2Pct.nextUnitsById[SELF_PARTICIPANT_ID] === 300 && adj2Pct.nextUnitsById[rahul.id] === 700,
    '2-person 50/50 -> edit first to 30% auto-sets second to 70%'
  );

  // Decimal tenths check (33.3% -> 66.7%)
  const adjDecimalPct = autoAdjustRemainingAllocation({
    totalUnits: 1000,
    checkedIds: twoIds,
    editedId: SELF_PARTICIPANT_ID,
    editedUnits: 333, // 33.3%
    currentUnitsById: { [SELF_PARTICIPANT_ID]: 500, [rahul.id]: 500 },
    pinnedIds: [],
  });
  assert(adjDecimalPct.nextUnitsById[rahul.id] === 667, '33.3% auto-adjusts partner cleanly to 66.7%');

  // 3-person flow: edit You -> 50%, then Rahul -> 30%, then You -> 40%
  const step1 = autoAdjustRemainingAllocation({
    totalUnits: 1000,
    checkedIds: threeWayIds,
    editedId: SELF_PARTICIPANT_ID,
    editedUnits: 500,
    currentUnitsById: { [SELF_PARTICIPANT_ID]: 334, [rahul.id]: 333, [yash.id]: 333 },
    pinnedIds: [],
  });
  assert(
    step1.nextUnitsById[rahul.id] === 250 && step1.nextUnitsById[yash.id] === 250,
    '3-person: editing first to 50% balances other 2 unpinned peers to 25% each'
  );

  const step2 = autoAdjustRemainingAllocation({
    totalUnits: 1000,
    checkedIds: threeWayIds,
    editedId: rahul.id,
    editedUnits: 300,
    currentUnitsById: step1.nextUnitsById,
    pinnedIds: step1.nextPinnedIds,
  });
  assert(
    step2.nextUnitsById[yash.id] === 200 && step2.nextUnitsById[SELF_PARTICIPANT_ID] === 500,
    '3-person: editing second to 30% auto-adjusts remaining unpinned third to 20%'
  );

  // Now edit You -> 40% while Rahul is pinned at 30% and Yash unpinned
  const step3 = autoAdjustRemainingAllocation({
    totalUnits: 1000,
    checkedIds: threeWayIds,
    editedId: SELF_PARTICIPANT_ID,
    editedUnits: 400,
    currentUnitsById: step2.nextUnitsById,
    pinnedIds: step2.nextPinnedIds,
  });
  assert(
    step3.nextUnitsById[rahul.id] === 300 && step3.nextUnitsById[yash.id] === 300,
    '3-person: keeps Rahul pinned at 30% and auto-adjusts Yash to 30%'
  );

  // Over-allocation edge case: never go negative
  const overAdj = autoAdjustRemainingAllocation({
    totalUnits: 1000,
    checkedIds: twoIds,
    editedId: SELF_PARTICIPANT_ID,
    editedUnits: 1200,
    currentUnitsById: { [SELF_PARTICIPANT_ID]: 500, [rahul.id]: 500 },
    pinnedIds: [],
  });
  assert(overAdj.nextUnitsById[rahul.id] === 0, 'Over-allocation clamps peer safely to 0 (no negatives)');

  // 12. Liquid Bank Balance vs Credit Card Liability Isolation
  const testAccounts: Account[] = [
    { id: 'a1', name: 'HDFC', type: 'SAVINGS', currency: 'INR', currentBalance: 5000000, isActive: true, isBalanceCalibrated: true },
    { id: 'a2', name: 'Cash', type: 'CASH', currency: 'INR', currentBalance: 500000, isActive: true, isBalanceCalibrated: true },
    { id: 'a3', name: 'Uncalib', type: 'SAVINGS', currency: 'INR', currentBalance: 900000, isActive: true, isBalanceCalibrated: false },
    { id: 'c1', name: 'ICICI Card', type: 'CREDIT_CARD', currency: 'INR', currentBalance: -150000, availableCreditLimit: 9850000, isActive: true, isBalanceCalibrated: true },
  ];
  assert(computeLiquidBankBalance(testAccounts) === 5500000, 'Liquid balance sums only calibrated asset accounts');
  assert(computeTotalCreditCardDues(testAccounts) === 150000, 'Card dues extracts owed debt ignoring Avl Lmt');

  // 13. Immutable Refund Math & Original Expense Matching
  const amazonOrder: Transaction = {
    id: 'tx_amazon_orig',
    accountId: 'c1',
    categoryId: 'cat_shopping',
    type: 'EXPENSE',
    amount: 300000,
    currency: 'INR',
    merchantName: 'Amazon India',
    date: '2026-10-28T10:00:00.000Z',
    source: 'AUTO_SMS',
    refundedAmount: 120000,
    createdAt: 1,
    updatedAt: 1,
  };
  const amazonRefundCredit: Transaction = {
    id: 'tx_amazon_ref',
    accountId: 'c1',
    categoryId: 'cat_shopping',
    type: 'INCOME',
    isRefund: true,
    linkedTransactionId: 'tx_amazon_orig',
    amount: 120000,
    currency: 'INR',
    merchantName: 'Refund Amazon India',
    date: '2026-11-02T10:00:00.000Z',
    source: 'AUTO_SMS',
    createdAt: 2,
    updatedAt: 2,
  };
  assert(getEffectiveExpenseAmount(amazonOrder) === 180000, 'Partial refund reduces net effective spend cleanly');
  assert(getEffectiveIncomeAmount(amazonRefundCredit) === 0, 'Refund credit never inflates monthly income');
  assert(getEffectiveExpenseAmount(amazonRefundCredit) === 0, 'Refund record never creates negative expense');
  assert(
    findMatchingExpenseForRefund(
      { amount: 180000, merchantName: 'Amazon India Refund', date: '2026-11-05T10:00:00.000Z', accountId: 'c1' },
      [amazonOrder, amazonRefundCredit]
    )?.id === 'tx_amazon_orig',
    'Refund matcher locates unrefunded original expense within 60-day window'
  );

  // Over-refund guard
  const overRefunded: Transaction = { ...amazonOrder, refundedAmount: 500000 };
  assert(getEffectiveExpenseAmount(overRefunded) === 0, 'Excess refund clamps effective expense safely at 0');

  console.log(`SplitUtils Tests Completed: ${passed} passed, ${failed} failed.`);
  return { passed, failed };
}

if (typeof process !== 'undefined' && process.argv && process.argv[1]?.includes('splitUtils.test')) {
  const res = runSplitUtilsTests();
  if (res.failed > 0) process.exit(1);
}
