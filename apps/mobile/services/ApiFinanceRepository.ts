import { ApiClient, apiClient as defaultApiClient } from '@/lib/apiClient';
import {
  IFinanceRepository,
  MonthlyTransactionTotal,
  SettleContactPayload,
  TransactionFeedFilter,
  TransactionFeedPage,
  TransactionFilter,
} from '@/services/contracts/IFinanceRepository';
import {
  Account,
  Budget,
  Category,
  CategoryType,
  FinanceSummary,
  PeerSplitAllocation,
  SplitContact,
  Transaction,
  TransactionEditLog,
  UserProfile,
} from '@/domain/models/types';

import {
  setActiveCurrencyCode,
  setActiveDecimalMode,
  setActiveNumberingSystem,
} from '@/domain/engine/moneyUtils';

function mapClassificationToCategoryType(cls?: string): CategoryType | null {
  switch (cls) {
    case 'NEEDS':
      return 'NEED';
    case 'WANTS':
      return 'WANT';
    case 'SAVINGS_INVESTMENT':
      return 'SAVING';
    default:
      return null;
  }
}

function mapCategoryTypeToClassification(categoryType?: CategoryType | null, isIncome?: boolean): string {
  if (isIncome) return 'INCOME';
  switch (categoryType) {
    case 'NEED':
      return 'NEEDS';
    case 'WANT':
      return 'WANTS';
    case 'SAVING':
      return 'SAVINGS_INVESTMENT';
    default:
      return 'UNCATEGORIZED';
  }
}

export function mapAccountFromApi(raw: any): Account {
  return {
    id: raw.id,
    name: raw.name,
    type: raw.type,
    currency: 'INR', // Single INR Phase 1 policy
    currentBalance: Number(raw.current_balance ?? 0),
    creditLimit: raw.credit_limit != null ? Number(raw.credit_limit) : undefined,
    availableCreditLimit: raw.available_credit_limit != null ? Number(raw.available_credit_limit) : undefined,
    maskNumber: raw.mask_number ?? undefined,
    institutionName: raw.institution_name ?? undefined,
    color: raw.color ?? undefined,
    isActive: raw.is_active !== false,
    initialBalance: raw.initial_balance != null ? Number(raw.initial_balance) : undefined,
    isBalanceCalibrated: raw.is_balance_calibrated !== false,
    lastReconciledAt: raw.last_reconciled_at ? Date.parse(raw.last_reconciled_at) : undefined,
    reconciliationNotes: raw.reconciliation_notes ?? undefined,
  };
}

export function mapCategoryFromApi(raw: any): Category {
  const cls = raw.classification as string | undefined;
  return {
    id: raw.id,
    name: raw.name,
    iconName: raw.icon_name || 'Tag',
    colorHex: raw.color_hex || '#64748b',
    bgClass: raw.bg_class || 'bg-slate-500/15',
    textClass: raw.text_class || 'text-slate-400',
    isIncome: Boolean(raw.is_income),
    isInvestment: cls === 'SAVINGS_INVESTMENT',
    isDefault: Boolean(raw.is_default),
    categoryType: mapClassificationToCategoryType(cls),
  };
}

export function mapPeerSplitFromApi(raw: any): PeerSplitAllocation {
  return {
    contactId: raw.contact_id,
    contactName: raw.contact_name,
    direction: raw.direction,
    owedAmount: Number(raw.owed_amount ?? 0),
    settledAmount: Number(raw.settled_amount ?? 0),
    status: raw.status || 'OPEN',
    settledAt: raw.settled_at ? Date.parse(raw.settled_at) : undefined,
    settlementTxIds: Array.isArray(raw.settlement_tx_ids) ? raw.settlement_tx_ids : undefined,
  };
}

export function mapEditLogFromApi(raw: any): TransactionEditLog {
  return {
    timestamp: raw.created_at ? Date.parse(raw.created_at) : Date.now(),
    revisionNumber: raw.revision_number != null ? Number(raw.revision_number) : undefined,
    summary: raw.summary || '',
    field: raw.field_changed ?? undefined,
    previousValue: raw.previous_value ?? undefined,
    newValue: raw.new_value ?? undefined,
  };
}

