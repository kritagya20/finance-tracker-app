import {
  Account,
  Budget,
  Category,
  FinanceSummary,
  IntegerMoney,
  SplitContact,
  Transaction,
  TransactionType,
  UserProfile,
} from '../../domain/models/types';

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
  startDate?: string;
  endDate?: string;
  amountBuckets?: string[];
  investmentOnly?: boolean;
  includeTotals?: boolean;
  tzOffsetMinutes?: number;
}

export interface TransactionFeedPage {
  transactions: Transaction[];
  nextCursor: string | null;
  hasMore: boolean;
  monthlyTotals: MonthlyTransactionTotal[];
}

export interface SettleContactPayload {
  contactId: string;
  amountPaise: IntegerMoney;
  accountId: string;
  /** Optional existing incoming/outgoing SMS or manual transaction ID to link instead of creating a new one */
  existingTransactionId?: string;
  notes?: string;
}

export interface IFinanceRepository {
  getSummary(): Promise<FinanceSummary>;
  getTransactions(filter?: TransactionFilter): Promise<Transaction[]>;
  getTransactionsPage(filter?: TransactionFeedFilter): Promise<TransactionFeedPage>;
  getTransactionById(id: string): Promise<Transaction | null>;
  addTransaction(
    tx: Omit<Transaction, 'id' | 'createdAt' | 'updatedAt'>
  ): Promise<Transaction>;
  updateTransaction(
    id: string,
    updates: Partial<Transaction>
  ): Promise<Transaction>;
  deleteTransaction(id: string): Promise<boolean>;
  getAccounts(): Promise<Account[]>;
  addAccount(account: Omit<Account, 'id'>): Promise<Account>;
  updateAccount(id: string, updates: Partial<Account>): Promise<Account>;
  reconcileAccountBalance(id: string, actualBalance: number, notes?: string): Promise<Account>;
  deleteAccount(id: string): Promise<boolean>;
  getCategories(): Promise<Category[]>;
  addCategory(category: Omit<Category, 'id'>): Promise<Category>;
  updateCategory(id: string, updates: Partial<Category>): Promise<Category>;
  deleteCategory(id: string): Promise<boolean>;
  getBudgets(): Promise<Budget[]>;
  setCategoryBudget(categoryId: string, limitAmount: number): Promise<Budget | null>;
  getProfile(): Promise<UserProfile>;
  updateProfile(updates: Partial<UserProfile>): Promise<UserProfile>;
  // Peer Splits & Settlements
  getSplitContacts(): Promise<SplitContact[]>;
  addSplitContact(contact: Omit<SplitContact, 'id' | 'createdAt'>): Promise<SplitContact>;
  updateSplitContact(id: string, updates: Partial<SplitContact>): Promise<SplitContact>;
  settleContactBalance(payload: SettleContactPayload): Promise<{
    settlementTransaction: Transaction | null;
    updatedCount: number;
  }>;
}

