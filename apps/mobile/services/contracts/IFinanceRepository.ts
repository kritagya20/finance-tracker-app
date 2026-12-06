import {
  Account,
  Budget,
  Category,
  FinanceSummary,
  IntegerMoney,
  RecurringFrequency,
  RecurringSeriesDetail,
  RecurringSeriesKind,
  RecurringSeriesRollup,
  RecurringSeriesWithStats,
  RecurringStatus,
  SplitContact,
  Transaction,
  TransactionType,
  UserProfile,
} from '../../domain/models/types';

export interface ReadOptions {
  forceRefresh?: boolean;
  signal?: AbortSignal;
}

export interface MutationOptions {
  idempotencyKey?: string;
}

export interface TransactionFilter {
  limit?: number;
  type?: TransactionType;
  categoryId?: string;
  query?: string;
  source?: string;
}

export interface MonthlyTransactionTotal {
  year: number;
  month: number; // 1..12
  totalIncome: IntegerMoney;
  totalExpense: IntegerMoney;
  transactionCount: number;
}

export interface TransactionFeedFilter extends TransactionFilter {
  cursor?: string | null;
  accountId?: string;
  recurringSeriesId?: string;
  startDate?: string;
  endDate?: string;
  amountBuckets?: string[];
  investmentOnly?: boolean;
  groupRecurring?: boolean;
  includeTotals?: boolean;
  tzOffsetMinutes?: number;
}

export interface TransactionFeedPage {
  transactions: Transaction[];
  nextCursor: string | null;
  hasMore: boolean;
  monthlyTotals: MonthlyTransactionTotal[];
  seriesRollups?: RecurringSeriesRollup[];
}

export interface SettleContactPayload {
  contactId: string;
  amountPaise: IntegerMoney;
  accountId: string;
  /** Optional existing incoming/outgoing SMS or manual transaction ID to link instead of creating a new one */
  existingTransactionId?: string;
  notes?: string;
}

export interface CreateRecurringSeriesPayload {
  title: string;
  seriesKind: RecurringSeriesKind;
  type?: TransactionType;
  defaultCategoryId?: string;
  defaultAccountId?: string;
  referenceAmount?: IntegerMoney;
  matchKeywords: string[];
  groupInFeed?: boolean;
  frequency?: RecurringFrequency;
  dayOfMonth?: number;
  nextDueDate?: string;
  remindWhenDue?: boolean;
  autoBackfill?: boolean;
}

export interface UpdateRecurringSeriesPayload {
  title?: string;
  seriesKind?: RecurringSeriesKind;
  type?: TransactionType;
  defaultCategoryId?: string | null;
  defaultAccountId?: string | null;
  referenceAmount?: IntegerMoney | null;
  matchKeywords?: string[];
  groupInFeed?: boolean;
  frequency?: RecurringFrequency;
  dayOfMonth?: number;
  nextDueDate?: string;
  remindWhenDue?: boolean;
  status?: RecurringStatus;
}

export type SmsIngestKeyPlatform = 'ANDROID_BG' | 'IOS_SHORTCUT';

export interface SmsIngestKeyStatus {
  active: boolean;
  keyPrefix?: string;
  platform?: SmsIngestKeyPlatform;
  lastUsedAt?: string;
  createdAt?: string;
}

export interface CreatedSmsIngestKey {
  ingestKey: string;
  status: SmsIngestKeyStatus;
}

export interface IFinanceRepository {
  getSummary(options?: ReadOptions): Promise<FinanceSummary>;
  getTransactions(filter?: TransactionFilter, options?: ReadOptions): Promise<Transaction[]>;
  getTransactionsPage(
    filter?: TransactionFeedFilter,
    options?: ReadOptions
  ): Promise<TransactionFeedPage>;
  getTransactionById(id: string): Promise<Transaction | null>;
  addTransaction(
    tx: Omit<Transaction, 'id' | 'createdAt' | 'updatedAt'>,
    options?: MutationOptions
  ): Promise<Transaction>;
  updateTransaction(
    id: string,
    updates: Partial<Transaction> & { clearRecurringSeries?: boolean }
  ): Promise<Transaction>;
  deleteTransaction(id: string): Promise<boolean>;
  getAccounts(options?: ReadOptions): Promise<Account[]>;
  addAccount(account: Omit<Account, 'id'>, options?: MutationOptions): Promise<Account>;
  updateAccount(id: string, updates: Partial<Account>): Promise<Account>;
  reconcileAccountBalance(id: string, actualBalance: number, notes?: string): Promise<Account>;
  deleteAccount(id: string): Promise<boolean>;
  getCategories(options?: ReadOptions): Promise<Category[]>;
  addCategory(category: Omit<Category, 'id'>, options?: MutationOptions): Promise<Category>;
  updateCategory(id: string, updates: Partial<Category>): Promise<Category>;
  deleteCategory(id: string): Promise<boolean>;
  getBudgets(options?: ReadOptions): Promise<Budget[]>;
  setCategoryBudget(
    categoryId: string,
    limitAmount: number,
    options?: MutationOptions
  ): Promise<Budget | null>;
  getProfile(options?: ReadOptions): Promise<UserProfile>;
  updateProfile(updates: Partial<UserProfile>): Promise<UserProfile>;
  // Peer Splits & Settlements
  getSplitContacts(options?: ReadOptions): Promise<SplitContact[]>;
  addSplitContact(
    contact: Omit<SplitContact, 'id' | 'createdAt'>,
    options?: MutationOptions
  ): Promise<SplitContact>;
  updateSplitContact(id: string, updates: Partial<SplitContact>): Promise<SplitContact>;
  settleContactBalance(
    payload: SettleContactPayload,
    options?: MutationOptions
  ): Promise<{
    settlementTransaction: Transaction | null;
    updatedCount: number;
  }>;
  // Recurring Series & Cumulative Groups
  getRecurringSeries(
    includeArchived?: boolean,
    options?: ReadOptions
  ): Promise<RecurringSeriesWithStats[]>;
  createRecurringSeries(
    payload: CreateRecurringSeriesPayload,
    options?: MutationOptions
  ): Promise<RecurringSeriesDetail>;
  getRecurringSeriesDetail(id: string): Promise<RecurringSeriesDetail>;
  updateRecurringSeries(
    id: string,
    payload: UpdateRecurringSeriesPayload
  ): Promise<RecurringSeriesDetail>;
  deleteRecurringSeries(id: string, hardDelete?: boolean): Promise<boolean>;
  backfillRecurringSeries(
    id: string,
    options?: MutationOptions
  ): Promise<{
    linkedCount: number;
    detail: RecurringSeriesDetail;
  }>;
  // SMS Auto-Capture & Push Notifications
  ingestSms?(
    sender: string,
    body: string,
    timestamp?: string,
    options?: MutationOptions & { mode?: 'auto' | 'manual' }
  ): Promise<Transaction>;
  getSmsIngestKeyStatus?(): Promise<SmsIngestKeyStatus>;
  createSmsIngestKey?(platform: SmsIngestKeyPlatform): Promise<CreatedSmsIngestKey>;
  revokeSmsIngestKey?(): Promise<void>;
  registerPushToken?(expoPushToken: string, platform: 'android' | 'ios'): Promise<void>;
  unregisterPushToken?(expoPushToken: string): Promise<void>;
}