export function mapTransactionFromApi(raw: any): Transaction {
  const peerSplits = Array.isArray(raw.peer_splits)
    ? raw.peer_splits.map(mapPeerSplitFromApi)
    : undefined;

  return {
    id: raw.id,
    accountId: raw.account_id,
    destinationAccountId: raw.destination_account_id ?? undefined,
    categoryId: raw.category_id,
    type: raw.type,
    amount: Number(raw.amount ?? 0),
    currency: 'INR', // Phase 1 strict INR
    merchantName: raw.merchant_name,
    date: raw.date || new Date().toISOString(),
    source: raw.source || 'MANUAL',
    notes: raw.notes ?? undefined,
    isSplit: Boolean(raw.is_split),
    splits: Array.isArray(raw.splits)
      ? raw.splits.map((s: any) => ({
        id: s.id,
        categoryId: s.category_id,
        amount: Number(s.amount ?? 0),
        note: s.note ?? undefined,
      }))
      : undefined,
    rawSmsText: raw.raw_sms_text ?? undefined,
    smsReferenceId: raw.sms_reference_id ?? undefined,
    createdAt: raw.created_at ? Date.parse(raw.created_at) : Date.now(),
    updatedAt: raw.updated_at ? Date.parse(raw.updated_at) : Date.now(),
    editHistory: Array.isArray(raw.edit_history) ? raw.edit_history.map(mapEditLogFromApi) : undefined,
    personalShareAmount:
      raw.personal_share_amount != null ? Number(raw.personal_share_amount) : undefined,
    paidByContactId: raw.paid_by_contact_id ?? undefined,
    peerSplits,
    peerSplit: peerSplits && peerSplits.length > 0 ? peerSplits[0] : undefined,
    isSettlement: Boolean(raw.is_settlement),
    settlementContactId: raw.settlement_contact_id ?? undefined,
    isRefund: Boolean(raw.is_refund),
    linkedTransactionId: raw.linked_transaction_id ?? undefined,
    refundedAmount: raw.refunded_amount != null ? Number(raw.refunded_amount) : 0,
  };
}

export function mapSummaryFromApi(raw: any): FinanceSummary {
  return {
    totalBalance: Number(raw.total_balance ?? 0),
    monthlyIncome: Number(raw.monthly_income ?? 0),
    monthlySpent: Number(raw.monthly_spent ?? 0),
    monthlyBudgetLimit: Number(raw.monthly_budget_limit ?? 0),
    monthlyBudgetSpent: Number(raw.monthly_budget_spent ?? 0),
    budgetUsedPercent: Number(raw.budget_used_percent ?? 0),
    budgetRemaining: Number(raw.budget_remaining ?? 0),
    isBalanceCalibrated: raw.is_balance_calibrated !== false,
    hasUncalibratedAccounts: Boolean(raw.has_uncalibrated_accounts),
    calibratedAccountsCount: Number(raw.calibrated_accounts_count ?? 0),
    uncalibratedAccountsCount: Number(raw.uncalibrated_accounts_count ?? 0),
    totalOwedToYou: Number(raw.total_owed_to_you ?? 0),
    totalYouOwe: Number(raw.total_you_owe ?? 0),
    totalCreditCardDues: Number(raw.total_credit_card_dues ?? 0),
  };
}

export function mapSplitContactFromApi(raw: any): SplitContact {
  return {
    id: raw.id,
    name: raw.name,
    phone: raw.phone ?? undefined,
    isDefaultFlatmate: Boolean(raw.is_default_flatmate),
    createdAt: raw.created_at ? Date.parse(raw.created_at) : Date.now(),
  };
}

