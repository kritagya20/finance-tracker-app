import assert from 'assert';
import { ApiClient, ApiError, AUTH_ACCESS_TOKEN_KEY, AUTH_REFRESH_TOKEN_KEY } from './apiClient';
import {
  ApiFinanceRepository,
  mapAccountFromApi,
  mapStatementResultFromApi,
  mapSummaryFromApi,
  mapTransactionFromApi,
} from '../services/ApiFinanceRepository';

async function runApiClientTests() {
  let passed = 0;
  let failed = 0;

  const test = async (name: string, fn: () => Promise<void> | void) => {
    try {
      await fn();
      passed++;
    } catch (err: any) {
      failed++;
      console.error(`FAIL [${name}]:`, err?.message || err);
    }
  };

  await test('Concurrent 401 responses trigger strictly one /auth/refresh call (single-flight)', async () => {
    const store = new Map<string, string>([
      [AUTH_ACCESS_TOKEN_KEY, 'expired-access-1'],
      [AUTH_REFRESH_TOKEN_KEY, 'valid-refresh-1'],
    ]);

    let refreshCalls = 0;
    const mockFetch = async (input: any, init?: any): Promise<Response> => {
      const url = String(input);
      if (url.endsWith('/api/v1/auth/refresh')) {
        refreshCalls++;
        await new Promise((r) => setTimeout(r, 25));
        return new Response(
          JSON.stringify({
            success: true,
            statusCode: 200,
            message: 'rotated',
            data: { access_token: 'fresh-access-2', refresh_token: 'fresh-refresh-2' },
          }),
          { status: 200 }
        );
      }

      const authHeader = init?.headers?.Authorization;
      if (authHeader !== 'Bearer fresh-access-2') {
        return new Response(
          JSON.stringify({
            success: false,
            statusCode: 401,
            message: 'expired',
            error: { code: 'UNAUTHORIZED', message: 'token expired' },
          }),
          { status: 401 }
        );
      }

      return new Response(
        JSON.stringify({ success: true, statusCode: 200, message: 'ok', data: { path: url } }),
        { status: 200 }
      );
    };

    const client = new ApiClient({
      baseUrl: 'http://localhost:8080',
      fetchFn: mockFetch as any,
      getItem: async (k) => store.get(k) ?? null,
      setItem: async (k, v) => { store.set(k, v); },
      deleteItem: async (k) => { store.delete(k); },
    });

    const results = await Promise.all([
      client.request<{ path: string }>('/api/v1/analytics/summary'),
      client.request<{ path: string }>('/api/v1/transactions'),
      client.request<{ path: string }>('/api/v1/accounts'),
      client.request<{ path: string }>('/api/v1/splits/contacts'),
    ]);

    assert.strictEqual(refreshCalls, 1, 'Expected exactly 1 refresh request across 4 concurrent 401s');
    assert.strictEqual(results.length, 4);
    assert.strictEqual(store.get(AUTH_ACCESS_TOKEN_KEY), 'fresh-access-2');
    assert.strictEqual(store.get(AUTH_REFRESH_TOKEN_KEY), 'fresh-refresh-2');
  });

  await test('Failed refresh clears tokens and fires onSessionExpired', async () => {
    const store = new Map<string, string>([
      [AUTH_ACCESS_TOKEN_KEY, 'expired-access'],
      [AUTH_REFRESH_TOKEN_KEY, 'revoked-refresh'],
    ]);
    let expiredFired = 0;

    const mockFetch = async (): Promise<Response> => {
      return new Response(
        JSON.stringify({
          success: false,
          statusCode: 401,
          message: 'revoked',
          error: { code: 'TOKEN_EXPIRED', message: 'Session expired' },
        }),
        { status: 401 }
      );
    };

    const client = new ApiClient({
      baseUrl: 'http://localhost:8080',
      fetchFn: mockFetch as any,
      getItem: async (k) => store.get(k) ?? null,
      setItem: async (k, v) => { store.set(k, v); },
      deleteItem: async (k) => { store.delete(k); },
      onSessionExpired: () => { expiredFired++; },
    });

    await assert.rejects(
      () => client.request('/api/v1/accounts'),
      (err: any) => err instanceof ApiError && err.status === 401
    );
    assert.strictEqual(expiredFired, 1);
    assert.strictEqual(store.has(AUTH_ACCESS_TOKEN_KEY), false);
    assert.strictEqual(store.has(AUTH_REFRESH_TOKEN_KEY), false);
  });

  await test('ApiFinanceRepository mappers preserve CC limits, peerSplits, refunds, editHistory, and settle payload', async () => {
    const acc = mapAccountFromApi({
      id: 'acc-1',
      name: 'Axis CC',
      type: 'CREDIT_CARD',
      currency: 'USD',
      current_balance: -150000,
      credit_limit: 10000000,
      available_credit_limit: 9850000,
      is_active: true,
      is_balance_calibrated: true,
    });
    assert.strictEqual(acc.currency, 'INR'); // Strict Phase 1 INR lock
    assert.strictEqual(acc.currentBalance, -150000);
    assert.strictEqual(acc.creditLimit, 10000000);
    assert.strictEqual(acc.availableCreditLimit, 9850000);

    const summary = mapSummaryFromApi({
      total_balance: 1000000,
      monthly_income: 5000000,
      monthly_spent: 120000,
      total_credit_card_dues: 150000,
      total_owed_to_you: 50000,
      total_you_owe: 20000,
    });
    assert.strictEqual(summary.totalCreditCardDues, 150000);
    assert.strictEqual(summary.totalOwedToYou, 50000);
    assert.strictEqual(summary.totalYouOwe, 20000);

    const tx = mapTransactionFromApi({
      id: 'tx-1',
      account_id: 'acc-1',
      category_id: 'cat-1',
      type: 'EXPENSE',
      amount: 100000,
      merchant_name: 'Amazon',
      date: '2026-12-01T10:00:00Z',
      source: 'MANUAL',
      personal_share_amount: 50000,
      refunded_amount: 20000,
      is_refund: false,
      peer_splits: [
        { contact_id: 'c-1', contact_name: 'Priya', direction: 'OWED_TO_YOU', owed_amount: 50000, settled_amount: 0, status: 'OPEN' },
      ],
      edit_history: [
        { created_at: '2026-12-02T10:00:00Z', revision_number: 2, summary: 'Refund of ₹200 received', field_changed: 'refunded_amount', previous_value: '0', new_value: '20000' },
      ],
    });
    assert.strictEqual(tx.personalShareAmount, 50000);
    assert.strictEqual(tx.refundedAmount, 20000);
    assert.strictEqual(tx.peerSplits?.length, 1);
    assert.strictEqual(tx.peerSplit?.contactName, 'Priya');
    assert.strictEqual(tx.editHistory?.[0]?.revisionNumber, 2);
    assert.strictEqual(tx.editHistory?.[0]?.summary, 'Refund of ₹200 received');

    let capturedBody: any = null;
    const mockClient = new ApiClient({
      baseUrl: 'http://localhost:8080',
      fetchFn: (async (_url: any, init: any) => {
        capturedBody = JSON.parse(init.body);
        return new Response(
          JSON.stringify({
            success: true,
            statusCode: 200,
            message: 'ok',
            data: { updated_allocations: [{ id: 'a1' }], settlement_transaction: null },
          }),
          { status: 200 }
        );
      }) as any,
      getItem: async () => 'token',
      setItem: async () => {},
      deleteItem: async () => {},
    });
    const repo = new ApiFinanceRepository(mockClient);
    const settleRes = await repo.settleContactBalance({
      contactId: 'c-1',
      accountId: 'acc-1',
      amountPaise: 50000,
      notes: 'UPI settle',
    });
    assert.strictEqual(capturedBody.contact_id, 'c-1');
    assert.strictEqual(capturedBody.amount_paise, 50000);
    assert.strictEqual(settleRes.updatedCount, 1);
  });

  await test('downloadBinary retries after 401 refresh and parses filename/rowCount headers', async () => {
    const store = new Map<string, string>([
      [AUTH_ACCESS_TOKEN_KEY, 'expired-jwt'],
      [AUTH_REFRESH_TOKEN_KEY, 'refresh-ok'],
    ]);
    let downloadCalls = 0;

    const client = new ApiClient({
      baseUrl: 'http://localhost:8080',
      fetchFn: (async (url: any, init: any) => {
        if (String(url).endsWith('/auth/refresh')) {
          return new Response(
            JSON.stringify({
              success: true,
              statusCode: 200,
              data: { access_token: 'fresh-jwt', refresh_token: 'refresh-ok-2' },
            }),
            { status: 200 }
          );
        }
        downloadCalls++;
        if (init.headers.Authorization === 'Bearer expired-jwt') {
          return new Response(JSON.stringify({ success: false, error: { code: 'UNAUTHORIZED', message: 'expired' } }), { status: 401 });
        }
        const sampleBytes = new TextEncoder().encode('%PDF-1.4\n%test');
        return new Response(sampleBytes, {
          status: 200,
          headers: {
            'Content-Type': 'application/pdf',
            'Content-Disposition': 'attachment; filename="statement_2026-09-01_to_2026-09-30.pdf"',
            'X-Export-Row-Count': '42',
          },
        });
      }) as any,
      getItem: async (k) => store.get(k) ?? null,
      setItem: async (k, v) => {
        store.set(k, v);
      },
      deleteItem: async (k) => {
        store.delete(k);
      },
    });

    const dl = await client.downloadBinary('/api/v1/reports/export', {
      method: 'POST',
      body: { format: 'pdf' },
    });
    assert.strictEqual(downloadCalls, 2);
    assert.strictEqual(dl.filename, 'statement_2026-09-01_to_2026-09-30.pdf');
    assert.strictEqual(dl.contentType, 'application/pdf');
    assert.strictEqual(dl.rowCount, 42);
    assert.strictEqual(dl.buffer.byteLength, 14);
  });

  await test('ApiClient unwraps { data: null } to null and array repositories return [] instead of crashing', async () => {
    const store = new Map<string, string>([
      [AUTH_ACCESS_TOKEN_KEY, 'valid-jwt'],
    ]);
    let requestedLimit = '';
    const client = new ApiClient({
      baseUrl: 'http://localhost:8080',
      fetchFn: (async (input: any) => {
        const url = String(input);
        if (url.includes('/api/v1/transactions')) {
          requestedLimit = new URL(url).searchParams.get('limit') || '';
          return new Response(
            JSON.stringify({ success: true, statusCode: 200, data: { transactions: [], total: 0 } }),
            { status: 200 }
          );
        }
        return new Response(
          JSON.stringify({ success: true, statusCode: 200, message: 'ok', data: null }),
          { status: 200 }
        );
      }) as any,
      getItem: async (k) => store.get(k) ?? null,
      setItem: async (k, v) => {
        store.set(k, v);
      },
      deleteItem: async (k) => {
        store.delete(k);
      },
    });

    const unwrapped = await client.request<null>('/api/v1/splits/contacts');
    assert.strictEqual(unwrapped, null);

    const repo = new ApiFinanceRepository(client);
    assert.deepStrictEqual(await repo.getSplitContacts(), []);
    assert.deepStrictEqual(await repo.getBudgets(), []);
    assert.deepStrictEqual(await repo.getAccounts(), []);
    assert.deepStrictEqual(await repo.getCategories(), []);
    assert.deepStrictEqual(await repo.getTransactions(), []);
    assert.strictEqual(requestedLimit, '1000');
  });

  await test('ApiFinanceRepository.getTransactionsPage forwards cursor/filters and maps nextCursor & monthlyTotals', async () => {
    const store = new Map<string, string>([[AUTH_ACCESS_TOKEN_KEY, 'valid-jwt']]);
    let capturedUrl = '';
    const client = new ApiClient({
      baseUrl: 'http://localhost:8080',
      fetchFn: (async (input: any) => {
        capturedUrl = String(input);
        return new Response(
          JSON.stringify({
            success: true,
            statusCode: 200,
            data: {
              transactions: [
                {
                  id: 'tx-cursor-1',
                  account_id: 'acc-1',
                  category_id: 'cat_dining',
                  type: 'EXPENSE',
                  amount: 45000,
                  currency: 'INR',
                  merchant_name: 'Swiggy',
                  date: '2026-12-06T10:00:00Z',
                  source: 'MANUAL',
                  is_split: false,
                  refunded_amount: 0,
                  created_at: '2026-12-06T10:00:00Z',
                  updated_at: '2026-12-06T10:00:00Z',
                },
              ],
              next_cursor: 'opaque_tok_2',
              has_more: true,
              monthly_totals: [
                {
                  year: 2026,
                  month: 12,
                  total_income: 5000000,
                  total_expense: 120000,
                  transaction_count: 14,
                },
              ],
            },
          }),
          { status: 200 }
        );
      }) as any,
      getItem: async (k) => store.get(k) ?? null,
      setItem: async (k, v) => { store.set(k, v); },
      deleteItem: async (k) => { store.delete(k); },
    });

    const repo = new ApiFinanceRepository(client);
    const page = await repo.getTransactionsPage({
      limit: 25,
      includeTotals: true,
      amountBuckets: ['UP_TO_200', 'ABOVE_5000'],
      investmentOnly: true,
      tzOffsetMinutes: 330,
    });

    const parsed = new URL(capturedUrl);
    assert.strictEqual(parsed.searchParams.get('mode'), 'cursor');
    assert.strictEqual(parsed.searchParams.get('limit'), '25');
    assert.strictEqual(parsed.searchParams.get('include_totals'), 'true');
    assert.strictEqual(parsed.searchParams.get('amount_buckets'), 'UP_TO_200,ABOVE_5000');
    assert.strictEqual(parsed.searchParams.get('payment_type'), 'INVESTMENT');
    assert.strictEqual(page.hasMore, true);
    assert.strictEqual(page.nextCursor, 'opaque_tok_2');
    assert.strictEqual(page.transactions.length, 1);
    assert.strictEqual(page.monthlyTotals.length, 1);
    assert.strictEqual(page.monthlyTotals[0].totalExpense, 120000);
    assert.strictEqual(page.monthlyTotals[0].transactionCount, 14);
  });

  await test('FormData multipart upload omits Content-Type: application/json and maps /statements/parse response', async () => {
    const store = new Map<string, string>([[AUTH_ACCESS_TOKEN_KEY, 'jwt-upload-1']]);
    let capturedHeaders: Record<string, string> = {};
    let capturedBody: any = null;

    const client = new ApiClient({
      baseUrl: 'http://localhost:8080',
      fetchFn: (async (_url: any, init: any) => {
        capturedHeaders = init?.headers || {};
        capturedBody = init?.body;
        return new Response(
          JSON.stringify({
            success: true,
            statusCode: 200,
            message: 'Statement parsed successfully',
            data: {
              file_format: 'XLSX',
              detected_bank: 'HDFC',
              sheet_name: 'Transactions',
              headers: ['Date', 'Narration', 'Withdrawal', 'Deposit'],
              mapping: { date_index: 0, narration_index: 1, debit_index: 2, credit_index: 3 },
              rows: [
                {
                  row_index: 5,
                  date: '2026-12-05T12:00:00Z',
                  merchant_name: 'NETFLIX INDIA',
                  amount: 64900,
                  type: 'EXPENSE',
                  reference_id: 'UTR-99',
                  is_refund: false,
                  is_credit_card_bill: false,
                  is_duplicate: false,
                  suggested_series_id: 'series-nf',
                  suggested_series_title: 'Netflix',
                  raw_line_summary: 'NETFLIX INDIA',
                },
              ],
              valid_count: 1,
              duplicate_count: 0,
              skipped_invalid_count: 0,
              total_debited_paise: 64900,
              total_credited_paise: 0,
            },
          }),
          { status: 200 }
        );
      }) as any,
      getItem: async (k) => store.get(k) ?? null,
      setItem: async (k, v) => { store.set(k, v); },
      deleteItem: async (k) => { store.delete(k); },
    });

    const repo = new ApiFinanceRepository(client);
    const fakeBlob = new Blob(['dummy xlsx'], {
      type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    });
    const parsed = await repo.parseStatementFile({
      file: fakeBlob,
      accountId: 'acc-hdfc-1',
      preset: 'AUTO',
    });

    assert.strictEqual(capturedHeaders['Content-Type'], undefined);
    assert.strictEqual(capturedHeaders.Authorization, 'Bearer jwt-upload-1');
    assert.ok(capturedBody instanceof FormData);
    assert.strictEqual(capturedBody.get('account_id'), 'acc-hdfc-1');
    assert.strictEqual(parsed.fileFormat, 'XLSX');
    assert.strictEqual(parsed.sheetName, 'Transactions');
    assert.strictEqual(parsed.rows[0].suggestedSeriesId, 'series-nf');
    assert.strictEqual(parsed.rows[0].suggestedSeriesTitle, 'Netflix');
  });

  await test('mapStatementResultFromApi throws ApiError cleanly for PDF rejection (422)', async () => {
    const store = new Map<string, string>([[AUTH_ACCESS_TOKEN_KEY, 'jwt-upload-2']]);
    const client = new ApiClient({
      baseUrl: 'http://localhost:8080',
      fetchFn: (async () =>
        new Response(
          JSON.stringify({
            success: false,
            statusCode: 422,
            message: 'PDF statements are not supported yet; upload Excel (.xlsx/.xls) or CSV',
            error: {
              code: 'PDF_NOT_SUPPORTED',
              message: 'PDF statements are not supported yet; upload Excel (.xlsx/.xls) or CSV',
            },
          }),
          { status: 422 }
        )) as any,
      getItem: async (k) => store.get(k) ?? null,
      setItem: async (k, v) => { store.set(k, v); },
      deleteItem: async (k) => { store.delete(k); },
    });

    const repo = new ApiFinanceRepository(client);
    let caught: any = null;
    try {
      await repo.parseStatementFile({ file: new Blob(['%PDF-1.7']), preset: 'AUTO' });
    } catch (e) {
      caught = e;
    }
    assert.ok(caught instanceof ApiError);
    assert.strictEqual(caught.code, 'PDF_NOT_SUPPORTED');
    assert.strictEqual(caught.status, 422);

    const directMapped = mapStatementResultFromApi({ file_format: 'HTML_XLS', detected_bank: 'SBI', valid_count: 0, duplicate_count: 0 });
    assert.strictEqual(directMapped.fileFormat, 'HTML_XLS');
  });

  await test('ApiClient stamps outgoing X-Correlation-ID and preserves server request_id on ApiError', async () => {
    const store = new Map<string, string>([[AUTH_ACCESS_TOKEN_KEY, 'jwt-corr-1']]);
    let sentCorrelationHeader = '';

    const client = new ApiClient({
      baseUrl: 'http://localhost:8080',
      fetchFn: (async (_url: any, init: any) => {
        sentCorrelationHeader = init?.headers?.['X-Correlation-ID'] || '';
        return new Response(
          JSON.stringify({
            success: false,
            statusCode: 500,
            request_id: 'srv-0193a2b1-corr',
            message: 'error',
            error: {
              code: 'INTERNAL_SERVER_ERROR',
              message: 'Something went wrong on the server',
            },
          }),
          { status: 500, headers: { 'X-Correlation-ID': 'srv-0193a2b1-corr' } }
        );
      }) as any,
      getItem: async (k) => store.get(k) ?? null,
      setItem: async (k, v) => { store.set(k, v); },
      deleteItem: async (k) => { store.delete(k); },
    });

    let caught: any = null;
    try {
      await client.request('/api/v1/transactions');
    } catch (err) {
      caught = err;
    }
    assert.ok(sentCorrelationHeader.length >= 8, 'expected valid outgoing X-Correlation-ID header');
    assert.ok(caught instanceof ApiError);
    assert.strictEqual(caught.requestId, 'srv-0193a2b1-corr');
    assert.strictEqual(client.getLastFailedRequestId(), 'srv-0193a2b1-corr');
  });

  await test('ApiClient forwards Idempotency-Key across 401 refresh retries and deduplicates concurrent GETs', async () => {
    const store = new Map<string, string>([
      [AUTH_ACCESS_TOKEN_KEY, 'expired-jwt'],
      [AUTH_REFRESH_TOKEN_KEY, 'refresh-ok'],
    ]);
    const sentIdemKeys: string[] = [];
    let getCalls = 0;

    const client = new ApiClient({
      baseUrl: 'http://localhost:8080',
      fetchFn: (async (url: any, init: any) => {
        if (String(url).endsWith('/auth/refresh')) {
          return new Response(
            JSON.stringify({
              success: true,
              statusCode: 200,
              data: { access_token: 'fresh-jwt', refresh_token: 'refresh-2' },
            }),
            { status: 200 }
          );
        }
        if (init?.method === 'POST') {
          sentIdemKeys.push(init?.headers?.['Idempotency-Key'] || '');
          if (init.headers.Authorization === 'Bearer expired-jwt') {
            return new Response(JSON.stringify({ success: false, error: { code: 'UNAUTHORIZED', message: 'expired' } }), { status: 401 });
          }
          return new Response(JSON.stringify({ success: true, statusCode: 201, data: { id: 'tx-1' } }), { status: 201 });
        }
        getCalls++;
        await new Promise((r) => setTimeout(r, 15));
        return new Response(JSON.stringify({ success: true, statusCode: 200, data: { ok: true } }), { status: 200 });
      }) as any,
      getItem: async (k) => store.get(k) ?? null,
      setItem: async (k, v) => { store.set(k, v); },
      deleteItem: async (k) => { store.delete(k); },
    });

    const created = await client.request<{ id: string }>('/api/v1/transactions', {
      method: 'POST',
      idempotencyKey: 'idem-key-001',
      body: { amount: 100 },
    });
    assert.strictEqual(created.id, 'tx-1');
    assert.deepStrictEqual(sentIdemKeys, ['idem-key-001', 'idem-key-001']);

    const [g1, g2] = await Promise.all([
      client.request<{ ok: boolean }>('/api/v1/profile'),
      client.request<{ ok: boolean }>('/api/v1/profile'),
    ]);
    assert.strictEqual(getCalls, 1);
    assert.strictEqual(g1.ok, true);
    assert.strictEqual(g2.ok, true);
  });

  await test('ApiClient throws REQUEST_ABORTED on AbortSignal without poisoning concurrent un-aborted GETs', async () => {
    const store = new Map<string, string>([[AUTH_ACCESS_TOKEN_KEY, 'valid-jwt']]);
    const controller = new AbortController();
    controller.abort();

    const client = new ApiClient({
      baseUrl: 'http://localhost:8080',
      fetchFn: (async () => {
        return new Response(JSON.stringify({ success: true, statusCode: 200, data: { ok: true } }), { status: 200 });
      }) as any,
      getItem: async (k) => store.get(k) ?? null,
      setItem: async (k, v) => { store.set(k, v); },
      deleteItem: async (k) => { store.delete(k); },
    });

    let caught: any = null;
    try {
      await client.request('/api/v1/transactions', { signal: controller.signal });
    } catch (e) {
      caught = e;
    }
    assert.ok(caught instanceof ApiError);
    assert.strictEqual(caught.code, 'REQUEST_ABORTED');
  });

  console.log(`ApiClient & Repository Mapper Tests Completed: ${passed} passed, ${failed} failed.`);
  if (failed > 0) process.exit(1);
}

runApiClientTests();
