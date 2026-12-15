import type {
  IntegerMoney,
  TransactionType,
  AccountType,
  RefBankParser,
  RefSupportContent,
} from '../models/types';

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

export interface SmsCategoryRule {
  categoryId: string;
  categoryName: string;
  keywords: string[];
}

let runtimeInstitutions: { name: string; regex: RegExp }[] = [];
let runtimeSmsTemplates: SmsTemplate[] = [];
let runtimeCategoryRules: SmsCategoryRule[] = [];

export function getSampleSmsTemplates(): SmsTemplate[] {
  return [...runtimeSmsTemplates];
}

export function hydrateSmsParserCatalog(
  bankParsers: RefBankParser[],
  supportContent: RefSupportContent[] = []
): void {
  const nextInstitutions: { name: string; regex: RegExp }[] = [];
  for (const bank of bankParsers || []) {
    if (!bank?.sms_regex) continue;
    try {
      nextInstitutions.push({
        name: bank.display_name,
        regex: new RegExp(bank.sms_regex, 'i'),
      });
    } catch {
      // Skip invalid regex from DB safely
    }
  }
  runtimeInstitutions = nextInstitutions;

  const templates: SmsTemplate[] = [];
  const rules: SmsCategoryRule[] = [];
  for (const item of supportContent || []) {
    if (item.content_type === 'SMS_TEMPLATE') {
      templates.push({ label: item.title, smsText: item.body });
    } else if (item.content_type === 'SMS_CATEGORY_RULE') {
      const catId = String(item.metadata?.categoryId || '').trim();
      const keywords = item.body
        .split(',')
        .map((k) => k.trim().toLowerCase())
        .filter(Boolean);
      if (catId && keywords.length > 0) {
        rules.push({
          categoryId: catId,
          categoryName: item.title,
          keywords,
        });
      }
    }
  }
  runtimeSmsTemplates = templates;
  runtimeCategoryRules = rules;
}

const MAX_SMS_LENGTH = 1000;

export function parseRupeesToPaise(raw: string): number {
  const clean = raw.replace(/,/g, '').trim();
  if (!clean || !/^[0-9]+(?:\.[0-9]+)?$/.test(clean)) {
    return 0;
  }
  const parts = clean.split('.');
  const rupees = parseInt(parts[0], 10);
  if (!Number.isFinite(rupees) || rupees < 0 || rupees > 1_000_000_000) {
    return 0;
  }
  let paise = 0;
  if (parts.length > 1) {
    const frac = parts[1];
    const two = frac.length >= 2 ? frac.slice(0, 2) : frac.padEnd(2, '0');
    paise = parseInt(two, 10) || 0;
    if (frac.length > 2 && frac[2] >= '5') {
      paise += 1;
    }
  }
  return rupees * 100 + paise;
}

// Precompiled regular expressions for runtime performance and memory efficiency
const REGEX_OTP_OR_AUTH = /\b(?:otp|one\s*time\s*password|verification\s*code|cvv|do\s+not\s+share)\b/i;
const REGEX_DUE_OR_MANDATE =
  /\b(?:bill\s+due|payment\s+due|due\s+on|minimum\s+due|total\s+due|will\s+be\s+debited|auto\s*-?\s*pay\s+reminder|upcoming\s+mandate|collect\s+request|requested\s+(?:rs\.?|inr|₹))\b/i;
const REGEX_FAILED_TX =
  /\b(?:failed|declined|unsuccessful|could\s+not\s+be\s+processed|insufficient\s+(?:funds|balance)|rejected)\b/i;

const REGEX_REFUND = /\b(?:refund|refunded|reversal|reversed|chargeback|order\s+cancelled)\b/i;
const REGEX_CC_BILL_PAYMENT =
  /\b(?:cred|credit\s*card\s*(?:bill|payment|due)?|cc\s*(?:bill|payment)|card\s*bill|billpay\s*(?:cc|card)|payment\s+(?:of\s+[^\n]{1,32}\s+)?received\s+(?:on|towards)\s+[^\n]{0,40}card)\b/i;
const REGEX_ATM_WITHDRAWAL = /\b(?:atm|cash\s*wdl|cash\s*withdrawal|withdrawn\s+at)\b/i;
const REGEX_SELF_TRANSFER =
  /\b(?:self\s*transfer|own\s*account|upi\s*lite|wallet\s*load)\b/i;