export function mapProfileFromApi(raw: any): UserProfile {
  return {
    id: raw.user_id || raw.id || '',
    name: raw.name || '',
    email: raw.email || '',
    mobile: raw.mobile ?? undefined,
    phone: raw.mobile ?? undefined,
    is_active: raw.is_active,
    is_verified: raw.is_verified,
    currency: raw.currency || 'INR',
    currencySymbol: raw.currency_symbol || '₹',
    monthlyIncome: Number(raw.monthly_income ?? 0),
    primaryGoal: raw.primary_goal || 'SAVINGS_INVESTING',
    employmentType: raw.employment_type || 'SALARIED',
    savingsTargetPercent: Number(raw.savings_target_percent ?? 20),
    budgetStartDay: Number(raw.budget_start_day ?? 1),
    onboardingCompleted: Boolean(raw.onboarding_completed),
    themePreference: (raw.theme_preference as UserProfile['themePreference']) || 'dark',
    privacyHideBalances: Boolean(raw.privacy_hide_balances),
    numberingSystem: raw.numbering_system || 'indian',
    decimalMode: raw.decimal_mode || 'auto',
    targetNeedsPercent: Number(raw.target_needs_percent ?? 50),
    targetWantsPercent: Number(raw.target_wants_percent ?? 30),
    autoDetectSms: raw.auto_detect_sms !== undefined ? Boolean(raw.auto_detect_sms) : true,
    autoBackupEnabled: Boolean(raw.auto_backup_enabled),
    lastBackupAt: raw.last_backup_at ?? undefined,
    lastBackupChecksum: raw.last_backup_checksum ?? undefined,
    lastBackupSizeBytes:
      raw.last_backup_size_bytes != null ? Number(raw.last_backup_size_bytes) : undefined,
    createdAt: raw.created_at || '',
    updatedAt: raw.updated_at || '',
  };
}

function serializePeerSplits(tx: {
  peerSplit?: PeerSplitAllocation;
  peerSplits?: PeerSplitAllocation[];
}) {
  if (tx.peerSplits && tx.peerSplits.length > 0) {
    return tx.peerSplits.map((s) => ({
      contact_id: s.contactId,
      contact_name: s.contactName,
      direction: s.direction,
      owed_amount: s.owedAmount,
      settled_amount: s.settledAmount || 0,
      status: s.status || 'OPEN',
    }));
  }
  if (tx.peerSplit) {
    return [
      {
        contact_id: tx.peerSplit.contactId,
        contact_name: tx.peerSplit.contactName,
        direction: tx.peerSplit.direction,
        owed_amount: tx.peerSplit.owedAmount,
        settled_amount: tx.peerSplit.settledAmount || 0,
        status: tx.peerSplit.status || 'OPEN',
      },
    ];
  }
  if (Array.isArray(tx.peerSplits)) {
    return [];
  }
  return undefined;
}

export class ApiFinanceRepository implements IFinanceRepository {
  private readonly client: ApiClient;

  constructor(client: ApiClient = defaultApiClient) {
    this.client = client;
  }

  async getSummary(): Promise<FinanceSummary> {
    const raw = await this.client.request<any>('/api/v1/analytics/summary');
    return mapSummaryFromApi(raw);
  }

  async getTransactions(filter?: TransactionFilter): Promise<Transaction[]> {
    const params = new URLSearchParams();
    params.set('limit', String(filter?.limit ?? 1000));
    if (filter?.type) params.set('type', filter.type);
    if (filter?.categoryId) params.set('category_id', filter.categoryId);
    if (filter?.query) params.set('q', filter.query);
    if (filter?.source) params.set('source', filter.source);

    const qs = params.toString();
    const res = await this.client.request<{ transactions: any[] }>(`/api/v1/transactions?${qs}`);
    return Array.isArray(res?.transactions) ? res.transactions.map(mapTransactionFromApi) : [];
  }

