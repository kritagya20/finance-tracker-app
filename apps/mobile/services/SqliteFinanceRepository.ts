import {
  Account,
  Budget,
  Category,
  FinanceSummary,
  Transaction,
  UserProfile,
} from '@/domain/models/types';
import { DEFAULT_CATEGORIES } from '@/domain/engine/categories';
import { IFinanceRepository, TransactionFilter } from './contracts/IFinanceRepository';

const nowMs = Date.now();
const oneHour = 1000 * 60 * 60;
const oneDay = 1000 * 60 * 60 * 24;

const FALLBACK_ACCOUNTS: Account[] = [
  {
    id: 'acc_hdfc',
    name: 'HDFC Bank',
    type: 'SAVINGS',
    currency: 'INR',
    currentBalance: 9545000,
    maskNumber: '4102',
    institutionName: 'HDFC Bank',
    isActive: true,
  },
  {
    id: 'acc_icici',
    name: 'ICICI Salary',
    type: 'SAVINGS',
    currency: 'INR',
    currentBalance: 3500000,
    maskNumber: '9821',
    institutionName: 'ICICI Bank',
    isActive: true,
  },
  {
    id: 'acc_cash',
    name: 'Cash Wallet',
    type: 'CASH',
    currency: 'INR',
    currentBalance: 1240000,
    isActive: true,
  },
];

