import { IntegerMoney } from '../models/types';

let runtimeCurrencySymbols: Record<string, string> = {};
let runtimeCurrencyLocales: Record<string, string> = {};

function rebuildSymbolToCode(map: Record<string, string>): Record<string, string> {
  return Object.entries(map).reduce((acc, [code, sym]) => {
    acc[sym] = code;
    return acc;
  }, {} as Record<string, string>);
}

let cachedCurrencyCode = 'INR';
let cachedCurrencySymbol = '₹';
let cachedNumberingSystem = 'indian';
let cachedDecimalMode = 'auto';

export function hydrateCurrencyCatalog(
  currencies: Array<{
    code: string;
    symbol: string;
    locale?: string;
    default_numbering_system?: string;
  }>
): void {
  const nextSymbols: Record<string, string> = {};
  const nextLocales: Record<string, string> = {};
  for (const c of currencies) {
    if (!c?.code) continue;
    const upper = c.code.toUpperCase();
    nextSymbols[upper] = c.symbol || upper;
    if (c.locale) {
      nextLocales[upper] = c.locale;
    }
  }
  if (Object.keys(nextSymbols).length > 0) {
    runtimeCurrencySymbols = nextSymbols;
    runtimeCurrencyLocales = nextLocales;
    if (nextSymbols[cachedCurrencyCode]) {
      cachedCurrencySymbol = nextSymbols[cachedCurrencyCode];
    }
  }
}

/**
 * Normalizes any currency symbol or code to a valid 3-letter ISO currency code.
 * Falls back to active currency code if undefined or unrecognized.
 */
export function normalizeCurrencyCode(currency?: string): string {
  if (!currency) return getActiveCurrencyCode();
  const symMap = rebuildSymbolToCode(runtimeCurrencySymbols);
  if (symMap[currency]) return symMap[currency];
  if (/^[A-Za-z]{3}$/.test(currency)) return currency.toUpperCase();
  return getActiveCurrencyCode();
}

export function setActiveCurrencyCode(code: string, symbol?: string): void {
  const normalized = (code || 'INR').toUpperCase();
  cachedCurrencyCode = normalized;
  cachedCurrencySymbol = symbol || runtimeCurrencySymbols[normalized] || '₹';
}

export function setActiveNumberingSystem(sys: string): void {
  cachedNumberingSystem = sys || 'indian';
}

export function getActiveNumberingSystem(): string {
  return cachedNumberingSystem;
}

export function setActiveDecimalMode(mode: string): void {
  cachedDecimalMode = mode || 'auto';
}

export function getActiveDecimalMode(): string {
  return cachedDecimalMode;
}

// Returns the currently active currency ISO code (defaults to 'INR')
export function getActiveCurrencyCode(): string {
  return cachedCurrencyCode;
}

// Returns the currently active currency symbol (defaults to '₹')
export function getActiveCurrencySymbol(): string {
  const code = getActiveCurrencyCode();
  return runtimeCurrencySymbols[code] || cachedCurrencySymbol || '₹';
}

/**
 * Formats integer-based currency (in lowest denominator, e.g. paise/cents)
 * to a localized currency string.
 * Uses active app currency, symbol, and numbering system hydrated from backend profile/reference catalog.
 */
export function formatCurrency(
  amount: IntegerMoney,
  currency?: string,
  showDecimals: boolean | 'auto' = 'auto'
): string {
  const effectiveCurrency = normalizeCurrencyCode(currency);
  const numbering = cachedNumberingSystem || (effectiveCurrency === 'INR' ? 'indian' : 'international');

  const isNegative = amount < 0;
  const absPaise = Math.abs(amount);
  const absUnits = absPaise / 100;
  const hasPaise = absPaise % 100 !== 0;

  let effectiveDecimals = 0;
  if (effectiveCurrency === 'JPY') {
    effectiveDecimals = 0;
  } else if (showDecimals === 'auto') {
    effectiveDecimals = cachedDecimalMode === 'always' ? 2 : (hasPaise ? 2 : 0);
  } else {
    effectiveDecimals = showDecimals ? 2 : 0;
  }

  const locale = numbering === 'indian' ? 'en-IN' : (runtimeCurrencyLocales[effectiveCurrency] || 'en-US');
  const formatter = new Intl.NumberFormat(locale, {
    style: 'currency',
    currency: effectiveCurrency,
    minimumFractionDigits: effectiveDecimals,
    maximumFractionDigits: effectiveDecimals,
  });

  const formatted = formatter.format(absUnits);
  return isNegative ? `-${formatted}` : formatted;
}


