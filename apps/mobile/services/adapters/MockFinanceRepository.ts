import {
  Account,
  Budget,
  Category,
  FinanceSummary,
  RecurringSeriesDetail,
  RecurringSeriesWithStats,
  SplitContact,
  Transaction,
  UserProfile,
} from '@/domain/models/types';
import {
  CreateRecurringSeriesPayload,
  IFinanceRepository,
  SettleContactPayload,
  TransactionFeedFilter,
  TransactionFeedPage,
  TransactionFilter,
  UpdateRecurringSeriesPayload,
} from '../contracts/IFinanceRepository';
import { paginateTransactionsLocally } from '@/domain/engine/feedUtils';
import { DEFAULT_CATEGORIES } from '@/domain/engine/categories';
import {
  computeContactLedgers,
  computeLiquidBankBalance,
  computeTotalCreditCardDues,
  getEffectiveExpenseAmount,
  getEffectiveIncomeAmount,
  planFifoSettlement,
} from '@/domain/engine/splitUtils';
import { parseBankSms } from '@/domain/parsers/smsParser';
import { NotificationService } from '../NotificationService';

export class MockFinanceRepository implements IFinanceRepository {
  private transactions: Transaction[] = [];
  private splitContacts: SplitContact[] = [
    {
      id: 'contact_flatmate',
      name: 'Flatmate',
      isDefaultFlatmate: true,
      createdAt: Date.now(),
    },
  ];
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
      currentBalance: 0, // Card dues liability (negative when dues owed)
      creditLimit: 1250000,
      availableCreditLimit: 1250000,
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
    const totalBalance = computeLiquidBankBalance(this.accounts);
    const totalCreditCardDues = computeTotalCreditCardDues(this.accounts);
    const monthlyIncome = this.transactions
      .filter((t) => t.type === 'INCOME')
      .reduce((acc, t) => acc + getEffectiveIncomeAmount(t), 0) || this.profile.monthlyIncome;
    const monthlySpent = this.transactions
      .filter((t) => t.type === 'EXPENSE')
      .reduce((acc, t) => acc + getEffectiveExpenseAmount(t), 0);

    const ledgers = computeContactLedgers(this.transactions, this.splitContacts);
    const totalOwedToYou = ledgers.reduce((sum, l) => sum + (l.netBalance > 0 ? l.netBalance : 0), 0);
    const totalYouOwe = ledgers.reduce((sum, l) => sum + (l.netBalance < 0 ? Math.abs(l.netBalance) : 0), 0);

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
      totalOwedToYou,
      totalYouOwe,
      totalCreditCardDues,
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

