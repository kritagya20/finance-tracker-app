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
import { parseBankSms } from '@/domain/parsers/smsParser';
import { NotificationService } from '../NotificationService';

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

    let smsCalibrated = false;
    if (newTx.rawSmsText) {
      const parsed = parseBankSms(newTx.rawSmsText);
      if (parsed.success && parsed.accountMask) {
        let matchingAcc = this.accounts.find(
          (a) => a.maskNumber === parsed.accountMask || a.id === newTx.accountId
        );
        if (!matchingAcc) {
          const instName = parsed.detectedInstitution || 'Bank';
          const accType = parsed.detectedAccountType || 'SAVINGS';
          const isCard = accType === 'CREDIT_CARD';
          const accName = `${instName} ${isCard ? 'Card' : 'Account'}`;
          const initBal = parsed.availableBalance !== undefined ? parsed.availableBalance : 0;
          const newAcc: Account = {
            id: `acc_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
            name: accName,
            type: accType,
            currency: 'INR',
            currentBalance: initBal,
            initialBalance: initBal,
            isBalanceCalibrated: parsed.availableBalance !== undefined,
            maskNumber: parsed.accountMask,
            institutionName: instName,
            isActive: true,
            lastReconciledAt: parsed.availableBalance !== undefined ? newTx.createdAt : undefined,
            reconciliationNotes: 'Auto-detected from SMS',
          };
          this.accounts.push(newAcc);
          matchingAcc = newAcc;
          NotificationService.notifyNewPaymentAccount(
            newAcc.name,
            parsed.accountMask,
            accType,
            parsed.availableBalance
          ).catch(() => {});
        }
        newTx.accountId = matchingAcc.id;

        if (parsed.availableBalance !== undefined) {
          matchingAcc.currentBalance = parsed.availableBalance;
          matchingAcc.isBalanceCalibrated = true;
          matchingAcc.lastReconciledAt = newTx.createdAt;
          matchingAcc.reconciliationNotes = 'Auto-synced from SMS';
          smsCalibrated = true;
        }
      }
    }

    this.transactions.unshift(newTx);

    // Adjust account balances if not already calibrated directly from Avl Bal
    if (!smsCalibrated) {
      if (newTx.type === 'EXPENSE') {
        const acc = this.accounts.find((a) => a.id === newTx.accountId);
        if (acc) acc.currentBalance -= newTx.amount;
      } else if (newTx.type === 'INCOME') {
        const acc = this.accounts.find((a) => a.id === newTx.accountId);
        if (acc) acc.currentBalance += newTx.amount;
      } else if (newTx.type === 'TRANSFER') {
        const fromAcc = this.accounts.find((a) => a.id === newTx.accountId);
        if (fromAcc) fromAcc.currentBalance -= newTx.amount;
        if (newTx.destinationAccountId) {
          const toAcc = this.accounts.find((a) => a.id === newTx.destinationAccountId);
          if (toAcc) toAcc.currentBalance += newTx.amount;
        }
      }
    }

    return newTx;
  }

  async updateTransaction(id: string, updates: Partial<Transaction>): Promise<Transaction> {
    const idx = this.transactions.findIndex((t) => t.id === id);
    if (idx === -1) throw new Error('Transaction not found');
    const existing = this.transactions[idx];

    // Revert old effect
    if (existing.type === 'EXPENSE') {
      const acc = this.accounts.find((a) => a.id === existing.accountId);
      if (acc) acc.currentBalance += existing.amount;
    } else if (existing.type === 'INCOME') {
      const acc = this.accounts.find((a) => a.id === existing.accountId);
      if (acc) acc.currentBalance -= existing.amount;
    } else if (existing.type === 'TRANSFER') {
      const fromAcc = this.accounts.find((a) => a.id === existing.accountId);
      if (fromAcc) fromAcc.currentBalance += existing.amount;
      if (existing.destinationAccountId) {
        const toAcc = this.accounts.find((a) => a.id === existing.destinationAccountId);
        if (toAcc) toAcc.currentBalance -= existing.amount;
      }
    }

    const updated: Transaction = {
      ...existing,
      ...updates,
      updatedAt: Date.now(),
    };
    this.transactions[idx] = updated;

    // Apply new effect
    if (updated.type === 'EXPENSE') {
      const acc = this.accounts.find((a) => a.id === updated.accountId);
      if (acc) acc.currentBalance -= updated.amount;
    } else if (updated.type === 'INCOME') {
      const acc = this.accounts.find((a) => a.id === updated.accountId);
      if (acc) acc.currentBalance += updated.amount;
    } else if (updated.type === 'TRANSFER') {
      const fromAcc = this.accounts.find((a) => a.id === updated.accountId);
      if (fromAcc) fromAcc.currentBalance -= updated.amount;
      if (updated.destinationAccountId) {
        const toAcc = this.accounts.find((a) => a.id === updated.destinationAccountId);
        if (toAcc) toAcc.currentBalance += updated.amount;
      }
    }

    return updated;
  }

  async deleteTransaction(id: string): Promise<boolean> {
    const existing = this.transactions.find((t) => t.id === id);
    if (existing) {
      if (existing.type === 'EXPENSE') {
        const acc = this.accounts.find((a) => a.id === existing.accountId);
        if (acc) acc.currentBalance += existing.amount;
      } else if (existing.type === 'INCOME') {
        const acc = this.accounts.find((a) => a.id === existing.accountId);
        if (acc) acc.currentBalance -= existing.amount;
      } else if (existing.type === 'TRANSFER') {
        const fromAcc = this.accounts.find((a) => a.id === existing.accountId);
        if (fromAcc) fromAcc.currentBalance += existing.amount;
        if (existing.destinationAccountId) {
          const toAcc = this.accounts.find((a) => a.id === existing.destinationAccountId);
          if (toAcc) toAcc.currentBalance -= existing.amount;
        }
      }
    }
    const initialLen = this.transactions.length;
    this.transactions = this.transactions.filter((t) => t.id !== id);
    return this.transactions.length < initialLen;
  }

  async getAccounts(): Promise<Account[]> {
    return [...this.accounts];
  }

  async addAccount(account: Omit<Account, 'id'>): Promise<Account> {
    const isCalibrated = account.isBalanceCalibrated !== undefined
      ? account.isBalanceCalibrated
      : (account.currentBalance !== undefined && account.currentBalance > 0);
    const newAcc: Account = {
      ...account,
      id: `acc_${Date.now()}`,
      isBalanceCalibrated: isCalibrated,
      lastReconciledAt: isCalibrated ? Date.now() : undefined,
    };
    this.accounts.push(newAcc);
    return newAcc;
  }

  async updateAccount(id: string, updates: Partial<Account>): Promise<Account> {
    const idx = this.accounts.findIndex((a) => a.id === id);
    if (idx === -1) throw new Error('Account not found');
    this.accounts[idx] = { ...this.accounts[idx], ...updates };
    return this.accounts[idx];
  }

  async reconcileAccountBalance(id: string, actualBalance: number, notes?: string): Promise<Account> {
    return await this.updateAccount(id, {
      currentBalance: actualBalance,
      isBalanceCalibrated: true,
      lastReconciledAt: Date.now(),
      reconciliationNotes: notes || 'Manually calibrated',
    });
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
