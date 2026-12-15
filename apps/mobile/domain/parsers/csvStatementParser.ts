import { IntegerMoney, RefBankParser, Transaction, TransactionType } from '../models/types';

export type CsvBankPreset = 'AUTO' | 'HDFC' | 'ICICI' | 'SBI' | 'CUSTOM' | string;

interface RuntimeCsvSignature {
  bankCode: string;
  keywords: string[];
}

let runtimeCsvSignatures: RuntimeCsvSignature[] = [];

export function hydrateCsvBankSignatures(bankParsers: RefBankParser[]): void {
  runtimeCsvSignatures = (bankParsers || [])
    .filter((b) => b.csv_preset_enabled && Array.isArray(b.csv_header_keywords) && b.csv_header_keywords.length > 0)
    .map((b) => ({
      bankCode: b.bank_code,
      keywords: b.csv_header_keywords.map((k) => k.toLowerCase()),
    }));
}

export interface CsvColumnMapping {
  dateIndex: number;
  narrationIndex: number;
  debitIndex: number;
  creditIndex: number;
  amountIndex?: number;
  drCrIndex?: number;
  refIndex?: number;
}

export interface ParsedCsvRow {
  rowIndex: number;
  date: string; // ISO UTC string
  merchantName: string;
  amount: IntegerMoney; // positive paise
  type: TransactionType;
  referenceId?: string;
  isRefund?: boolean;
  isCreditCardBill?: boolean;
  isDuplicate: boolean;
  duplicateReason?: 'REF_ID' | 'EXACT_MATCH';
  rawLineSummary: string;
}

export interface CsvParseResult {
  detectedBank: Exclude<CsvBankPreset, 'AUTO'>;
  headers: string[];
  mapping: CsvColumnMapping;
  rows: ParsedCsvRow[];
  validCount: number;
  duplicateCount: number;
  skippedInvalidCount: number;
  totalDebitedPaise: IntegerMoney;
  totalCreditedPaise: IntegerMoney;
}

/**
 * Parses a single RFC-4180 CSV line honoring quoted fields and escaped quotes ("").
 */
export function splitCsvLine(line: string): string[] {
  const result: string[] = [];
  let current = '';
  let inQuotes = false;

  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === ',' && !inQuotes) {
      result.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }
  result.push(current.trim());
  return result;
}

const MONTH_MAP: Record<string, number> = {
  jan: 0, feb: 1, mar: 2, apr: 3, may: 4, jun: 5,
  jul: 6, aug: 7, sep: 8, oct: 9, nov: 10, dec: 11,
};

/**
 * Parses common Indian bank statement dates: DD/MM/YYYY, DD/MM/YY, DD-MMM-YYYY, DD-MMM-YY, YYYY-MM-DD.
 */
export function parseStatementDate(raw: string): string | null {
  const clean = raw.replace(/^["']|["']$/g, '').trim().split(/\s+/)[0];
  if (!clean) return null;

  // YYYY-MM-DD
  let m = clean.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})$/);
  if (m) {
    const y = Number(m[1]);
    const mo = Number(m[2]) - 1;
    const d = Number(m[3]);
    const dt = new Date(Date.UTC(y, mo, d, 12, 0, 0));
    return Number.isNaN(dt.getTime()) ? null : dt.toISOString();
  }

  // DD/MM/YYYY or DD-MM-YYYY or DD/MM/YY
  m = clean.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{2,4})$/);
  if (m) {
    const d = Number(m[1]);
    const mo = Number(m[2]) - 1;
    let y = Number(m[3]);
    if (y < 100) y += 2000;
    if (mo < 0 || mo > 11 || d < 1 || d > 31) return null;
    const dt = new Date(Date.UTC(y, mo, d, 12, 0, 0));
    return Number.isNaN(dt.getTime()) ? null : dt.toISOString();
  }

  // DD-MMM-YYYY or DD-MMM-YY or DD MMM YYYY
  m = clean.match(/^(\d{1,2})[-/\s]([A-Za-z]{3})[-/\s](\d{2,4})$/);
  if (m) {
    const d = Number(m[1]);
    const mo = MONTH_MAP[m[2].toLowerCase()];
    let y = Number(m[3]);
    if (y < 100) y += 2000;
    if (mo === undefined || d < 1 || d > 31) return null;
    const dt = new Date(Date.UTC(y, mo, d, 12, 0, 0));
    return Number.isNaN(dt.getTime()) ? null : dt.toISOString();
  }

  const fallback = new Date(clean);
  return Number.isNaN(fallback.getTime()) ? null : fallback.toISOString();
}

export function parseCsvAmountToPaise(raw: string): IntegerMoney {
  if (!raw) return 0;
  const cleaned = raw
    .replace(/[₹$,\s]/g, '')
    .replace(/\(([^)]+)\)/, '$1')
    .replace(/[^0-9.-]/g, '');
  if (!cleaned || cleaned === '-' || cleaned === '.') return 0;
  const val = Number(cleaned);
  if (!Number.isFinite(val) || val === 0) return 0;
  return Math.round(Math.abs(val) * 100);
}

