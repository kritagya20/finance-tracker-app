import type { IntegerMoney, TransactionType, AccountType } from '../models/types';

export interface ParsedSmsResult {
  success: boolean;
  amount: IntegerMoney;
  type: TransactionType;
  merchantName: string;
  accountMask?: string;
  suggestedCategoryId: string;
  suggestedCategoryName: string;
  rawSmsText: string;
  availableBalance?: IntegerMoney;
  detectedInstitution?: string;
  detectedAccountType?: AccountType;
}

export interface SmsTemplate {
  label: string;
  smsText: string;
}

export const SAMPLE_SMS_TEMPLATES: SmsTemplate[] = [
  {
    label: 'Swiggy Food Delivery (₹480)',
    smsText: 'Sent Rs.480.00 from HDFC Bank A/C **4102 to SWIGGY on 17-Sep-26. UPI Ref: 6291048821.',
  },
  {
    label: 'Amazon Shopping (₹1,499)',
    smsText: 'Debited Rs.1,499.00 from ICICI Card **8819 at AMAZON INDIA on 17-Sep-26. Avl Lmt: Rs.83,501.',
  },
  {
    label: 'Uber Ride (₹320)',
    smsText: 'Debited Rs.320.00 from HDFC Bank A/C **4102 at UBER INDIA on 18-Sep-26. Avl Bal: Rs.94,650.',
  },
  {
    label: 'Salary Credit (₹85,000)',
    smsText: 'INR 85,000.00 credited to HDFC Bank A/C **4102 on 01-Sep-26 by TECHCORP SOLUTIONS PAYROLL. Ref: SAL7721.',
  },
  {
    label: 'Electricity Utility Bill (₹2,150)',
    smsText: 'Paid Rs.2,150.00 from HDFC Bank A/C **4102 to BESCOM ELECTRICITY on 15-Sep-26. Transaction Successful.',
  },
];