const FALLBACK_TRANSACTIONS: Transaction[] = [
  {
    id: 'tx_starbucks_today',
    accountId: 'acc_hdfc',
    categoryId: 'cat_dining',
    type: 'EXPENSE',
    amount: 28000, // ₹280.00
    currency: 'INR',
    merchantName: 'Starbucks',
    date: new Date(nowMs - oneHour * 3).toISOString(),
    source: 'AUTO_SMS',
    notes: 'Coffee & snack',
    createdAt: nowMs - oneHour * 3,
    updatedAt: nowMs - oneHour * 1,
  },
  {
    id: 'tx_uber_today',
    accountId: 'acc_hdfc',
    categoryId: 'cat_fuel',
    type: 'EXPENSE',
    amount: 45000, // ₹450.00
    currency: 'INR',
    merchantName: 'Uber Ride',
    date: new Date(nowMs - oneHour * 7).toISOString(),
    source: 'AUTO_SMS',
    notes: 'Morning commute',
    createdAt: nowMs - oneHour * 7,
    updatedAt: nowMs - oneHour * 7,
  },
  {
    id: 'tx_amazon_yesterday',
    accountId: 'acc_hdfc',
    categoryId: 'cat_shopping',
    type: 'EXPENSE',
    amount: 120000, // ₹1,200.00
    currency: 'INR',
    merchantName: 'Amazon India',
    date: new Date(nowMs - oneDay).toISOString(),
    source: 'MANUAL',
    notes: 'Home essentials',
    createdAt: nowMs - oneDay,
    updatedAt: nowMs - oneDay,
  },
  {
    id: 'tx_supermarket',
    accountId: 'acc_hdfc',
    categoryId: 'cat_groceries',
    type: 'EXPENSE',
    amount: 245000, // ₹2,450.00
    currency: 'INR',
    merchantName: 'Supermarket Fresh',
    date: new Date(nowMs - oneDay * 2).toISOString(),
    source: 'MANUAL',
    notes: 'Weekly household groceries',
    createdAt: nowMs - oneDay * 2,
    updatedAt: nowMs - oneDay * 2,
  },
  {
    id: 'tx_salary',
    accountId: 'acc_icici',
    categoryId: 'cat_salary',
    type: 'INCOME',
    amount: 8500000, // ₹85,000.00
    currency: 'INR',
    merchantName: 'Monthly Salary Credit',
    date: new Date(nowMs - oneDay * 4).toISOString(),
    source: 'AUTO_SMS',
    notes: 'September 2026 Salary',
    createdAt: nowMs - oneDay * 4,
    updatedAt: nowMs - oneDay * 4,
  },
  {
    id: 'tx_maintenance',
    accountId: 'acc_hdfc',
    categoryId: 'cat_bills',
    type: 'EXPENSE',
    amount: 450000, // ₹4,500.00
    currency: 'INR',
    merchantName: 'Apartment Maintenance',
    date: new Date(nowMs - oneDay * 6).toISOString(),
    source: 'MANUAL',
    notes: 'Society maintenance fee',
    createdAt: nowMs - oneDay * 6,
    updatedAt: nowMs - oneDay * 6,
  },
  {
    id: 'tx_swiggy_10d',
    accountId: 'acc_hdfc',
    categoryId: 'cat_dining',
    type: 'EXPENSE',
    amount: 85000, // ₹850.00
    currency: 'INR',
    merchantName: 'Swiggy Gourmet',
    date: new Date(nowMs - oneDay * 10).toISOString(),
    source: 'AUTO_SMS',
    notes: 'Dinner with friends',
    createdAt: nowMs - oneDay * 10,
    updatedAt: nowMs - oneDay * 10,
  },
  {
    id: 'tx_netflix_12d',
    accountId: 'acc_hdfc',
    categoryId: 'cat_entertainment',
    type: 'EXPENSE',
    amount: 64900, // ₹649.00
    currency: 'INR',
    merchantName: 'Netflix India',
    date: new Date(nowMs - oneDay * 12).toISOString(),
    source: 'AUTO_SMS',
    notes: 'Premium streaming plan',
    createdAt: nowMs - oneDay * 12,
    updatedAt: nowMs - oneDay * 12,
  },
  {
    id: 'tx_shell_15d',
    accountId: 'acc_hdfc',
    categoryId: 'cat_fuel',
    type: 'EXPENSE',
    amount: 210000, // ₹2,100.00
    currency: 'INR',
    merchantName: 'Shell Fuel Station',
    date: new Date(nowMs - oneDay * 15).toISOString(),
    source: 'MANUAL',
    notes: 'Full tank fuel',
    createdAt: nowMs - oneDay * 15,
    updatedAt: nowMs - oneDay * 15,
  },
  {
    id: 'tx_reliance_18d',
    accountId: 'acc_hdfc',
    categoryId: 'cat_shopping',
    type: 'EXPENSE',
    amount: 340000, // ₹3,400.00
    currency: 'INR',
    merchantName: 'Reliance Digital',
    date: new Date(nowMs - oneDay * 18).toISOString(),
    source: 'AUTO_SMS',
    notes: 'Wireless headphones',
    createdAt: nowMs - oneDay * 18,
    updatedAt: nowMs - oneDay * 18,
  },
  {
    id: 'tx_consulting_20d',
    accountId: 'acc_icici',
    categoryId: 'cat_salary',
    type: 'INCOME',
    amount: 1500000, // ₹15,000.00
    currency: 'INR',
    merchantName: 'Consulting Advisory',
    date: new Date(nowMs - oneDay * 20).toISOString(),
    source: 'AUTO_SMS',
    notes: 'Project consultation fee',
    createdAt: nowMs - oneDay * 20,
    updatedAt: nowMs - oneDay * 20,
  },
  {
    id: 'tx_pharmacy_22d',
    accountId: 'acc_hdfc',
    categoryId: 'cat_health',
    type: 'EXPENSE',
    amount: 75000, // ₹750.00
    currency: 'INR',
    merchantName: 'Apollo Pharmacy',
    date: new Date(nowMs - oneDay * 22).toISOString(),
    source: 'MANUAL',
    notes: 'Health supplements',
    createdAt: nowMs - oneDay * 22,
    updatedAt: nowMs - oneDay * 22,
  },
  {
    id: 'tx_investment_25d',
    accountId: 'acc_hdfc',
    categoryId: 'cat_investment',
    type: 'TRANSFER',
    amount: 1000000, // ₹10,000.00
    currency: 'INR',
    merchantName: 'Zerodha Coin SIP',
    date: new Date(nowMs - oneDay * 25).toISOString(),
    source: 'AUTO_SMS',
    notes: 'Index Fund Monthly SIP',
    createdAt: nowMs - oneDay * 25,
    updatedAt: nowMs - oneDay * 25,
  },
  // Last Month (October) Transactions
  {
    id: 'tx_salary_oct',
    accountId: 'acc_icici',
    categoryId: 'cat_salary',
    type: 'INCOME',
    amount: 8500000, // ₹85,000.00
    currency: 'INR',
    merchantName: 'Monthly Salary Credit',
    date: new Date(nowMs - oneDay * 35).toISOString(),
    source: 'AUTO_SMS',
    notes: 'October 2026 Salary',
    createdAt: nowMs - oneDay * 35,
    updatedAt: nowMs - oneDay * 35,
  },
  {
    id: 'tx_maintenance_oct',
    accountId: 'acc_hdfc',
    categoryId: 'cat_bills',
    type: 'EXPENSE',
    amount: 450000, // ₹4,500.00
    currency: 'INR',
    merchantName: 'Apartment Maintenance',
    date: new Date(nowMs - oneDay * 36).toISOString(),
    source: 'MANUAL',
    notes: 'October Maintenance fee',
    createdAt: nowMs - oneDay * 36,
    updatedAt: nowMs - oneDay * 36,
  },
  {
    id: 'tx_groceries_oct',
    accountId: 'acc_hdfc',
    categoryId: 'cat_groceries',
    type: 'EXPENSE',
    amount: 320000, // ₹3,200.00
    currency: 'INR',
    merchantName: "Nature's Basket",
    date: new Date(nowMs - oneDay * 38).toISOString(),
    source: 'MANUAL',
    notes: 'Monthly grocery refill',
    createdAt: nowMs - oneDay * 38,
    updatedAt: nowMs - oneDay * 38,
  },
  {
    id: 'tx_dining_oct',
    accountId: 'acc_hdfc',
    categoryId: 'cat_dining',
    type: 'EXPENSE',
    amount: 142000, // ₹1,420.00
    currency: 'INR',
    merchantName: 'Weekend Bistro',
    date: new Date(nowMs - oneDay * 42).toISOString(),
    source: 'MANUAL',
    notes: 'Family dinner',
    createdAt: nowMs - oneDay * 42,
    updatedAt: nowMs - oneDay * 42,
  },
  {
    id: 'tx_fuel_oct',
    accountId: 'acc_hdfc',
    categoryId: 'cat_fuel',
    type: 'EXPENSE',
    amount: 189000, // ₹1,890.00
    currency: 'INR',
    merchantName: 'IndianOil Fuel Point',
    date: new Date(nowMs - oneDay * 45).toISOString(),
    source: 'AUTO_SMS',
    notes: 'Petrol top-up',
    createdAt: nowMs - oneDay * 45,
    updatedAt: nowMs - oneDay * 45,
  },
  // 2 Months Ago (September) Transactions
  {
    id: 'tx_salary_sep',
    accountId: 'acc_icici',
    categoryId: 'cat_salary',
    type: 'INCOME',
    amount: 8500000, // ₹85,000.00
    currency: 'INR',
    merchantName: 'Monthly Salary Credit',
    date: new Date(nowMs - oneDay * 65).toISOString(),
    source: 'AUTO_SMS',
    notes: 'September 2026 Salary',
    createdAt: nowMs - oneDay * 65,
    updatedAt: nowMs - oneDay * 65,
  },
  {
    id: 'tx_maintenance_sep',
    accountId: 'acc_hdfc',
    categoryId: 'cat_bills',
    type: 'EXPENSE',
    amount: 450000, // ₹4,500.00
    currency: 'INR',
    merchantName: 'Apartment Maintenance',
    date: new Date(nowMs - oneDay * 66).toISOString(),
    source: 'MANUAL',
    notes: 'September Maintenance fee',
    createdAt: nowMs - oneDay * 66,
    updatedAt: nowMs - oneDay * 66,
  },
  {
    id: 'tx_groceries_sep',
    accountId: 'acc_hdfc',
    categoryId: 'cat_groceries',
    type: 'EXPENSE',
    amount: 380000, // ₹3,800.00
    currency: 'INR',
    merchantName: 'BigBasket Fresh',
    date: new Date(nowMs - oneDay * 69).toISOString(),
    source: 'MANUAL',
    notes: 'Household bulk groceries',
    createdAt: nowMs - oneDay * 69,
    updatedAt: nowMs - oneDay * 69,
  },
];

