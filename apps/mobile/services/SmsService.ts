import { Platform } from 'react-native';
import { parseBankSms, ParsedSmsResult } from '@finance-tracker/shared/domain/parsers/smsParser';

export class SmsService {
  /**
   * Check if native SMS auto-capture is supported on this OS environment.
   * Android supports native SMS listeners; iOS is restricted by Apple OS security.
   */
  static isSmsAutoCaptureSupported(): boolean {
    return Platform.OS === 'android';
  }

  /**
   * Parse a raw bank SMS message string.
   */
  static parseSms(rawText: string): ParsedSmsResult {
    return parseBankSms(rawText);
  }

  /**
   * Return platform-specific notice string for UI.
   */
  static getPlatformNotice(): string {
    if (Platform.OS === 'ios') {
      return 'SMS auto-capture is available on Android only. Add transactions manually or via receipt scan.';
    }
    return 'Android SMS auto-capture active. Incoming bank alerts auto-fill transactions.';
  }
}