// Precompiled regular expressions for runtime performance and memory efficiency
const REGEX_CREDIT = /(?:credited|deposited|received|refund)/i;
const REGEX_DEBIT = /(?:debited|spent|paid|sent)/i;
const REGEX_AMOUNT = /(?:Rs\.?|INR)\s*([0-9,]+(?:\.[0-9]{1,2})?)/i;
const REGEX_ACCOUNT_MASK = /(?:\*{2}|ending\s+|A\/C\s*(?:ending\s*)?|Card\s*(?:\*{2})?)([0-9]{4})/i;
const REGEX_AVAILABLE_BALANCE = /(?:avl\s*bal(?:ance)?|avail\s*bal(?:ance)?|available\s*balance|total\s*bal(?:ance)?|avl\s*lmt|available\s*limit|bal)(?:\s*(?:is|:|\/|-))?\s*(?:Rs\.?|INR)?\s*([0-9,]+(?:\.[0-9]{1,2})?)/i;
const REGEX_MERCHANT_PRIMARY = /(?:to|at|towards|by)\s+([A-Za-z0-9\s&'-]+?)(?:\s+(?:on|via|ref|upi|avl|bal|\.))/i;
const REGEX_MERCHANT_SECONDARY = /(?:at|to|towards)\s+([A-Za-z0-9\s&'-]+?)(?:\s+(?:on|via|ref|avl|\.))/i;

const KNOWN_INSTITUTIONS: { name: string; regex: RegExp }[] = [
  { name: 'HDFC Bank', regex: /\bhdfc(?:\s*bank)?\b/i },
  { name: 'ICICI Bank', regex: /\bicici(?:\s*bank)?\b/i },
  { name: 'SBI', regex: /\b(?:sbi|state\s*bank\s*of\s*india)\b/i },
  { name: 'Axis Bank', regex: /\baxis(?:\s*bank)?\b/i },
  { name: 'Kotak Bank', regex: /\bkotak(?:\s*bank)?\b/i },
  { name: 'IndusInd Bank', regex: /\bindusind(?:\s*bank)?\b/i },
  { name: 'Bank of Baroda', regex: /\b(?:bob|bank\s*of\s*baroda)\b/i },
  { name: 'Punjab National Bank', regex: /\b(?:pnb|punjab\s*national\s*bank)\b/i },
  { name: 'Citibank', regex: /\bciti(?:bank)?\b/i },
  { name: 'Standard Chartered', regex: /\b(?:stan\s*chart|standard\s*chartered)\b/i },
  { name: 'AMEX', regex: /\b(?:amex|american\s*express)\b/i },
  { name: 'HSBC', regex: /\bhsbc\b/i },
  { name: 'RBL Bank', regex: /\brbl(?:\s*bank)?\b/i },
  { name: 'IDFC First', regex: /\bidfc(?:\s*first)?\b/i },
  { name: 'Yes Bank', regex: /\byes\s*bank\b/i },
  { name: 'Canara Bank', regex: /\bcanara(?:\s*bank)?\b/i },
  { name: 'Union Bank', regex: /\bunion\s*bank\b/i },
  { name: 'Federal Bank', regex: /\bfederal\s*bank\b/i },
];

export function parseBankSms(text: string): ParsedSmsResult {
  const trimmed = text.trim();

  // 1. Detect Type (Credit vs Debit)
  const isCredit = REGEX_CREDIT.test(trimmed) && !REGEX_DEBIT.test(trimmed);
  const type: TransactionType = isCredit ? 'INCOME' : 'EXPENSE';

  // 2. Extract Amount
  let amountPaise = 0;
  const amountMatch = trimmed.match(REGEX_AMOUNT);
  if (amountMatch && amountMatch[1]) {
    const rawVal = parseFloat(amountMatch[1].replace(/,/g, ''));
    if (!isNaN(rawVal)) {
      amountPaise = Math.round(rawVal * 100);
    }
  }

  // 3. Extract Account Mask
  let accountMask = '4102';
  const accMatch = trimmed.match(REGEX_ACCOUNT_MASK);
  if (accMatch && accMatch[1]) {
    accountMask = accMatch[1];
  }

  // 3b. Extract Available Balance (for on-device privacy-preserving calibration)
  let availableBalance: IntegerMoney | undefined;
  const balMatch = trimmed.match(REGEX_AVAILABLE_BALANCE);
  if (balMatch && balMatch[1]) {
    const rawBal = parseFloat(balMatch[1].replace(/,/g, ''));
    if (!isNaN(rawBal)) {
      availableBalance = Math.round(rawBal * 100);
    }
  }

  // 3c. Detect Bank / Financial Institution
  let detectedInstitution: string | undefined;
  for (const inst of KNOWN_INSTITUTIONS) {
    if (inst.regex.test(trimmed)) {
      detectedInstitution = inst.name;
      break;
    }
  }

  // 3d. Detect Account Type (Credit Card vs Savings vs Wallet)
  const isCard = /(?:card|credit\s*card|avl\s*lmt|available\s*limit)/i.test(trimmed);
  const isWallet = /(?:wallet|paytm|phonepe|gpay|amazon\s*pay)/i.test(trimmed);
  const detectedAccountType: AccountType = isCard ? 'CREDIT_CARD' : (isWallet ? 'CASH' : 'SAVINGS');

  // 4. Extract Merchant Name / Counterparty
  let merchantName = isCredit ? 'Payroll / Deposit' : 'Merchant Payee';
  
  const toMatch = trimmed.match(REGEX_MERCHANT_PRIMARY);
  if (toMatch && toMatch[1]) {
    merchantName = toMatch[1].trim();
  }

  // Clean merchant name if it picked up generic words
  if (merchantName.toLowerCase().startsWith('hdfc') || merchantName.toLowerCase().startsWith('icici')) {
    const secondaryMatch = trimmed.match(REGEX_MERCHANT_SECONDARY);
    if (secondaryMatch && secondaryMatch[1]) {
      merchantName = secondaryMatch[1].trim();
    }
  }

  // Capitalize nicely
  merchantName = merchantName
    .split(' ')
    .filter(Boolean)
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase())
    .join(' ');

  // 5. Categorization heuristics aligned with domain/engine/categories.ts
  let suggestedCategoryId = 'cat_other';
  let suggestedCategoryName = 'Other';

  const lower = trimmed.toLowerCase();
  if (isCredit || lower.includes('salary') || lower.includes('payroll')) {
    suggestedCategoryId = 'cat_salary';
    suggestedCategoryName = 'Salary';
  } else if (lower.includes('swiggy') || lower.includes('zomato') || lower.includes('starbucks') || lower.includes('cafe') || lower.includes('food')) {
    suggestedCategoryId = 'cat_dining';
    suggestedCategoryName = 'Dining';
  } else if (lower.includes('uber') || lower.includes('ola') || lower.includes('metro') || lower.includes('fuel') || lower.includes('petrol')) {
    suggestedCategoryId = 'cat_fuel';
    suggestedCategoryName = 'Fuel/Travel';
  } else if (lower.includes('amazon') || lower.includes('flipkart') || lower.includes('myntra') || lower.includes('shopping')) {
    suggestedCategoryId = 'cat_shopping';
    suggestedCategoryName = 'Shopping';
  } else if (lower.includes('bescom') || lower.includes('electricity') || lower.includes('airtel') || lower.includes('jio') || lower.includes('bill')) {
    suggestedCategoryId = 'cat_bills';
    suggestedCategoryName = 'Bills';
  }

  return {
    success: amountPaise > 0,
    amount: amountPaise,
    type,
    merchantName: merchantName || (isCredit ? 'Income Deposit' : 'Card Transaction'),
    accountMask,
    suggestedCategoryId,
    suggestedCategoryName,
    rawSmsText: trimmed,
    availableBalance,
    detectedInstitution,
    detectedAccountType,
  };
}