const REGEX_CREDIT = /\b(?:credited|deposited|received|refund|refunded|reversed)\b/i;
const REGEX_DEBIT = /\b(?:debited|spent|paid|sent|withdrawn|deducted)\b/i;
const REGEX_AMOUNT = /(?:Rs\.?|INR|₹)\s*([0-9,]+(?:\.[0-9]{1,4})?)/i;
const REGEX_ACCOUNT_MASK = /(?:\*{2}|ending\s+|A\/C\s*(?:ending\s*|[\*xX]*)?|Card\s*(?:ending\s*|[\*xX]*)?)([0-9]{4})/i;
const REGEX_TARGET_CARD_MASK = /(?:to|towards|for|on)\s+[^\n.]{0,40}?(?:card|cc)\s*(?:ending\s*|\*{2}|[xX]{2,})?\s*([0-9]{4})/i;
const REGEX_SMS_REF = /(?:upi\s*ref(?:\s*no)?|ref(?:\s*no|\.?)|rrn|txn\s*id)[:\s#-]*([a-zA-Z0-9]{4,40})/i;
const REGEX_AVAILABLE_LIMIT =
  /(?:avl\s*lmt|avail\s*lmt|available\s*limit|credit\s*limit)(?:\s*(?:is|:|\/|-))?\s*(?:Rs\.?|INR|₹)?\s*([0-9,]+(?:\.[0-9]{1,2})?)/i;
const REGEX_AVAILABLE_BALANCE =
  /(?:avl\s*bal(?:ance)?|avail\s*bal(?:ance)?|available\s*balance|total\s*bal(?:ance)?|bal(?:ance)?)(?:\s*(?:is|:|\/|-))?\s*(?:Rs\.?|INR|₹)?\s*([0-9,]+(?:\.[0-9]{1,2})?)/i;
const REGEX_MERCHANT_PRIMARY =
  /(?:to|at|towards|by|from)\s+([A-Za-z0-9\s&'._-]{1,45}?)(?:\s+(?:on|via|ref|upi|avl|bal|credited|debited|\.|$))/i;
const REGEX_MERCHANT_SECONDARY = /(?:at|to|towards)\s+([A-Za-z0-9\s&'._-]{1,45}?)(?:\s+(?:on|via|ref|avl|\.|$))/i;

function rejectedResult(rawSmsText: string, reason: string): ParsedSmsResult {
  return {
    success: false,
    rejectedReason: reason,
    amount: 0,
    type: 'EXPENSE',
    merchantName: 'Ignored Alert',
    suggestedCategoryId: '',
    suggestedCategoryName: '',
    rawSmsText,
  };
}

export function parseBankSms(text: string): ParsedSmsResult {
  const safeInput = typeof text === 'string' ? text : '';
  const trimmed = safeInput.slice(0, MAX_SMS_LENGTH).trim();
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

  // 1. Extract Amount safely in integer paise
  let amountPaise = 0;
  const amountMatch = trimmed.match(REGEX_AMOUNT);
  if (amountMatch && amountMatch[1]) {
    amountPaise = parseRupeesToPaise(amountMatch[1]);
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
    const parsedLmt = parseRupeesToPaise(lmtMatch[1]);
    if (parsedLmt > 0) {
      availableCreditLimit = parsedLmt;
    }
  }

  let availableBalance: IntegerMoney | undefined;
  if (detectedAccountType !== 'CREDIT_CARD') {
    const balMatch = trimmed.match(REGEX_AVAILABLE_BALANCE);
    if (balMatch && balMatch[1]) {
      const parsedBal = parseRupeesToPaise(balMatch[1]);
      if (parsedBal >= 0) {
        availableBalance = parsedBal;
      }
    }
  }

  // 6. Detect Bank / Financial Institution (catalog hydrated from backend ref_bank_parsers)
  let detectedInstitution: string | undefined;
  for (const inst of runtimeInstitutions) {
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

    if (runtimeInstitutions.some((i) => merchantName.toLowerCase().startsWith(i.name.split(' ')[0].toLowerCase()))) {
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

  // 8. Category heuristics hydrated from backend ref_support_content (SMS_CATEGORY_RULE)
  let suggestedCategoryId = '';
  let suggestedCategoryName = '';

  const lower = trimmed.toLowerCase();
  if (type === 'TRANSFER') {
    const transferRule = runtimeCategoryRules.find((r) => r.categoryName.toLowerCase() === 'transfer');
    suggestedCategoryId = transferRule?.categoryId || '';
    suggestedCategoryName = transferRule?.categoryName || 'Transfer';
  } else {
    for (const rule of runtimeCategoryRules) {
      if (rule.keywords.some((kw) => lower.includes(kw))) {
        suggestedCategoryId = rule.categoryId;
        suggestedCategoryName = rule.categoryName;
        break;
      }
    }
  }

  return {
    success: amountPaise > 0,
    amount: amountPaise,
    type,
    merchantName: merchantName || (isCreditMsg ? 'Income Deposit' : 'Card Transaction'),
    accountMask,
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
