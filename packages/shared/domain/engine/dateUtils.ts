/**
 * Standardized Date Formatting Utilities & App-wide Date Boundaries for Finance Tracker.
 * Absolute Rules:
 * 1. All dates displayed in the UI MUST be in strictly DD-MM-YYYY format (e.g. 23-09-2026).
 * 2. System Start Date is strictly 01-Jan-2026. No transactions or calendar views prior to 2026-01-01.
 */

export const APP_START_YEAR = 2026;
export const APP_MIN_DATE_STR = '2026-01-01';

export function isDateBeforeSystemMin(value: string | Date): boolean {
  const ymd = value instanceof Date ? value.toISOString().slice(0, 10) : value.slice(0, 10);
  return ymd < APP_MIN_DATE_STR;
}

export function isDateInFuture(value: string | Date): boolean {
  const ymd = value instanceof Date ? value.toISOString().slice(0, 10) : value.slice(0, 10);
  const todayYMD = new Date().toISOString().slice(0, 10);
  return ymd > todayYMD;
}

export function formatDateDDMMYYYY(value: Date | string | number | null | undefined): string {
  if (!value) return '—';

  let date: Date;
  if (value instanceof Date) {
    date = value;
  } else if (typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value.trim())) {
    const [y, m, d] = value.trim().split('-').map(Number);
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

export function formatDateRangeDDMMYYYY(
  start: Date | string | number,
  end: Date | string | number
): string {
  const startStr = formatDateDDMMYYYY(start);
  const endStr = formatDateDDMMYYYY(end);
  return `${startStr} – ${endStr}`;
}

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