  async getTransactionsPage(filter?: TransactionFeedFilter): Promise<TransactionFeedPage> {
    const params = new URLSearchParams();
    params.set('mode', 'cursor');
    params.set('limit', String(filter?.limit ?? 25));
    if (filter?.cursor) params.set('cursor', filter.cursor);
    if (filter?.type) params.set('type', filter.type);
    if (filter?.categoryId) params.set('category_id', filter.categoryId);
    if (filter?.accountId) params.set('account_id', filter.accountId);
    if (filter?.source) params.set('source', filter.source);
    if (filter?.query) params.set('q', filter.query);
    if (filter?.startDate) params.set('start_date', filter.startDate);
    if (filter?.endDate) params.set('end_date', filter.endDate);
    if (filter?.amountBuckets && filter.amountBuckets.length > 0) {
      params.set('amount_buckets', filter.amountBuckets.join(','));
    }
    if (filter?.investmentOnly) params.set('payment_type', 'INVESTMENT');
    if (filter?.includeTotals) params.set('include_totals', 'true');
    const tzOffset =
      filter?.tzOffsetMinutes !== undefined
        ? filter.tzOffsetMinutes
        : -new Date().getTimezoneOffset();
    params.set('tz_offset', String(tzOffset));

    const res = await this.client.request<{
      transactions?: any[];
      next_cursor?: string | null;
      has_more?: boolean;
      monthly_totals?: any[];
    }>(`/api/v1/transactions?${params.toString()}`);

    const transactions = Array.isArray(res?.transactions)
      ? res.transactions.map(mapTransactionFromApi)
      : [];
    const monthlyTotals: MonthlyTransactionTotal[] = Array.isArray(res?.monthly_totals)
      ? res.monthly_totals.map((m) => ({
          year: Number(m.year ?? 2026),
          month: Number(m.month ?? 1),
          totalIncome: Number(m.total_income ?? 0),
          totalExpense: Number(m.total_expense ?? 0),
          transactionCount: Number(m.transaction_count ?? 0),
        }))
      : [];

    return {
      transactions,
      nextCursor: res?.next_cursor ?? null,
      hasMore: Boolean(res?.has_more),
      monthlyTotals,
    };
  }

  async getTransactionById(id: string): Promise<Transaction | null> {
    try {
      const raw = await this.client.request<any>(`/api/v1/transactions/${id}`);
      return mapTransactionFromApi(raw);
    } catch (err: any) {
      if (err?.status === 404) return null;
      throw err;
    }
  }

  async addTransaction(tx: Omit<Transaction, 'id' | 'createdAt' | 'updatedAt'>): Promise<Transaction> {
    const raw = await this.client.request<any>('/api/v1/transactions', {
      method: 'POST',
      body: {
        account_id: tx.accountId,
        destination_account_id: tx.destinationAccountId,
        category_id: tx.categoryId,
        type: tx.type,
        amount: tx.amount,
        currency: 'INR',
        merchant_name: tx.merchantName,
        date: tx.date,
        source: tx.source,
        notes: tx.notes,
        is_split: Boolean(tx.isSplit),
        splits: tx.splits?.map((s) => ({
          id: s.id,
          category_id: s.categoryId,
          amount: s.amount,
          note: s.note,
        })),
        personal_share_amount: tx.personalShareAmount,
        paid_by_contact_id: tx.paidByContactId,
        peer_splits: serializePeerSplits(tx),
        is_settlement: Boolean(tx.isSettlement),
        settlement_contact_id: tx.settlementContactId,
        is_refund: Boolean(tx.isRefund),
        linked_transaction_id: tx.linkedTransactionId,
        sms_reference_id: tx.smsReferenceId,
      },
    });
    return mapTransactionFromApi(raw);
  }

  async updateTransaction(id: string, updates: Partial<Transaction>): Promise<Transaction> {
    const raw = await this.client.request<any>(`/api/v1/transactions/${id}`, {
      method: 'PUT',
      body: {
        account_id: updates.accountId,
        destination_account_id: updates.destinationAccountId,
        category_id: updates.categoryId,
        type: updates.type,
        amount: updates.amount,
        merchant_name: updates.merchantName,
        date: updates.date,
        notes: updates.notes,
        is_split: updates.isSplit,
        splits: updates.splits?.map((s) => ({
          id: s.id,
          category_id: s.categoryId,
          amount: s.amount,
          note: s.note,
        })),
        personal_share_amount: updates.personalShareAmount,
        paid_by_contact_id: updates.paidByContactId,
        peer_splits: serializePeerSplits(updates),
      },
    });
    return mapTransactionFromApi(raw);
  }