const FALLBACK_BUDGETS: Budget[] = [
  { id: 'bgt_all', categoryId: 'ALL', limitAmount: 5000000, period: 'MONTHLY', alertThresholdPercent: 80 },
  { id: 'bgt_groceries', categoryId: 'cat_groceries', limitAmount: 1500000, period: 'MONTHLY', alertThresholdPercent: 80 },
  { id: 'bgt_dining', categoryId: 'cat_dining', limitAmount: 800000, period: 'MONTHLY', alertThresholdPercent: 80 },
  { id: 'bgt_shopping', categoryId: 'cat_shopping', limitAmount: 1000000, period: 'MONTHLY', alertThresholdPercent: 80 },
  { id: 'bgt_fuel', categoryId: 'cat_fuel', limitAmount: 600000, period: 'MONTHLY', alertThresholdPercent: 80 },
  { id: 'bgt_bills', categoryId: 'cat_bills', limitAmount: 1200000, period: 'MONTHLY', alertThresholdPercent: 80 },
];

let inMemoryTransactions = [...FALLBACK_TRANSACTIONS];
let inMemoryAccounts = [...FALLBACK_ACCOUNTS];
let inMemoryCategories = [...DEFAULT_CATEGORIES];
let inMemoryBudgets = [...FALLBACK_BUDGETS];

