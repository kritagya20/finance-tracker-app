/**
 * Standardized Date Formatting Utilities & App-wide Date Boundaries for Finance Tracker.
 * Absolute Rules:
 * 1. All dates displayed in the UI MUST be in strictly DD-MM-YYYY format (e.g. 23-09-2026).
 * 2. System Start Date is strictly 01-Jan-2026. No transactions or calendar views prior to 2026-01-01.
 */

export const APP_START_YEAR = 2026;
export const APP_MIN_DATE_STR = '2026-01-01';

 // Check if a date string 'YYYY-MM-DD' or ISO timestamp is prior to system start date (2026-01-01)
export function isDateBeforeSystemMin(value: string | Date): boolean {
  const ymd = value instanceof Date ? value.toISOString().slice(0, 10) : value.slice(0, 10);
  return ymd < APP_MIN_DATE_STR;
}

 // Check if a date string 'YYYY-MM-DD' or ISO timestamp is in the future (after today)
export function isDateInFuture(value: string | Date): boolean {
  const ymd = value instanceof Date ? value.toISOString().slice(0, 10) : value.slice(0, 10);
  const todayYMD = new Date().toISOString().slice(0, 10);
  return ymd > todayYMD;
}


/**
 * Validates a strict DD-MM-YYYY string and converts it to YYYY-MM-DD.
 * Returns null if invalid format or impossible calendar date (e.g. 31-02-2026).
 */
export function parseDDMMYYYYToYMD(value: string): string | null {
  const match = value.trim().match(/^(\d{2})-(\d{2})-(\d{4})$/);
  if (!match) return null;
  const day = Number(match[1]);
  const month = Number(match[2]);
  const year = Number(match[3]);
  if (month < 1 || month > 12 || day < 1 || day > 31) return null;
  const probe = new Date(year, month - 1, day);
  if (
    probe.getFullYear() !== year ||
    probe.getMonth() !== month - 1 ||
    probe.getDate() !== day
  ) {
    return null;
  }
  return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

/**
 * Converts a Date, ISO timestamp, YYYY-MM-DD, or DD-MM-YYYY string into a local YYYY-MM-DD key.
 */
export function toLocalYMD(value: Date | string | null | undefined): string {
  if (!value) return '';
  if (typeof value === 'string') {
    const trimmed = value.trim();
    if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) return trimmed;
    const ddmmyyyy = trimmed.match(/^(\d{2})-(\d{2})-(\d{4})$/);
    if (ddmmyyyy) return `${ddmmyyyy[3]}-${ddmmyyyy[2]}-${ddmmyyyy[1]}`;
  }
  const date = value instanceof Date ? value : new Date(value);
  if (isNaN(date.getTime())) return typeof value === 'string' ? value.slice(0, 10) : '';
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/**
 * Format any Date object, ISO timestamp, or date string to strict DD-MM-YYYY format.
 * Examples:
 * - '2026-09-23' -> '23-09-2026'
 * - '2026-09-23T10:30:00Z' -> '23-09-2026'
 * - '23-09-2026' -> '23-09-2026'
 * - new Date(2026, 8, 23) -> '23-09-2026'
 */
export function formatDateDDMMYYYY(value: Date | string | number | null | undefined): string {
  if (!value) return '—';

  let date: Date;
  if (value instanceof Date) {
    date = value;
  } else if (typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value.trim())) {
    // Avoid UTC timezone shifts on plain YYYY-MM-DD dates
    const [y, m, d] = value.trim().split('-').map(Number);
    date = new Date(y, m - 1, d);
  } else if (typeof value === 'string' && /^\d{2}-\d{2}-\d{4}$/.test(value.trim())) {
    const [d, m, y] = value.trim().split('-').map(Number);
    date = new Date(y, m - 1, d);
  } else {
    date = new Date(value);
  }

  if (isNaN(date.getTime())) return '—';

  const day = String(date.getDate()).padStart(2, '0');
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const year = date.getFullYear();

  return `${day}-${month}-${year}`;
}

 // Format a Date to strict DD-MM-YYYY, hh:mm A format (e.g. 23-09-2026, 10:24 PM).
export function formatDateTimeDDMMYYYY(value: Date | string | number | null | undefined): string {
  if (!value) return '—';

  const date = value instanceof Date ? value : new Date(value);
  if (isNaN(date.getTime())) return '—';

  const datePart = formatDateDDMMYYYY(date);
  const timePart = date.toLocaleTimeString('en-IN', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  });

  return `${datePart}, ${timePart}`;
}

 // Format a date range in strict DD-MM-YYYY – DD-MM-YYYY format.
export function formatDateRangeDDMMYYYY(
  start: Date | string | number,
  end: Date | string | number
): string {
  const startStr = formatDateDDMMYYYY(start);
  const endStr = formatDateDDMMYYYY(end);
  return `${startStr} – ${endStr}`;
}

/**
 * Format transaction date with optional contextual label (Today / Yesterday)
 * while preserving the mandatory DD-MM-YYYY representation.
 * Examples:
 * - 'Today (23-09-2026)'
 * - 'Yesterday (22-09-2026)'
 * - '21-09-2026'
 */
export function formatContextualDateDDMMYYYY(
  value: Date | string | number,
  includeContext = true
): string {
  const dateStr = formatDateDDMMYYYY(value);
  if (dateStr === '—') return '—';

  if (!includeContext) return dateStr;

  const now = new Date();
  const todayStr = formatDateDDMMYYYY(now);
  const yesterday = new Date(now.getTime() - 86400000);
  const yesterdayStr = formatDateDDMMYYYY(yesterday);

  if (dateStr === todayStr) {
    return `Today (${dateStr})`;
  }
  if (dateStr === yesterdayStr) {
    return `Yesterday (${dateStr})`;
  }

  return dateStr;
}
