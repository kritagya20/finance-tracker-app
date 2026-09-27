import { IntegerMoney } from '../models/types';

const CURRENCY_SYMBOLS: Record<string, string> = {
  INR: '₹',
  USD: '$',
  EUR: '€',
  GBP: '£',
  AED: 'د.إ',
  JPY: '¥',
  CAD: 'CA$',
  AUD: 'A$',
  SGD: 'S$',
  CHF: 'CHF',
};

const SYMBOL_TO_CODE: Record<string, string> = Object.entries(CURRENCY_SYMBOLS).reduce(
  (acc, [code, sym]) => {
    acc[sym] = code;
    return acc;
  },
  {} as Record<string, string>
);

export function normalizeCurrencyCode(currency?: string): string {
  if (!currency) return getActiveCurrencyCode();
  if (SYMBOL_TO_CODE[currency]) return SYMBOL_TO_CODE[currency];
  if (/^[A-Za-z]{3}$/.test(currency)) return currency.toUpperCase();
  return getActiveCurrencyCode();
}

export function getActiveCurrencyCode(): string {
  try {
    if (typeof localStorage !== 'undefined') {
      return localStorage.getItem('app_currency_code') || 'INR';
    }
  } catch {
    // fallback
  }
  return 'INR';
}

export function getActiveCurrencySymbol(): string {
  const code = getActiveCurrencyCode();
  return CURRENCY_SYMBOLS[code] || '₹';
}

export function formatCurrency(
  amount: IntegerMoney,
  currency?: string,
  showDecimals: boolean | 'auto' = 'auto'
): string {
  const effectiveCurrency = normalizeCurrencyCode(currency);
  let numbering = 'indian';
  try {
    if (typeof localStorage !== 'undefined') {
      numbering =
        localStorage.getItem('app_numbering_system') ||
        (effectiveCurrency === 'INR' ? 'indian' : 'international');
    }
  } catch {
    numbering = effectiveCurrency === 'INR' ? 'indian' : 'international';
  }

  const isNegative = amount < 0;
  const absPaise = Math.abs(amount);
  const absUnits = absPaise / 100;
  const hasPaise = absPaise % 100 !== 0;

  let effectiveDecimals = 0;
  if (effectiveCurrency === 'JPY') {
    effectiveDecimals = 0;
  } else if (showDecimals === 'auto') {
    let savedDecMode = 'auto';
    try {
      if (typeof localStorage !== 'undefined') {
        savedDecMode = localStorage.getItem('app_decimal_mode') || 'auto';
      }
    } catch {
      savedDecMode = 'auto';
    }
    effectiveDecimals = savedDecMode === 'always' ? 2 : (hasPaise ? 2 : 0);
  } else {
    effectiveDecimals = showDecimals ? 2 : 0;
  }

  const locale = numbering === 'indian' ? 'en-IN' : 'en-US';
  const formatter = new Intl.NumberFormat(locale, {
    style: 'currency',
    currency: effectiveCurrency,
    minimumFractionDigits: effectiveDecimals,
    maximumFractionDigits: effectiveDecimals,
  });

  const formatted = formatter.format(absUnits);
  return isNegative ? `-${formatted}` : formatted;
}

export function rupeesToPaise(rupees: number): IntegerMoney {
  return Math.round(rupees * 100);
}

export function paiseToRupees(paise: IntegerMoney): number {
  return paise / 100;
}

export function parseKeypadToPaise(input: string): IntegerMoney {
  if (!input || input === '0') return 0;
  const num = parseFloat(input);
  if (isNaN(num)) return 0;
  return Math.round(num * 100);
}

export function formatAdaptiveCardCurrency(
  amount: IntegerMoney,
  isSubCard = true,
  currency?: string,
  trimDecimals = false
): string {
  const effectiveCurrency = normalizeCurrencyCode(currency);
  let numbering = 'indian';
  try {
    if (typeof localStorage !== 'undefined') {
      numbering =
        localStorage.getItem('app_numbering_system') ||
        (effectiveCurrency === 'INR' ? 'indian' : 'international');
    }
  } catch {
    numbering = effectiveCurrency === 'INR' ? 'indian' : 'international';
  }

  const isNegative = amount < 0;
  const absPaise = Math.abs(amount);
  const absUnits = absPaise / 100;
  const locale = numbering === 'indian' ? 'en-IN' : 'en-US';
  const hasPaise = absPaise % 100 !== 0;

  let formatted = '';

  if (isSubCard) {
    if (absUnits >= 10000000) {
      formatted = new Intl.NumberFormat(locale, {
        style: 'currency',
        currency: effectiveCurrency,
        notation: 'compact',
        maximumFractionDigits: 2,
      }).format(absUnits);
    } else if (absUnits >= 100000) {
      formatted = new Intl.NumberFormat(locale, {
        style: 'currency',
        currency: effectiveCurrency,
        minimumFractionDigits: 0,
        maximumFractionDigits: 0,
      }).format(absUnits);
    } else {
      const decimals = trimDecimals && !hasPaise ? 0 : 2;
      formatted = new Intl.NumberFormat(locale, {
        style: 'currency',
        currency: effectiveCurrency,
        minimumFractionDigits: decimals,
        maximumFractionDigits: decimals,
      }).format(absUnits);
    }
  } else {
    if (absUnits >= 1000000000 || (trimDecimals && absUnits >= 10000000)) {
      formatted = new Intl.NumberFormat(locale, {
        style: 'currency',
        currency: effectiveCurrency,
        notation: 'compact',
        maximumFractionDigits: 2,
      }).format(absUnits);
    } else if (absUnits >= 10000000) {
      formatted = new Intl.NumberFormat(locale, {
        style: 'currency',
        currency: effectiveCurrency,
        minimumFractionDigits: 0,
        maximumFractionDigits: 0,
      }).format(absUnits);
    } else {
      const decimals = trimDecimals && !hasPaise ? 0 : 2;
      formatted = new Intl.NumberFormat(locale, {
        style: 'currency',
        currency: effectiveCurrency,
        minimumFractionDigits: decimals,
        maximumFractionDigits: decimals,
      }).format(absUnits);
    }
  }

  return isNegative ? `-${formatted}` : formatted;
}
