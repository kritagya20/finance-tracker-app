export class NotificationService {
  /**
   * Schedule or trigger local budget threshold alert notification when spending exceeds 80%.
   */
  static async checkAndNotifyBudgetThreshold(spentPaise: number, limitPaise: number) {
    if (limitPaise <= 0) return;
    const ratio = spentPaise / limitPaise;
    if (ratio >= 0.8) {
      console.log(`[NotificationService] Budget alert: ${(ratio * 100).toFixed(0)}% spent`);
    }
  }

  /**
   * Helper to format daily logging reminder notification.
   */
  static getDailyLoggingReminderPayload() {
    return {
      title: 'Daily Expense Tracker Reminder',
      body: 'Don\'t forget to log today\'s purchases and receipts to keep your budgets accurate.',
    };
  }
}
