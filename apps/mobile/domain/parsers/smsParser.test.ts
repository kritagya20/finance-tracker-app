declare const process: any;

import { hydrateSmsParserCatalog, parseBankSms, parseRupeesToPaise } from './smsParser';

const TEST_SMS_TEMPLATES = [
  {
    label: 'Swiggy Food Delivery (₹480)',
    smsText: 'Sent Rs.480.00 from HDFC Bank A/C **4102 to SWIGGY on 17-Sep-26. UPI Ref: 6291048821.',
  },
  {
    label: 'Amazon Shopping (₹1,499)',
    smsText: 'Debited Rs.1,499.00 from ICICI Card **8819 at AMAZON INDIA on 17-Sep-26. Avl Lmt: Rs.83,501.',
  },
  {
    label: 'Uber Ride (₹320)',
    smsText: 'Debited Rs.320.00 from HDFC Bank A/C **4102 at UBER INDIA on 18-Sep-26. Avl Bal: Rs.94,650.',
  },
];

hydrateSmsParserCatalog([
  { bank_code: 'HDFC', display_name: 'HDFC Bank', sms_regex: '\\bhdfc(?:\\s*bank)?\\b', csv_preset_enabled: true, csv_header_keywords: [], sort_order: 1 },
  { bank_code: 'ICICI', display_name: 'ICICI Bank', sms_regex: '\\bicici(?:\\s*bank)?\\b', csv_preset_enabled: true, csv_header_keywords: [], sort_order: 2 },
  { bank_code: 'AXIS', display_name: 'Axis Bank', sms_regex: '\\baxis(?:\\s*bank)?\\b', csv_preset_enabled: false, csv_header_keywords: [], sort_order: 3 },
]);

