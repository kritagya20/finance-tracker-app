/**
 * Integer-based money representation in the lowest currency unit (e.g., paise or cents).
 * For example: 10050 represents ₹100.50.
 * Eliminates floating point drift across the entire application.
 */
export type IntegerMoney = number;

export type TransactionType = 'EXPENSE' | 'INCOME' | 'TRANSFER';
export type TransactionSource = 'MANUAL' | 'AUTO_SMS' | 'CSV_IMPORT';
export type AccountType = 'CASH' | 'SAVINGS' | 'CHECKING' | 'CREDIT_CARD' | 'INVESTMENT';

export interface SplitItem {
  id: string;
  categoryId: string;
  amount: IntegerMoney; // Split amount in paise
  note?: string;
}

export type PeerSplitStatus = 'OPEN' | 'PARTIAL' | 'SETTLED';
export type PeerSplitDirection = 'OWED_TO_YOU' | 'YOU_OWE';

export interface SplitContact {
  id: string;
  name: string;
  phone?: string;
  isDefaultFlatmate?: boolean;
  createdAt: number;
}

export interface PeerSplitAllocation {
  contactId: string;
  contactName: string;
  direction: PeerSplitDirection;
  owedAmount: IntegerMoney;      // Initial split receivable/payable amount in paise
  settledAmount: IntegerMoney;   // Amount settled so far in paise
  status: PeerSplitStatus;
  settledAt?: number;
  settlementTxIds?: string[];    // Links to settlement transaction(s)
}

export interface TransactionEditLog {
  timestamp: number;
  revisionNumber?: number;
  summary: string;
  field?: string;
  previousValue?: string;
  newValue?: string;
}

export interface Transaction {
  id: string;
  accountId: string;
  destinationAccountId?: string; // Target account for inter-account TRANSFER
  categoryId: string;
  type: TransactionType;
  amount: IntegerMoney;
  currency: string;             // ISO 4217 code, e.g. "INR"
  merchantName: string;
  date: string;                 // ISO 8601 string (e.g. "2026-09-16T20:30:00.000Z")
  source: TransactionSource;
  notes?: string;
  isSplit?: boolean;
  splits?: SplitItem[];
  rawSmsText?: string;
  smsReferenceId?: string;
  createdAt: number;
  updatedAt: number;
  editHistory?: TransactionEditLog[];
  // Peer / Flatmate split & settlement fields (bank debit stays in `amount`, true spend in `personalShareAmount`)
  personalShareAmount?: IntegerMoney;
  paidByContactId?: string;
  peerSplit?: PeerSplitAllocation;
  peerSplits?: PeerSplitAllocation[];
  isSettlement?: boolean;
  settlementContactId?: string;
  // Immutable refund tracking (preserves bank credit & net-adjusts linked original expense)
  isRefund?: boolean;
  linkedTransactionId?: string;
  refundedAmount?: IntegerMoney;
  // Recurring Series linking (cumulative & grouped view without mutating individual entries)
  recurringSeriesId?: string;
}

export interface Account {
  id: string;
  name: string;
  type: AccountType;
  currency: string;
  currentBalance: IntegerMoney;
  creditLimit?: IntegerMoney;          // Total card limit for CREDIT_CARD accounts
  availableCreditLimit?: IntegerMoney; // Remaining limit from SMS Avl Lmt (not cash)
  maskNumber?: string;                 // e.g. "4102"
  institutionName?: string;            // e.g. "HDFC Bank"
  color?: string;
  isActive: boolean;
  initialBalance?: IntegerMoney;
  isBalanceCalibrated?: boolean; // false when user didn't enter initial balance / tracking spend only
  lastReconciledAt?: number;     // timestamp ms
  reconciliationNotes?: string;
}

export type CategoryType = 'NEED' | 'WANT' | 'SAVING';

export interface Category {
  id: string;
  name: string;
  iconName: string;             // Lucide icon identifier
  colorHex: string;             // Theme color
  bgClass: string;              // Tailwind class (e.g. "bg-orange-500/15")
  textClass: string;            // Tailwind class (e.g. "text-orange-400")
  isIncome?: boolean;
  isInvestment?: boolean;
  isDefault?: boolean;
  categoryType?: CategoryType | null;
}