export class SqliteFinanceRepository implements IFinanceRepository {
  private db: any;

  constructor(dbInstance?: any) {
    this.db = dbInstance;
  }

  public async initDatabase(): Promise<void> {
    if (!this.db) return;

    await this.db.execAsync(`
      PRAGMA foreign_keys = ON;

      CREATE TABLE IF NOT EXISTS accounts (
        id TEXT PRIMARY KEY NOT NULL,
        name TEXT NOT NULL,
        type TEXT NOT NULL,
        currency TEXT NOT NULL DEFAULT 'INR',
        currentBalance INTEGER NOT NULL DEFAULT 0,
        maskNumber TEXT,
        institutionName TEXT,
        color TEXT,
        isActive INTEGER NOT NULL DEFAULT 1
      );

      CREATE TABLE IF NOT EXISTS categories (
        id TEXT PRIMARY KEY NOT NULL,
        name TEXT NOT NULL,
        iconName TEXT NOT NULL,
        colorHex TEXT NOT NULL,
        bgClass TEXT NOT NULL,
        textClass TEXT NOT NULL,
        isIncome INTEGER NOT NULL DEFAULT 0,
        isDefault INTEGER NOT NULL DEFAULT 0,
        categoryType TEXT
      );

      CREATE TABLE IF NOT EXISTS transactions (
        id TEXT PRIMARY KEY NOT NULL,
        accountId TEXT NOT NULL,
        categoryId TEXT NOT NULL,
        type TEXT NOT NULL,
        amount INTEGER NOT NULL,
        currency TEXT NOT NULL DEFAULT 'INR',
        merchantName TEXT NOT NULL,
        date TEXT NOT NULL,
        source TEXT NOT NULL DEFAULT 'MANUAL',
        notes TEXT,
        isSplit INTEGER DEFAULT 0,
        rawSmsText TEXT,
        createdAt INTEGER NOT NULL,
        updatedAt INTEGER NOT NULL,
        FOREIGN KEY (accountId) REFERENCES accounts(id) ON DELETE CASCADE,
        FOREIGN KEY (categoryId) REFERENCES categories(id) ON DELETE RESTRICT
      );

      CREATE TABLE IF NOT EXISTS budgets (
        id TEXT PRIMARY KEY NOT NULL,
        categoryId TEXT NOT NULL,
        limitAmount INTEGER NOT NULL,
        period TEXT NOT NULL DEFAULT 'MONTHLY',
        alertThresholdPercent INTEGER NOT NULL DEFAULT 80,
        FOREIGN KEY (categoryId) REFERENCES categories(id) ON DELETE CASCADE
      );

      CREATE TABLE IF NOT EXISTS profiles (
        id TEXT PRIMARY KEY NOT NULL,
        name TEXT NOT NULL,
        email TEXT NOT NULL,
        phone TEXT,
        currency TEXT NOT NULL DEFAULT 'INR',
        currencySymbol TEXT NOT NULL DEFAULT '₹',
        monthlyIncome INTEGER NOT NULL DEFAULT 0,
        primaryGoal TEXT NOT NULL DEFAULT 'EMERGENCY_FUND',
        employmentType TEXT NOT NULL DEFAULT 'SALARIED',
        savingsTargetPercent INTEGER NOT NULL DEFAULT 20,
        budgetStartDay INTEGER NOT NULL DEFAULT 1,
        onboardingCompleted INTEGER NOT NULL DEFAULT 0,
        createdAt TEXT NOT NULL,
        updatedAt TEXT NOT NULL
      );

      CREATE INDEX IF NOT EXISTS idx_tx_date ON transactions(date);
      CREATE INDEX IF NOT EXISTS idx_tx_category ON transactions(categoryId);
      CREATE INDEX IF NOT EXISTS idx_tx_account ON transactions(accountId);
      CREATE INDEX IF NOT EXISTS idx_tx_type ON transactions(type);
    `);

    // Ensure categoryType column exists for existing databases
    try {
      await this.db.execAsync(`ALTER TABLE categories ADD COLUMN categoryType TEXT;`);
    } catch {
      // Column already exists
    }

    // Backfill standard categoryType for default categories if unassigned
    try {
      await this.db.runAsync(
        `UPDATE categories SET categoryType = 'WANT' WHERE id IN ('cat_dining', 'cat_entertainment', 'cat_shopping') AND (categoryType IS NULL OR categoryType = '');`
      );
      await this.db.runAsync(
        `UPDATE categories SET categoryType = 'NEED' WHERE id IN ('cat_groceries', 'cat_fuel', 'cat_bills') AND (categoryType IS NULL OR categoryType = '');`
      );
    } catch {
      // Fallback
    }
  }

