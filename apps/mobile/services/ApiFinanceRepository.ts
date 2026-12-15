import { ApiClient, apiClient as defaultApiClient } from '@/lib/apiClient';
import { appQueryCache, DEFAULT_STALE_TIMES, QueryCache } from '@/lib/queryCache';
import {
  CreateRecurringSeriesPayload,
  IFinanceRepository,
  MonthlyTransactionTotal,
  MutationOptions,
  ReadOptions,
  SettleContactPayload,
  TransactionFeedFilter,
  TransactionFeedPage,
  TransactionFilter,
  UpdateRecurringSeriesPayload,
} from '@/services/contracts/IFinanceRepository';
import {
  Account,
  Budget,
  Category,
  CategoryType,
  FinanceSummary,
  ParsedStatementResult,
  PeerSplitAllocation,
  RecurringSeriesDetail,
  RecurringSeriesRollup,
  RecurringSeriesWithStats,
  SplitContact,
  StatementUploadInput,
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
    recurringSeriesId: raw.recurring_series_id ?? undefined,
  };
}

export function mapRecurringSeriesFromApi(raw: any): RecurringSeriesWithStats {
  return {
    id: raw.id,
    userId: raw.user_id || '',
    title: raw.title || '',
    seriesKind: raw.series_kind || 'TRACKED_GROUP',
    type: raw.type || 'EXPENSE',
    defaultCategoryId: raw.default_category_id ?? undefined,
    defaultAccountId: raw.default_account_id ?? undefined,
    referenceAmount: raw.reference_amount != null ? Number(raw.reference_amount) : undefined,
    matchKeywords: Array.isArray(raw.match_keywords) ? raw.match_keywords : [],
    groupInFeed: raw.group_in_feed !== undefined ? Boolean(raw.group_in_feed) : true,
    frequency: raw.frequency ?? undefined,
    dayOfMonth: raw.day_of_month != null ? Number(raw.day_of_month) : undefined,
    nextDueDate: raw.next_due_date ?? undefined,
    remindWhenDue: Boolean(raw.remind_when_due),
    status: raw.status || 'ACTIVE',
    createdAt: raw.created_at || '',
    updatedAt: raw.updated_at || '',
    thisMonthAmount: Number(raw.this_month_amount ?? 0),
    thisMonthCount: Number(raw.this_month_count ?? 0),
    prevMonthAmount: Number(raw.prev_month_amount ?? 0),
    prevMonthCount: Number(raw.prev_month_count ?? 0),
    allTimeAmount: Number(raw.all_time_amount ?? 0),
    allTimeCount: Number(raw.all_time_count ?? 0),
    averageAmount: Number(raw.average_amount ?? 0),
    lastEntryDate: raw.last_entry_date ?? undefined,
  };
}

export function mapRecurringRollupFromApi(raw: any): RecurringSeriesRollup {
  return {
    seriesId: raw.series_id,
    title: raw.title || '',
    seriesKind: raw.series_kind || 'TRACKED_GROUP',
    type: raw.type || 'EXPENSE',
    categoryId: raw.category_id ?? undefined,
    referenceAmount: raw.reference_amount != null ? Number(raw.reference_amount) : undefined,
    year: Number(raw.year ?? 2026),
    month: Number(raw.month ?? 1),
    totalAmount: Number(raw.total_amount ?? 0),
    entryCount: Number(raw.entry_count ?? 0),
    averageAmount: Number(raw.average_amount ?? 0),
    latestDate: raw.latest_date || new Date().toISOString(),
  };
}

