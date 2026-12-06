import assert from 'assert';
import { hydrateCsvBankSignatures, parseBankStatementCsv, parseStatementDate, splitCsvLine } from './csvStatementParser';
import { Transaction } from '../models/types';

hydrateCsvBankSignatures([
  { bank_code: 'HDFC', display_name: 'HDFC Bank', sms_regex: '', csv_preset_enabled: true, csv_header_keywords: ['narration', 'withdrawal amt'], sort_order: 1 },
  { bank_code: 'ICICI', display_name: 'ICICI Bank', sms_regex: '', csv_preset_enabled: true, csv_header_keywords: ['transaction remarks'], sort_order: 2 },
  { bank_code: 'SBI', display_name: 'SBI Bank', sms_regex: '', csv_preset_enabled: true, csv_header_keywords: ['txn date', 'description'], sort_order: 3 },
]);

function runCsvParserTests() {
  let passed = 0;
  let failed = 0;

  const test = (name: string, fn: () => void) => {
    try {
      fn();
      passed++;
    } catch (err: any) {
      failed++;
      console.error(`FAIL [${name}]:`, err?.message || err);
    }
  };

  test('UTF-8 BOM + HDFC format + quoted commas + CC bill transfer + refund', () => {
    const hdfcCsv = `\uFEFFDate,Narration,Chq./Ref.No.,Value Dt,Withdrawal Amt.,Deposit Amt.,Closing Balance
01/12/26,UPI/P2M/991234/ZOMATO/ORDER,UTR10001,01/12/26,"1,250.50",,50000.00
02/12/2026,BBPS CREDIT CARD PAYMENT CRED,UTR10002,02/12/2026,"12,450.00",,37549.50
03/12/2026,AMAZON REFUND REVERSAL,UTR10003,03/12/2026,,"499.00",38048.50
Opening Balance,,,,,
`;
    const res = parseBankStatementCsv({ csvText: hdfcCsv });
    assert.strictEqual(res.detectedBank, 'HDFC');
    assert.strictEqual(res.validCount, 3);
    assert.strictEqual(res.duplicateCount, 0);
    assert.strictEqual(res.rows[0].amount, 125050);
    assert.strictEqual(res.rows[0].merchantName, 'ZOMATO');
    assert.strictEqual(res.rows[0].referenceId, 'UTR10001');
    assert.strictEqual(res.rows[1].type, 'TRANSFER');
    assert.strictEqual(res.rows[1].isCreditCardBill, true);
    assert.strictEqual(res.rows[2].type, 'INCOME');
    assert.strictEqual(res.rows[2].isRefund, true);
    assert.strictEqual(res.totalDebitedPaise, 125050 + 1245000);
    assert.strictEqual(res.totalCreditedPaise, 49900);
  });

  test('ICICI single Amount + Dr/Cr column format and DD-MMM-YY dates', () => {
    const iciciCsv = `S.No.,Transaction Date,Transaction Remarks,Ref No,Amount,Dr/Cr
1,05-Dec-26,BIGBASKET GROCERY,ICREF551,850.00,Dr
2,06-Dec-26,SALARY ACME CORP,ICREF552,"85,000.00",Cr`;
    const res = parseBankStatementCsv({ csvText: iciciCsv });
    assert.strictEqual(res.detectedBank, 'ICICI');
    assert.strictEqual(res.validCount, 2);
    assert.strictEqual(res.rows[0].type, 'EXPENSE');
    assert.strictEqual(res.rows[0].amount, 85000);
    assert.strictEqual(res.rows[1].type, 'INCOME');
    assert.strictEqual(res.rows[1].amount, 8500000);
  });

  test('SBI format with preamble summary header lines', () => {
    const sbiCsv = `Account Number: XXXX4412
Statement From: 01 Dec 2026 to 05 Dec 2026
Txn Date,Value Date,Description,Ref No./Cheque No.,Debit,Credit,Balance
04 Dec 2026,04 Dec 2026,ATM CASH WITHDRAWAL,SBI9001,2000.00,,18000.00`;
    const res = parseBankStatementCsv({ csvText: sbiCsv });
    assert.strictEqual(res.detectedBank, 'SBI');
    assert.strictEqual(res.validCount, 1);
    assert.strictEqual(res.rows[0].type, 'TRANSFER');
    assert.strictEqual(res.rows[0].amount, 200000);
  });

  test('Overlapping re-import deduplicates by Ref ID and exact (date, amount, merchant)', () => {
    const existing: Transaction[] = [
      {
        id: 't1',
        accountId: 'a1',
        categoryId: 'c1',
        type: 'EXPENSE',
        amount: 50000,
        currency: 'INR',
        merchantName: 'Starbucks',
        date: '2026-12-01T12:00:00.000Z',
        source: 'CSV_IMPORT',
        smsReferenceId: 'REF-EXIST-1',
        createdAt: 1,
        updatedAt: 1,
      },
      {
        id: 't2',
        accountId: 'a1',
        categoryId: 'c1',
        type: 'EXPENSE',
        amount: 25000,
        currency: 'INR',
        merchantName: 'Metro Card',
        date: '2026-12-02T12:00:00.000Z',
        source: 'MANUAL',
        createdAt: 1,
        updatedAt: 1,
      },
    ];

    const overlappingCsv = `Date,Narration,Chq./Ref.No.,Withdrawal Amt.,Deposit Amt.
01/12/2026,STARBUCKS COFFEE,REF-EXIST-1,500.00,
02/12/2026,Metro Card,,250.00,
03/12/2026,Swiggy Order,REF-NEW-9,420.00,`;

    const res = parseBankStatementCsv({
      csvText: overlappingCsv,
      existingTransactions: existing,
    });
    assert.strictEqual(res.duplicateCount, 2);
    assert.strictEqual(res.validCount, 1);
    assert.strictEqual(res.rows[0].isDuplicate, true);
    assert.strictEqual(res.rows[0].duplicateReason, 'REF_ID');
    assert.strictEqual(res.rows[1].isDuplicate, true);
    assert.strictEqual(res.rows[1].duplicateReason, 'EXACT_MATCH');
    assert.strictEqual(res.rows[2].isDuplicate, false);
    assert.strictEqual(res.rows[2].merchantName, 'Swiggy Order');
  });

  test('Custom column mapping overrides auto-detection cleanly', () => {
    const weirdCsv = `ColA,ColB,ColC,ColD
2026-12-05,999,UBER TRIP,340.00`;
    const res = parseBankStatementCsv({
      csvText: weirdCsv,
      preset: 'CUSTOM',
      customMapping: {
        dateIndex: 0,
        refIndex: 1,
        narrationIndex: 2,
        debitIndex: 3,
        creditIndex: -1,
      },
    });
    assert.strictEqual(res.validCount, 1);
    assert.strictEqual(res.rows[0].merchantName, 'UBER TRIP');
    assert.strictEqual(res.rows[0].amount, 34000);
    assert.strictEqual(res.rows[0].referenceId, '999');
  });

  test('RFC-4180 splitCsvLine handles quoted commas & escaped quotes', () => {
    const cols = splitCsvLine('"01/12/2026","Tea ""Corner"", Mumbai","12,345.67",""');
    assert.deepStrictEqual(cols, ['01/12/2026', 'Tea "Corner", Mumbai', '12,345.67', '']);
    assert.ok(parseStatementDate('21-Oct-26')?.startsWith('2026-10-21'));
  });

  console.log(`CsvStatementParser Tests Completed: ${passed} passed, ${failed} failed.`);
  if (failed > 0) process.exit(1);
}

runCsvParserTests();