export function extractMerchantFromNarration(narration: string): string {
  const clean = narration.replace(/\s+/g, ' ').trim();
  if (!clean) return 'Bank Transaction';

  // UPI/P2M/123456/SWIGGY/Pay -> prefer meaningful segment
  if (/^upi[-/]/i.test(clean)) {
    const parts = clean.split(/[-/]+/).map((p) => p.trim()).filter(Boolean);
    const meaningful = parts.filter(
      (p) =>
        !/^(upi|p2m|p2a|dr|cr|pay|okicici|okhdfcbank|oksbi|ybl|ibl)$/i.test(p) &&
        !/^\d{6,}$/.test(p)
    );
    if (meaningful.length > 0) {
      return meaningful[0].slice(0, 60);
    }
  }
  return clean.slice(0, 60);
}

export function detectHeadersAndMapping(
  lines: string[],
  preset: CsvBankPreset = 'AUTO'
): { headerRowIdx: number; headers: string[]; detectedBank: Exclude<CsvBankPreset, 'AUTO'>; mapping: CsvColumnMapping } {
  let headerRowIdx = -1;
  let headers: string[] = [];

  for (let i = 0; i < Math.min(lines.length, 20); i++) {
    const cols = splitCsvLine(lines[i]);
    if (cols.length < 3) continue;
    const joined = cols.map((c) => c.toLowerCase()).join('|');
    const hasDate = /\b(date|txn date|transaction date)\b/.test(joined);
    const hasDesc = /(narration|remarks|description|particulars|details)/.test(joined);
    const hasAmt = /(withdrawal|debit|deposit|credit|amount)/.test(joined);
    if (hasDate && (hasDesc || hasAmt)) {
      headerRowIdx = i;
      headers = cols;
      break;
    }
  }

  if (headerRowIdx === -1 && lines.length > 0) {
    headerRowIdx = 0;
    headers = splitCsvLine(lines[0]);
  }

  const norm = headers.map((h) => h.toLowerCase().trim());
  const findCol = (patterns: RegExp[]) =>
    norm.findIndex((h) => patterns.some((re) => re.test(h)));

  let detectedBank: Exclude<CsvBankPreset, 'AUTO'> = preset === 'AUTO' ? 'CUSTOM' : preset;
  if (preset === 'AUTO') {
    const joined = norm.join(' ');
    for (const sig of runtimeCsvSignatures) {
      if (sig.keywords.some((kw) => joined.includes(kw))) {
        detectedBank = sig.bankCode;
        break;
      }
    }
  }

  const dateIndex = Math.max(0, findCol([/^date$/, /txn\s*date/, /transaction\s*date/, /posting\s*date/]));
  const narrationIndex = Math.max(
    dateIndex === 0 ? 1 : 0,
    findCol([/narration/, /transaction\s*remarks/, /remarks/, /description/, /particulars/, /merchant/])
  );
  const debitIndex = findCol([/withdrawal/, /debit/, /^dr$/]);
  const creditIndex = findCol([/deposit/, /credit/, /^cr$/]);
  const amountIndex = findCol([/^amount$/, /txn\s*amount/, /transaction\s*amount/]);
  const drCrIndex = findCol([/dr\s*\/?\s*cr/, /type/, /indicator/]);
  const refIndex = findCol([/chq\.?\/?ref/, /ref\s*no/, /^ref$/, /utr/, /reference/]);

  return {
    headerRowIdx,
    headers,
    detectedBank,
    mapping: {
      dateIndex,
      narrationIndex,
      debitIndex,
      creditIndex,
      amountIndex: amountIndex >= 0 ? amountIndex : undefined,
      drCrIndex: drCrIndex >= 0 ? drCrIndex : undefined,
      refIndex: refIndex >= 0 ? refIndex : undefined,
    },
  };
}

export function buildTxExactSignature(dateIso: string, amount: IntegerMoney, merchantName: string): string {
  const day = dateIso.slice(0, 10);
  const normMerchant = merchantName.toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 24);
  return `${day}|${amount}|${normMerchant}`;
}

