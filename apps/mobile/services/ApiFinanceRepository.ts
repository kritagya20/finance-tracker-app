import { getSecureItem } from '@/lib/secureStorage';
import {
  IFinanceRepository,
  SettleContactPayload,
  TransactionFilter,
} from '@/services/contracts/IFinanceRepository';
import {
  Account,
  Budget,
  Category,
  FinanceSummary,
  SplitContact,
  Transaction,
  UserProfile,
} from '@/domain/models/types';

export class ApiFinanceRepository implements IFinanceRepository {
  private baseUrl: string;

  constructor(baseUrl = 'https://api.financetracker.app/v1') {
    this.baseUrl = baseUrl;
  }

  private async getAuthHeaders(): Promise<Record<string, string>> {
    const token = await getSecureItem('auth_access_token');
    return {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    };
  }

  async getSummary(): Promise<FinanceSummary> {
    return {
      totalBalance: 14285000,
      monthlyIncome: 8500000,
      monthlySpent: 3245000,
      monthlyBudgetLimit: 5000000,
      monthlyBudgetSpent: 3245000,
      budgetUsedPercent: 65,
      budgetRemaining: 1755000,
    };
  }

  async getTransactions(filter?: TransactionFilter): Promise<Transaction[]> {
    return [];
  }

  async getTransactionById(id: string): Promise<Transaction | null> {
    return null;
  }

  async addTransaction(tx: Omit<Transaction, 'id' | 'createdAt' | 'updatedAt'>): Promise<Transaction> {
    const newTx: Transaction = {
      ...tx,
      id: `tx-${Date.now()}`,
      createdAt: Date.now(),
      updatedAt: Date.now(),
    };
    return newTx;
  }

  async updateTransaction(id: string, updates: Partial<Transaction>): Promise<Transaction> {
    const updated: Transaction = {
      id,
      accountId: updates.accountId || 'acc-1',
      categoryId: updates.categoryId || 'cat-1',
      type: updates.type || 'EXPENSE',
      amount: updates.amount || 0,
      currency: updates.currency || 'INR',
      merchantName: updates.merchantName || 'Merchant',
      date: updates.date || new Date().toISOString(),
      source: updates.source || 'MANUAL',
      createdAt: Date.now(),
      updatedAt: Date.now(),
      ...updates,
    };
    return updated;
  }

  async deleteTransaction(id: string): Promise<boolean> {
    return true;
  }

  async getAccounts(): Promise<Account[]> {
    return [];
  }

  async addAccount(account: Omit<Account, 'id'>): Promise<Account> {
    return { ...account, id: `acc-${Date.now()}` };
  }

  async updateAccount(id: string, updates: Partial<Account>): Promise<Account> {
    return {
      id,
      name: updates.name || 'Account',
      type: updates.type || 'SAVINGS',
      currency: updates.currency || 'INR',
      currentBalance: updates.currentBalance || 0,
      isActive: updates.isActive !== undefined ? updates.isActive : true,
      ...updates,
    };
  }

  async reconcileAccountBalance(id: string, actualBalance: number, notes?: string): Promise<Account> {
    return this.updateAccount(id, {
      currentBalance: actualBalance,
      isBalanceCalibrated: true,
      lastReconciledAt: Date.now(),
      reconciliationNotes: notes,
    });
  }

  async deleteAccount(id: string): Promise<boolean> {
    return true;
  }

  async getCategories(): Promise<Category[]> {
    return [];
  }

  async addCategory(category: Omit<Category, 'id'>): Promise<Category> {
    return { ...category, id: `cat-${Date.now()}` };
  }

  async updateCategory(id: string, updates: Partial<Category>): Promise<Category> {
    return {
      id,
      name: updates.name || 'Category',
      iconName: updates.iconName || 'tag',
      colorHex: updates.colorHex || '#8b5cf6',
      bgClass: updates.bgClass || 'bg-violet-500/10',
      textClass: updates.textClass || 'text-violet-400',
      ...updates,
    };
  }

  async deleteCategory(id: string): Promise<boolean> {
    return true;
  }

  async getBudgets(): Promise<Budget[]> {
    return [];
  }

  async setCategoryBudget(categoryId: string, limitAmount: number): Promise<Budget | null> {
    return {
      id: `bgt-${categoryId}`,
      categoryId,
      limitAmount,
      period: 'MONTHLY',
      alertThresholdPercent: 80,
    };
  }

  async getProfile(): Promise<UserProfile> {
    return {
      id: 'usr-1',
      name: 'Alex',
      email: 'alex@example.com',
      currency: 'INR',
      currencySymbol: '₹',
      monthlyIncome: 8500000,
      primaryGoal: 'SAVINGS_INVESTING',
      employmentType: 'SALARIED',
      savingsTargetPercent: 20,
      budgetStartDay: 1,
      onboardingCompleted: true,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
  }

  async updateProfile(updates: Partial<UserProfile>): Promise<UserProfile> {
    const profile = await this.getProfile();
    return { ...profile, ...updates };
  }

  async getSplitContacts(): Promise<SplitContact[]> {
    return [];
  }

  async addSplitContact(contact: Omit<SplitContact, 'id' | 'createdAt'>): Promise<SplitContact> {
    return { ...contact, id: `contact-${Date.now()}`, createdAt: Date.now() };
  }

  async updateSplitContact(id: string, updates: Partial<SplitContact>): Promise<SplitContact> {
    return {
      id,
      name: updates.name || 'Contact',
      createdAt: Date.now(),
      ...updates,
    };
  }

  async settleContactBalance(payload: SettleContactPayload): Promise<{
    settlementTransaction: Transaction | null;
    updatedCount: number;
  }> {
    return { settlementTransaction: null, updatedCount: 0 };
  }
}