/**
 * Converts a decimal rupee number to integer paise
 * Example: 450.50 -> 45050
 */
export function rupeesToPaise(rupees: number): IntegerMoney {
  return Math.round(rupees * 100);
}

/**
 * Converts integer paise to decimal rupees
 * Example: 45050 -> 450.5
 */
export function paiseToRupees(paise: IntegerMoney): number {
  return paise / 100;
}

/**
 * Parses a keypad input string into integer paise
 * Handles decimals correctly:
 * "450" -> 45000
 * "450.5" -> 45050
 * "450.75" -> 45075
 */
export function parseKeypadToPaise(input: string): IntegerMoney {
  if (!input || input === '0') return 0;
  const num = parseFloat(input);
  if (isNaN(num)) return 0;
  return Math.round(num * 100);
}

/**
 * Formats currency adaptively for dashboard cards and sub-cards:
 * 1. Default / Standard values (< ₹1,00,000 / 1 Lakh for sub-cards; < ₹10,00,000 for hero):
 *    Displays full 2 decimals (e.g. ₹85,000.00, ₹32,150.00, ₹1,42,850.00).
 * 2. Large values (≥ ₹1,00,000 / 1 Lakh for sub-cards; ≥ ₹10,00,000 for hero):
 *    Trims decimal pointers (.00) first to ensure the entire integer value
 *    before the decimal is fully visible without clipping (e.g. ₹1,85,000, ₹12,50,000).
 * 3. Extremely large values (≥ ₹1 Crore / 10M+ for sub-cards; ≥ ₹100 Crores for hero):
 *    Falls back to compact representation (e.g. ₹1.5Cr, ₹25Cr) so the figure
 *    fits cleanly within the container boundary.
 */
export function formatAdaptiveCardCurrency(
  amount: IntegerMoney,
  isSubCard = true,
  currency?: string,
  trimDecimals = false
): string {
  const effectiveCurrency = normalizeCurrencyCode(currency);
  const numbering = cachedNumberingSystem || (effectiveCurrency === 'INR' ? 'indian' : 'international');

  const isNegative = amount < 0;
  const absPaise = Math.abs(amount);
  const absUnits = absPaise / 100;
  const locale = numbering === 'indian' ? 'en-IN' : (runtimeCurrencyLocales[effectiveCurrency] || 'en-US');
  const hasPaise = absPaise % 100 !== 0;

  let formatted = '';

  if (isSubCard) {
    // Extremely large: >= ₹1 Crore (10,000,000 rupees)
    if (absUnits >= 10000000) {
      formatted = new Intl.NumberFormat(locale, {
        style: 'currency',
        currency: effectiveCurrency,
        notation: 'compact',
        maximumFractionDigits: 2,
      }).format(absUnits);
    }
    // Large: >= ₹1 Lakh (100,000 rupees) -> Priority 1: Trim decimals, show full integer value
    else if (absUnits >= 100000) {
      formatted = new Intl.NumberFormat(locale, {
        style: 'currency',
        currency: effectiveCurrency,
        minimumFractionDigits: 0,
        maximumFractionDigits: 0,
      }).format(absUnits);
    }
    // Normal / Standard: Show full 2 decimals, or 0 if whole number when trimDecimals is true
    else {
      const decimals = trimDecimals && !hasPaise ? 0 : 2;
      formatted = new Intl.NumberFormat(locale, {
        style: 'currency',
        currency: effectiveCurrency,
        minimumFractionDigits: decimals,
        maximumFractionDigits: decimals,
      }).format(absUnits);
    }
  } else {
    // Hero Balance
    // Extremely large: >= ₹100 Crores (or >= ₹1 Crore when trimDecimals is true)
    if (absUnits >= 1000000000 || (trimDecimals && absUnits >= 10000000)) {
      formatted = new Intl.NumberFormat(locale, {
        style: 'currency',
        currency: effectiveCurrency,
        notation: 'compact',
        maximumFractionDigits: 2,
      }).format(absUnits);
    }
    // Large: >= ₹1 Crore -> Trim decimals
    else if (absUnits >= 10000000) {
      formatted = new Intl.NumberFormat(locale, {
        style: 'currency',
        currency: effectiveCurrency,
        minimumFractionDigits: 0,
        maximumFractionDigits: 0,
      }).format(absUnits);
    }
    // Normal: Show full 2 decimals (including ₹1,42,850.00)
    else {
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