  async getSummary(): Promise<FinanceSummary> {
    if (!this.db) {
      let spent = 0;
      let income = 0;
      inMemoryTransactions.forEach((t) => {
        if (t.type === 'EXPENSE') spent += t.amount;
        if (t.type === 'INCOME') income += t.amount;
      });
      const limit = 5000000;
      return {
        totalBalance: 14285000,
        monthlyIncome: income > 0 ? income : 8500000,
        monthlySpent: spent > 0 ? spent : 3245000,
        monthlyBudgetLimit: limit,
        monthlyBudgetSpent: spent,
        budgetUsedPercent: Math.round((spent / limit) * 100),
        budgetRemaining: Math.max(0, limit - spent),
      };
    }

    const balanceRes = await this.db.getFirstAsync(
      'SELECT SUM(currentBalance) as total FROM accounts WHERE isActive = 1'
    );
    const totalBalance = balanceRes?.total || 0;

    const now = new Date();
    const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1).toISOString();
    const endOfMonth = new Date(now.getFullYear(), now.getMonth() + 1, 0, 23, 59, 59).toISOString();

    const spentRes = await this.db.getFirstAsync(
      "SELECT SUM(amount) as spent FROM transactions WHERE type = 'EXPENSE' AND date >= ? AND date <= ?",
      [startOfMonth, endOfMonth]
    );
    const monthlySpent = spentRes?.spent || 0;

    const incomeRes = await this.db.getFirstAsync(
      "SELECT SUM(amount) as income FROM transactions WHERE type = 'INCOME' AND date >= ? AND date <= ?",
      [startOfMonth, endOfMonth]
    );
    const monthlyIncome = incomeRes?.income || 0;