export function parseBankStatementCsv(params: {
  csvText: string;
  preset?: CsvBankPreset;
  customMapping?: CsvColumnMapping;
  existingTransactions?: Transaction[];
}): CsvParseResult {
  const { csvText, preset = 'AUTO', customMapping, existingTransactions = [] } = params;
  const cleanText = csvText.replace(/^\uFEFF/, ''); // Strip UTF-8 BOM
  const rawLines = cleanText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 0);

  if (rawLines.length === 0) {
    return {
      detectedBank: 'CUSTOM',
      headers: [],
      mapping: { dateIndex: 0, narrationIndex: 1, debitIndex: 2, creditIndex: 3 },
      rows: [],
      validCount: 0,
      duplicateCount: 0,
      skippedInvalidCount: 0,
      totalDebitedPaise: 0,
      totalCreditedPaise: 0,
    };
  }

  const detected = detectHeadersAndMapping(rawLines, preset);
  const mapping = customMapping || detected.mapping;

  const existingRefs = new Set<string>();
  const existingSignatures = new Set<string>();
  for (const tx of existingTransactions) {
    if (tx.smsReferenceId) {
      existingRefs.add(tx.smsReferenceId.trim().toLowerCase());
    }
    if (tx.date) {
      existingSignatures.add(buildTxExactSignature(tx.date, tx.amount, tx.merchantName));
    }
  }

  const seenBatchRefs = new Set<string>();
  const seenBatchSigs = new Set<string>();
  const rows: ParsedCsvRow[] = [];
  let validCount = 0;
  let duplicateCount = 0;
  let skippedInvalidCount = 0;
  let totalDebitedPaise = 0;
  let totalCreditedPaise = 0;

  for (let i = detected.headerRowIdx + 1; i < rawLines.length; i++) {
    const cols = splitCsvLine(rawLines[i]);
    if (cols.length < 2) {
      skippedInvalidCount++;
      continue;
    }

    const rawDate = cols[mapping.dateIndex] || '';
    if (/^(opening|closing|total|\*+)/i.test(rawDate)) {
      skippedInvalidCount++;
      continue;
    }
    const isoDate = parseStatementDate(rawDate);
    if (!isoDate) {
      skippedInvalidCount++;
      continue;
    }

    const narration = (cols[mapping.narrationIndex] || '').trim();
    if (!narration || /^(opening|closing)\s+balance/i.test(narration)) {
      skippedInvalidCount++;
      continue;
    }

    let debitPaise = mapping.debitIndex >= 0 ? parseCsvAmountToPaise(cols[mapping.debitIndex] || '') : 0;
    let creditPaise = mapping.creditIndex >= 0 ? parseCsvAmountToPaise(cols[mapping.creditIndex] || '') : 0;

    if (debitPaise === 0 && creditPaise === 0 && mapping.amountIndex !== undefined && mapping.amountIndex >= 0) {
      const amtPaise = parseCsvAmountToPaise(cols[mapping.amountIndex] || '');
      const indicator = mapping.drCrIndex !== undefined ? (cols[mapping.drCrIndex] || '').toLowerCase() : '';
      if (/\bcr\b|credit|deposit/i.test(indicator)) {
        creditPaise = amtPaise;
      } else {
        debitPaise = amtPaise;
      }
    }

    if (debitPaise <= 0 && creditPaise <= 0) {
      skippedInvalidCount++;
      continue;
    }

    const isCredit = creditPaise > 0;
    const amount = isCredit ? creditPaise : debitPaise;
    const lowerNarr = narration.toLowerCase();
    const isCreditCardBill = !isCredit && /(cred\s*pay|credit\s*card\s*(bill|payment)|cc\s*payment|bbps.*card)/i.test(lowerNarr);
    const isAtm = !isCredit && /\b(atm\s*wdl|atm\s*cash|cash\s*withdrawal)\b/i.test(lowerNarr);
    const isRefund = isCredit && /(refund|reversal|rev[-/]|cashback)/i.test(lowerNarr);

    let type: TransactionType = isCredit ? 'INCOME' : 'EXPENSE';
    if (isCreditCardBill || isAtm) {
      type = 'TRANSFER';
    }

    const rawRef = mapping.refIndex !== undefined && mapping.refIndex >= 0 ? (cols[mapping.refIndex] || '').trim() : '';
    const referenceId = rawRef && !/^0+$/.test(rawRef) ? rawRef : undefined;
    const merchantName = extractMerchantFromNarration(narration);
    const sig = buildTxExactSignature(isoDate, amount, merchantName);

    let isDuplicate = false;
    let duplicateReason: 'REF_ID' | 'EXACT_MATCH' | undefined;
    const refLower = referenceId?.toLowerCase();

    if (refLower && (existingRefs.has(refLower) || seenBatchRefs.has(refLower))) {
      isDuplicate = true;
      duplicateReason = 'REF_ID';
    } else if (existingSignatures.has(sig) || seenBatchSigs.has(sig)) {
      isDuplicate = true;
      duplicateReason = 'EXACT_MATCH';
    }

    if (refLower) seenBatchRefs.add(refLower);
    seenBatchSigs.add(sig);

    if (isDuplicate) {
      duplicateCount++;
    } else {
      validCount++;
      if (isCredit) totalCreditedPaise += amount;
      else totalDebitedPaise += amount;
    }

    rows.push({
      rowIndex: i + 1,
      date: isoDate,
      merchantName,
      amount,
      type,
      referenceId,
      isRefund,
      isCreditCardBill,
      isDuplicate,
      duplicateReason,
      rawLineSummary: narration.slice(0, 120),
    });
  }

  return {
    detectedBank: detected.detectedBank,
    headers: detected.headers,
    mapping,
    rows,
    validCount,
    duplicateCount,
    skippedInvalidCount,
    totalDebitedPaise,
    totalCreditedPaise,
  };
}
