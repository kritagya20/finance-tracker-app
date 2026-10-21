import {
  Account,
  Budget,
  Category,
  FinanceSummary,
  Transaction,
  UserProfile,
} from '../../domain/models/types';
import { IFinanceRepository, TransactionFilter } from '../contracts/IFinanceRepository';
import { MockApiClient } from '../../data/data';
import { authApiClient } from '../api/authApiClient';

/**
 * MockFinanceRepository delegates to the centralized MockApiClient & data.ts store.
 * Changes persist automatically across the application in localStorage.
 */
export class MockFinanceRepository implements IFinanceRepository {
  async getSummary(): Promise<FinanceSummary> {
    const res = await MockApiClient.getSummary();
    return res.data;
  }

  async getTransactions(filter?: TransactionFilter): Promise<Transaction[]> {
    const res = await MockApiClient.getTransactions();
    let txs = res.data;

    if (filter) {
      if (filter.type) {
        txs = txs.filter((t) => t.type === filter.type);
      }
      if (filter.categoryId) {
        txs = txs.filter((t) => t.categoryId === filter.categoryId);
      }
      if (filter.source) {
        txs = txs.filter((t) => t.source === filter.source);
      }
      if (filter.query) {
        const q = filter.query.toLowerCase();
        txs = txs.filter(
          (t) =>
            t.merchantName.toLowerCase().includes(q) ||
            (t.notes && t.notes.toLowerCase().includes(q))
        );
      }
      if (filter.limit) {
        txs = txs.slice(0, filter.limit);
      }
    }

    return txs;
  }

  async getTransactionById(id: string): Promise<Transaction | null> {
    const res = await MockApiClient.getTransactions();
    return res.data.find((t) => t.id === id) || null;
  }

  async addTransaction(
    tx: Omit<Transaction, 'id' | 'createdAt' | 'updatedAt'>
  ): Promise<Transaction> {
    const res = await MockApiClient.addTransaction(tx);
    return res.data;
  }

  async updateTransaction(
    id: string,
    updates: Partial<Transaction>
  ): Promise<Transaction> {
    const res = await MockApiClient.updateTransaction(id, updates);
    return res.data;
  }

  async deleteTransaction(id: string): Promise<boolean> {
    const res = await MockApiClient.deleteTransaction(id);
    return res.success;
  }

  async getAccounts(): Promise<Account[]> {
    const res = await MockApiClient.getAccounts();
    return res.data;
  }

  async addAccount(account: Omit<Account, 'id'>): Promise<Account> {
    const res = await MockApiClient.addAccount(account);
    return res.data;
  }

  async deleteAccount(id: string): Promise<boolean> {
    const res = await MockApiClient.deleteAccount(id);
    return res.success;
  }

  async getCategories(): Promise<Category[]> {
    const res = await MockApiClient.getCategories();
    return res.data;
  }

  async addCategory(category: Omit<Category, 'id'>): Promise<Category> {
    const res = await MockApiClient.addCategory(category);
    return res.data;
  }

  async updateCategory(id: string, updates: Partial<Category>): Promise<Category> {
    const res = await MockApiClient.updateCategory(id, updates);
    return res.data;
  }

  async deleteCategory(id: string): Promise<boolean> {
    const res = await MockApiClient.deleteCategory(id);
    return res.success;
  }

  async getBudgets(): Promise<Budget[]> {
    const res = await MockApiClient.getBudgets();
    return res.data;
  }

  async setCategoryBudget(categoryId: string, limitAmount: number): Promise<Budget | null> {
    const res = await MockApiClient.setCategoryBudget(categoryId, limitAmount);
    return res.data;
  }

  async getProfile(): Promise<UserProfile> {
    const res = await MockApiClient.getProfile();
    const localProfile = res.data;

    // Check if user has an active authenticated session
    const hasToken = authApiClient.getAccessToken();
    const isAuth = typeof window !== 'undefined' && localStorage.getItem('is_authenticated') === 'true';

    if (hasToken || isAuth) {
      try {
        const meRes = await authApiClient.getMe();
        if (meRes.success && meRes.data) {
          const user = meRes.data;
          const merged: UserProfile = {
            ...localProfile,
            id: user.id || localProfile.id,
            name: user.name || localProfile.name,
            email: user.email || localProfile.email,
            phone: user.mobile || localProfile.phone,
            mobile: user.mobile,
            is_active: user.is_active,
            is_verified: user.is_verified,
            createdAt: user.created_at || localProfile.createdAt,
            created_at: user.created_at,
            updatedAt: user.updated_at || localProfile.updatedAt,
            updated_at: user.updated_at,
          };
          // Sync merged profile locally so in-memory store remains in lockstep
          await MockApiClient.updateProfile(merged);
          return merged;
        }
      } catch (err) {
        console.warn('Unable to sync profile from /api/v1/auth/me:', err);
      }
    }

    return localProfile;
  }

  async updateProfile(updates: Partial<UserProfile>): Promise<UserProfile> {
    const res = await MockApiClient.updateProfile(updates);
    return res.data;
  }
}

export const financeRepository = new MockFinanceRepository();