    const budgetRes = await this.db.getFirstAsync(
      'SELECT SUM(limitAmount) as totalLimit FROM budgets'
    );
    const monthlyBudgetLimit = budgetRes?.totalLimit || 0;

    const usedPct = monthlyBudgetLimit > 0 ? Math.min(100, Math.round((monthlySpent / monthlyBudgetLimit) * 100)) : 0;
    const remaining = Math.max(0, monthlyBudgetLimit - monthlySpent);

    return {
      totalBalance,
      monthlyIncome,
      monthlySpent,
      monthlyBudgetLimit,
      monthlyBudgetSpent: monthlySpent,
      budgetUsedPercent: usedPct,
      budgetRemaining: remaining,
    };
  }

  async getTransactions(filter?: TransactionFilter): Promise<Transaction[]> {
    if (!this.db) {
      let result = [...inMemoryTransactions];
      if (filter?.type) result = result.filter((t) => t.type === filter.type);
      if (filter?.categoryId) result = result.filter((t) => t.categoryId === filter.categoryId);
      if (filter?.source) result = result.filter((t) => t.source === filter.source);
      if (filter?.query) {
        const q = filter.query.toLowerCase();
        result = result.filter(
          (t) =>
            t.merchantName.toLowerCase().includes(q) ||
            (t.notes ? t.notes.toLowerCase().includes(q) : false)
        );
      }
      result.sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
      if (filter?.limit) result = result.slice(0, filter.limit);
      return result;
    }
    let query = 'SELECT * FROM transactions WHERE 1=1';
    const params: any[] = [];

    if (filter?.type) {
      query += ' AND type = ?';
      params.push(filter.type);
    }
    if (filter?.categoryId) {
      query += ' AND categoryId = ?';
      params.push(filter.categoryId);
    }
    if (filter?.source) {
      query += ' AND source = ?';
      params.push(filter.source);
    }
    if (filter?.query) {
      query += ' AND (LOWER(merchantName) LIKE ? OR LOWER(notes) LIKE ?)';
      const q = `%${filter.query.toLowerCase()}%`;
      params.push(q, q);
    }

    query += ' ORDER BY date DESC';

    if (filter?.limit) {
      query += ' LIMIT ?';
      params.push(filter.limit);
    }

    return await this.db.getAllAsync(query, params);
  }

  async getTransactionById(id: string): Promise<Transaction | null> {
    if (!this.db) {
      return inMemoryTransactions.find((t) => t.id === id) || null;
    }
    return await this.db.getFirstAsync('SELECT * FROM transactions WHERE id = ?', [id]);
  }

  async addTransaction(
    tx: Omit<Transaction, 'id' | 'createdAt' | 'updatedAt'>
  ): Promise<Transaction> {
    const id = `tx_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`;
    const now = Date.now();
    const created: Transaction = {
      ...tx,
      id,
      createdAt: now,
      updatedAt: now,
    };

    if (!this.db) {
      inMemoryTransactions.unshift(created);
      return created;
    }

    await this.db.runAsync(
      `INSERT INTO transactions (id, accountId, categoryId, type, amount, currency, merchantName, date, source, notes, isSplit, rawSmsText, createdAt, updatedAt)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        created.id,
        created.accountId,
        created.categoryId,
        created.type,
        created.amount,
        created.currency || 'INR',
        created.merchantName,
        created.date,
        created.source || 'MANUAL',
        created.notes || null,
        created.isSplit ? 1 : 0,
        created.rawSmsText || null,
        created.createdAt,
        created.updatedAt,
      ]
    );
    if (created.type === 'EXPENSE') {
      await this.db.runAsync('UPDATE accounts SET currentBalance = currentBalance - ? WHERE id = ?', [created.amount, created.accountId]);
    } else if (created.type === 'INCOME') {
      await this.db.runAsync('UPDATE accounts SET currentBalance = currentBalance + ? WHERE id = ?', [created.amount, created.accountId]);
    }

    return created;
  }

  async updateTransaction(
    id: string,
    updates: Partial<Transaction>
  ): Promise<Transaction> {
    const existing = await this.getTransactionById(id);
    if (!existing) throw new Error('Transaction not found');

    const updated: Transaction = {
      ...existing,
      ...updates,
      updatedAt: Date.now(),
    };

    if (!this.db) {
      inMemoryTransactions = inMemoryTransactions.map((t) => (t.id === id ? updated : t));
      return updated;
    }

    await this.db.runAsync(
      `UPDATE transactions SET accountId=?, categoryId=?, type=?, amount=?, currency=?, merchantName=?, date=?, notes=?, updatedAt=? WHERE id=?`,
      [
        updated.accountId,
        updated.categoryId,
        updated.type,
        updated.amount,
        updated.currency,
        updated.merchantName,
        updated.date,
        updated.notes || null,
        updated.updatedAt,
        id,
      ]
    );

    return updated;
  }

  async deleteTransaction(id: string): Promise<boolean> {
    if (!this.db) {
      inMemoryTransactions = inMemoryTransactions.filter((t) => t.id !== id);
      return true;
    }
    const tx = await this.getTransactionById(id);
    if (tx) {
      if (tx.type === 'EXPENSE') {
        await this.db.runAsync('UPDATE accounts SET currentBalance = currentBalance + ? WHERE id = ?', [tx.amount, tx.accountId]);
      } else if (tx.type === 'INCOME') {
        await this.db.runAsync('UPDATE accounts SET currentBalance = currentBalance - ? WHERE id = ?', [tx.amount, tx.accountId]);
      }
    }
    const result = await this.db.runAsync('DELETE FROM transactions WHERE id = ?', [id]);
    return result.changes > 0;
  }

  async getAccounts(): Promise<Account[]> {
    if (!this.db) return [...inMemoryAccounts];
    return await this.db.getAllAsync('SELECT * FROM accounts WHERE isActive = 1');
  }

  async addAccount(account: Omit<Account, 'id'>): Promise<Account> {
    const id = `acc_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`;
    const created: Account = { ...account, id };
    if (!this.db) {
      inMemoryAccounts.push(created);
      return created;
    }

    await this.db.runAsync(
      `INSERT INTO accounts (id, name, type, currency, currentBalance, maskNumber, institutionName, color, isActive) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1)`,
      [
        created.id,
        created.name,
        created.type,
        created.currency || 'INR',
        created.currentBalance,
        created.maskNumber || null,
        created.institutionName || null,
        created.color || null,
      ]
    );
    return created;
  }

  async deleteAccount(id: string): Promise<boolean> {
    if (!this.db) {
      inMemoryAccounts = inMemoryAccounts.filter((a) => a.id !== id);
      return true;
    }
    const result = await this.db.runAsync('UPDATE accounts SET isActive = 0 WHERE id = ?', [id]);
    return result.changes > 0;
  }

  async getCategories(): Promise<Category[]> {
    if (!this.db) return [...inMemoryCategories];
    return await this.db.getAllAsync('SELECT * FROM categories');
  }

  async addCategory(category: Omit<Category, 'id'>): Promise<Category> {
    const id = `cat_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`;
    const created: Category = { ...category, id };
    if (!this.db) {
      inMemoryCategories.push(created);
      return created;
    }

    await this.db.runAsync(
      `INSERT INTO categories (id, name, iconName, colorHex, bgClass, textClass, isIncome, isDefault, categoryType) VALUES (?, ?, ?, ?, ?, ?, ?, 0, ?)`,
      [
        created.id,
        created.name,
        created.iconName,
        created.colorHex,
        created.bgClass,
        created.textClass,
        created.isIncome ? 1 : 0,
        created.categoryType || null,
      ]
    );
    return created;
  }

  async updateCategory(id: string, updates: Partial<Category>): Promise<Category> {
    const existingList = await this.getCategories();
    const existing = existingList.find((c) => c.id === id);
    if (!existing) throw new Error('Category not found');
    const updated = { ...existing, ...updates };
    if (!this.db) {
      inMemoryCategories = inMemoryCategories.map((c) => (c.id === id ? updated : c));
      return updated;
    }

    await this.db.runAsync(
      `UPDATE categories SET name=?, iconName=?, colorHex=?, bgClass=?, textClass=?, isIncome=?, categoryType=? WHERE id=?`,
      [
        updated.name,
        updated.iconName,
        updated.colorHex,
        updated.bgClass,
        updated.textClass,
        updated.isIncome ? 1 : 0,
        updated.categoryType || null,
        id,
      ]
    );
    return updated;
  }

  async deleteCategory(id: string): Promise<boolean> {
    if (!this.db) {
      inMemoryCategories = inMemoryCategories.filter((c) => c.id !== id);
      return true;
    }
    const result = await this.db.runAsync('DELETE FROM categories WHERE id = ? AND isDefault = 0', [id]);
    return result.changes > 0;
  }

  async getBudgets(): Promise<Budget[]> {
    if (!this.db) return [...inMemoryBudgets];
    return await this.db.getAllAsync('SELECT * FROM budgets');
  }

  async setCategoryBudget(categoryId: string, limitAmount: number): Promise<Budget | null> {
    const id = `bgt_${categoryId}`;
    const budget: Budget = {
      id,
      categoryId,
      limitAmount,
      period: 'MONTHLY',
      alertThresholdPercent: 80,
    };
    if (!this.db) {
      const idx = inMemoryBudgets.findIndex((b) => b.categoryId === categoryId);
      if (idx !== -1) {
        inMemoryBudgets[idx] = budget;
      } else {
        inMemoryBudgets.push(budget);
      }
      return budget;
    }

    await this.db.runAsync(
      `INSERT INTO budgets (id, categoryId, limitAmount, period, alertThresholdPercent) VALUES (?, ?, ?, 'MONTHLY', 80)
       ON CONFLICT(id) DO UPDATE SET limitAmount=excluded.limitAmount`,
      [id, categoryId, limitAmount]
    );
    return budget;
  }

  async getProfile(): Promise<UserProfile> {
    if (this.db) {
      const p = await this.db.getFirstAsync('SELECT * FROM profiles LIMIT 1');
      if (p) return p;
    }
    return {
      id: 'usr_default',
      name: 'Alex Morgan',
      email: 'alex.morgan@example.com',
      currency: 'INR',
      currencySymbol: '₹',
      monthlyIncome: 8500000,
      primaryGoal: 'EMERGENCY_FUND',
      employmentType: 'SALARIED',
      savingsTargetPercent: 20,
      budgetStartDay: 1,
      onboardingCompleted: true,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
  }

  async updateProfile(updates: Partial<UserProfile>): Promise<UserProfile> {
    const existing = await this.getProfile();
    const updated = { ...existing, ...updates, updatedAt: new Date().toISOString() };
    if (!this.db) {
      return updated;
    }

    await this.db.runAsync(
      `INSERT INTO profiles (id, name, email, phone, currency, currencySymbol, monthlyIncome, primaryGoal, employmentType, savingsTargetPercent, budgetStartDay, onboardingCompleted, createdAt, updatedAt)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(id) DO UPDATE SET name=excluded.name, email=excluded.email, phone=excluded.phone, currency=excluded.currency, currencySymbol=excluded.currencySymbol, monthlyIncome=excluded.monthlyIncome, primaryGoal=excluded.primaryGoal, employmentType=excluded.employmentType, savingsTargetPercent=excluded.savingsTargetPercent, budgetStartDay=excluded.budgetStartDay, onboardingCompleted=excluded.onboardingCompleted, updatedAt=excluded.updatedAt`,
      [
        updated.id,
        updated.name,
        updated.email,
        updated.phone || null,
        updated.currency,
        updated.currencySymbol,
        updated.monthlyIncome,
        updated.primaryGoal,
        updated.employmentType,
        updated.savingsTargetPercent,
        updated.budgetStartDay,
        updated.onboardingCompleted ? 1 : 0,
        updated.createdAt,
        updated.updatedAt,
      ]
    );
    return updated;
  }
}