  async deleteTransaction(id: string): Promise<boolean> {
    await this.client.request(`/api/v1/transactions/${id}`, { method: 'DELETE' });
    return true;
  }

  async getAccounts(): Promise<Account[]> {
    const raw = await this.client.request<any[]>('/api/v1/accounts');
    return Array.isArray(raw) ? raw.map(mapAccountFromApi) : [];
  }

  async addAccount(account: Omit<Account, 'id'>): Promise<Account> {
    const raw = await this.client.request<any>('/api/v1/accounts', {
      method: 'POST',
      body: {
        name: account.name,
        type: account.type,
        mask_number: account.maskNumber,
        starting_balance: account.currentBalance,
        credit_limit: account.creditLimit,
        available_credit_limit: account.availableCreditLimit,
        is_balance_calibrated: account.isBalanceCalibrated ?? true,
        currency: 'INR',
        institution_name: account.institutionName,
        color: account.color,
      },
    });
    return mapAccountFromApi(raw);
  }

  async updateAccount(id: string, updates: Partial<Account>): Promise<Account> {
    const raw = await this.client.request<any>(`/api/v1/accounts/${id}`, {
      method: 'PUT',
      body: {
        name: updates.name,
        mask_number: updates.maskNumber,
        institution_name: updates.institutionName,
        color: updates.color,
        current_balance: updates.currentBalance,
        credit_limit: updates.creditLimit,
        available_credit_limit: updates.availableCreditLimit,
        is_balance_calibrated: updates.isBalanceCalibrated,
        reconciliation_notes: updates.reconciliationNotes,
        is_active: updates.isActive,
      },
    });
    return mapAccountFromApi(raw);
  }

  async reconcileAccountBalance(id: string, actualBalance: number, notes?: string): Promise<Account> {
    return this.updateAccount(id, {
      currentBalance: actualBalance,
      isBalanceCalibrated: true,
      reconciliationNotes: notes,
    });
  }

  async deleteAccount(id: string): Promise<boolean> {
    await this.client.request(`/api/v1/accounts/${id}`, { method: 'DELETE' });
    return true;
  }

  async getCategories(): Promise<Category[]> {
    const raw = await this.client.request<any[]>('/api/v1/categories');
    return Array.isArray(raw) ? raw.map(mapCategoryFromApi) : [];
  }

  async addCategory(category: Omit<Category, 'id'>): Promise<Category> {
    const raw = await this.client.request<any>('/api/v1/categories', {
      method: 'POST',
      body: {
        name: category.name,
        icon_name: category.iconName,
        color_hex: category.colorHex,
        bg_class: category.bgClass,
        text_class: category.textClass,
        classification: mapCategoryTypeToClassification(category.categoryType, category.isIncome),
        is_income: Boolean(category.isIncome),
      },
    });
    return mapCategoryFromApi(raw);
  }

  async updateCategory(id: string, updates: Partial<Category>): Promise<Category> {
    const raw = await this.client.request<any>(`/api/v1/categories/${id}`, {
      method: 'PUT',
      body: {
        name: updates.name,
        icon_name: updates.iconName,
        color_hex: updates.colorHex,
        bg_class: updates.bgClass,
        text_class: updates.textClass,
        classification:
          updates.categoryType !== undefined
            ? mapCategoryTypeToClassification(updates.categoryType, updates.isIncome)
            : undefined,
      },
    });
    return mapCategoryFromApi(raw);
  }

  async deleteCategory(id: string): Promise<boolean> {
    await this.client.request(`/api/v1/categories/${id}`, { method: 'DELETE' });
    return true;
  }

