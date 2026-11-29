export interface ThemeColors {
  // Canvas & App Backgrounds
  bgApp: string;
  bgCard: string;
  bgCardSubtle: string;
  bgCardHover: string;
  bgInput: string;
  bgElevated: string;
  modalBackdrop: string;

  // Borders & Dividers
  border: string;
  borderSubtle: string;
  borderDivider: string;

  // Text Colors
  textPrimary: string;
  textSecondary: string;
  textMuted: string;
  textInverse: string;

  // Brand & Action
  primary: string;
  primaryLight: string;
  primaryBg: string;
  primaryBorder: string;

  // Semantic Financial Colors
  // Income / Surplus
  income: string;
  incomeLight: string;
  incomeBg: string;
  incomeBorder: string;

  // Expense / Outflow / Destructive
  expense: string;
  expenseLight: string;
  expenseBg: string;
  expenseBorder: string;

  // Investment
  investment: string;
  investmentLight: string;
  investmentBg: string;
  investmentBorder: string;

  // Transfers / Info
  transfer: string;
  transferLight: string;
  transferBg: string;
  transferBorder: string;

  // Navigation & Shell
  tabBarBg: string;
  tabBarBorder: string;
  tabBarActive: string;
  tabBarInactive: string;

  // Card Glass & Shadows
  cardShadow: string;
}

export const darkTheme: ThemeColors = {
  // Slate-950 canvas
  bgApp: '#020617',
  // Slate-900 surface
  bgCard: '#0f172a',
  // Slate-800 subtle
  bgCardSubtle: '#1e293b',
  bgCardHover: '#334155',
  bgInput: '#0f172a',
  bgElevated: '#1e293b',
  modalBackdrop: 'rgba(0, 0, 0, 0.75)',

  // Borders
  border: '#1e293b', // Slate-800
  borderSubtle: '#334155', // Slate-700
  borderDivider: '#172033',

  // Typography
  textPrimary: '#f8fafc', // Slate-50
  textSecondary: '#94a3b8', // Slate-400
  textMuted: '#64748b', // Slate-500
  textInverse: '#020617',

  // Brand / Actions
  primary: '#7c3aed', // Violet-600
  primaryLight: '#a78bfa', // Violet-400
  primaryBg: 'rgba(124, 58, 237, 0.15)',
  primaryBorder: 'rgba(124, 58, 237, 0.35)',

  // Income / Surplus
  income: '#34d399', // Emerald-400
  incomeLight: '#4ade80', // Green-400
  incomeBg: 'rgba(52, 211, 153, 0.12)',
  incomeBorder: 'rgba(52, 211, 153, 0.3)',

  // Expense / Outflow
  expense: '#fb7185', // Rose-400
  expenseLight: '#f43f5e', // Rose-500
  expenseBg: 'rgba(244, 63, 94, 0.12)',
  expenseBorder: 'rgba(244, 63, 94, 0.3)',

  // Investment
  investment: '#fbbf24', // Amber-400
  investmentLight: '#f59e0b', // Amber-500
  investmentBg: 'rgba(245, 158, 11, 0.12)',
  investmentBorder: 'rgba(245, 158, 11, 0.3)',

  // Transfer / Info
  transfer: '#38bdf8', // Sky-400
  transferLight: '#60a5fa', // Blue-400
  transferBg: 'rgba(56, 189, 248, 0.12)',
  transferBorder: 'rgba(56, 189, 248, 0.3)',

  // Navigation
  tabBarBg: '#020617',
  tabBarBorder: '#1e293b',
  tabBarActive: '#a78bfa',
  tabBarInactive: '#64748b',

  cardShadow: 'rgba(0, 0, 0, 0.5)',
};

export const lightTheme: ThemeColors = {
  // Slate-50 canvas
  bgApp: '#f8fafc',
  // Pure white card surfaces
  bgCard: '#ffffff',
  // Slate-100 secondary cards
  bgCardSubtle: '#f1f5f9',
  bgCardHover: '#e2e8f0',
  bgInput: '#ffffff',
  bgElevated: '#ffffff',
  modalBackdrop: 'rgba(15, 23, 42, 0.5)',

  // Borders
  border: '#e2e8f0', // Slate-200
  borderSubtle: '#cbd5e1', // Slate-300
  borderDivider: '#f1f5f9',

  // Typography
  textPrimary: '#0f172a', // Slate-900
  textSecondary: '#475569', // Slate-600
  textMuted: '#94a3b8', // Slate-400
  textInverse: '#ffffff',

  // Brand / Actions
  primary: '#7c3aed', // Violet-600
  primaryLight: '#6d28d9', // Violet-700
  primaryBg: 'rgba(124, 58, 237, 0.08)',
  primaryBorder: 'rgba(124, 58, 237, 0.25)',

  // Income / Surplus
  income: '#059669', // Emerald-600
  incomeLight: '#10b981', // Emerald-500
  incomeBg: 'rgba(5, 150, 105, 0.08)',
  incomeBorder: 'rgba(5, 150, 105, 0.22)',

  // Expense / Outflow
  expense: '#e11d48', // Rose-600
  expenseLight: '#f43f5e', // Rose-500
  expenseBg: 'rgba(225, 29, 72, 0.08)',
  expenseBorder: 'rgba(225, 29, 72, 0.22)',

  // Investment
  investment: '#d97706', // Amber-600
  investmentLight: '#b45309', // Amber-700
  investmentBg: 'rgba(217, 119, 6, 0.08)',
  investmentBorder: 'rgba(217, 119, 6, 0.22)',

  // Transfer / Info
  transfer: '#0284c7', // Sky-600
  transferLight: '#0369a1', // Sky-700
  transferBg: 'rgba(2, 132, 199, 0.08)',
  transferBorder: 'rgba(2, 132, 199, 0.22)',

  // Navigation
  tabBarBg: '#ffffff',
  tabBarBorder: '#e2e8f0',
  tabBarActive: '#7c3aed',
  tabBarInactive: '#94a3b8',

  cardShadow: 'rgba(0, 0, 0, 0.06)',
};
