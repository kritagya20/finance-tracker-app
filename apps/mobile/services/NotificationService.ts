import {
  CreditCard,
  Landmark,
  CheckCircle2,
  AlertTriangle,
  Sparkles,
  ShieldCheck,
} from '../components/icons';
import { formatCurrency } from '@/domain/engine/moneyUtils';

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

const DEFAULT_NOTIFICATIONS: NotificationItem[] = [
  {
    id: 'n-1',
    type: 'TRANSACTION',
    title: 'Salary Credited',
    message: 'Monthly salary of ₹85,000.00 has been credited to your HDFC account.',
    time: '24 Nov, 10:00 AM',
    read: false,
    icon: CheckCircle2,
    color: '#10b981',
    bgColor: 'rgba(16, 185, 129, 0.14)',
  },
  {
    id: 'n-2',
    type: 'ALERT',
    title: 'Budget Threshold Reached',
    message: 'You have spent 88% of your monthly Dining Out limit.',
    time: '26 Nov, 08:30 PM',
    read: false,
    icon: AlertTriangle,
    color: '#f59e0b',
    bgColor: 'rgba(245, 158, 11, 0.14)',
  },
  {
    id: 'n-3',
    type: 'SYSTEM',
    title: 'Weekly Wealth Insight',
    message: 'Great job! Your savings rate is at 90%, beating your baseline target.',
    time: '27 Nov, 09:00 AM',
    read: true,
    icon: Sparkles,
    color: '#8b5cf6',
    bgColor: 'rgba(139, 92, 246, 0.14)',
  },
  {
    id: 'n-4',
    type: 'TRANSACTION',
    title: 'Large Expense Detected',
    message: 'Payment of ₹4,500.00 was recorded for Apartment Maintenance.',
    time: '22 Nov, 02:15 PM',
    read: true,
    icon: CreditCard,
    color: '#f43f5e',
    bgColor: 'rgba(244, 63, 94, 0.14)',
  },
  {
    id: 'n-5',
    type: 'SYSTEM',
    title: 'Local Vault Encrypted',
    message: 'Your SQLite financial database was backed up and encrypted safely.',
    time: '20 Nov, 11:30 PM',
    read: true,
    icon: ShieldCheck,
    color: '#38bdf8',
    bgColor: 'rgba(56, 189, 248, 0.14)',
  },
];

let inMemoryNotifications: NotificationItem[] = [...DEFAULT_NOTIFICATIONS];
const listeners: Set<() => void> = new Set();

export class NotificationService {
  /**
   * Subscribe to real-time notification changes (for badges, list updates)
   */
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

  /**
   * Get all active notifications
   */
  static async getNotifications(): Promise<NotificationItem[]> {
    return [...inMemoryNotifications];
  }

  /**
   * Add a new notification to the top of the feed
   */
  static async addNotification(
    item: Omit<NotificationItem, 'id' | 'read' | 'time'> & {
      id?: string;
      time?: string;
      read?: boolean;
    }
  ): Promise<NotificationItem> {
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

    inMemoryNotifications.unshift(newNotif);
    this.notifyListeners();
    return newNotif;
  }

  /**
   * Auto-generated system notification when a new bank or card is detected from SMS
   */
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

  /**
   * Mark all notifications as read
   */
  static async markAllAsRead(): Promise<void> {
    inMemoryNotifications = inMemoryNotifications.map((n) => ({ ...n, read: true }));
    this.notifyListeners();
  }

  /**
   * Delete single notification
   */
  static async deleteNotification(id: string): Promise<void> {
    inMemoryNotifications = inMemoryNotifications.filter((n) => n.id !== id);
    this.notifyListeners();
  }

  /**
   * Clear all notifications
   */
  static async clearAll(): Promise<void> {
    inMemoryNotifications = [];
    this.notifyListeners();
  }

  /**
   * Count unread notifications
   */
  static async getUnreadCount(): Promise<number> {
    return inMemoryNotifications.filter((n) => !n.read).length;
  }

  /**
   * Schedule or trigger local budget threshold alert notification when spending exceeds 80%.
   */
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

  /**
   * Helper to format daily logging reminder notification.
   */
  static getDailyLoggingReminderPayload() {
    return {
      title: 'Daily Expense Tracker Reminder',
      body: "Don't forget to log today's purchases and receipts to keep your budgets accurate.",
    };
  }
}