  async getBudgets(): Promise<Budget[]> {
    const raw = await this.client.request<any[]>('/api/v1/budgets');
    return Array.isArray(raw) ? raw.map((b) => ({
      id: b.id,
      categoryId: b.category_id,
      limitAmount: Number(b.limit_amount ?? 0),
      period: b.period || 'MONTHLY',
      alertThresholdPercent: Number(b.alert_threshold_percent ?? 80),
    })) : [];
  }

  async setCategoryBudget(categoryId: string, limitAmount: number): Promise<Budget | null> {
    if (limitAmount <= 0) {
      const existing = await this.getBudgets();
      const target = existing.find((b) => b.categoryId === categoryId);
      if (target) {
        await this.client.request(`/api/v1/budgets/${target.id}`, { method: 'DELETE' });
      }
      return null;
    }
    const raw = await this.client.request<any>('/api/v1/budgets', {
      method: 'POST',
      body: {
        category_id: categoryId,
        limit_amount: limitAmount,
        period: 'MONTHLY',
        alert_threshold: 80,
      },
    });
    return {
      id: raw.id,
      categoryId: raw.category_id,
      limitAmount: Number(raw.limit_amount ?? 0),
      period: raw.period || 'MONTHLY',
      alertThresholdPercent: Number(raw.alert_threshold_percent ?? 80),
    };
  }

  async getProfile(): Promise<UserProfile> {
    const [finProfile, userMe] = await Promise.all([
      this.client.request<any>('/api/v1/profile'),
      this.client.request<any>('/api/v1/auth/me').catch(() => null),
    ]);
    const mapped = mapProfileFromApi({
      ...(finProfile || {}),
      ...(userMe
        ? {
            name: userMe.name || finProfile?.name,
            email: userMe.email || finProfile?.email,
            mobile: userMe.mobile || finProfile?.mobile,
            is_active: userMe.is_active,
            is_verified: userMe.is_verified,
          }
        : {}),
    });
    setActiveCurrencyCode(mapped.currency, mapped.currencySymbol);
    if (mapped.numberingSystem) setActiveNumberingSystem(mapped.numberingSystem);
    if (mapped.decimalMode) setActiveDecimalMode(mapped.decimalMode);
    return mapped;
  }

  async updateProfile(updates: Partial<UserProfile>): Promise<UserProfile> {
    const body: Record<string, any> = {};
    if (updates.name !== undefined) body.name = updates.name;
    if (updates.currency !== undefined) body.currency = updates.currency;
    if (updates.currencySymbol !== undefined) body.currency_symbol = updates.currencySymbol;
    if (updates.monthlyIncome !== undefined) body.monthly_income = updates.monthlyIncome;
    if (updates.primaryGoal !== undefined) body.primary_goal = updates.primaryGoal;
    if (updates.employmentType !== undefined) body.employment_type = updates.employmentType;
    if (updates.savingsTargetPercent !== undefined)
      body.savings_target_percent = updates.savingsTargetPercent;
    if (updates.budgetStartDay !== undefined) body.budget_start_day = updates.budgetStartDay;
    if (updates.onboardingCompleted !== undefined)
      body.onboarding_completed = updates.onboardingCompleted;
    if (updates.themePreference !== undefined) body.theme_preference = updates.themePreference;
    if (updates.privacyHideBalances !== undefined)
      body.privacy_hide_balances = updates.privacyHideBalances;
    if (updates.numberingSystem !== undefined) body.numbering_system = updates.numberingSystem;
    if (updates.decimalMode !== undefined) body.decimal_mode = updates.decimalMode;
    if (updates.targetNeedsPercent !== undefined)
      body.target_needs_percent = updates.targetNeedsPercent;
    if (updates.targetWantsPercent !== undefined)
      body.target_wants_percent = updates.targetWantsPercent;
    if (updates.autoDetectSms !== undefined) body.auto_detect_sms = updates.autoDetectSms;
    if (updates.autoBackupEnabled !== undefined)
      body.auto_backup_enabled = updates.autoBackupEnabled;

    const raw = await this.client.request<any>('/api/v1/profile', {
      method: 'PUT',
      body,
    });
    const mapped = mapProfileFromApi(raw);
    setActiveCurrencyCode(mapped.currency, mapped.currencySymbol);
    if (mapped.numberingSystem) setActiveNumberingSystem(mapped.numberingSystem);
    if (mapped.decimalMode) setActiveDecimalMode(mapped.decimalMode);
    return mapped;
  }

