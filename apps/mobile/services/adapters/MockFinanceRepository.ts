import {
  Account,
  Budget,
  Category,
  FinanceSummary,
  Transaction,
  UserProfile,
} from '@/domain/models/types';
import { IFinanceRepository, TransactionFilter } from '../contracts/IFinanceRepository';
import { DEFAULT_CATEGORIES } from '@/domain/engine/categories';

export class MockFinanceRepository implements IFinanceRepository {
  private transactions: Transaction[] = [];
  private accounts: Account[] = [
    {
      id: 'acc_hdfc',
      name: 'HDFC Salary Account',
      type: 'SAVINGS',
      currency: 'INR',
      currentBalance: 9545000, // ₹95,450.00
      maskNumber: '4102',
      institutionName: 'HDFC Bank',
      color: '#10b981',
      isActive: true,
    },
    {
      id: 'acc_icici',
      name: 'ICICI Credit Card',
      type: 'CREDIT_CARD',
      currency: 'INR',
      currentBalance: 1250000, // ₹12,500.00
      maskNumber: '8819',
      institutionName: 'ICICI Bank',
      color: '#8b5cf6',
      isActive: true,
    },
  ];
  private categories: Category[] = [...DEFAULT_CATEGORIES];
  private budgets: Budget[] = [];
  private profile: UserProfile = {
    id: 'usr_001',
    name: 'User',
    email: '',
    phone: '',
    currency: 'INR',
    currencySymbol: '₹',
    monthlyIncome: 8500000, // ₹85,000.00
    primaryGoal: 'SAVINGS_INVESTING',
    employmentType: 'SALARIED',
    savingsTargetPercent: 20,
    budgetStartDay: 1,
    onboardingCompleted: true,
    createdAt: '2026-09-01T00:00:00.000Z',
    updatedAt: '2026-09-17T00:00:00.000Z',
  };

  async getSummary(): Promise<FinanceSummary> {
    const totalBalance = this.accounts.reduce((acc, a) => acc + (a.isActive ? a.currentBalance : 0), 0);
    const monthlyIncome = this.transactions
      .filter((t) => t.type === 'INCOME')
      .reduce((acc, t) => acc + t.amount, 0) || this.profile.monthlyIncome;
    const monthlySpent = this.transactions
      .filter((t) => t.type === 'EXPENSE')
      .reduce((acc, t) => acc + t.amount, 0);

    const monthlyBudgetLimit = 5000000;
    const monthlyBudgetSpent = monthlySpent;
    const budgetUsedPercent = monthlyBudgetLimit > 0 ? Math.min(100, Math.round((monthlyBudgetSpent / monthlyBudgetLimit) * 100)) : 0;
    const budgetRemaining = Math.max(0, monthlyBudgetLimit - monthlyBudgetSpent);

    return {
      totalBalance,
      monthlyIncome,
      monthlySpent,
      monthlyBudgetLimit,
      monthlyBudgetSpent,
      budgetUsedPercent,
      budgetRemaining,
    };
  }

  async getTransactions(filter?: TransactionFilter): Promise<Transaction[]> {
    let txs = [...this.transactions];
    if (filter) {
      if (filter.type) txs = txs.filter((t) => t.type === filter.type);
      if (filter.categoryId) txs = txs.filter((t) => t.categoryId === filter.categoryId);
      if (filter.source) txs = txs.filter((t) => t.source === filter.source);
      if (filter.query) {
        const q = filter.query.toLowerCase();
        txs = txs.filter(
          (t) =>
            t.merchantName.toLowerCase().includes(q) ||
            (t.notes && t.notes.toLowerCase().includes(q))
        );
      }
      if (filter.limit) txs = txs.slice(0, filter.limit);
    }
    return txs;
  }

  async getTransactionById(id: string): Promise<Transaction | null> {
    return this.transactions.find((t) => t.id === id) || null;
  }

  async addTransaction(tx: Omit<Transaction, 'id' | 'createdAt' | 'updatedAt'>): Promise<Transaction> {
    const newTx: Transaction = {
      ...tx,
      id: `tx_${Date.now()}`,
      createdAt: Date.now(),
      updatedAt: Date.now(),
    };
    this.transactions.unshift(newTx);
    return newTx;
  }

  async updateTransaction(id: string, updates: Partial<Transaction>): Promise<Transaction> {
    const idx = this.transactions.findIndex((t) => t.id === id);
    if (idx === -1) throw new Error('Transaction not found');
    this.transactions[idx] = {
      ...this.transactions[idx],
      ...updates,
      updatedAt: Date.now(),
    };
    return this.transactions[idx];
  }

  async deleteTransaction(id: string): Promise<boolean> {
    const initialLen = this.transactions.length;
    this.transactions = this.transactions.filter((t) => t.id !== id);
    return this.transactions.length < initialLen;
  }

  async getAccounts(): Promise<Account[]> {
    return [...this.accounts];
  }

  async addAccount(account: Omit<Account, 'id'>): Promise<Account> {
    const newAcc: Account = {
      ...account,
      id: `acc_${Date.now()}`,
    };
    this.accounts.push(newAcc);
    return newAcc;
  }

  async deleteAccount(id: string): Promise<boolean> {
    const initialLen = this.accounts.length;
    this.accounts = this.accounts.filter((a) => a.id !== id);
    return this.accounts.length < initialLen;
  }

  async getCategories(): Promise<Category[]> {
    return [...this.categories];
  }

  async addCategory(category: Omit<Category, 'id'>): Promise<Category> {
    const newCat: Category = {
      ...category,
      id: `cat_${Date.now()}`,
    };
    this.categories.push(newCat);
    return newCat;
  }

  async updateCategory(id: string, updates: Partial<Category>): Promise<Category> {
    const idx = this.categories.findIndex((c) => c.id === id);
    if (idx === -1) throw new Error('Category not found');
    this.categories[idx] = { ...this.categories[idx], ...updates };
    return this.categories[idx];
  }

  async deleteCategory(id: string): Promise<boolean> {
    this.categories = this.categories.filter((c) => c.id !== id);
    return true;
  }

  async getBudgets(): Promise<Budget[]> {
    return [...this.budgets];
  }

  async setBudget(budget: Omit<Budget, 'id'>): Promise<Budget> {
    const idx = this.budgets.findIndex((b) => b.categoryId === budget.categoryId);
    const updated: Budget = {
      ...budget,
      id: idx !== -1 ? this.budgets[idx].id : `bgt_${Date.now()}`,
    };
    if (idx !== -1) {
      this.budgets[idx] = updated;
    } else {
      this.budgets.push(updated);
    }
    return updated;
  }

  async setCategoryBudget(categoryId: string, limitAmount: number): Promise<Budget | null> {
    return this.setBudget({
      categoryId,
      limitAmount,
      period: 'MONTHLY',
      alertThresholdPercent: 80,
    });
  }

  async deleteBudget(id: string): Promise<boolean> {
    this.budgets = this.budgets.filter((b) => b.id !== id);
    return true;
  }

  async getProfile(): Promise<UserProfile> {
    return { ...this.profile };
  }

  async updateProfile(updates: Partial<UserProfile>): Promise<UserProfile> {
    this.profile = { ...this.profile, ...updates, updatedAt: new Date().toISOString() };
    return { ...this.profile };
  }
}
