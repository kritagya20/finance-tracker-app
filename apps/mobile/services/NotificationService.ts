import { formatCurrency } from '@/domain/engine/moneyUtils';
import { apiClient, AUTH_ACCESS_TOKEN_KEY } from '@/lib/apiClient';
import { getSecureItem } from '@/lib/secureStorage';
import { formatDateTimeDDMMYYYY } from '@/domain/engine/dateUtils';

export type NotificationDomainType = 'TRANSACTION' | 'ALERT' | 'SYSTEM';

export interface NotificationItem {
  id: string;
  type: NotificationDomainType;
  apiType?: string;
  title: string;
  message: string;
  time: string;
  read: boolean;
}

let cachedNotifications: NotificationItem[] = [];
const listeners: Set<() => void> = new Set();

function mapNotificationFromApi(r: any): NotificationItem {
  const apiType = String(r?.type || 'SYSTEM');
  const mappedType: NotificationDomainType =
    apiType === 'BUDGET_ALERT' || apiType === 'BILL_DUE_REMINDER'
      ? 'ALERT'
      : apiType === 'SMS_CAPTURED' || apiType === 'SALARY_CREDITED'
        ? 'TRANSACTION'
        : 'SYSTEM';

  return {
    id: r.id,
    type: mappedType,
    apiType,
    title: r.title,
    message: r.message,
    time: r.created_at ? formatDateTimeDDMMYYYY(r.created_at) : 'Recently',
    read: Boolean(r.is_read),
  };
}

function mapFrontendTypeToApi(type: NotificationDomainType, title: string, apiType?: string): string {
  if (apiType) return apiType;
  if (type === 'ALERT') return 'BUDGET_ALERT';
  if (type === 'TRANSACTION') {
    return title.toLowerCase().includes('salary') ? 'SALARY_CREDITED' : 'SMS_CAPTURED';
  }
  return 'SYSTEM';
}

export class NotificationService {
  static subscribe(listener: () => void): () => void {
    listeners.add(listener);
    return () => listeners.delete(listener);
  }

  private static notifyListeners() {
    listeners.forEach((listener) => {
      try {
        listener();
      } catch {
        // Ignore subscriber error
      }
    });
  }

  /**
   * Clears in-memory cached notifications on logout or account deletion to prevent cross-account PII leaks.
   */
  static clearCache(): void {
    cachedNotifications = [];
    this.notifyListeners();
  }

  static async getNotifications(): Promise<NotificationItem[]> {
    const token = await getSecureItem(AUTH_ACCESS_TOKEN_KEY);
    if (!token) {
      return [...cachedNotifications];
    }

    const remote = await apiClient.request<any[]>('/api/v1/notifications');
    cachedNotifications = Array.isArray(remote) ? remote.map(mapNotificationFromApi) : [];
    return [...cachedNotifications];
  }

  static async addNotification(
    item: Omit<NotificationItem, 'id' | 'read' | 'time'> & {
      id?: string;
      time?: string;
      read?: boolean;
    }
  ): Promise<NotificationItem> {
    const token = await getSecureItem(AUTH_ACCESS_TOKEN_KEY);
    if (token) {
      try {
        const created = await apiClient.request<any>('/api/v1/notifications', {
          method: 'POST',
          body: {
            type: mapFrontendTypeToApi(item.type, item.title, item.apiType),
            title: item.title,
            message: item.message,
          },
        });
        const mapped = mapNotificationFromApi(created);
        cachedNotifications.unshift(mapped);
        this.notifyListeners();
        return mapped;
      } catch {
        // Fall through to local notification queue if offline
      }
    }

    const newNotif: NotificationItem = {
      id: item.id || `notif_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
      type: item.type,
      apiType: item.apiType,
      title: item.title,
      message: item.message,
      time: item.time || 'Just now',
      read: item.read ?? false,
    };

    cachedNotifications.unshift(newNotif);
    this.notifyListeners();
    return newNotif;
  }

  static async notifyNewPaymentAccount(
    accountName: string,
    accountMask: string,
    accountType: string,
    balancePaise?: number
  ): Promise<NotificationItem> {
    const isCard = accountType === 'CREDIT_CARD';
    const balanceMsg =
      balancePaise !== undefined && balancePaise > 0
        ? ` with tracked initial balance of ${formatCurrency(balancePaise)}`
        : '';

    return this.addNotification({
      type: 'SYSTEM',
      apiType: isCard ? 'NEW_CARD' : 'NEW_ACCOUNT',
      title: isCard ? 'New Card Detected' : 'New Bank Account Detected',
      message: `${accountName} ending in ••${accountMask} was auto-detected from SMS and added to your payment methods${balanceMsg}.`,
    });
  }

  static async markAsRead(id: string): Promise<void> {
    const snapshot = [...cachedNotifications];
    cachedNotifications = cachedNotifications.map((n) => (n.id === id ? { ...n, read: true } : n));
    this.notifyListeners();
    try {
      const token = await getSecureItem(AUTH_ACCESS_TOKEN_KEY);
      if (token) {
        await apiClient.request(`/api/v1/notifications/${id}/read`, { method: 'PUT' });
      }
    } catch (err) {
      cachedNotifications = snapshot;
      this.notifyListeners();
      throw err;
    }
  }

  static async markAllAsRead(): Promise<void> {
    const snapshot = [...cachedNotifications];
    cachedNotifications = cachedNotifications.map((n) => ({ ...n, read: true }));
    this.notifyListeners();
    try {
      const token = await getSecureItem(AUTH_ACCESS_TOKEN_KEY);
      if (token) {
        await apiClient.request('/api/v1/notifications/read-all', { method: 'PUT' });
      }
    } catch (err) {
      cachedNotifications = snapshot;
      this.notifyListeners();
      throw err;
    }
  }

  static async deleteNotification(id: string): Promise<void> {
    const snapshot = [...cachedNotifications];
    cachedNotifications = cachedNotifications.filter((n) => n.id !== id);
    this.notifyListeners();
    try {
      const token = await getSecureItem(AUTH_ACCESS_TOKEN_KEY);
      if (token) {
        await apiClient.request(`/api/v1/notifications/${id}`, { method: 'DELETE' });
      }
    } catch (err) {
      cachedNotifications = snapshot;
      this.notifyListeners();
      throw err;
    }
  }

  static async clearAll(): Promise<void> {
    const snapshot = [...cachedNotifications];
    cachedNotifications = [];
    this.notifyListeners();
    try {
      const token = await getSecureItem(AUTH_ACCESS_TOKEN_KEY);
      if (token) {
        await apiClient.request('/api/v1/notifications', { method: 'DELETE' });
      }
    } catch (err) {
      cachedNotifications = snapshot;
      this.notifyListeners();
      throw err;
    }
  }

  static async getUnreadCount(): Promise<number> {
    try {
      const items = await this.getNotifications();
      return items.filter((n) => !n.read).length;
    } catch {
      return cachedNotifications.filter((n) => !n.read).length;
    }
  }

  static async checkAndNotifyBudgetThreshold(spentPaise: number, limitPaise: number) {
    if (limitPaise <= 0) return;
    const ratio = spentPaise / limitPaise;
    if (ratio >= 0.8) {
      await this.addNotification({
        type: 'ALERT',
        apiType: 'BUDGET_ALERT',
        title: 'Budget Alert',
        message: `You have reached ${Math.round(ratio * 100)}% of your monthly budget limit.`,
      });
    }
  }
}
