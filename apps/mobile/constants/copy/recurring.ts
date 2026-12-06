export const recurringCopy = {
  screen: {
    scopeTitle: 'Recurring Series',
    subtitle: (count: number, amt: string) => `${count} active • ${amt} this month`,
    searchPlaceholder: 'Search series...',
    filters: {
      all: 'All',
      frequent: 'Frequent',
      bills: 'Bills',
    },
    emptyTitle: 'No Series Yet',
    emptyDescription: 'No recurring series match your filter.',
    addSeriesCta: 'Add Series',
    cardSubtitle: (count: number, amt: string) =>
      `${count} ${count === 1 ? 'entry' : 'entries'} • All-time ${amt}`,
    toasts: {
      loadDetailsFailed: 'Unable to load series details',
      linkedEntries: (count: number) =>
        `Linked ${count} matching ${count === 1 ? 'entry' : 'entries'}`,
    },
  },
  rollupCard: {
    a11y: (title: string, count: number) => `${title}, ${count} entries`,
    subtitle: (dateLabel: string, count: number, amt: string) =>
      `${dateLabel} • ${count} ${count === 1 ? 'entry' : 'entries'} • Avg ${amt}`,
  },
  ruleDrawer: {
    editTitle: 'Edit Series',
    newTitle: 'New Series',
    deleteSeriesA11y: 'Delete series',
    createCta: 'Create',
    kinds: {
      frequent: 'Frequent Series',
      bill: 'Scheduled Bill',
    },
    frequencies: {
      monthly: 'Monthly',
      weekly: 'Weekly',
      quarterly: 'Quarterly',
      yearly: 'Yearly',
    },
    fields: {
      nameLabel: 'Name',
      namePlaceholder: 'e.g. Daily Travel, Health Insurance',
      typeLabel: 'Type',
      expense: 'Expense',
      income: 'Income',
      baselineLabel: 'Baseline (₹)',
      baselinePlaceholder: '150',
      keywordsLabel: 'Keywords',
      keywordsPlaceholder: 'uber, rapido, metro',
      dayPlaceholder: 'Day',
      categoryLabel: 'Category',
      accountLabel: 'Account',
      groupMonthlyToggle: 'Group monthly in Activity',
      linkHistoryToggle: 'Link matching history',
      remindDueToggle: 'Remind me on due date',
    },
    validation: {
      nameRequired: 'Enter a series name',
      dayRange: 'Day must be 1–31',
    },
    toasts: {
      saveFailed: 'Unable to save series',
      removed: (title: string) => `Removed "${title}"`,
      deleteFailed: 'Unable to delete series',
      reminderPermissionDenied: 'Saved rule — enable notifications in Settings for due reminders',
    },
    deleteModal: {
      title: (title?: string) => `Delete "${title || 'Series'}"?`,
      description: 'Transactions and balances stay intact.',
      confirmLabel: 'Delete',
    },
  },
  seriesDrawer: {
    titleFallback: 'Series',
    headerSubtitle: (count: number, amt: string) =>
      `${count} ${count === 1 ? 'entry' : 'entries'} • Avg ${amt}`,
    editRuleA11y: 'Edit rule',
    deleteSeriesA11y: 'Delete series',
    thisMonthLabel: 'This Month',
    basePrefix: (amt: string) => `Base ${amt}`,
    allTimeLabel: 'All-Time',
    backfillBanner: (count: number, total: string) => `${count} unlinked past entries (${total})`,
    linkCta: 'Link',
    empty: 'No entries yet',
    toasts: {
      linkFailed: 'Unable to link entries',
      deleted: (title: string) => `Deleted "${title}"`,
      deleteFailed: 'Unable to delete series',
    },
    deleteModal: {
      title: (title?: string) => `Delete "${title || 'Series'}"?`,
      description: 'Transactions and balances stay intact.',
      confirmLabel: 'Delete',
    },
  },
} as const;
