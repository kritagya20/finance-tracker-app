import { Platform } from 'react-native';
import { parseBankSms, ParsedSmsResult } from '@/domain/parsers/smsParser';
import { FinanceService } from './FinanceService';
import { Transaction } from '@/domain/models/types';

export interface SmsCaptureInput {
  sender?: string;
  body: string;
  timestamp?: string;
  idempotencyKey?: string;
}

export interface SmsCaptureOutcome {
  ingested: boolean;
  reason?: string;
  parsed: ParsedSmsResult;
  transaction?: Transaction;
}

export class SmsService {
  private static captureQueue: Promise<any> = Promise.resolve();

  /**
   * Check if native Android auto-capture (NotificationListener / Share Intent) is supported.
   */
  static isSmsAutoCaptureSupported(): boolean {
    return Platform.OS === 'android';
  }

  /**
   * Parse a raw bank SMS or notification alert string using hardened Milestone 1 guards.
   */
  static parseSms(rawText: string): ParsedSmsResult {
    return parseBankSms(rawText);
  }

  /**
   * Reads clipboard text on Web or native OS (returns null gracefully when permission/platform unavailable).
   */
  static async detectClipboardSms(): Promise<ParsedSmsResult | null> {
    try {
      let text = '';
      if (Platform.OS === 'web') {
        if (typeof navigator !== 'undefined' && navigator.clipboard?.readText) {
          text = await navigator.clipboard.readText();
        }
      } else {
        const Clipboard = require('expo-clipboard');
        if (typeof Clipboard.getStringAsync === 'function') {
          text = await Clipboard.getStringAsync();
        }
      }
      if (!text || text.trim().length < 15) return null;
      const parsed = parseBankSms(text);
      return parsed.success ? parsed : null;
    } catch {
      return null;
    }
  }

  /**
   * Serializes incoming SMS/notification alerts so concurrent bursts arriving within milliseconds
   * cannot double-create missing accounts or bypass smsReferenceId deduplication.
   */
  static captureSmsAlert(input: SmsCaptureInput): Promise<SmsCaptureOutcome> {
    const task = this.captureQueue.then(
      () => this.executeCapture(input),
      () => this.executeCapture(input)
    );
    this.captureQueue = task.catch(() => undefined);
    return task;
  }

  private static async executeCapture(input: SmsCaptureInput): Promise<SmsCaptureOutcome> {
    const parsed = parseBankSms(input.body);
    if (!parsed.success) {
      return {
        ingested: false,
        reason: parsed.rejectedReason || 'Ignored non-transaction alert',
        parsed,
      };
    }

    const repo = FinanceService.getRepo();
    if (typeof repo.ingestSms === 'function') {
      const tx = await repo.ingestSms(
        input.sender || 'SMS-CAPTURE',
        input.body,
        input.timestamp,
        { idempotencyKey: input.idempotencyKey }
      );
      return { ingested: true, parsed, transaction: tx };
    }

    // Fallback when running against non-HTTP repositories (e.g. unit tests)
    const accounts = await repo.getAccounts();
    const matchedAcc =
      (parsed.accountMask
        ? accounts.find((a) => a.maskNumber?.replace(/\*/g, '') === parsed.accountMask)
        : undefined) || accounts[0];
    if (!matchedAcc) {
      return { ingested: false, reason: 'No matching account found', parsed };
    }
    const cats = await repo.getCategories();
    const defaultCat = cats.find((c) => Boolean(c.isIncome) === (parsed.type === 'INCOME')) || cats[0];
    const tx = await repo.addTransaction({
      accountId: matchedAcc.id,
      categoryId: defaultCat?.id || 'cat_other',
      type: parsed.type,
      amount: parsed.amount,
      currency: 'INR',
      merchantName: parsed.merchantName || 'SMS Transaction',
      date: input.timestamp || new Date().toISOString(),
      source: 'AUTO_SMS',
      rawSmsText: input.body,
      smsReferenceId: parsed.smsReferenceId,
      isRefund: parsed.isRefund,
    });
    return { ingested: true, parsed, transaction: tx };
  }

  /**
   * Return platform-specific notice string for UI.
   */
  static getPlatformNotice(): string {
    if (Platform.OS === 'ios') {
      return 'iOS restricts background SMS access. Use 1-tap Clipboard SMS Quick-Detect or Apple Shortcuts.';
    }
    if (Platform.OS === 'web') {
      return 'Use Clipboard Quick-Detect, Bank CSV Import, or paste SMS alerts directly.';
    }
    return 'Android capture ready via Notification/Share deep-link (financetracker://ingest) or CSV.';
  }
}