export function runSmsParserTests(): { passed: number; failed: number } {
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

  // 1. Swiggy expense test (no available balance in SMS)
  const swiggyRes = parseBankSms(TEST_SMS_TEMPLATES[0].smsText);
  assert(swiggyRes.success === true, 'Swiggy SMS should parse successfully');
  assert(swiggyRes.amount === 48000, 'Swiggy amount should be 48000 paise (₹480.00)');
  assert(swiggyRes.type === 'EXPENSE', 'Swiggy should be EXPENSE');
  assert(swiggyRes.smsReferenceId === '6291048821', 'Swiggy UPI Ref should extract cleanly');
  assert(swiggyRes.availableBalance === undefined, 'Swiggy SMS should have undefined available balance');
  assert(swiggyRes.detectedInstitution === 'HDFC Bank', 'Swiggy bank should be HDFC Bank');
  assert(swiggyRes.detectedAccountType === 'SAVINGS', 'Swiggy account type should be SAVINGS');

  // 2. Amazon card shopping test: Avl Lmt stays in availableCreditLimit, NOT bank availableBalance
  const amazonRes = parseBankSms(TEST_SMS_TEMPLATES[1].smsText);
  assert(amazonRes.success === true, 'Amazon SMS should parse successfully');
  assert(amazonRes.amount === 149900, 'Amazon amount should be 149900 paise (₹1,499.00)');
  assert(amazonRes.type === 'EXPENSE', 'Amazon should be EXPENSE');
  assert(amazonRes.accountMask === '8819', 'Amazon account mask should be 8819');
  assert(amazonRes.availableBalance === undefined, 'Card Avl Lmt must NOT leak into bank availableBalance');
  assert(amazonRes.availableCreditLimit === 8350100, 'Amazon Avl Lmt should populate availableCreditLimit (8350100)');
  assert(amazonRes.detectedInstitution === 'ICICI Bank', 'Amazon bank should be ICICI Bank');
  assert(amazonRes.detectedAccountType === 'CREDIT_CARD', 'Amazon account type should be CREDIT_CARD');

  // 3. Uber ride test with available balance
  const uberRes = parseBankSms(TEST_SMS_TEMPLATES[2].smsText);
  assert(uberRes.success === true, 'Uber SMS should parse successfully');
  assert(uberRes.amount === 32000, 'Uber amount should be 32000 paise (₹320.00)');
  assert(uberRes.type === 'EXPENSE', 'Uber should be EXPENSE');
  assert(uberRes.accountMask === '4102', 'Uber account mask should be 4102');
  assert(uberRes.availableBalance === 9465000, 'Uber Avl Bal should parse as 9465000 paise (₹94,650.00)');

  // 4. Custom SMS test: "Bal is Rs 25,400.50"
  const customRes = parseBankSms('Debited Rs. 500 from A/C 9988. Bal is Rs 25,400.50.');
  assert(customRes.success === true, 'Custom SMS should parse');
  assert(customRes.amount === 50000, 'Amount should be ₹500');
  assert(customRes.availableBalance === 2540050, 'Balance should be ₹25,400.50 (2540050 paise)');

  // 5. Credit card bill payment via bank / CRED -> TRANSFER (avoids expense double counting)
  const credBillRes = parseBankSms(
    'Debited Rs.5,000.00 from HDFC Bank A/C **4102 towards CRED ICICI Card **8819 on 30-Sep-26. UPI Ref: 99881122.'
  );
  assert(credBillRes.success === true, 'CRED bill payment SMS should parse');
  assert(credBillRes.type === 'TRANSFER', 'CC bill payment debit must classify as TRANSFER');
  assert(credBillRes.isCreditCardBillPayment === true, 'Should flag isCreditCardBillPayment');
  assert(credBillRes.accountMask === '4102', 'Source bank mask should be 4102');
  assert(credBillRes.targetCardMask === '8819', 'Target card mask should extract 8819');
  assert(credBillRes.smsReferenceId === '99881122', 'Should extract UPI Ref 99881122');

  // 6. Card bill payment receipt SMS -> TRANSFER (avoids inflating monthly income)
  const cardReceiptRes = parseBankSms(
    'Thank you! Payment of Rs.5,000.00 received on your ICICI Credit Card **8819 on 30-Sep-26. Avl Lmt: Rs.1,00,000.'
  );
  assert(cardReceiptRes.success === true, 'Card payment receipt SMS should parse');
  assert(cardReceiptRes.type === 'TRANSFER', 'Card payment receipt must classify as TRANSFER, not INCOME');
  assert(cardReceiptRes.isCreditCardBillPayment === true, 'Card receipt should flag isCreditCardBillPayment');
  assert(cardReceiptRes.detectedAccountType === 'CREDIT_CARD', 'Card receipt account type should be CREDIT_CARD');
  assert(cardReceiptRes.availableCreditLimit === 10000000, 'Card receipt should extract Avl Lmt');

  // 7. Non-transaction alert rejections (OTPs, reminders, AutoPay upcoming, declined/failed)
  const otpRes = parseBankSms('Your OTP is 492011 for Rs.5,000.00 purchase at AMAZON. Do not share.');
  assert(otpRes.success === false, 'OTP SMS must be rejected');

  const dueRes = parseBankSms('Reminder: Your HDFC Credit Card bill of Rs.12,400.00 is due on 10-Oct-26.');
  assert(dueRes.success === false, 'Bill due reminder SMS must be rejected');

  const autoPayRes = parseBankSms('Upcoming AutoPay: Rs.499.00 for Netflix will be debited on 06-Oct-26.');
  assert(autoPayRes.success === false, 'Upcoming AutoPay notice must be rejected');

  const failedRes = parseBankSms('Transaction of Rs.1,200.00 from HDFC Bank A/C **4102 failed due to insufficient balance.');
  assert(failedRes.success === false, 'Failed payment SMS must be rejected');

  // 8. Refund for failed/cancelled order should STILL parse cleanly as refund
  const refundRes = parseBankSms(
    'Refund of Rs.1,200.00 for failed order at AMAZON INDIA credited to HDFC Bank A/C **4102. Ref: REF9921.'
  );
  assert(refundRes.success === true, 'Refund SMS mentioning failed order should still parse');
  assert(refundRes.isRefund === true, 'Should detect isRefund flag');
  assert(refundRes.type === 'INCOME', 'Bank inflow refund keeps cash credit direction');

  // 9. ATM Cash Withdrawal -> TRANSFER (Bank to Cash Wallet)
  const atmRes = parseBankSms(
    'Withdrawn Rs.5,000.00 from HDFC Bank A/C **4102 at ATM on 02-Oct-26. Avl Bal: Rs.40,000.'
  );
  assert(atmRes.success === true, 'ATM withdrawal SMS should parse');
  assert(atmRes.type === 'TRANSFER', 'ATM withdrawal must classify as TRANSFER');
  assert(atmRes.isAtmWithdrawal === true, 'Should flag isAtmWithdrawal');
  assert(atmRes.availableBalance === 4000000, 'Should capture remaining bank cash balance');

  // 10. Unicode ₹ currency, exact integer paise rounding, and ReDoS 100KB bound
  assert(parseRupeesToPaise('19.99') === 1999, '19.99 should parse without float drift (1999 paise)');
  assert(parseRupeesToPaise('1.005') === 101, '1.005 half-up should round to 101 paise');
  assert(parseRupeesToPaise('1.004') === 100, '1.004 should round to 100 paise');
  assert(parseRupeesToPaise('1.2.3') === 0, 'Malformed multi-dot amount must reject safely');

  const rupeeRes = parseBankSms('Paid ₹499.50 from A/C **4102 to BigBasket Ref: BB9901');
  assert(rupeeRes.success === true, 'Unicode ₹ amount should parse cleanly');
  assert(rupeeRes.amount === 49950, '₹499.50 must convert to 49950 paise');

  const hugeStart = Date.now();
  const hugePayload = 'Paid Rs. 100 at ' + 'A'.repeat(100_000) + ' credit card ';
  const hugeRes = parseBankSms(hugePayload);
  const elapsedMs = Date.now() - hugeStart;
  assert(hugeRes.rawSmsText.length <= 1000, 'Parser must bound SMS length to 1000 chars');
  assert(elapsedMs < 50, `Parser ReDoS protection exceeded time budget (${elapsedMs}ms)`);

  console.log(`SmsParser Tests Completed: ${passed} passed, ${failed} failed.`);
  return { passed, failed };
}

if (typeof process !== 'undefined' && process.argv && process.argv[1]?.includes('smsParser.test')) {
  const res = runSmsParserTests();
  if (res.failed > 0) process.exit(1);
}
