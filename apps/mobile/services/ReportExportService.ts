import { Platform } from 'react-native';
import * as FileSystem from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import { apiClient, BinaryDownloadResult } from '../lib/apiClient';
import { TransactionType } from '../domain/models/types';

export type StatementFormat = 'xlsx' | 'pdf';

export interface ReportExportFilters {
  format: StatementFormat;
  startDate?: string; // YYYY-MM-DD
  endDate?: string; // YYYY-MM-DD
  type?: TransactionType;
  categoryIds?: string[];
  accountId?: string;
  source?: string;
  q?: string;
  includeSplits: boolean;
  maskAccountNumbers: boolean;
}

export interface ReportPreviewResult {
  matching_count: number;
  can_export_xlsx: boolean;
  can_export_pdf: boolean;
  max_xlsx_rows: number;
  max_pdf_rows: number;
}

const BASE64_CHARS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';

/**
 * Pure TypeScript ArrayBuffer -> Base64 encoder for Expo FileSystem compatibility
 * without relying on Node Buffer polyfills or btoa size limits.
 */
export function arrayBufferToBase64(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  const len = bytes.length;
  let result = '';

  for (let i = 0; i < len; i += 3) {
    const b1 = bytes[i];
    const hasB2 = i + 1 < len;
    const hasB3 = i + 2 < len;
    const b2 = hasB2 ? bytes[i + 1] : 0;
    const b3 = hasB3 ? bytes[i + 2] : 0;

    const triplet = (b1 << 16) | (b2 << 8) | b3;
    result += BASE64_CHARS[(triplet >> 18) & 0x3f];
    result += BASE64_CHARS[(triplet >> 12) & 0x3f];
    result += hasB2 ? BASE64_CHARS[(triplet >> 6) & 0x3f] : '=';
    result += hasB3 ? BASE64_CHARS[triplet & 0x3f] : '=';
  }

  return result;
}

function buildRequestBody(filters: ReportExportFilters) {
  return {
    format: filters.format,
    start_date: filters.startDate || undefined,
    end_date: filters.endDate || undefined,
    type: filters.type || undefined,
    category_ids: filters.categoryIds && filters.categoryIds.length > 0 ? filters.categoryIds : undefined,
    account_id: filters.accountId || undefined,
    source: filters.source || undefined,
    q: filters.q?.trim() || undefined,
    include_splits: filters.includeSplits,
    mask_account_numbers: filters.maskAccountNumbers,
  };
}

export const ReportExportService = {
  async previewStatement(filters: ReportExportFilters): Promise<ReportPreviewResult> {
    return apiClient.request<ReportPreviewResult>('/api/v1/reports/preview', {
      method: 'POST',
      body: buildRequestBody(filters),
    });
  },

  async downloadAndSaveStatement(
    filters: ReportExportFilters
  ): Promise<{ filename: string; rowCount?: number }> {
    const downloaded: BinaryDownloadResult = await apiClient.downloadBinary('/api/v1/reports/export', {
      method: 'POST',
      body: buildRequestBody(filters),
    });

    if (Platform.OS === 'web') {
      const blob = new Blob([downloaded.buffer], { type: downloaded.contentType });
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = downloaded.filename;
      document.body.appendChild(anchor);
      anchor.click();
      document.body.removeChild(anchor);
      URL.revokeObjectURL(url);
      return { filename: downloaded.filename, rowCount: downloaded.rowCount };
    }

    const safeFilename = downloaded.filename.replace(/[^a-zA-Z0-9._-]/g, '_');
    const fileUri = `${FileSystem.cacheDirectory}${safeFilename}`;
    const base64Data = arrayBufferToBase64(downloaded.buffer);

    await FileSystem.writeAsStringAsync(fileUri, base64Data, {
      encoding: FileSystem.EncodingType.Base64,
    });

    if (await Sharing.isAvailableAsync()) {
      await Sharing.shareAsync(fileUri, {
        mimeType: downloaded.contentType,
        dialogTitle: `Share ${safeFilename}`,
      });
    }

    return { filename: safeFilename, rowCount: downloaded.rowCount };
  },
};
