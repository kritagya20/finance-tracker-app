import {
  Account,
  Budget,
  Category,
  FinanceSummary,
  PeerSplitStatus,
  RecurringSeriesDetail,
  RecurringSeriesWithStats,
  SplitContact,
  Transaction,
  UserProfile,
} from '@/domain/models/types';
import { DEFAULT_CATEGORIES } from '@/domain/engine/categories';
import {
  computeContactLedgers,
  computeLiquidBankBalance,
  computeTotalCreditCardDues,
  findMatchingExpenseForRefund,
  getEffectiveExpenseAmount,
  getEffectiveIncomeAmount,
  getTransactionPeerSplits,
  planFifoSettlement,
} from '@/domain/engine/splitUtils';
import { formatCurrency } from '@/domain/engine/moneyUtils';
import { parseBankSms } from '@/domain/parsers/smsParser';
import {
  CreateRecurringSeriesPayload,
  IFinanceRepository,
  SettleContactPayload,
  TransactionFeedFilter,
  TransactionFeedPage,
  TransactionFilter,
  UpdateRecurringSeriesPayload,
} from './contracts/IFinanceRepository';
import { paginateTransactionsLocally } from '@/domain/engine/feedUtils';
import { NotificationService } from './NotificationService';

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
    isBalanceCalibrated: true,
    lastReconciledAt: nowMs - oneDay * 2,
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
    isBalanceCalibrated: true,
    lastReconciledAt: nowMs - oneDay * 4,
  },
  {
    id: 'acc_cash',
    name: 'Cash Wallet',
    type: 'CASH',
    currency: 'INR',
    currentBalance: 1240000,
    isActive: true,
    isBalanceCalibrated: true,
    lastReconciledAt: nowMs - oneDay * 7,
  },
  {
    id: 'acc_axis',
    name: 'Axis Bank',
    type: 'CREDIT_CARD',
    currency: 'INR',
    currentBalance: 0,
    maskNumber: '1094',
    institutionName: 'Axis Bank',
    isActive: true,
    isBalanceCalibrated: true,
    lastReconciledAt: nowMs - oneDay * 10,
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

const FALLBACK_SPLIT_CONTACTS: SplitContact[] = [
  {
    id: 'contact_flatmate',
    name: 'Flatmate',
    isDefaultFlatmate: true,
    createdAt: nowMs - oneDay * 15,
  },
];

let inMemoryTransactions = [...FALLBACK_TRANSACTIONS];
let inMemoryAccounts = [...FALLBACK_ACCOUNTS];
let inMemoryCategories = [...DEFAULT_CATEGORIES];
let inMemoryBudgets = [...FALLBACK_BUDGETS];
let inMemorySplitContacts = [...FALLBACK_SPLIT_CONTACTS];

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
        creditLimit INTEGER,
        availableCreditLimit INTEGER,
        maskNumber TEXT,
        institutionName TEXT,
        color TEXT,
        isActive INTEGER NOT NULL DEFAULT 1,
        initialBalance INTEGER,
        isBalanceCalibrated INTEGER NOT NULL DEFAULT 1,
        lastReconciledAt INTEGER,
        reconciliationNotes TEXT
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
        destinationAccountId TEXT,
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
        smsReferenceId TEXT,
        personalShareAmount INTEGER,
        paidByContactId TEXT,
        peerSplitJson TEXT,
        isSettlement INTEGER DEFAULT 0,
        settlementContactId TEXT,
        isRefund INTEGER DEFAULT 0,
        linkedTransactionId TEXT,
        refundedAmount INTEGER DEFAULT 0,
        editHistoryJson TEXT,
        createdAt INTEGER NOT NULL,
        updatedAt INTEGER NOT NULL,
        FOREIGN KEY (accountId) REFERENCES accounts(id) ON DELETE CASCADE,
        FOREIGN KEY (destinationAccountId) REFERENCES accounts(id) ON DELETE SET NULL,
        FOREIGN KEY (categoryId) REFERENCES categories(id) ON DELETE RESTRICT
      );

      CREATE TABLE IF NOT EXISTS split_contacts (
        id TEXT PRIMARY KEY NOT NULL,
        name TEXT NOT NULL,
        phone TEXT,
        isDefaultFlatmate INTEGER NOT NULL DEFAULT 0,
        createdAt INTEGER NOT NULL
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

    // Ensure account calibration & credit limit columns exist for existing databases
    const accountMigrations = [
      'ALTER TABLE accounts ADD COLUMN isBalanceCalibrated INTEGER DEFAULT 1;',
      'ALTER TABLE accounts ADD COLUMN lastReconciledAt INTEGER;',
      'ALTER TABLE accounts ADD COLUMN reconciliationNotes TEXT;',
      'ALTER TABLE accounts ADD COLUMN initialBalance INTEGER;',
      'ALTER TABLE accounts ADD COLUMN creditLimit INTEGER;',
      'ALTER TABLE accounts ADD COLUMN availableCreditLimit INTEGER;',
    ];
    for (const ddl of accountMigrations) {
      try {
        await this.db.execAsync(ddl);
      } catch { }
    }

    // Ensure categoryType column exists for existing databases
    try {
      await this.db.execAsync(`ALTER TABLE categories ADD COLUMN categoryType TEXT;`);
    } catch {
      // Column already exists
    }

    // Ensure peer-split, refund, audit & SMS dedup columns exist for existing databases
    const txMigrations = [
      'ALTER TABLE transactions ADD COLUMN destinationAccountId TEXT;',
      'ALTER TABLE transactions ADD COLUMN personalShareAmount INTEGER;',
      'ALTER TABLE transactions ADD COLUMN paidByContactId TEXT;',
      'ALTER TABLE transactions ADD COLUMN peerSplitJson TEXT;',
      'ALTER TABLE transactions ADD COLUMN isSettlement INTEGER DEFAULT 0;',
      'ALTER TABLE transactions ADD COLUMN settlementContactId TEXT;',
      'ALTER TABLE transactions ADD COLUMN smsReferenceId TEXT;',
      'ALTER TABLE transactions ADD COLUMN isRefund INTEGER DEFAULT 0;',
      'ALTER TABLE transactions ADD COLUMN linkedTransactionId TEXT;',
      'ALTER TABLE transactions ADD COLUMN refundedAmount INTEGER DEFAULT 0;',
      'ALTER TABLE transactions ADD COLUMN editHistoryJson TEXT;',
    ];
    for (const ddl of txMigrations) {
      try {
        await this.db.execAsync(ddl);
      } catch {
        // Column already exists
      }
    }

    // Seed default registered accounts if empty
    try {
      const countRes: any = await this.db.getFirstAsync('SELECT COUNT(*) as count FROM accounts');
      if (!countRes || countRes.count === 0) {
        for (const acc of FALLBACK_ACCOUNTS) {
          await this.db.runAsync(
            `INSERT INTO accounts (id, name, type, currency, currentBalance, maskNumber, institutionName, isActive, isBalanceCalibrated, lastReconciledAt)
             VALUES (?, ?, ?, ?, ?, ?, ?, 1, 1, ?)`,
            [acc.id, acc.name, acc.type, acc.currency, acc.currentBalance, acc.maskNumber || null, acc.institutionName || null, acc.lastReconciledAt || null]
          );
        }
      }
    } catch {
      // Fallback
    }

    // Seed default flatmate split contact if empty
    try {
      const contactCount: any = await this.db.getFirstAsync('SELECT COUNT(*) as count FROM split_contacts');
      if (!contactCount || contactCount.count === 0) {
        for (const c of FALLBACK_SPLIT_CONTACTS) {
          await this.db.runAsync(
            `INSERT INTO split_contacts (id, name, phone, isDefaultFlatmate, createdAt) VALUES (?, ?, ?, ?, ?)`,
            [c.id, c.name, c.phone || null, c.isDefaultFlatmate ? 1 : 0, c.createdAt]
          );
        }
      }
    } catch {
      // Fallback
    }
  }

  private serializePeerSplits(tx: Partial<Transaction>): string | null {
    if (tx.peerSplits && tx.peerSplits.length > 0) {
      return JSON.stringify(tx.peerSplits);
    }
    if (tx.peerSplit) {
      return JSON.stringify(tx.peerSplit);
    }
    return null;
  }

  private mapTransactionRow = (row: any): Transaction => {
    let peerSplit = row.peerSplit;
    let peerSplits = row.peerSplits;
    if (row.peerSplitJson) {
      try {
        const parsed = JSON.parse(row.peerSplitJson);
        if (Array.isArray(parsed)) {
          peerSplits = parsed;
          peerSplit = parsed[0];
        } else if (parsed && typeof parsed === 'object') {
          peerSplit = parsed;
          peerSplits = [parsed];
        }
      } catch {
        peerSplit = undefined;
        peerSplits = undefined;
      }
    }
    let editHistory = row.editHistory;
    if (row.editHistoryJson) {
      try {
        const parsedLogs = JSON.parse(row.editHistoryJson);
        if (Array.isArray(parsedLogs)) {
          editHistory = parsedLogs;
        }
      } catch {
        editHistory = undefined;
      }
    }
    return {
      ...row,
      isSplit: Boolean(row.isSplit),
      isSettlement: Boolean(row.isSettlement),
      isRefund: Boolean(row.isRefund),
      refundedAmount:
        row.refundedAmount !== null && row.refundedAmount !== undefined
          ? Number(row.refundedAmount)
          : undefined,
      smsReferenceId: row.smsReferenceId || undefined,
      linkedTransactionId: row.linkedTransactionId || undefined,
      personalShareAmount:
        row.personalShareAmount !== null && row.personalShareAmount !== undefined
          ? Number(row.personalShareAmount)
          : undefined,
      paidByContactId: row.paidByContactId || undefined,
      settlementContactId: row.settlementContactId || undefined,
      peerSplit: peerSplit || undefined,
      peerSplits: peerSplits || undefined,
      editHistory: editHistory || undefined,
    };
  };

  async getSummary(): Promise<FinanceSummary> {
    if (!this.db) {
      let spent = 0;
      let income = 0;
      inMemoryTransactions.forEach((t) => {
        if (t.type === 'EXPENSE') spent += getEffectiveExpenseAmount(t);
        if (t.type === 'INCOME') income += getEffectiveIncomeAmount(t);
      });
      const ledgers = computeContactLedgers(inMemoryTransactions, inMemorySplitContacts);
      const totalOwedToYou = ledgers.reduce((sum, l) => sum + (l.netBalance > 0 ? l.netBalance : 0), 0);
      const totalYouOwe = ledgers.reduce((sum, l) => sum + (l.netBalance < 0 ? Math.abs(l.netBalance) : 0), 0);
      const limit = 5000000;
      const activeAccounts = inMemoryAccounts.filter((a) => a.isActive);
      const calibratedAccounts = activeAccounts.filter((a) => a.isBalanceCalibrated !== false);
      const calibratedCount = calibratedAccounts.length;
      const uncalibratedCount = activeAccounts.length - calibratedCount;
      const isBalanceCalibrated = calibratedCount > 0;
      const totalBalance = computeLiquidBankBalance(activeAccounts);
      const totalCreditCardDues = computeTotalCreditCardDues(activeAccounts);

      return {
        totalBalance: isBalanceCalibrated ? totalBalance : 0,
        monthlyIncome: income > 0 ? income : 8500000,
        monthlySpent: spent > 0 ? spent : 3245000,
        monthlyBudgetLimit: limit,
        monthlyBudgetSpent: spent,
        budgetUsedPercent: Math.round((spent / limit) * 100),
        budgetRemaining: Math.max(0, limit - spent),
        isBalanceCalibrated,
        hasUncalibratedAccounts: uncalibratedCount > 0,
        calibratedAccountsCount: calibratedCount,
        uncalibratedAccountsCount: uncalibratedCount,
        totalOwedToYou,
        totalYouOwe,
        totalCreditCardDues,
      };
    }

    const accountsRes = await this.db.getAllAsync(
      'SELECT type, currentBalance, isBalanceCalibrated, isActive FROM accounts WHERE isActive = 1'
    );
    const activeAccounts: Account[] = (accountsRes || []).map((a: any) => ({
      ...a,
      isActive: true,
      isBalanceCalibrated: a.isBalanceCalibrated === 1 || a.isBalanceCalibrated === true,
      currentBalance: Number(a.currentBalance) || 0,
    }));
    const calibratedAccounts = activeAccounts.filter((a) => a.isBalanceCalibrated !== false);
    const calibratedCount = calibratedAccounts.length;
    const uncalibratedCount = activeAccounts.length - calibratedCount;
    const isBalanceCalibrated = calibratedCount > 0;
    const totalBalance = computeLiquidBankBalance(activeAccounts);
    const totalCreditCardDues = computeTotalCreditCardDues(activeAccounts);

    const now = new Date();
    const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1).toISOString();
    const endOfMonth = new Date(now.getFullYear(), now.getMonth() + 1, 0, 23, 59, 59).toISOString();

    const spentRes = await this.db.getFirstAsync(
      "SELECT SUM(MAX(0, COALESCE(personalShareAmount, amount) - COALESCE(refundedAmount, 0))) as spent FROM transactions WHERE type = 'EXPENSE' AND COALESCE(isSettlement, 0) = 0 AND COALESCE(isRefund, 0) = 0 AND date >= ? AND date <= ?",
      [startOfMonth, endOfMonth]
    );
    const monthlySpent = spentRes?.spent || 0;

    const incomeRes = await this.db.getFirstAsync(
      "SELECT SUM(amount) as income FROM transactions WHERE type = 'INCOME' AND COALESCE(isSettlement, 0) = 0 AND COALESCE(isRefund, 0) = 0 AND date >= ? AND date <= ?",
      [startOfMonth, endOfMonth]
    );
    const monthlyIncome = incomeRes?.income || 0;

    const budgetRes = await this.db.getFirstAsync(
      'SELECT SUM(limitAmount) as totalLimit FROM budgets'
    );
    const monthlyBudgetLimit = budgetRes?.totalLimit || 0;

    const [splitRows, splitContacts] = await Promise.all([
      this.db.getAllAsync('SELECT * FROM transactions WHERE peerSplitJson IS NOT NULL'),
      this.getSplitContacts(),
    ]);
    const hydratedSplitTxs = (splitRows || []).map(this.mapTransactionRow);
    const ledgers = computeContactLedgers(hydratedSplitTxs, splitContacts);
    const totalOwedToYou = ledgers.reduce((sum, l) => sum + (l.netBalance > 0 ? l.netBalance : 0), 0);
    const totalYouOwe = ledgers.reduce((sum, l) => sum + (l.netBalance < 0 ? Math.abs(l.netBalance) : 0), 0);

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
      isBalanceCalibrated,
      hasUncalibratedAccounts: uncalibratedCount > 0,
      calibratedAccountsCount: calibratedCount,
      uncalibratedAccountsCount: uncalibratedCount,
      totalOwedToYou,
      totalYouOwe,
      totalCreditCardDues,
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

    const rows: any[] = await this.db.getAllAsync(query, params);
    return (rows || []).map(this.mapTransactionRow);
  }

  async getTransactionsPage(filter?: TransactionFeedFilter): Promise<TransactionFeedPage> {
    const all = await this.getTransactions();
    return paginateTransactionsLocally(all, filter);
  }

  async getTransactionById(id: string): Promise<Transaction | null> {
    if (!this.db) {
      return inMemoryTransactions.find((t) => t.id === id) || null;
    }
    const row = await this.db.getFirstAsync('SELECT * FROM transactions WHERE id = ?', [id]);
    return row ? this.mapTransactionRow(row) : null;
  }

  async addTransaction(
    tx: Omit<Transaction, 'id' | 'createdAt' | 'updatedAt'>
  ): Promise<Transaction> {
    const id = `tx_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`;
    const now = Date.now();
    const parsed = tx.rawSmsText ? parseBankSms(tx.rawSmsText) : null;

    const created: Transaction = {
      ...tx,
      id,
      smsReferenceId: tx.smsReferenceId || parsed?.smsReferenceId,
      isRefund: tx.isRefund || parsed?.isRefund || undefined,
      createdAt: now,
      updatedAt: now,
    };

    // Promote SMS-ingested credit card bill payments / ATM withdrawals / self-transfers cleanly to TRANSFER
    if (
      created.source === 'AUTO_SMS' &&
      parsed?.success &&
      (parsed.isCreditCardBillPayment || parsed.isAtmWithdrawal || parsed.isSelfTransfer)
    ) {
      created.type = 'TRANSFER';
      if (!created.categoryId || created.categoryId === 'cat_other' || created.categoryId === 'cat_bills') {
        created.categoryId = 'cat_transfer';
      }
    }

    // 1. SMS reference deduplication (both in-memory and SQLite)
    if (created.smsReferenceId) {
      if (!this.db) {
        const dup = inMemoryTransactions.find((t) => t.smsReferenceId === created.smsReferenceId);
        if (dup) return dup;
      } else {
        const dupRow = await this.db.getFirstAsync(
          'SELECT * FROM transactions WHERE smsReferenceId = ?',
          [created.smsReferenceId]
        );
        if (dupRow) return this.mapTransactionRow(dupRow);
      }
    }

    const existingAccounts = await this.getAccounts();
    const existingTxs = await this.getTransactions();

    // 2. Two-leg credit-card bill confirmation deduplication:
    // If bank debit TRANSFER already logged bill payment within ±72h, enrich it instead of double-counting.
    if (parsed?.success && parsed.isCreditCardBillPayment && parsed.detectedAccountType === 'CREDIT_CARD') {
      const cardAcc = existingAccounts.find(
        (a) => a.type === 'CREDIT_CARD' && (!parsed.accountMask || a.maskNumber === parsed.accountMask)
      );
      if (cardAcc && parsed.availableCreditLimit !== undefined) {
        await this.updateAccount(cardAcc.id, { availableCreditLimit: parsed.availableCreditLimit });
      }
      const createdMs = new Date(created.date).getTime();
      const windowMs = 72 * 60 * 60 * 1000;
      const matchingTransfer = existingTxs.find((t) => {
        if (t.type !== 'TRANSFER' || t.amount !== created.amount) return false;
        const dt = Math.abs(new Date(t.date).getTime() - createdMs);
        if (!isNaN(dt) && dt > windowMs) return false;
        if (cardAcc && t.destinationAccountId === cardAcc.id) return true;
        return t.merchantName.toLowerCase().includes('credit card');
      });
      if (matchingTransfer) {
        const logs: Transaction['editHistory'] = [
          ...(matchingTransfer.editHistory || []),
          {
            timestamp: now,
            summary: `Confirmed by card bill receipt SMS (${formatCurrency(created.amount, created.currency, 'auto')})`,
          },
        ];
        return this.updateTransaction(matchingTransfer.id, {
          destinationAccountId: matchingTransfer.destinationAccountId || cardAcc?.id,
          editHistory: logs,
        });
      }
    }

    // 3. Account auto-detection / balance vs credit-limit isolation
    let smsCalibrated = false;
    if (parsed?.success && parsed.accountMask) {
      let matchingAcc = existingAccounts.find((a) => a.maskNumber === parsed.accountMask);
      if (!matchingAcc) {
        const instName = parsed.detectedInstitution || 'Bank';
        const accType = parsed.detectedAccountType || 'SAVINGS';
        const isCard = accType === 'CREDIT_CARD';
        const accName = `${instName} ${isCard ? 'Card' : 'Account'}`;
        // For CREDIT_CARD accounts, currentBalance tracks owed liability (0 initially), never Avl Lmt
        const initBal = !isCard && parsed.availableBalance !== undefined ? parsed.availableBalance : 0;
        const newAcc = await this.addAccount({
          name: accName,
          type: accType,
          currency: 'INR',
          currentBalance: initBal,
          initialBalance: initBal,
          creditLimit: isCard && parsed.availableCreditLimit !== undefined
            ? parsed.availableCreditLimit + (created.type === 'EXPENSE' ? created.amount : 0)
            : undefined,
          availableCreditLimit: isCard ? parsed.availableCreditLimit : undefined,
          isBalanceCalibrated: isCard || parsed.availableBalance !== undefined,
          maskNumber: parsed.accountMask,
          institutionName: instName,
          isActive: true,
          lastReconciledAt: (isCard || parsed.availableBalance !== undefined) ? now : undefined,
          reconciliationNotes: 'Auto-detected from SMS',
        });
        matchingAcc = newAcc;

        NotificationService.notifyNewPaymentAccount(
          newAcc.name,
          parsed.accountMask,
          accType,
          isCard ? parsed.availableCreditLimit : parsed.availableBalance
        ).catch(() => { });
      } else if (matchingAcc.type === 'CREDIT_CARD' && parsed.availableCreditLimit !== undefined) {
        await this.updateAccount(matchingAcc.id, {
          availableCreditLimit: parsed.availableCreditLimit,
        });
      }

      created.accountId = matchingAcc.id;

      // Sync Avl Bal directly ONLY on asset/bank accounts (never treat card Avl Lmt as bank cash)
      if (matchingAcc.type !== 'CREDIT_CARD' && parsed.availableBalance !== undefined) {
        await this.updateAccount(matchingAcc.id, {
          currentBalance: parsed.availableBalance,
          isBalanceCalibrated: true,
          lastReconciledAt: now,
          reconciliationNotes: 'Auto-synced from SMS',
        });
        smsCalibrated = true;
      }
    }

    // 4. Resolve TRANSFER destination account automatically for CC bill payments & ATM withdrawals
    if (created.type === 'TRANSFER' && !created.destinationAccountId) {
      if (parsed?.isCreditCardBillPayment) {
        const destCard = existingAccounts.find(
          (a) =>
            a.type === 'CREDIT_CARD' &&
            a.id !== created.accountId &&
            (!parsed.targetCardMask || a.maskNumber === parsed.targetCardMask)
        );
        if (destCard) created.destinationAccountId = destCard.id;
      } else if (parsed?.isAtmWithdrawal) {
        const cashAcc = existingAccounts.find((a) => a.type === 'CASH' && a.id !== created.accountId);
        if (cashAcc) created.destinationAccountId = cashAcc.id;
      }
    }

    // 5. Immutable Refund Linking: net-adjust original EXPENSE & record Timeline entry
    let linkedOrigUpdate: { id: string; refundedAmount: number; editHistory: NonNullable<Transaction['editHistory']> } | null = null;
    if (created.isRefund) {
      const targetOrig = created.linkedTransactionId
        ? existingTxs.find((t) => t.id === created.linkedTransactionId)
        : findMatchingExpenseForRefund(created, existingTxs);
      if (targetOrig) {
        created.linkedTransactionId = targetOrig.id;
        const origBase =
          typeof targetOrig.personalShareAmount === 'number' && targetOrig.personalShareAmount >= 0
            ? targetOrig.personalShareAmount
            : targetOrig.amount;
        const prevRefunded = targetOrig.refundedAmount || 0;
        const nextRefunded = Math.min(origBase, prevRefunded + created.amount);
        const formattedRefund = formatCurrency(created.amount, created.currency || 'INR', 'auto');
        const nextNet = Math.max(0, origBase - nextRefunded);
        const formattedNet = formatCurrency(nextNet, targetOrig.currency || 'INR', 'auto');
        linkedOrigUpdate = {
          id: targetOrig.id,
          refundedAmount: nextRefunded,
          editHistory: [
            ...(targetOrig.editHistory || []),
            {
              timestamp: now,
              summary: `Refund of ${formattedRefund} received — net spend adjusted to ${formattedNet}`,
              field: 'refundedAmount',
              previousValue: String(prevRefunded),
              newValue: String(nextRefunded),
            },
          ],
        };
      }
    }

    if (!this.db) {
      inMemoryTransactions.unshift(created);
      if (linkedOrigUpdate) {
        inMemoryTransactions = inMemoryTransactions.map((t) =>
          t.id === linkedOrigUpdate!.id
            ? {
              ...t,
              refundedAmount: linkedOrigUpdate!.refundedAmount,
              editHistory: linkedOrigUpdate!.editHistory,
              updatedAt: now,
            }
            : t
        );
      }
      if (!smsCalibrated) {
        await this.applyTransactionBalanceDelta(created, 1);
      }
      return created;
    }

    await this.db.runAsync(
      `INSERT INTO transactions (
        id, accountId, destinationAccountId, categoryId, type, amount, currency,
        merchantName, date, source, notes, isSplit, rawSmsText, smsReferenceId,
        personalShareAmount, paidByContactId, peerSplitJson, isSettlement, settlementContactId,
        isRefund, linkedTransactionId, refundedAmount, editHistoryJson,
        createdAt, updatedAt
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        created.id,
        created.accountId,
        created.destinationAccountId || null,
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
        created.smsReferenceId || null,
        created.personalShareAmount !== undefined ? created.personalShareAmount : null,
        created.paidByContactId || null,
        this.serializePeerSplits(created),
        created.isSettlement ? 1 : 0,
        created.settlementContactId || null,
        created.isRefund ? 1 : 0,
        created.linkedTransactionId || null,
        created.refundedAmount || 0,
        created.editHistory ? JSON.stringify(created.editHistory) : null,
        created.createdAt,
        created.updatedAt,
      ]
    );

    if (linkedOrigUpdate) {
      await this.db.runAsync(
        'UPDATE transactions SET refundedAmount = ?, editHistoryJson = ?, updatedAt = ? WHERE id = ?',
        [
          linkedOrigUpdate.refundedAmount,
          JSON.stringify(linkedOrigUpdate.editHistory),
          now,
          linkedOrigUpdate.id,
        ]
      );
    }

    if (!smsCalibrated) {
      await this.applyTransactionBalanceDelta(created, 1);
    }

    return created;
  }

  private async applyTransactionBalanceDelta(tx: Transaction, direction: 1 | -1): Promise<void> {
    // External payments covered by a flatmate never deduct from user's own bank/cash account
    if (tx.paidByContactId) return;

    const factor = direction;
    if (!this.db) {
      if (tx.type === 'EXPENSE') {
        const acc = inMemoryAccounts.find((a) => a.id === tx.accountId);
        if (acc) acc.currentBalance -= tx.amount * factor;
      } else if (tx.type === 'INCOME') {
        const acc = inMemoryAccounts.find((a) => a.id === tx.accountId);
        if (acc) acc.currentBalance += tx.amount * factor;
      } else if (tx.type === 'TRANSFER') {
        const fromAcc = inMemoryAccounts.find((a) => a.id === tx.accountId);
        if (fromAcc) fromAcc.currentBalance -= tx.amount * factor;
        if (tx.destinationAccountId) {
          const toAcc = inMemoryAccounts.find((a) => a.id === tx.destinationAccountId);
          if (toAcc) toAcc.currentBalance += tx.amount * factor;
        }
      }
      return;
    }

    if (tx.type === 'EXPENSE') {
      await this.db.runAsync('UPDATE accounts SET currentBalance = currentBalance - ? WHERE id = ?', [
        tx.amount * factor,
        tx.accountId,
      ]);
    } else if (tx.type === 'INCOME') {
      await this.db.runAsync('UPDATE accounts SET currentBalance = currentBalance + ? WHERE id = ?', [
        tx.amount * factor,
        tx.accountId,
      ]);
    } else if (tx.type === 'TRANSFER') {
      await this.db.runAsync('UPDATE accounts SET currentBalance = currentBalance - ? WHERE id = ?', [
        tx.amount * factor,
        tx.accountId,
      ]);
      if (tx.destinationAccountId) {
        await this.db.runAsync('UPDATE accounts SET currentBalance = currentBalance + ? WHERE id = ?', [
          tx.amount * factor,
          tx.destinationAccountId,
        ]);
      }
    }
  }

  private async recomputeContactSettlements(contactId: string, excludeTxId?: string): Promise<void> {
    const allTxs = await this.getTransactions();
    const contactSplits = allTxs.filter(
      (t) =>
        t.id !== excludeTxId &&
        getTransactionPeerSplits(t).some((s) => s.contactId === contactId)
    );
    const remainingSettlements = allTxs
      .filter((t) => t.isSettlement && t.settlementContactId === contactId && t.id !== excludeTxId)
      .sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime());

    // Reset only `contactId`'s allocations to OPEN before replaying remaining settlements
    let workingTxs: Transaction[] = contactSplits.map((tx) => {
      const nextSplits = getTransactionPeerSplits(tx).map((s) =>
        s.contactId === contactId
          ? {
            ...s,
            settledAmount: 0,
            status: (s.owedAmount > 0 ? 'OPEN' : 'SETTLED') as PeerSplitStatus,
            settledAt: undefined,
            settlementTxIds: [] as string[],
          }
          : s
      );
      return {
        ...tx,
        peerSplit: nextSplits[0],
        peerSplits: nextSplits,
      };
    });

    for (const sTx of remainingSettlements) {
      const plan = planFifoSettlement(workingTxs, contactId, sTx.amount, sTx.id, sTx.createdAt);
      const updMap = new Map(plan.updatedTransactions.map((u) => [u.id, u]));
      workingTxs = workingTxs.map((tx) => {
        const u = updMap.get(tx.id);
        return u ? { ...tx, peerSplit: u.peerSplit, peerSplits: u.peerSplits } : tx;
      });
    }

    if (!this.db) {
      const updMap = new Map(workingTxs.map((t) => [t.id, t]));
      inMemoryTransactions = inMemoryTransactions.map((t) => {
        const u = updMap.get(t.id);
        return u
          ? { ...t, peerSplit: u.peerSplit, peerSplits: u.peerSplits, updatedAt: Date.now() }
          : t;
      });
      return;
    }

    const now = Date.now();
    for (const tx of workingTxs) {
      await this.db.runAsync(
        'UPDATE transactions SET peerSplitJson = ?, updatedAt = ? WHERE id = ?',
        [this.serializePeerSplits(tx), now, tx.id]
      );
    }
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
      await this.applyTransactionBalanceDelta(existing, -1);
      await this.applyTransactionBalanceDelta(updated, 1);
      inMemoryTransactions = inMemoryTransactions.map((t) => (t.id === id ? updated : t));
      return updated;
    }

    await this.applyTransactionBalanceDelta(existing, -1);

    await this.db.runAsync(
      `UPDATE transactions SET
        accountId=?, destinationAccountId=?, categoryId=?, type=?, amount=?, currency=?,
        merchantName=?, date=?, notes=?, personalShareAmount=?, paidByContactId=?,
        peerSplitJson=?, isSettlement=?, settlementContactId=?,
        isRefund=?, linkedTransactionId=?, refundedAmount=?, editHistoryJson=?, updatedAt=?
       WHERE id=?`,
      [
        updated.accountId,
        updated.destinationAccountId || null,
        updated.categoryId,
        updated.type,
        updated.amount,
        updated.currency,
        updated.merchantName,
        updated.date,
        updated.notes || null,
        updated.personalShareAmount !== undefined ? updated.personalShareAmount : null,
        updated.paidByContactId || null,
        this.serializePeerSplits(updated),
        updated.isSettlement ? 1 : 0,
        updated.settlementContactId || null,
        updated.isRefund ? 1 : 0,
        updated.linkedTransactionId || null,
        updated.refundedAmount || 0,
        updated.editHistory ? JSON.stringify(updated.editHistory) : null,
        updated.updatedAt,
        id,
      ]
    );

    await this.applyTransactionBalanceDelta(updated, 1);

    return updated;
  }

  async deleteTransaction(id: string): Promise<boolean> {
    const tx = await this.getTransactionById(id);
    if (!tx) return false;

    await this.applyTransactionBalanceDelta(tx, -1);

    if (tx.isSettlement && tx.settlementContactId) {
      await this.recomputeContactSettlements(tx.settlementContactId, tx.id);
    }

    if (tx.isRefund && tx.linkedTransactionId) {
      const orig = await this.getTransactionById(tx.linkedTransactionId);
      if (orig) {
        const nextRefunded = Math.max(0, (orig.refundedAmount || 0) - tx.amount);
        await this.updateTransaction(orig.id, { refundedAmount: nextRefunded });
      }
    }

    if (!this.db) {
      inMemoryTransactions = inMemoryTransactions.filter((t) => t.id !== id);
      return true;
    }

    const result = await this.db.runAsync('DELETE FROM transactions WHERE id = ?', [id]);
    return result.changes > 0;
  }

  async getAccounts(): Promise<Account[]> {
    if (!this.db) return [...inMemoryAccounts];
    const rows: any[] = await this.db.getAllAsync('SELECT * FROM accounts WHERE isActive = 1');
    return rows.map((r) => ({
      ...r,
      isActive: Boolean(r.isActive),
      isBalanceCalibrated: r.isBalanceCalibrated === 1 || r.isBalanceCalibrated === true,
      lastReconciledAt: r.lastReconciledAt ? Number(r.lastReconciledAt) : undefined,
      creditLimit: r.creditLimit !== null && r.creditLimit !== undefined ? Number(r.creditLimit) : undefined,
      availableCreditLimit:
        r.availableCreditLimit !== null && r.availableCreditLimit !== undefined
          ? Number(r.availableCreditLimit)
          : undefined,
    }));
  }

  async addAccount(account: Omit<Account, 'id'>): Promise<Account> {
    const id = `acc_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`;
    const isCalibrated = account.isBalanceCalibrated !== undefined
      ? account.isBalanceCalibrated
      : (account.currentBalance !== undefined && account.currentBalance > 0);
    const created: Account = {
      ...account,
      id,
      isBalanceCalibrated: isCalibrated,
      lastReconciledAt: isCalibrated ? Date.now() : undefined,
    };
    if (!this.db) {
      inMemoryAccounts.push(created);
      return created;
    }

    await this.db.runAsync(
      `INSERT INTO accounts (id, name, type, currency, currentBalance, creditLimit, availableCreditLimit, maskNumber, institutionName, color, isActive, initialBalance, isBalanceCalibrated, lastReconciledAt, reconciliationNotes) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?, ?, ?)`,
      [
        created.id,
        created.name,
        created.type,
        created.currency || 'INR',
        created.currentBalance,
        created.creditLimit !== undefined ? created.creditLimit : null,
        created.availableCreditLimit !== undefined ? created.availableCreditLimit : null,
        created.maskNumber || null,
        created.institutionName || null,
        created.color || null,
        created.initialBalance !== undefined ? created.initialBalance : (isCalibrated ? created.currentBalance : null),
        created.isBalanceCalibrated ? 1 : 0,
        created.lastReconciledAt || null,
        created.reconciliationNotes || null,
      ]
    );
    return created;
  }

  async updateAccount(id: string, updates: Partial<Account>): Promise<Account> {
    if (!this.db) {
      const idx = inMemoryAccounts.findIndex((a) => a.id === id);
      if (idx === -1) throw new Error('Account not found');
      const updated: Account = { ...inMemoryAccounts[idx], ...updates };
      inMemoryAccounts[idx] = updated;
      return updated;
    }

    const existingList: Account[] = await this.getAccounts();
    const existing = existingList.find((a) => a.id === id);
    if (!existing) throw new Error('Account not found');

    const updated: Account = { ...existing, ...updates };
    await this.db.runAsync(
      `UPDATE accounts SET name=?, type=?, currency=?, currentBalance=?, creditLimit=?, availableCreditLimit=?, maskNumber=?, institutionName=?, color=?, isActive=?, initialBalance=?, isBalanceCalibrated=?, lastReconciledAt=?, reconciliationNotes=? WHERE id=?`,
      [
        updated.name,
        updated.type,
        updated.currency || 'INR',
        updated.currentBalance,
        updated.creditLimit !== undefined ? updated.creditLimit : null,
        updated.availableCreditLimit !== undefined ? updated.availableCreditLimit : null,
        updated.maskNumber || null,
        updated.institutionName || null,
        updated.color || null,
        updated.isActive ? 1 : 0,
        updated.initialBalance !== undefined ? updated.initialBalance : null,
        updated.isBalanceCalibrated ? 1 : 0,
        updated.lastReconciledAt || null,
        updated.reconciliationNotes || null,
        id,
      ]
    );
    return updated;
  }

  async reconcileAccountBalance(id: string, actualBalance: number, notes?: string): Promise<Account> {
    const updates: Partial<Account> = {
      currentBalance: actualBalance,
      isBalanceCalibrated: true,
      lastReconciledAt: Date.now(),
      reconciliationNotes: notes || 'Manually calibrated',
    };
    return await this.updateAccount(id, updates);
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

  async getSplitContacts(): Promise<SplitContact[]> {
    if (!this.db) {
      return [...inMemorySplitContacts].sort((a, b) => {
        if (Boolean(a.isDefaultFlatmate) !== Boolean(b.isDefaultFlatmate)) {
          return a.isDefaultFlatmate ? -1 : 1;
        }
        return a.createdAt - b.createdAt;
      });
    }
    const rows: any[] = await this.db.getAllAsync(
      'SELECT * FROM split_contacts ORDER BY isDefaultFlatmate DESC, createdAt ASC'
    );
    return (rows || []).map((r) => ({
      id: r.id,
      name: r.name,
      phone: r.phone || undefined,
      isDefaultFlatmate: Boolean(r.isDefaultFlatmate),
      createdAt: Number(r.createdAt) || Date.now(),
    }));
  }

  async addSplitContact(contact: Omit<SplitContact, 'id' | 'createdAt'>): Promise<SplitContact> {
    const id = `contact_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`;
    const created: SplitContact = {
      ...contact,
      id,
      createdAt: Date.now(),
    };

    if (!this.db) {
      if (created.isDefaultFlatmate) {
        inMemorySplitContacts = inMemorySplitContacts.map((c) => ({
          ...c,
          isDefaultFlatmate: false,
        }));
      }
      inMemorySplitContacts.push(created);
      return created;
    }

    if (created.isDefaultFlatmate) {
      await this.db.runAsync('UPDATE split_contacts SET isDefaultFlatmate = 0');
    }

    await this.db.runAsync(
      `INSERT INTO split_contacts (id, name, phone, isDefaultFlatmate, createdAt) VALUES (?, ?, ?, ?, ?)`,
      [
        created.id,
        created.name,
        created.phone || null,
        created.isDefaultFlatmate ? 1 : 0,
        created.createdAt,
      ]
    );
    return created;
  }

  async updateSplitContact(id: string, updates: Partial<SplitContact>): Promise<SplitContact> {
    const contacts = await this.getSplitContacts();
    const existing = contacts.find((c) => c.id === id);
    if (!existing) throw new Error('Split contact not found');
    const updated: SplitContact = { ...existing, ...updates };

    if (!this.db) {
      if (updated.isDefaultFlatmate) {
        inMemorySplitContacts = inMemorySplitContacts.map((c) => ({
          ...c,
          isDefaultFlatmate: c.id === id,
        }));
      }
      inMemorySplitContacts = inMemorySplitContacts.map((c) => (c.id === id ? updated : c));
      inMemoryTransactions = inMemoryTransactions.map((t) => {
        const splits = getTransactionPeerSplits(t);
        if (!splits.some((s) => s.contactId === id)) return t;
        const nextSplits = splits.map((s) =>
          s.contactId === id ? { ...s, contactName: updated.name } : s
        );
        return { ...t, peerSplit: nextSplits[0], peerSplits: nextSplits };
      });
      return updated;
    }

    if (updated.isDefaultFlatmate) {
      await this.db.runAsync('UPDATE split_contacts SET isDefaultFlatmate = 0');
    }

    await this.db.runAsync(
      `UPDATE split_contacts SET name = ?, phone = ?, isDefaultFlatmate = ? WHERE id = ?`,
      [updated.name, updated.phone || null, updated.isDefaultFlatmate ? 1 : 0, id]
    );

    if (updates.name && updates.name !== existing.name) {
      const txs = await this.getTransactions();
      for (const tx of txs) {
        const splits = getTransactionPeerSplits(tx);
        if (splits.some((s) => s.contactId === id)) {
          const nextSplits = splits.map((s) =>
            s.contactId === id ? { ...s, contactName: updated.name } : s
          );
          await this.db.runAsync('UPDATE transactions SET peerSplitJson = ? WHERE id = ?', [
            JSON.stringify(nextSplits),
            tx.id,
          ]);
        }
      }
    }

    return updated;
  }

  async settleContactBalance(payload: SettleContactPayload): Promise<{
    settlementTransaction: Transaction | null;
    updatedCount: number;
  }> {
    const [allTxs, contacts, categories] = await Promise.all([
      this.getTransactions(),
      this.getSplitContacts(),
      this.getCategories(),
    ]);

    const contact = contacts.find((c) => c.id === payload.contactId);
    const contactName = contact?.name || 'Flatmate';
    const ledgers = computeContactLedgers(allTxs, contacts);
    const ledger = ledgers.find((l) => l.contact.id === payload.contactId);
    const netBalance = ledger?.netBalance ?? 0;

    let settlementTx: Transaction | null = null;
    const now = Date.now();
    const safeAmount = Math.max(0, Math.round(payload.amountPaise));
    const safeCategoryId =
      categories.find((c) => c.id === 'cat_transfer')?.id ||
      categories[0]?.id ||
      'cat_transfer';

    if (payload.existingTransactionId) {
      const existingCredit = await this.getTransactionById(payload.existingTransactionId);
      if (existingCredit) {
        settlementTx = await this.updateTransaction(existingCredit.id, {
          isSettlement: true,
          settlementContactId: payload.contactId,
          personalShareAmount: 0,
          notes:
            payload.notes ||
            existingCredit.notes ||
            `Matched settlement with ${contactName}`,
        });
      }
    } else if (safeAmount > 0) {
      const isReceivingFromContact = netBalance >= 0;
      settlementTx = await this.addTransaction({
        accountId: payload.accountId,
        categoryId: safeCategoryId,
        type: isReceivingFromContact ? 'INCOME' : 'EXPENSE',
        amount: safeAmount,
        personalShareAmount: 0,
        currency: 'INR',
        merchantName: isReceivingFromContact
          ? `Settlement from ${contactName}`
          : `Settled with ${contactName}`,
        date: new Date().toISOString(),
        source: 'MANUAL',
        notes:
          payload.notes ||
          (isReceivingFromContact
            ? `Reimbursement received from ${contactName}`
            : `Split balance settled to ${contactName}`),
        isSettlement: true,
        settlementContactId: payload.contactId,
      });
    }

    const plan = planFifoSettlement(
      allTxs,
      payload.contactId,
      settlementTx ? settlementTx.amount : safeAmount,
      settlementTx?.id,
      now
    );

    if (!this.db) {
      const updMap = new Map(plan.updatedTransactions.map((u) => [u.id, u]));
      inMemoryTransactions = inMemoryTransactions.map((t) => {
        const u = updMap.get(t.id);
        return u
          ? { ...t, peerSplit: u.peerSplit, peerSplits: u.peerSplits, updatedAt: now }
          : t;
      });
    } else {
      for (const upd of plan.updatedTransactions) {
        await this.db.runAsync(
          'UPDATE transactions SET peerSplitJson = ?, updatedAt = ? WHERE id = ?',
          [JSON.stringify(upd.peerSplits), now, upd.id]
        );
      }
    }

    return {
      settlementTransaction: settlementTx,
      updatedCount: plan.updatedTransactions.length,
    };
  }

  async getRecurringSeries(): Promise<RecurringSeriesWithStats[]> {
    return [];
  }

  async createRecurringSeries(payload: CreateRecurringSeriesPayload): Promise<RecurringSeriesDetail> {
    const now = new Date().toISOString();
    return {
      series: {
        id: `rec_${Date.now()}`,
        userId: 'local',
        title: payload.title,
        seriesKind: payload.seriesKind,
        type: payload.type || 'EXPENSE',
        defaultCategoryId: payload.defaultCategoryId,
        defaultAccountId: payload.defaultAccountId,
        referenceAmount: payload.referenceAmount,
        matchKeywords: payload.matchKeywords || [],
        groupInFeed: payload.groupInFeed ?? payload.seriesKind === 'TRACKED_GROUP',
        frequency: payload.frequency,
        dayOfMonth: payload.dayOfMonth,
        nextDueDate: payload.nextDueDate,
        remindWhenDue: Boolean(payload.remindWhenDue),
        status: 'ACTIVE',
        createdAt: now,
        updatedAt: now,
        thisMonthAmount: 0,
        thisMonthCount: 0,
        prevMonthAmount: 0,
        prevMonthCount: 0,
        allTimeAmount: 0,
        allTimeCount: 0,
        averageAmount: 0,
      },
      transactions: [],
      unlinkedMatchCount: 0,
      unlinkedMatchTotal: 0,
    };
  }

  async getRecurringSeriesDetail(): Promise<RecurringSeriesDetail> {
    throw new Error('Recurring series requires server connection');
  }

  async updateRecurringSeries(
    _id: string,
    payload: UpdateRecurringSeriesPayload
  ): Promise<RecurringSeriesDetail> {
    return this.createRecurringSeries({
      title: payload.title || 'Series',
      seriesKind: payload.seriesKind || 'TRACKED_GROUP',
      matchKeywords: payload.matchKeywords || [],
    });
  }

  async deleteRecurringSeries(): Promise<boolean> {
    return true;
  }

  async backfillRecurringSeries(): Promise<{ linkedCount: number; detail: RecurringSeriesDetail }> {
    throw new Error('Recurring backfill requires server connection');
  }

  async ingestSms(
    sender: string,
    body: string,
    timestamp?: string,
    _options?: { idempotencyKey?: string; mode?: 'auto' | 'manual' }
  ): Promise<Transaction> {
    const parsed = parseBankSms(body);
    if (!parsed.success) {
      throw new Error(parsed.rejectedReason || 'Invalid transaction SMS');
    }
    const accounts = await this.getAccounts();
    const targetAcc =
      (parsed.accountMask
        ? accounts.find((a) => a.maskNumber?.replace(/\*/g, '') === parsed.accountMask)
        : undefined) || accounts.find((a) => a.isActive) || accounts[0];

    return this.addTransaction({
      accountId: targetAcc?.id || 'acc_hdfc',
      categoryId: parsed.suggestedCategoryId || 'cat_other',
      amount: parsed.amount,
      type: parsed.type,
      currency: targetAcc?.currency || 'INR',
      merchantName: parsed.merchantName,
      date: timestamp || new Date().toISOString(),
      source: 'AUTO_SMS',
      rawSmsText: parsed.rawSmsText,
      notes: sender ? `Captured from ${sender}` : undefined,
    });
  }
}