export interface Budget {
  id: string;
  categoryId: string;
  limitAmount: IntegerMoney;
  period: 'MONTHLY' | 'WEEKLY';
  alertThresholdPercent: number; // e.g. 80
}

export interface FinanceSummary {
  totalBalance: IntegerMoney;
  monthlyIncome: IntegerMoney;
  monthlySpent: IntegerMoney;
  monthlyBudgetLimit: IntegerMoney;
  monthlyBudgetSpent: IntegerMoney;
  budgetUsedPercent: number;
  budgetRemaining: IntegerMoney;
  isBalanceCalibrated?: boolean;
  hasUncalibratedAccounts?: boolean;
  calibratedAccountsCount?: number;
  uncalibratedAccountsCount?: number;
  totalOwedToYou?: IntegerMoney;
  totalYouOwe?: IntegerMoney;
  totalCreditCardDues?: IntegerMoney;
}

export type DatePreset =
  | 'ALL'
  | 'LAST_7_DAYS'
  | 'LAST_15_DAYS'
  | 'LAST_30_DAYS'
  | 'THIS_WEEK'
  | 'LAST_WEEK'
  | 'THIS_MONTH'
  | 'LAST_MONTH'
  | 'LAST_60_DAYS'
  | 'LAST_90_DAYS'
  | 'THIS_YEAR'
  | 'CUSTOM';
export type FilterType = 'ALL' | 'EXPENSE' | 'INCOME' | 'TRANSFER';

export interface ActivityFilterState {
  type: FilterType;
  datePreset: DatePreset;
  startDate?: string;
  endDate?: string;
  categoryIds: string[];
  source: 'ALL' | 'AUTO_SMS' | 'MANUAL';
}

export type FinancialGoal =
  | 'EMERGENCY_FUND'
  | 'SAVINGS_INVESTING'
  | 'EXPENSE_CONTROL'
  | 'DEBT_FREE';

export type EmploymentType =
  | 'SALARIED'
  | 'FREELANCE'
  | 'BUSINESS'
  | 'STUDENT'
  | 'OTHER'
  | 'FREELANCE_BUSINESS'
  | 'STUDENT_OTHER';

export interface UserProfile {
  id: string;
  name: string;
  email: string;
  phone?: string;
  mobile?: string;
  is_active?: boolean;
  is_verified?: boolean;
  currency: string;
  currencySymbol: string;
  monthlyIncome: IntegerMoney;
  primaryGoal: FinancialGoal;
  employmentType: EmploymentType;
  savingsTargetPercent: number;
  budgetStartDay: number;
  onboardingCompleted: boolean;
  themePreference?: 'system' | 'dark' | 'light';
  privacyHideBalances?: boolean;
  numberingSystem?: 'indian' | 'international' | string;
  decimalMode?: 'auto' | 'always' | string;
  targetNeedsPercent?: number;
  targetWantsPercent?: number;
  autoDetectSms?: boolean;
  autoBackupEnabled?: boolean;
  activityGroupRecurring?: boolean;
  lastBackupAt?: string;
  lastBackupChecksum?: string;
  lastBackupSizeBytes?: number;
  createdAt: string;
  updatedAt: string;
  created_at?: string;
  updated_at?: string;
}

export interface RefCurrency {
  code: string;
  symbol: string;
  name: string;
  region: string;
  locale: string;
  decimal_places: number;
  default_numbering_system: 'indian' | 'international' | string;
  is_enabled: boolean;
  status_tag?: string;
  sort_order: number;
}

export interface RefDropdownOption {
  group_key: string;
  value: string;
  label: string;
  description?: string;
  sort_order: number;
  metadata?: Record<string, any>;
}

export interface RefBankParser {
  bank_code: string;
  display_name: string;
  sms_regex: string;
  csv_preset_enabled: boolean;
  csv_preset_label?: string;
  csv_header_keywords: string[];
  sort_order: number;
}

export interface RefSupportContent {
  id: string;
  content_type: 'FAQ' | 'APP_META' | 'FEATURE_HIGHLIGHT' | 'SMS_TEMPLATE' | 'SMS_CATEGORY_RULE' | string;
  title: string;
  body: string;
  metadata?: Record<string, any>;
  sort_order: number;
}

