import type { IntegerMoney, TransactionType, AccountType } from '../models/types';

export interface ParsedSmsResult {
  success: boolean;
  rejectedReason?: string;
  amount: IntegerMoney;
  type: TransactionType;
  merchantName: string;
  accountMask?: string;
  targetCardMask?: string;
  suggestedCategoryId: string;
  suggestedCategoryName: string;
  rawSmsText: string;
  smsReferenceId?: string;
  availableBalance?: IntegerMoney;
  availableCreditLimit?: IntegerMoney;
  detectedInstitution?: string;
  detectedAccountType?: AccountType;
  isCreditCardBillPayment?: boolean;
  isRefund?: boolean;
  isAtmWithdrawal?: boolean;
  isSelfTransfer?: boolean;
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
const REGEX_OTP_OR_AUTH = /\b(?:otp|one\s*time\s*password|verification\s*code|cvv|do\s+not\s+share)\b/i;
const REGEX_DUE_OR_MANDATE =
  /\b(?:bill\s+due|payment\s+due|due\s+on|minimum\s+due|total\s+due|will\s+be\s+debited|auto\s*-?\s*pay\s+reminder|upcoming\s+mandate|collect\s+request|requested\s+(?:rs\.?|inr))\b/i;
const REGEX_FAILED_TX =
  /\b(?:failed|declined|unsuccessful|could\s+not\s+be\s+processed|insufficient\s+(?:funds|balance)|rejected)\b/i;

const REGEX_REFUND = /\b(?:refund|refunded|reversal|reversed|chargeback|order\s+cancelled)\b/i;
const REGEX_CC_BILL_PAYMENT =
  /\b(?:cred|credit\s*card\s*(?:bill|payment|due)?|cc\s*(?:bill|payment)|card\s*bill|billpay\s*(?:cc|card)|payment\s+(?:of\s+.*?\s+)?received\s+(?:on|towards)\s+(?:your\s+)?(?:.*?credit\s*card|.*?card))\b/i;
const REGEX_ATM_WITHDRAWAL = /\b(?:atm|cash\s*wdl|cash\s*withdrawal|withdrawn\s+at)\b/i;
const REGEX_SELF_TRANSFER =
  /\b(?:self\s*transfer|own\s*account|upi\s*lite|wallet\s*load)\b/i;

const REGEX_CREDIT = /\b(?:credited|deposited|received|refund|refunded|reversed)\b/i;
const REGEX_DEBIT = /\b(?:debited|spent|paid|sent|withdrawn|deducted)\b/i;
const REGEX_AMOUNT = /(?:Rs\.?|INR)\s*([0-9,]+(?:\.[0-9]{1,2})?)/i;
const REGEX_ACCOUNT_MASK = /(?:\*{2}|ending\s+|A\/C\s*(?:ending\s*|[\*xX]*)?|Card\s*(?:ending\s*|[\*xX]*)?)([0-9]{4})/i;
const REGEX_TARGET_CARD_MASK = /(?:to|towards|for|on)\s+[^\n.]*?(?:card|cc)\s*(?:ending\s*|\*{2}|[xX]{2,})?\s*([0-9]{4})/i;
const REGEX_SMS_REF = /(?:upi\s*ref(?:\s*no)?|ref(?:\s*no|\.?)|rrn|txn\s*id)[:\s#-]*([a-zA-Z0-9]{4,})/i;
const REGEX_AVAILABLE_LIMIT =
  /(?:avl\s*lmt|avail\s*lmt|available\s*limit|credit\s*limit)(?:\s*(?:is|:|\/|-))?\s*(?:Rs\.?|INR)?\s*([0-9,]+(?:\.[0-9]{1,2})?)/i;
const REGEX_AVAILABLE_BALANCE =
  /(?:avl\s*bal(?:ance)?|avail\s*bal(?:ance)?|available\s*balance|total\s*bal(?:ance)?|bal(?:ance)?)(?:\s*(?:is|:|\/|-))?\s*(?:Rs\.?|INR)?\s*([0-9,]+(?:\.[0-9]{1,2})?)/i;
const REGEX_MERCHANT_PRIMARY =
  /(?:to|at|towards|by|from)\s+([A-Za-z0-9\s&'._-]+?)(?:\s+(?:on|via|ref|upi|avl|bal|credited|debited|\.|$))/i;
const REGEX_MERCHANT_SECONDARY = /(?:at|to|towards)\s+([A-Za-z0-9\s&'._-]+?)(?:\s+(?:on|via|ref|avl|\.|$))/i;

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

function rejectedResult(rawSmsText: string, reason: string): ParsedSmsResult {
  return {
    success: false,
    rejectedReason: reason,
    amount: 0,
    type: 'EXPENSE',
    merchantName: 'Ignored Alert',
    suggestedCategoryId: 'cat_other',
    suggestedCategoryName: 'Other',
    rawSmsText,
  };
}

export function parseBankSms(text: string): ParsedSmsResult {
  const trimmed = text.trim();
  if (!trimmed) {
    return rejectedResult(trimmed, 'Empty SMS body');
  }

  // 0. Non-transaction alert pre-filter (OTPs, reminders, AutoPay notices, declined transactions)
  if (REGEX_OTP_OR_AUTH.test(trimmed)) {
    return rejectedResult(trimmed, 'Verification/OTP alert ignored');
  }
  if (REGEX_DUE_OR_MANDATE.test(trimmed)) {
    return rejectedResult(trimmed, 'Upcoming bill due / AutoPay notice ignored');
  }
  const hasRefundKeyword = REGEX_REFUND.test(trimmed);
  if (REGEX_FAILED_TX.test(trimmed) && !hasRefundKeyword) {
    return rejectedResult(trimmed, 'Failed or declined payment ignored');
  }

  // 1. Extract Amount
  let amountPaise = 0;
  const amountMatch = trimmed.match(REGEX_AMOUNT);
  if (amountMatch && amountMatch[1]) {
    const rawVal = parseFloat(amountMatch[1].replace(/,/g, ''));
    if (!isNaN(rawVal)) {
      amountPaise = Math.round(rawVal * 100);
    }
  }
  if (amountPaise <= 0) {
    return rejectedResult(trimmed, 'No positive currency amount found');
  }

  // 2. Detect Account Type (Credit Card vs Wallet vs Bank Savings)
  const isCard = /\b(?:credit\s*card|card|avl\s*lmt|available\s*limit)\b/i.test(trimmed);
  const isWallet = /\b(?:wallet|paytm|phonepe|gpay|amazon\s*pay|upi\s*lite)\b/i.test(trimmed);
  const isBankAc = /\b(?:a\/c|account)\b/i.test(trimmed);
  const detectedAccountType: AccountType = isCard && !isBankAc
    ? 'CREDIT_CARD'
    : isWallet && !isBankAc
      ? 'CASH'
      : isCard && /payment\s+.*?\s+received\s+on|spent\s+.*?\s+on\s+.*?\s+card/i.test(trimmed)
        ? 'CREDIT_CARD'
        : 'SAVINGS';

  // 3. Extract Account Masks & Reference ID
  let accountMask: string | undefined;
  const accMatch = trimmed.match(REGEX_ACCOUNT_MASK);
  if (accMatch && accMatch[1]) {
    accountMask = accMatch[1];
  }

  let targetCardMask: string | undefined;
  const targetCardMatch = trimmed.match(REGEX_TARGET_CARD_MASK);
  if (targetCardMatch && targetCardMatch[1] && targetCardMatch[1] !== accountMask) {
    targetCardMask = targetCardMatch[1];
  }

  let smsReferenceId: string | undefined;
  const refMatch = trimmed.match(REGEX_SMS_REF);
  if (refMatch && refMatch[1]) {
    smsReferenceId = refMatch[1].trim();
  }

  // 4. Classify special movements BEFORE generic credit/debit:
  // Credit Card Bill Payment, Refund, ATM Withdrawal, Self-Transfer
  const isCreditMsg = REGEX_CREDIT.test(trimmed) && !REGEX_DEBIT.test(trimmed);
  const isDebitMsg = REGEX_DEBIT.test(trimmed);
  const isCcBill = REGEX_CC_BILL_PAYMENT.test(trimmed) || Boolean(targetCardMask);
  const isAtm = !isCreditMsg && REGEX_ATM_WITHDRAWAL.test(trimmed);
  const isSelfTransfer = REGEX_SELF_TRANSFER.test(trimmed);
  const isRefund = hasRefundKeyword && (isCreditMsg || !isDebitMsg);

  let type: TransactionType = isCreditMsg ? 'INCOME' : 'EXPENSE';
  if (isCcBill || isAtm || isSelfTransfer) {
    type = 'TRANSFER';
  } else if (isRefund) {
    type = 'INCOME';
  }

  // 5. Separate Available Credit Limit (CC) vs Liquid Available Balance (Bank/Cash)
  let availableCreditLimit: IntegerMoney | undefined;
  const lmtMatch = trimmed.match(REGEX_AVAILABLE_LIMIT);
  if (lmtMatch && lmtMatch[1]) {
    const rawLmt = parseFloat(lmtMatch[1].replace(/,/g, ''));
    if (!isNaN(rawLmt)) {
      availableCreditLimit = Math.round(rawLmt * 100);
    }
  }

  let availableBalance: IntegerMoney | undefined;
  if (detectedAccountType !== 'CREDIT_CARD') {
    const balMatch = trimmed.match(REGEX_AVAILABLE_BALANCE);
    if (balMatch && balMatch[1]) {
      const rawBal = parseFloat(balMatch[1].replace(/,/g, ''));
      if (!isNaN(rawBal)) {
        availableBalance = Math.round(rawBal * 100);
      }
    }
  }

  // 6. Detect Bank / Financial Institution
  let detectedInstitution: string | undefined;
  for (const inst of KNOWN_INSTITUTIONS) {
    if (inst.regex.test(trimmed)) {
      detectedInstitution = inst.name;
      break;
    }
  }

  // 7. Extract Merchant Name / Counterparty
  let merchantName = isCcBill
    ? 'Credit Card Bill Payment'
    : isAtm
      ? 'ATM Cash Withdrawal'
      : isSelfTransfer
        ? 'Self Transfer'
        : isRefund
          ? 'Merchant Refund'
          : isCreditMsg
            ? 'Payroll / Deposit'
            : 'Merchant Payee';

  if (!isCcBill && !isAtm) {
    const toMatch = trimmed.match(REGEX_MERCHANT_PRIMARY);
    if (toMatch && toMatch[1]) {
      const candidate = toMatch[1].trim();
      if (candidate.length >= 2) {
        merchantName = candidate;
      }
    }

    if (merchantName.toLowerCase().startsWith('hdfc') || merchantName.toLowerCase().startsWith('icici')) {
      const secondaryMatch = trimmed.match(REGEX_MERCHANT_SECONDARY);
      if (secondaryMatch && secondaryMatch[1]) {
        merchantName = secondaryMatch[1].trim();
      }
    }

    merchantName = merchantName
      .split(' ')
      .filter(Boolean)
      .map((w) => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase())
      .join(' ');
  }

  // 8. Category heuristics
  let suggestedCategoryId = 'cat_other';
  let suggestedCategoryName = 'Other';

  const lower = trimmed.toLowerCase();
  if (type === 'TRANSFER') {
    suggestedCategoryId = 'cat_transfer';
    suggestedCategoryName = 'Transfer';
  } else if (isRefund) {
    if (lower.includes('amazon') || lower.includes('flipkart') || lower.includes('myntra')) {
      suggestedCategoryId = 'cat_shopping';
      suggestedCategoryName = 'Shopping';
    } else if (lower.includes('swiggy') || lower.includes('zomato')) {
      suggestedCategoryId = 'cat_dining';
      suggestedCategoryName = 'Dining';
    }
  } else if (isCreditMsg || lower.includes('salary') || lower.includes('payroll')) {
    suggestedCategoryId = 'cat_salary';
    suggestedCategoryName = 'Salary';
  } else if (lower.includes('swiggy') || lower.includes('zomato') || lower.includes('starbucks') || lower.includes('cafe') || lower.includes('food')) {
    suggestedCategoryId = 'cat_dining';
    suggestedCategoryName = 'Dining';
  } else if (lower.includes('uber') || lower.includes('ola') || lower.includes('metro') || lower.includes('fuel') || lower.includes('petrol')) {
    suggestedCategoryId = 'cat_fuel';
    suggestedCategoryName = 'Fuel/Travel';
  } else if (lower.includes('amazon') || lower.includes('flipkart') || lower.includes('myntra') || lower.includes('shopping') || lower.includes('zara')) {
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
    merchantName: merchantName || (isCreditMsg ? 'Income Deposit' : 'Card Transaction'),
    accountMask: accountMask || '4102',
    targetCardMask,
    suggestedCategoryId,
    suggestedCategoryName,
    rawSmsText: trimmed,
    smsReferenceId,
    availableBalance,
    availableCreditLimit,
    detectedInstitution,
    detectedAccountType,
    isCreditCardBillPayment: isCcBill || undefined,
    isRefund: isRefund || undefined,
    isAtmWithdrawal: isAtm || undefined,
    isSelfTransfer: isSelfTransfer || undefined,
  };
}
