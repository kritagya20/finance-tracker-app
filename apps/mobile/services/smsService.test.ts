import assert from 'assert';
import { FinanceService } from './FinanceService';
import { MockFinanceRepository } from './adapters/MockFinanceRepository';
import { SmsService } from './SmsService';

export async function runSmsServiceTests(): Promise<{ passed: number; failed: number }> {
  let passed = 0;
  let failed = 0;

  const test = async (name: string, fn: () => Promise<void>) => {
    try {
      await fn();
      passed++;
    } catch (err: any) {
      failed++;
      console.error(`FAIL [${name}]:`, err?.message || err);
    }
  };

  await test('SMS Burst Serialization handles concurrent alerts and rejects OTP cleanly', async () => {
    FinanceService.setRepository(new MockFinanceRepository());
    const repo = FinanceService.getRepo();
    const accountsBefore = await repo.getAccounts();
    const hdfc = accountsBefore.find((a) => a.maskNumber === '4102') || accountsBefore[0];
    const startBal = hdfc.currentBalance;

    const [r1, r2, r3] = await Promise.all([
      SmsService.captureSmsAlert({
        sender: 'VK-HDFCBK',
        body: 'Rs. 450.00 spent on HDFC A/C **4102 at Blue Tokai Ref UTRBURST1',
      }),
      SmsService.captureSmsAlert({
        sender: 'VK-HDFCBK',
        body: 'Your OTP is 839201 for Rs. 5,000 transaction. Do not share.',
      }),
      SmsService.captureSmsAlert({
        sender: 'VK-HDFCBK',
        body: 'Rs. 250.00 debited from A/C **4102 towards Metro Rail Ref UTRBURST2',
      }),
    ]);

    assert.strictEqual(r1.ingested, true);
    assert.strictEqual(r2.ingested, false);
    assert.strictEqual(r3.ingested, true);

    const accountsAfter = await repo.getAccounts();
    const hdfcAfter = accountsAfter.find((a) => a.id === hdfc.id)!;
    assert.strictEqual(hdfcAfter.currentBalance, startBal - 45000 - 25000);
  });

  console.log(`SmsService Tests Completed: ${passed} passed, ${failed} failed.`);
  return { passed, failed };
}

if (typeof require !== 'undefined' && typeof module !== 'undefined' && require.main === module) {
  runSmsServiceTests().then((res) => {
    if (res.failed > 0) process.exit(1);
  });
}