  async getTransactionsPage(filter?: TransactionFeedFilter): Promise<TransactionFeedPage> {
    return paginateTransactionsLocally(this.transactions, filter);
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
      if (parsed.smsReferenceId && !newTx.smsReferenceId) {
        newTx.smsReferenceId = parsed.smsReferenceId;
      }
      if (parsed.success && parsed.accountMask) {
        let matchingAcc = this.accounts.find((a) => a.maskNumber === parsed.accountMask);
        if (!matchingAcc) {
          const instName = parsed.detectedInstitution || 'Bank';
          const accType = parsed.detectedAccountType || 'SAVINGS';
          const isCard = accType === 'CREDIT_CARD';
          const accName = `${instName} ${isCard ? 'Card' : 'Account'}`;
          const initBal = !isCard && parsed.availableBalance !== undefined ? parsed.availableBalance : 0;
          const newAcc: Account = {
            id: `acc_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
            name: accName,
            type: accType,
            currency: 'INR',
            currentBalance: initBal,
            initialBalance: initBal,
            creditLimit: isCard ? parsed.availableCreditLimit : undefined,
            availableCreditLimit: isCard ? parsed.availableCreditLimit : undefined,
            isBalanceCalibrated: isCard || parsed.availableBalance !== undefined,
            maskNumber: parsed.accountMask,
            institutionName: instName,
            isActive: true,
            lastReconciledAt: (isCard || parsed.availableBalance !== undefined) ? newTx.createdAt : undefined,
            reconciliationNotes: 'Auto-detected from SMS',
          };
          this.accounts.push(newAcc);
          matchingAcc = newAcc;
          NotificationService.notifyNewPaymentAccount(
            newAcc.name,
            parsed.accountMask,
            accType,
            isCard ? parsed.availableCreditLimit : parsed.availableBalance
          ).catch(() => { });
        } else if (matchingAcc.type === 'CREDIT_CARD' && parsed.availableCreditLimit !== undefined) {
          matchingAcc.availableCreditLimit = parsed.availableCreditLimit;
        }
        newTx.accountId = matchingAcc.id;

        if (matchingAcc.type !== 'CREDIT_CARD' && parsed.availableBalance !== undefined) {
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
    if (!smsCalibrated && !newTx.paidByContactId) {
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
    if (!existing.paidByContactId) {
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

    const updated: Transaction = {
      ...existing,
      ...updates,
      updatedAt: Date.now(),
    };
    this.transactions[idx] = updated;

    // Apply new effect
    if (!updated.paidByContactId) {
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
    }

    return updated;
  }

  async deleteTransaction(id: string): Promise<boolean> {
    const existing = this.transactions.find((t) => t.id === id);
    if (existing && !existing.paidByContactId) {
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

  async getSplitContacts(): Promise<SplitContact[]> {
    return [...this.splitContacts];
  }

  async addSplitContact(contact: Omit<SplitContact, 'id' | 'createdAt'>): Promise<SplitContact> {
    const created: SplitContact = {
      ...contact,
      id: `contact_${Date.now()}`,
      createdAt: Date.now(),
    };
    if (created.isDefaultFlatmate) {
      this.splitContacts = this.splitContacts.map((c) => ({ ...c, isDefaultFlatmate: false }));
    }
    this.splitContacts.push(created);
    return created;
  }

  async updateSplitContact(id: string, updates: Partial<SplitContact>): Promise<SplitContact> {
    const idx = this.splitContacts.findIndex((c) => c.id === id);
    if (idx === -1) throw new Error('Split contact not found');
    const updated = { ...this.splitContacts[idx], ...updates };
    if (updated.isDefaultFlatmate) {
      this.splitContacts = this.splitContacts.map((c) => ({
        ...c,
        isDefaultFlatmate: c.id === id,
      }));
    }
    this.splitContacts[idx] = updated;
    return updated;
  }

  async settleContactBalance(payload: SettleContactPayload): Promise<{
    settlementTransaction: Transaction | null;
    updatedCount: number;
  }> {
    const contact = this.splitContacts.find((c) => c.id === payload.contactId);
    const contactName = contact?.name || 'Flatmate';
    const ledgers = computeContactLedgers(this.transactions, this.splitContacts);
    const ledger = ledgers.find((l) => l.contact.id === payload.contactId);
    const netBalance = ledger?.netBalance ?? 0;

    let settlementTx: Transaction | null = null;
    const safeAmount = Math.max(0, Math.round(payload.amountPaise));
    if (payload.existingTransactionId) {
      const existing = await this.getTransactionById(payload.existingTransactionId);
      if (existing) {
        settlementTx = await this.updateTransaction(existing.id, {
          isSettlement: true,
          settlementContactId: payload.contactId,
          personalShareAmount: 0,
        });
      }
    } else if (safeAmount > 0) {
      const isReceiving = netBalance >= 0;
      settlementTx = await this.addTransaction({
        accountId: payload.accountId,
        categoryId: 'cat_transfer',
        type: isReceiving ? 'INCOME' : 'EXPENSE',
        amount: safeAmount,
        personalShareAmount: 0,
        currency: 'INR',
        merchantName: isReceiving ? `Settlement from ${contactName}` : `Settled with ${contactName}`,
        date: new Date().toISOString(),
        source: 'MANUAL',
        notes: payload.notes,
        isSettlement: true,
        settlementContactId: payload.contactId,
      });
    }

    const plan = planFifoSettlement(
      this.transactions,
      payload.contactId,
      settlementTx ? settlementTx.amount : safeAmount,
      settlementTx?.id
    );
    const updMap = new Map(plan.updatedTransactions.map((u) => [u.id, u]));
    this.transactions = this.transactions.map((t) => {
      const u = updMap.get(t.id);
      return u ? { ...t, peerSplit: u.peerSplit, peerSplits: u.peerSplits } : t;
    });

    return {
      settlementTransaction: settlementTx,
      updatedCount: plan.updatedTransactions.length,
    };
  }

  private recurringSeries: RecurringSeriesWithStats[] = [];

  async getRecurringSeries(includeArchived = false): Promise<RecurringSeriesWithStats[]> {
    return includeArchived
      ? [...this.recurringSeries]
      : this.recurringSeries.filter((s) => s.status !== 'ARCHIVED');
  }

  async createRecurringSeries(payload: CreateRecurringSeriesPayload): Promise<RecurringSeriesDetail> {
    const now = new Date().toISOString();
    const series: RecurringSeriesWithStats = {
      id: `rec_${Date.now()}`,
      userId: 'usr_mock_1',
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
    };
    this.recurringSeries.unshift(series);
    return { series, transactions: [], unlinkedMatchCount: 0, unlinkedMatchTotal: 0 };
  }

  async getRecurringSeriesDetail(id: string): Promise<RecurringSeriesDetail> {
    const series = this.recurringSeries.find((s) => s.id === id);
    if (!series) throw new Error('Recurring series not found');
    const txs = this.transactions.filter((t) => t.recurringSeriesId === id);
    return { series, transactions: txs, unlinkedMatchCount: 0, unlinkedMatchTotal: 0 };
  }

  async updateRecurringSeries(
    id: string,
    payload: UpdateRecurringSeriesPayload
  ): Promise<RecurringSeriesDetail> {
    const idx = this.recurringSeries.findIndex((s) => s.id === id);
    if (idx < 0) throw new Error('Recurring series not found');
    const existing = this.recurringSeries[idx];
    this.recurringSeries[idx] = {
      ...existing,
      title: payload.title ?? existing.title,
      seriesKind: payload.seriesKind ?? existing.seriesKind,
      type: payload.type ?? existing.type,
      defaultCategoryId:
        payload.defaultCategoryId === null ? undefined : (payload.defaultCategoryId ?? existing.defaultCategoryId),
      defaultAccountId:
        payload.defaultAccountId === null ? undefined : (payload.defaultAccountId ?? existing.defaultAccountId),
      referenceAmount:
        payload.referenceAmount === null ? undefined : (payload.referenceAmount ?? existing.referenceAmount),
      matchKeywords: payload.matchKeywords ?? existing.matchKeywords,
      groupInFeed: payload.groupInFeed ?? existing.groupInFeed,
      frequency: payload.frequency ?? existing.frequency,
      dayOfMonth: payload.dayOfMonth ?? existing.dayOfMonth,
      nextDueDate: payload.nextDueDate ?? existing.nextDueDate,
      remindWhenDue: payload.remindWhenDue ?? existing.remindWhenDue,
      status: payload.status ?? existing.status,
      updatedAt: new Date().toISOString(),
    };
    return this.getRecurringSeriesDetail(id);
  }

  async deleteRecurringSeries(id: string): Promise<boolean> {
    this.recurringSeries = this.recurringSeries.filter((s) => s.id !== id);
    return true;
  }

  async backfillRecurringSeries(
    id: string
  ): Promise<{ linkedCount: number; detail: RecurringSeriesDetail }> {
    return { linkedCount: 0, detail: await this.getRecurringSeriesDetail(id) };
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
      accountId: targetAcc?.id || 'acc-1',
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
