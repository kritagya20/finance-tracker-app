import {
  CreditCard,
  Landmark,
  CheckCircle2,
  AlertTriangle,
  Sparkles,
} from '../components/icons';
import { formatCurrency } from '@/domain/engine/moneyUtils';
import { apiClient, AUTH_ACCESS_TOKEN_KEY } from '@/lib/apiClient';
import { getSecureItem } from '@/lib/secureStorage';
import { formatDateTimeDDMMYYYY } from '@/domain/engine/dateUtils';

export interface NotificationItem {
  id: string;
  type: 'TRANSACTION' | 'ALERT' | 'SYSTEM';
  title: string;
  message: string;
  time: string;
  read: boolean;
  icon: any;
  color: string;
  bgColor: string;
}

let cachedNotifications: NotificationItem[] = [];
const listeners: Set<() => void> = new Set();

function mapNotificationFromApi(r: any): NotificationItem {
  const mappedType: NotificationItem['type'] =
    r.type === 'BUDGET_ALERT'
      ? 'ALERT'
      : r.type === 'SMS_CAPTURED' || r.type === 'SALARY_CREDITED'
      ? 'TRANSACTION'
      : 'SYSTEM';
  const icon =
    mappedType === 'ALERT'
      ? AlertTriangle
      : r.type === 'SALARY_CREDITED'
      ? CheckCircle2
      : mappedType === 'TRANSACTION'
      ? CreditCard
      : Sparkles;
  const color =
    mappedType === 'ALERT'
      ? '#f59e0b'
      : r.type === 'SALARY_CREDITED'
      ? '#10b981'
      : mappedType === 'TRANSACTION'
      ? '#f43f5e'
      : '#8b5cf6';

  return {
    id: r.id,
    type: mappedType,
    title: r.title,
    message: r.message,
    time: r.created_at ? formatDateTimeDDMMYYYY(r.created_at) : 'Recently',
    read: Boolean(r.is_read),
    icon,
    color,
    bgColor:
      mappedType === 'ALERT'
        ? 'rgba(245, 158, 11, 0.14)'
        : r.type === 'SALARY_CREDITED'
        ? 'rgba(16, 185, 129, 0.14)'
        : 'rgba(139, 92, 246, 0.14)',
  };
}

function mapFrontendTypeToApi(type: NotificationItem['type'], title: string): string {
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
      } catch {}
    });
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
            type: mapFrontendTypeToApi(item.type, item.title),
            title: item.title,
            message: item.message,
          },
        });
        const mapped = mapNotificationFromApi(created);
        cachedNotifications.unshift(mapped);
        this.notifyListeners();
        return mapped;
      } catch {
        // Fall through only if network/API creation fails
      }
    }

    const newNotif: NotificationItem = {
      id: item.id || `notif_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
      type: item.type,
      title: item.title,
      message: item.message,
      time: item.time || 'Just now',
      read: item.read ?? false,
      icon: item.icon || Sparkles,
      color: item.color || '#38bdf8',
      bgColor: item.bgColor || 'rgba(56, 189, 248, 0.14)',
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

    return await this.addNotification({
      type: 'SYSTEM',
      title: isCard ? 'New Card Detected' : 'New Bank Account Detected',
      message: `${accountName} ending in ••${accountMask} was auto-detected from SMS and added to your payment methods${balanceMsg}.`,
      icon: isCard ? CreditCard : Landmark,
      color: isCard ? '#a855f7' : '#38bdf8',
      bgColor: isCard ? 'rgba(168, 85, 247, 0.14)' : 'rgba(56, 189, 248, 0.14)',
    });
  }

  static async markAsRead(id: string): Promise<void> {
    cachedNotifications = cachedNotifications.map((n) => (n.id === id ? { ...n, read: true } : n));
    this.notifyListeners();
    const token = await getSecureItem(AUTH_ACCESS_TOKEN_KEY);
    if (token) {
      await apiClient.request(`/api/v1/notifications/${id}/read`, { method: 'PUT' });
    }
  }

  static async markAllAsRead(): Promise<void> {
    cachedNotifications = cachedNotifications.map((n) => ({ ...n, read: true }));
    this.notifyListeners();
    const token = await getSecureItem(AUTH_ACCESS_TOKEN_KEY);
    if (token) {
      await apiClient.request('/api/v1/notifications/read-all', { method: 'PUT' });
    }
  }

  static async deleteNotification(id: string): Promise<void> {
    cachedNotifications = cachedNotifications.filter((n) => n.id !== id);
    this.notifyListeners();
    const token = await getSecureItem(AUTH_ACCESS_TOKEN_KEY);
    if (token) {
      await apiClient.request(`/api/v1/notifications/${id}`, { method: 'DELETE' });
    }
  }

  static async clearAll(): Promise<void> {
    cachedNotifications = [];
    this.notifyListeners();
    const token = await getSecureItem(AUTH_ACCESS_TOKEN_KEY);
    if (token) {
      await apiClient.request('/api/v1/notifications', { method: 'DELETE' });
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
        title: 'Budget Alert',
        message: `You have reached ${Math.round(ratio * 100)}% of your monthly budget limit.`,
        icon: AlertTriangle,
        color: '#f59e0b',
        bgColor: 'rgba(245, 158, 11, 0.14)',
      });
    }
  }
}