export function mapRecurringDetailFromApi(raw: any): RecurringSeriesDetail {
  return {
    series: mapRecurringSeriesFromApi(raw?.series || {}),
    transactions: Array.isArray(raw?.transactions) ? raw.transactions.map(mapTransactionFromApi) : [],
    unlinkedMatchCount: Number(raw?.unlinked_match_count ?? 0),
    unlinkedMatchTotal: Number(raw?.unlinked_match_total ?? 0),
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
    activityGroupRecurring:
      raw.activity_group_recurring !== undefined ? Boolean(raw.activity_group_recurring) : true,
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
  private readonly cache: QueryCache;

  constructor(client: ApiClient = defaultApiClient, cache?: QueryCache) {
    this.client = client;
    this.cache = cache ?? (client === defaultApiClient ? appQueryCache : new QueryCache());
  }

  async getSummary(options?: ReadOptions): Promise<FinanceSummary> {
    return this.cache.getOrFetch(
      'summary',
      async () => {
        const raw = await this.client.request<any>('/api/v1/analytics/summary', {
          signal: options?.signal,
        });
        return mapSummaryFromApi(raw);
      },
      {
        staleTimeMs: DEFAULT_STALE_TIMES.summary,
        tags: ['summary'],
        forceRefresh: options?.forceRefresh,
        skipCache: Boolean(options?.signal),
      }
    );
  }

  async getTransactions(filter?: TransactionFilter, options?: ReadOptions): Promise<Transaction[]> {
    const params = new URLSearchParams();
    params.set('limit', String(filter?.limit ?? 1000));
    if (filter?.type) params.set('type', filter.type);
    if (filter?.categoryId) params.set('category_id', filter.categoryId);
    if (filter?.query) params.set('q', filter.query);
    if (filter?.source) params.set('source', filter.source);

    const qs = params.toString();
    return this.cache.getOrFetch(
      `transactions:${qs}`,
      async () => {
        const res = await this.client.request<{ transactions: any[] }>(`/api/v1/transactions?${qs}`, {
          signal: options?.signal,
        });
        return Array.isArray(res?.transactions) ? res.transactions.map(mapTransactionFromApi) : [];
      },
      {
        staleTimeMs: DEFAULT_STALE_TIMES.transactions,
        tags: ['transactions'],
        forceRefresh: options?.forceRefresh,
        skipCache: Boolean(options?.signal),
      }
    );
  }

  async getTransactionsPage(
    filter?: TransactionFeedFilter,
    options?: ReadOptions
  ): Promise<TransactionFeedPage> {
    const params = new URLSearchParams();
    params.set('mode', 'cursor');
    params.set('limit', String(filter?.limit ?? 25));
    if (filter?.cursor) params.set('cursor', filter.cursor);
    if (filter?.type) params.set('type', filter.type);
    if (filter?.categoryId) params.set('category_id', filter.categoryId);
    if (filter?.accountId) params.set('account_id', filter.accountId);
    if (filter?.recurringSeriesId) params.set('recurring_series_id', filter.recurringSeriesId);
    if (filter?.source) params.set('source', filter.source);
    if (filter?.query) params.set('q', filter.query);
    if (filter?.startDate) params.set('start_date', filter.startDate);
    if (filter?.endDate) params.set('end_date', filter.endDate);
    if (filter?.amountBuckets && filter.amountBuckets.length > 0) {
      params.set('amount_buckets', filter.amountBuckets.join(','));
    }
    if (filter?.investmentOnly) params.set('payment_type', 'INVESTMENT');
    if (filter?.groupRecurring) params.set('group_recurring', 'true');
    if (filter?.includeTotals) params.set('include_totals', 'true');
    const tzOffset =
      filter?.tzOffsetMinutes !== undefined
        ? filter.tzOffsetMinutes
        : -new Date().getTimezoneOffset();
    params.set('tz_offset', String(tzOffset));

    const qs = params.toString();
    return this.cache.getOrFetch(
      `transactionsPage:${qs}`,
      async () => {
        const res = await this.client.request<{
          transactions?: any[];
          next_cursor?: string | null;
          has_more?: boolean;
          monthly_totals?: any[];
          series_rollups?: any[];
        }>(`/api/v1/transactions?${qs}`, {
          signal: options?.signal,
        });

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
        const seriesRollups: RecurringSeriesRollup[] = Array.isArray(res?.series_rollups)
          ? res.series_rollups.map(mapRecurringRollupFromApi)
          : [];

        return {
          transactions,
          nextCursor: res?.next_cursor ?? null,
          hasMore: Boolean(res?.has_more),
          monthlyTotals,
          seriesRollups,
        };
      },
      {
        staleTimeMs: DEFAULT_STALE_TIMES.transactions,
        tags: ['transactions'],
        forceRefresh: options?.forceRefresh,
        skipCache: Boolean(options?.signal || filter?.cursor),
      }
    );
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

  async addTransaction(
    tx: Omit<Transaction, 'id' | 'createdAt' | 'updatedAt'>,
    options?: MutationOptions
  ): Promise<Transaction> {
    const raw = await this.client.request<any>('/api/v1/transactions', {
      method: 'POST',
      idempotencyKey: options?.idempotencyKey,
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
        recurring_series_id: tx.recurringSeriesId,
      },
    });
    this.cache.invalidateTags(
      'transactions',
      'summary',
      'analytics',
      'accounts',
      'budgets',
      'splits',
      'recurring'
    );
    return mapTransactionFromApi(raw);
  }

  async updateTransaction(
    id: string,
    updates: Partial<Transaction> & { clearRecurringSeries?: boolean }
  ): Promise<Transaction> {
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
        recurring_series_id: updates.recurringSeriesId,
        clear_recurring_series: updates.clearRecurringSeries,
      },
    });
    this.cache.invalidateTags(
      'transactions',
      'summary',
      'analytics',
      'accounts',
      'budgets',
      'splits',
      'recurring'
    );
    return mapTransactionFromApi(raw);
  }

  async deleteTransaction(id: string): Promise<boolean> {
    await this.client.request(`/api/v1/transactions/${id}`, { method: 'DELETE' });
    this.cache.invalidateTags(
      'transactions',
      'summary',
      'analytics',
      'accounts',
      'budgets',
      'splits',
      'recurring'
    );
    return true;
  }

  async getAccounts(options?: ReadOptions): Promise<Account[]> {
    return this.cache.getOrFetch(
      'accounts',
      async () => {
        const raw = await this.client.request<any[]>('/api/v1/accounts', {
          signal: options?.signal,
        });
        return Array.isArray(raw) ? raw.map(mapAccountFromApi) : [];
      },
      {
        staleTimeMs: DEFAULT_STALE_TIMES.accounts,
        tags: ['accounts'],
        forceRefresh: options?.forceRefresh,
        skipCache: Boolean(options?.signal),
      }
    );
  }

  async addAccount(account: Omit<Account, 'id'>, options?: MutationOptions): Promise<Account> {
    const raw = await this.client.request<any>('/api/v1/accounts', {
      method: 'POST',
      idempotencyKey: options?.idempotencyKey,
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
    const created = mapAccountFromApi(raw);
    const cached = this.cache.getData<Account[]>('accounts');
    if (cached) {
      this.cache.setData('accounts', [...cached, created], ['accounts']);
    }
    this.cache.invalidateTags('summary');
    return created;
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
    const updated = mapAccountFromApi(raw);
    const cached = this.cache.getData<Account[]>('accounts');
    if (cached) {
      this.cache.setData(
        'accounts',
        cached.map((a) => (a.id === id ? updated : a)),
        ['accounts']
      );
    }
    this.cache.invalidateTags('summary', 'transactions');
    return updated;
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
    const cached = this.cache.getData<Account[]>('accounts');
    if (cached) {
      this.cache.setData(
        'accounts',
        cached.filter((a) => a.id !== id),
        ['accounts']
      );
    }
    this.cache.invalidateTags('summary', 'transactions', 'analytics');
    return true;
  }

  async getCategories(options?: ReadOptions): Promise<Category[]> {
    return this.cache.getOrFetch(
      'categories',
      async () => {
        const raw = await this.client.request<any[]>('/api/v1/categories', {
          signal: options?.signal,
        });
        return Array.isArray(raw) ? raw.map(mapCategoryFromApi) : [];
      },
      {
        staleTimeMs: DEFAULT_STALE_TIMES.categories,
        tags: ['categories'],
        forceRefresh: options?.forceRefresh,
        skipCache: Boolean(options?.signal),
      }
    );
  }

  async addCategory(category: Omit<Category, 'id'>, options?: MutationOptions): Promise<Category> {
    const raw = await this.client.request<any>('/api/v1/categories', {
      method: 'POST',
      idempotencyKey: options?.idempotencyKey,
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
    const created = mapCategoryFromApi(raw);
    const cached = this.cache.getData<Category[]>('categories');
    if (cached) {
      this.cache.setData('categories', [...cached, created], ['categories']);
    }
    return created;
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
    const updated = mapCategoryFromApi(raw);
    const cached = this.cache.getData<Category[]>('categories');
    if (cached) {
      this.cache.setData(
        'categories',
        cached.map((c) => (c.id === id ? updated : c)),
        ['categories']
      );
    }
    this.cache.invalidateTags('analytics', 'transactions');
    return updated;
  }

  async deleteCategory(id: string): Promise<boolean> {
    await this.client.request(`/api/v1/categories/${id}`, { method: 'DELETE' });
    const cached = this.cache.getData<Category[]>('categories');
    if (cached) {
      this.cache.setData(
        'categories',
        cached.filter((c) => c.id !== id),
        ['categories']
      );
    }
    this.cache.invalidateTags('budgets', 'analytics', 'transactions');
    return true;
  }

  async getBudgets(options?: ReadOptions): Promise<Budget[]> {
    return this.cache.getOrFetch(
      'budgets',
      async () => {
        const raw = await this.client.request<any[]>('/api/v1/budgets', {
          signal: options?.signal,
        });
        return Array.isArray(raw)
          ? raw.map((b) => ({
              id: b.id,
              categoryId: b.category_id,
              limitAmount: Number(b.limit_amount ?? 0),
              period: b.period || 'MONTHLY',
              alertThresholdPercent: Number(b.alert_threshold_percent ?? 80),
            }))
          : [];
      },
      {
        staleTimeMs: DEFAULT_STALE_TIMES.budgets,
        tags: ['budgets'],
        forceRefresh: options?.forceRefresh,
        skipCache: Boolean(options?.signal),
      }
    );
  }

  async setCategoryBudget(
    categoryId: string,
    limitAmount: number,
    options?: MutationOptions
  ): Promise<Budget | null> {
    if (limitAmount <= 0) {
      const existing = await this.getBudgets();
      const target = existing.find((b) => b.categoryId === categoryId);
      if (target) {
        await this.client.request(`/api/v1/budgets/${target.id}`, { method: 'DELETE' });
        this.cache.invalidateTags('budgets', 'summary', 'analytics');
      }
      return null;
    }
    const raw = await this.client.request<any>('/api/v1/budgets', {
      method: 'POST',
      idempotencyKey: options?.idempotencyKey,
      body: {
        category_id: categoryId,
        limit_amount: limitAmount,
        period: 'MONTHLY',
        alert_threshold: 80,
      },
    });
    const budget: Budget = {
      id: raw.id,
      categoryId: raw.category_id,
      limitAmount: Number(raw.limit_amount ?? 0),
      period: raw.period || 'MONTHLY',
      alertThresholdPercent: Number(raw.alert_threshold_percent ?? 80),
    };
    this.cache.invalidateTags('budgets', 'summary', 'analytics');
    return budget;
  }

  async getProfile(options?: ReadOptions): Promise<UserProfile> {
    return this.cache.getOrFetch(
      'profile',
      async () => {
        const [finProfile, userMe] = await Promise.all([
          this.client.request<any>('/api/v1/profile', { signal: options?.signal }),
          this.client.request<any>('/api/v1/auth/me', { signal: options?.signal }).catch(() => null),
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
      },
      {
        staleTimeMs: DEFAULT_STALE_TIMES.profile,
        tags: ['profile'],
        forceRefresh: options?.forceRefresh,
        skipCache: Boolean(options?.signal),
      }
    );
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
    if (updates.activityGroupRecurring !== undefined)
      body.activity_group_recurring = updates.activityGroupRecurring;

    const raw = await this.client.request<any>('/api/v1/profile', {
      method: 'PUT',
      body,
    });
    const mapped = mapProfileFromApi(raw);
    const prev = this.cache.getData<UserProfile>('profile');
    const merged: UserProfile = {
      ...(prev || ({} as UserProfile)),
      ...mapped,
      name: mapped.name || updates.name || prev?.name || '',
      email: mapped.email || prev?.email || '',
      mobile: mapped.mobile || prev?.mobile || '',
    };
    this.cache.setData('profile', merged, ['profile']);

    if (
      updates.currency !== undefined ||
      updates.monthlyIncome !== undefined ||
      updates.targetNeedsPercent !== undefined ||
      updates.targetWantsPercent !== undefined ||
      updates.savingsTargetPercent !== undefined ||
      updates.budgetStartDay !== undefined
    ) {
      this.cache.invalidateTags('summary', 'analytics');
    }

    setActiveCurrencyCode(merged.currency, merged.currencySymbol);
    if (merged.numberingSystem) setActiveNumberingSystem(merged.numberingSystem);
    if (merged.decimalMode) setActiveDecimalMode(merged.decimalMode);
    return merged;
  }

  async getSplitContacts(options?: ReadOptions): Promise<SplitContact[]> {
    return this.cache.getOrFetch(
      'splitContacts',
      async () => {
        const raw = await this.client.request<any[]>('/api/v1/splits/contacts', {
          signal: options?.signal,
        });
        return Array.isArray(raw) ? raw.map(mapSplitContactFromApi) : [];
      },
      {
        staleTimeMs: DEFAULT_STALE_TIMES.splits,
        tags: ['splits'],
        forceRefresh: options?.forceRefresh,
        skipCache: Boolean(options?.signal),
      }
    );
  }

  async addSplitContact(
    contact: Omit<SplitContact, 'id' | 'createdAt'>,
    options?: MutationOptions
  ): Promise<SplitContact> {
    const raw = await this.client.request<any>('/api/v1/splits/contacts', {
      method: 'POST',
      idempotencyKey: options?.idempotencyKey,
      body: {
        name: contact.name,
        phone: contact.phone,
        is_default_flatmate: Boolean(contact.isDefaultFlatmate),
      },
    });
    const created = mapSplitContactFromApi(raw);
    const cached = this.cache.getData<SplitContact[]>('splitContacts');
    if (cached) {
      this.cache.setData('splitContacts', [...cached, created], ['splits']);
    }
    return created;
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
    const updated = mapSplitContactFromApi(raw);
    const cached = this.cache.getData<SplitContact[]>('splitContacts');
    if (cached) {
      this.cache.setData(
        'splitContacts',
        cached.map((c) => (c.id === id ? updated : c)),
        ['splits']
      );
    }
    this.cache.invalidateTags('transactions');
    return updated;
  }

  async settleContactBalance(
    payload: SettleContactPayload,
    options?: MutationOptions
  ): Promise<{
    settlementTransaction: Transaction | null;
    updatedCount: number;
  }> {
    const raw = await this.client.request<any>('/api/v1/splits/settle', {
      method: 'POST',
      idempotencyKey: options?.idempotencyKey,
      body: {
        contact_id: payload.contactId,
        account_id: payload.accountId,
        amount_paise: payload.amountPaise,
        notes: payload.notes,
      },
    });
    this.cache.invalidateTags('splits', 'transactions', 'accounts', 'summary', 'analytics');
    return {
      settlementTransaction: raw?.settlement_transaction
        ? mapTransactionFromApi(raw.settlement_transaction)
        : null,
      updatedCount: Array.isArray(raw?.updated_allocations) ? raw.updated_allocations.length : 0,
    };
  }

  async ingestSms(
    sender: string,
    body: string,
    timestamp?: string,
    options?: MutationOptions & { mode?: 'auto' | 'manual' }
  ): Promise<Transaction> {
    const raw = await this.client.request<any>('/api/v1/sms/ingest', {
      method: 'POST',
      idempotencyKey: options?.idempotencyKey,
      body: { sender, body, timestamp, mode: options?.mode },
    });
    this.cache.invalidateTags('transactions', 'summary', 'analytics', 'accounts', 'recurring');
    return mapTransactionFromApi(raw);
  }

  async getSmsIngestKeyStatus(): Promise<{
    active: boolean;
    keyPrefix?: string;
    platform?: 'ANDROID_BG' | 'IOS_SHORTCUT';
    lastUsedAt?: string;
    createdAt?: string;
  }> {
    const raw = await this.client.request<any>('/api/v1/sms/ingest-key/status');
    return {
      active: Boolean(raw?.active),
      keyPrefix: raw?.key_prefix,
      platform: raw?.platform,
      lastUsedAt: raw?.last_used_at,
      createdAt: raw?.created_at,
    };
  }

  async createSmsIngestKey(platform: 'ANDROID_BG' | 'IOS_SHORTCUT'): Promise<{
    ingestKey: string;
    status: {
      active: boolean;
      keyPrefix?: string;
      platform?: 'ANDROID_BG' | 'IOS_SHORTCUT';
      lastUsedAt?: string;
      createdAt?: string;
    };
  }> {
    const raw = await this.client.request<any>('/api/v1/sms/ingest-key', {
      method: 'POST',
      body: { platform },
    });
    return {
      ingestKey: String(raw?.ingest_key || ''),
      status: {
        active: Boolean(raw?.status?.active ?? true),
        keyPrefix: raw?.status?.key_prefix,
        platform: raw?.status?.platform || platform,
        lastUsedAt: raw?.status?.last_used_at,
        createdAt: raw?.status?.created_at,
      },
    };
  }

  async revokeSmsIngestKey(): Promise<void> {
    await this.client.request('/api/v1/sms/ingest-key', {
      method: 'DELETE',
    });
  }

  async registerPushToken(expoPushToken: string, platform: 'android' | 'ios'): Promise<void> {
    await this.client.request('/api/v1/notifications/push-token', {
      method: 'POST',
      body: { expo_push_token: expoPushToken, platform },
    });
  }

  async unregisterPushToken(expoPushToken: string): Promise<void> {
    await this.client.request('/api/v1/notifications/push-token', {
      method: 'DELETE',
      body: { expo_push_token: expoPushToken },
    });
  }

  async exportBackup(): Promise<any> {
    return this.client.request<any>('/api/v1/profile/export');
  }

  async importBackup(
    bundle: any,
    options?: MutationOptions
  ): Promise<{
    imported_accounts: number;
    imported_categories: number;
    imported_budgets: number;
    imported_contacts: number;
    imported_transactions: number;
    skipped_duplicates: number;
  }> {
    const res = await this.client.request<{
      imported_accounts: number;
      imported_categories: number;
      imported_budgets: number;
      imported_contacts: number;
      imported_transactions: number;
      skipped_duplicates: number;
    }>('/api/v1/profile/import', {
      method: 'POST',
      idempotencyKey: options?.idempotencyKey,
      body: bundle,
    });
    this.cache.invalidateAll();
    return res;
  }

  async batchImportTransactions(
    items: Array<Omit<Transaction, 'id' | 'createdAt' | 'updatedAt'>>,
    options?: MutationOptions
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
      idempotencyKey: options?.idempotencyKey,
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
          recurring_series_id: tx.recurringSeriesId,
        })),
      },
    });
    this.cache.invalidateAll();
    return {
      imported_count: Number(raw?.imported_count ?? 0),
      skipped_duplicates: Number(raw?.skipped_duplicates ?? 0),
      transactions: Array.isArray(raw?.transactions) ? raw.transactions.map(mapTransactionFromApi) : [],
    };
  }

  async parseStatementFile(input: StatementUploadInput): Promise<ParsedStatementResult> {
    const formData = new FormData();
    formData.append('file', input.file);
    if (input.accountId) {
      formData.append('account_id', input.accountId);
    }
    if (input.preset) {
      formData.append('preset', input.preset);
    }
    if (input.sheetName) {
      formData.append('sheet_name', input.sheetName);
    }
    if (input.customMapping) {
      formData.append(
        'custom_mapping',
        JSON.stringify({
          date_index: input.customMapping.dateIndex,
          narration_index: input.customMapping.narrationIndex,
          debit_index: input.customMapping.debitIndex,
          credit_index: input.customMapping.creditIndex,
          amount_index: input.customMapping.amountIndex,
          dr_cr_index: input.customMapping.drCrIndex,
          ref_index: input.customMapping.refIndex,
        })
      );
    }

    const raw = await this.client.request<any>('/api/v1/statements/parse', {
      method: 'POST',
      body: formData,
    });
    return mapStatementResultFromApi(raw);
  }

  async getRecurringSeries(
    includeArchived = false,
    options?: ReadOptions
  ): Promise<RecurringSeriesWithStats[]> {
    const tzOffset = -new Date().getTimezoneOffset();
    const params = new URLSearchParams({ tz_offset: String(tzOffset) });
    if (includeArchived) params.set('include_archived', 'true');
    return this.cache.getOrFetch(
      `recurring:${includeArchived}:${tzOffset}`,
      async () => {
        const raw = await this.client.request<any[]>(`/api/v1/recurring?${params.toString()}`, {
          signal: options?.signal,
        });
        return Array.isArray(raw) ? raw.map(mapRecurringSeriesFromApi) : [];
      },
      {
        staleTimeMs: DEFAULT_STALE_TIMES.recurring,
        tags: ['recurring'],
        forceRefresh: options?.forceRefresh,
        skipCache: Boolean(options?.signal),
      }
    );
  }

  async createRecurringSeries(
    payload: CreateRecurringSeriesPayload,
    options?: MutationOptions
  ): Promise<RecurringSeriesDetail> {
    const tzOffset = -new Date().getTimezoneOffset();
    const raw = await this.client.request<any>(`/api/v1/recurring?tz_offset=${tzOffset}`, {
      method: 'POST',
      idempotencyKey: options?.idempotencyKey,
      body: {
        title: payload.title,
        series_kind: payload.seriesKind,
        type: payload.type || 'EXPENSE',
        default_category_id: payload.defaultCategoryId,
        default_account_id: payload.defaultAccountId,
        reference_amount: payload.referenceAmount,
        match_keywords: payload.matchKeywords,
        group_in_feed: payload.groupInFeed,
        frequency: payload.frequency,
        day_of_month: payload.dayOfMonth,
        next_due_date: payload.nextDueDate,
        remind_when_due: payload.remindWhenDue,
        auto_backfill: Boolean(payload.autoBackfill),
      },
    });
    this.cache.invalidateTags('recurring', 'transactions');
    return mapRecurringDetailFromApi(raw);
  }

  async getRecurringSeriesDetail(id: string): Promise<RecurringSeriesDetail> {
    const tzOffset = -new Date().getTimezoneOffset();
    const raw = await this.client.request<any>(`/api/v1/recurring/${id}?tz_offset=${tzOffset}`);
    return mapRecurringDetailFromApi(raw);
  }

  async updateRecurringSeries(
    id: string,
    payload: UpdateRecurringSeriesPayload
  ): Promise<RecurringSeriesDetail> {
    const tzOffset = -new Date().getTimezoneOffset();
    const body: Record<string, any> = {};
    if (payload.title !== undefined) body.title = payload.title;
    if (payload.seriesKind !== undefined) body.series_kind = payload.seriesKind;
    if (payload.type !== undefined) body.type = payload.type;
    if (payload.defaultCategoryId === null) body.clear_default_category = true;
    else if (payload.defaultCategoryId !== undefined) body.default_category_id = payload.defaultCategoryId;
    if (payload.defaultAccountId === null) body.clear_default_account = true;
    else if (payload.defaultAccountId !== undefined) body.default_account_id = payload.defaultAccountId;
    if (payload.referenceAmount === null) body.clear_reference_amount = true;
    else if (payload.referenceAmount !== undefined) body.reference_amount = payload.referenceAmount;
    if (payload.matchKeywords !== undefined) body.match_keywords = payload.matchKeywords;
    if (payload.groupInFeed !== undefined) body.group_in_feed = payload.groupInFeed;
    if (payload.frequency !== undefined) body.frequency = payload.frequency;
    if (payload.dayOfMonth !== undefined) body.day_of_month = payload.dayOfMonth;
    if (payload.nextDueDate !== undefined) body.next_due_date = payload.nextDueDate;
    if (payload.remindWhenDue !== undefined) body.remind_when_due = payload.remindWhenDue;
    if (payload.status !== undefined) body.status = payload.status;

    const raw = await this.client.request<any>(`/api/v1/recurring/${id}?tz_offset=${tzOffset}`, {
      method: 'PUT',
      body,
    });
    this.cache.invalidateTags('recurring', 'transactions');
    return mapRecurringDetailFromApi(raw);
  }

  async deleteRecurringSeries(id: string, hardDelete = true): Promise<boolean> {
    await this.client.request(`/api/v1/recurring/${id}?hard=${hardDelete ? 'true' : 'false'}`, {
      method: 'DELETE',
    });
    this.cache.invalidateTags('recurring', 'transactions');
    return true;
  }

  async backfillRecurringSeries(
    id: string,
    options?: MutationOptions
  ): Promise<{ linkedCount: number; detail: RecurringSeriesDetail }> {
    const tzOffset = -new Date().getTimezoneOffset();
    const raw = await this.client.request<any>(`/api/v1/recurring/${id}/backfill?tz_offset=${tzOffset}`, {
      method: 'POST',
      idempotencyKey: options?.idempotencyKey,
    });
    this.cache.invalidateTags('recurring', 'transactions');
    return {
      linkedCount: Number(raw?.linked_count ?? 0),
      detail: mapRecurringDetailFromApi(raw?.detail),
    };
  }
}