export interface ReferenceBootstrap {
  currencies: RefCurrency[];
  dropdown_options: Record<string, RefDropdownOption[]>;
  bank_parsers: RefBankParser[];
  support_content: RefSupportContent[];
}

export interface FinancialInsightItem {
  id: string;
  type: 'POSITIVE' | 'WARNING' | 'NEUTRAL';
  title: string;
  description: string;
  metric?: string;
}

export interface FinancialInsights {
  savingsRate: number;
  savingsTargetPercent: number;
  emergencyFundMonths: number;
  burnRatePerDay: IntegerMoney;
  runwayDays: number;
  budgetAdherenceScore: number;
  needsVsWantsRatio: {
    needsPercent: number;
    wantsPercent: number;
    savingsPercent: number;
  };
  keyInsights: FinancialInsightItem[];
}

export type RecurringSeriesKind = 'TRACKED_GROUP' | 'SCHEDULED_BILL';
export type RecurringFrequency = 'WEEKLY' | 'MONTHLY' | 'QUARTERLY' | 'YEARLY';
export type RecurringStatus = 'ACTIVE' | 'PAUSED' | 'ARCHIVED';

export interface RecurringSeries {
  id: string;
  userId: string;
  title: string;
  seriesKind: RecurringSeriesKind;
  type: TransactionType;
  defaultCategoryId?: string;
  defaultAccountId?: string;
  referenceAmount?: IntegerMoney;
  matchKeywords: string[];
  groupInFeed: boolean;
  frequency?: RecurringFrequency;
  dayOfMonth?: number;
  nextDueDate?: string;
  remindWhenDue: boolean;
  status: RecurringStatus;
  createdAt: string;
  updatedAt: string;
}

export interface RecurringSeriesRollup {
  seriesId: string;
  title: string;
  seriesKind: RecurringSeriesKind;
  type: TransactionType;
  categoryId?: string;
  referenceAmount?: IntegerMoney;
  year: number;
  month: number; // 1..12
  totalAmount: IntegerMoney;
  entryCount: number;
  averageAmount: IntegerMoney;
  latestDate: string;
}

export interface RecurringSeriesWithStats extends RecurringSeries {
  thisMonthAmount: IntegerMoney;
  thisMonthCount: number;
  prevMonthAmount: IntegerMoney;
  prevMonthCount: number;
  allTimeAmount: IntegerMoney;
  allTimeCount: number;
  averageAmount: IntegerMoney;
  lastEntryDate?: string;
}

export interface RecurringSeriesDetail {
  series: RecurringSeriesWithStats;
  transactions: Transaction[];
  unlinkedMatchCount: number;
  unlinkedMatchTotal: IntegerMoney;
}

export interface StatementColumnMapping {
  dateIndex: number;
  narrationIndex: number;
  debitIndex: number;
  creditIndex: number;
  amountIndex?: number;
  drCrIndex?: number;
  refIndex?: number;
}

export interface ParsedStatementRow {
  rowIndex: number;
  sheetName?: string;
  date: string;
  merchantName: string;
  amount: IntegerMoney;
  type: TransactionType;
  referenceId?: string;
  isRefund: boolean;
  isCreditCardBill: boolean;
  isDuplicate: boolean;
  duplicateReason?: string;
  suggestedSeriesId?: string;
  suggestedSeriesTitle?: string;
  rawLineSummary: string;
}

export interface ParsedStatementResult {
  fileFormat: string;
  detectedBank: string;
  sheetName?: string;
  availableSheets?: string[];
  selectedSheet?: string;
  headers: string[];
  sampleRow?: string[];
  mapping: StatementColumnMapping;
  rows: ParsedStatementRow[];
  validCount: number;
  duplicateCount: number;
  skippedInvalidCount: number;
  totalDebitedPaise: IntegerMoney;
  totalCreditedPaise: IntegerMoney;
}

export interface StatementUploadInput {
  file: any;
  accountId?: string;
  preset?: string;
  sheetName?: string;
  customMapping?: StatementColumnMapping;
}

