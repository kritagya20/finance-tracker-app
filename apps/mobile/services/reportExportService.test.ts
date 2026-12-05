import assert from 'assert';
import { arrayBufferToBase64 } from './ReportExportService';

function runReportExportServiceTests() {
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

  test('arrayBufferToBase64 encodes binary bytes cleanly across padding boundaries', () => {
    const raw = new TextEncoder().encode('%PDF-1.4\n₹500').buffer;
    const b64 = arrayBufferToBase64(raw);
    const expected = Buffer.from(raw).toString('base64');
    assert.strictEqual(b64, expected);
  });

  test('arrayBufferToBase64 handles 1-byte and 2-byte remainders with proper = padding', () => {
    assert.strictEqual(arrayBufferToBase64(new Uint8Array([0x41]).buffer), 'QQ==');
    assert.strictEqual(arrayBufferToBase64(new Uint8Array([0x41, 0x42]).buffer), 'QUI=');
    assert.strictEqual(arrayBufferToBase64(new Uint8Array([0x41, 0x42, 0x43]).buffer), 'QUJD');
  });

  console.log(`ReportExportService Tests Completed: ${passed} passed, ${failed} failed.`);
  if (failed > 0) process.exit(1);
}

runReportExportServiceTests();