  async getSplitContacts(): Promise<SplitContact[]> {
    const raw = await this.client.request<any[]>('/api/v1/splits/contacts');
    return Array.isArray(raw) ? raw.map(mapSplitContactFromApi) : [];
  }

  async addSplitContact(contact: Omit<SplitContact, 'id' | 'createdAt'>): Promise<SplitContact> {
    const raw = await this.client.request<any>('/api/v1/splits/contacts', {
      method: 'POST',
      body: {
        name: contact.name,
        phone: contact.phone,
        is_default_flatmate: Boolean(contact.isDefaultFlatmate),
      },
    });
    return mapSplitContactFromApi(raw);
  }

  async updateSplitContact(id: string, updates: Partial<SplitContact>): Promise<SplitContact> {
    const raw = await this.client.request<any>(`/api/v1/splits/contacts/${id}`, {
      method: 'PUT',
      body: {
        name: updates.name,
        phone: updates.phone,
        is_default_flatmate: updates.isDefaultFlatmate,
      },
    });
    return mapSplitContactFromApi(raw);
  }

  async settleContactBalance(payload: SettleContactPayload): Promise<{
    settlementTransaction: Transaction | null;
    updatedCount: number;
  }> {
    const raw = await this.client.request<any>('/api/v1/splits/settle', {
      method: 'POST',
      body: {
        contact_id: payload.contactId,
        account_id: payload.accountId,
        amount_paise: payload.amountPaise,
        notes: payload.notes,
      },
    });
    return {
      settlementTransaction: raw?.settlement_transaction
        ? mapTransactionFromApi(raw.settlement_transaction)
        : null,
      updatedCount: Array.isArray(raw?.updated_allocations) ? raw.updated_allocations.length : 0,
    };
  }

  async ingestSms(sender: string, body: string, timestamp?: string): Promise<Transaction> {
    const raw = await this.client.request<any>('/api/v1/sms/ingest', {
      method: 'POST',
      body: { sender, body, timestamp },
    });
    return mapTransactionFromApi(raw);
  }

  async exportBackup(): Promise<any> {
    return this.client.request<any>('/api/v1/profile/export');
  }

  async importBackup(bundle: any): Promise<{
    imported_accounts: number;
    imported_categories: number;
    imported_budgets: number;
    imported_contacts: number;
    imported_transactions: number;
    skipped_duplicates: number;
  }> {
    return this.client.request('/api/v1/profile/import', {
      method: 'POST',
      body: bundle,
    });
  }

  async batchImportTransactions(
    items: Array<Omit<Transaction, 'id' | 'createdAt' | 'updatedAt'>>
  ): Promise<{
    imported_count: number;
    skipped_duplicates: number;
    transactions: Transaction[];
  }> {
    const raw = await this.client.request<{
      imported_count: number;
      skipped_duplicates: number;
      transactions: any[];
    }>('/api/v1/transactions/batch', {
      method: 'POST',
      body: {
        transactions: items.map((tx) => ({
          account_id: tx.accountId,
          destination_account_id: tx.destinationAccountId,
          category_id: tx.categoryId,
          type: tx.type,
          amount: tx.amount,
          currency: 'INR',
          merchant_name: tx.merchantName,
          date: tx.date,
          source: tx.source || 'CSV_IMPORT',
          notes: tx.notes,
          is_refund: Boolean(tx.isRefund),
          sms_reference_id: tx.smsReferenceId,
        })),
      },
    });
    return {
      imported_count: Number(raw?.imported_count ?? 0),
      skipped_duplicates: Number(raw?.skipped_duplicates ?? 0),
      transactions: Array.isArray(raw?.transactions) ? raw.transactions.map(mapTransactionFromApi) : [],
    };
  }
}
