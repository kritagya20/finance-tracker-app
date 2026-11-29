declare const process: any;

import { parseBankSms, SAMPLE_SMS_TEMPLATES } from './smsParser';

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
  const swiggyRes = parseBankSms(SAMPLE_SMS_TEMPLATES[0].smsText);
  assert(swiggyRes.success === true, 'Swiggy SMS should parse successfully');
  assert(swiggyRes.amount === 48000, 'Swiggy amount should be 48000 paise (₹480.00)');
  assert(swiggyRes.type === 'EXPENSE', 'Swiggy should be EXPENSE');
  assert(swiggyRes.availableBalance === undefined, 'Swiggy SMS should have undefined available balance');
  assert(swiggyRes.detectedInstitution === 'HDFC Bank', 'Swiggy bank should be HDFC Bank');
  assert(swiggyRes.detectedAccountType === 'SAVINGS', 'Swiggy account type should be SAVINGS');

  // 2. Amazon shopping test with available limit
  const amazonRes = parseBankSms(SAMPLE_SMS_TEMPLATES[1].smsText);
  assert(amazonRes.success === true, 'Amazon SMS should parse successfully');
  assert(amazonRes.amount === 149900, 'Amazon amount should be 149900 paise (₹1,499.00)');
  assert(amazonRes.type === 'EXPENSE', 'Amazon should be EXPENSE');
  assert(amazonRes.accountMask === '8819', 'Amazon account mask should be 8819');
  assert(amazonRes.availableBalance === 8350100, 'Amazon Avl Lmt should parse as 8350100 paise (₹83,501.00)');
  assert(amazonRes.detectedInstitution === 'ICICI Bank', 'Amazon bank should be ICICI Bank');
  assert(amazonRes.detectedAccountType === 'CREDIT_CARD', 'Amazon account type should be CREDIT_CARD');

  // 3. Uber ride test with available balance
  const uberRes = parseBankSms(SAMPLE_SMS_TEMPLATES[2].smsText);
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

  console.log(`SmsParser Tests Completed: ${passed} passed, ${failed} failed.`);
  return { passed, failed };
}

if (typeof process !== 'undefined' && process.argv && process.argv[1]?.includes('smsParser.test')) {
  runSmsParserTests();
}