export function mapStatementResultFromApi(raw: any): ParsedStatementResult {
  const m = raw?.mapping || {};
  return {
    fileFormat: String(raw?.file_format || 'CSV'),
    detectedBank: String(raw?.detected_bank || 'CUSTOM'),
    sheetName: raw?.sheet_name || undefined,
    availableSheets: Array.isArray(raw?.available_sheets) ? raw.available_sheets.map(String) : undefined,
    selectedSheet: raw?.selected_sheet || undefined,
    headers: Array.isArray(raw?.headers) ? raw.headers.map(String) : [],
    sampleRow: Array.isArray(raw?.sample_row) ? raw.sample_row.map(String) : undefined,
    mapping: {
      dateIndex: Number(m.date_index ?? 0),
      narrationIndex: Number(m.narration_index ?? 1),
      debitIndex: Number(m.debit_index ?? 2),
      creditIndex: Number(m.credit_index ?? 3),
      amountIndex: m.amount_index !== undefined && m.amount_index !== null ? Number(m.amount_index) : undefined,
      drCrIndex: m.dr_cr_index !== undefined && m.dr_cr_index !== null ? Number(m.dr_cr_index) : undefined,
      refIndex: m.ref_index !== undefined && m.ref_index !== null ? Number(m.ref_index) : undefined,
    },
    rows: Array.isArray(raw?.rows)
      ? raw.rows.map((r: any) => ({
          rowIndex: Number(r?.row_index ?? 0),
          sheetName: r?.sheet_name || undefined,
          date: String(r?.date || ''),
          merchantName: String(r?.merchant_name || ''),
          amount: Number(r?.amount ?? 0),
          type: (r?.type || 'EXPENSE') as ParsedStatementResult['rows'][number]['type'],
          referenceId: r?.reference_id || undefined,
          isRefund: Boolean(r?.is_refund),
          isCreditCardBill: Boolean(r?.is_credit_card_bill),
          isDuplicate: Boolean(r?.is_duplicate),
          duplicateReason: r?.duplicate_reason || undefined,
          suggestedSeriesId: r?.suggested_series_id || undefined,
          suggestedSeriesTitle: r?.suggested_series_title || undefined,
          rawLineSummary: String(r?.raw_line_summary || ''),
        }))
      : [],
    validCount: Number(raw?.valid_count ?? 0),
    duplicateCount: Number(raw?.duplicate_count ?? 0),
    skippedInvalidCount: Number(raw?.skipped_invalid_count ?? 0),
    totalDebitedPaise: Number(raw?.total_debited_paise ?? 0),
    totalCreditedPaise: Number(raw?.total_credited_paise ?? 0),
  };
}
