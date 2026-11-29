import { Category } from '../models/types';

export const DEFAULT_CATEGORIES: Category[] = [
  {
    id: 'cat_dining',
    name: 'Dining',
    iconName: 'UtensilsCrossed',
    colorHex: '#f59e0b',
    bgClass: 'bg-amber-500/15 dark:bg-amber-500/20',
    textClass: 'text-amber-600 dark:text-amber-400',
    categoryType: 'WANT',
    isDefault: true,
  },
  {
    id: 'cat_groceries',
    name: 'Groceries',
    iconName: 'ShoppingCart',
    colorHex: '#10b981',
    bgClass: 'bg-emerald-500/15 dark:bg-emerald-500/20',
    textClass: 'text-emerald-600 dark:text-emerald-400',
    categoryType: 'NEED',
    isDefault: true,
  },
  {
    id: 'cat_fuel',
    name: 'Fuel/Travel',
    iconName: 'Fuel',
    colorHex: '#38bdf8',
    bgClass: 'bg-sky-500/15 dark:bg-sky-500/20',
    textClass: 'text-sky-600 dark:text-sky-400',
    categoryType: 'NEED',
    isDefault: true,
  },
  {
    id: 'cat_bills',
    name: 'Bills',
    iconName: 'Receipt',
    colorHex: '#a855f7',
    bgClass: 'bg-violet-500/15 dark:bg-violet-500/20',
    textClass: 'text-violet-600 dark:text-violet-400',
    categoryType: 'NEED',
    isDefault: true,
  },
  {
    id: 'cat_entertainment',
    name: 'Entertainment',
    iconName: 'Film',
    colorHex: '#ec4899',
    bgClass: 'bg-pink-500/15 dark:bg-pink-500/20',
    textClass: 'text-pink-600 dark:text-pink-400',
    categoryType: 'WANT',
    isDefault: true,
  },
  {
    id: 'cat_shopping',
    name: 'Shopping',
    iconName: 'ShoppingBag',
    colorHex: '#f97316',
    bgClass: 'bg-orange-500/15 dark:bg-orange-500/20',
    textClass: 'text-orange-600 dark:text-orange-400',
    categoryType: 'WANT',
    isDefault: true,
  },
  {
    id: 'cat_health',
    name: 'Health & Medical',
    iconName: 'HeartPulse',
    colorHex: '#ef4444',
    bgClass: 'bg-red-500/15 dark:bg-red-500/20',
    textClass: 'text-red-600 dark:text-red-400',
    categoryType: 'NEED',
    isDefault: true,
  },
  {
    id: 'cat_salary',
    name: 'Salary',
    iconName: 'Briefcase',
    colorHex: '#10b981',
    bgClass: 'bg-emerald-500/15 dark:bg-emerald-500/20',
    textClass: 'text-emerald-600 dark:text-emerald-400',
    isIncome: true,
    isDefault: true,
  },
  {
    id: 'cat_freelance',
    name: 'Freelance',
    iconName: 'DollarSign',
    colorHex: '#06b6d4',
    bgClass: 'bg-cyan-500/15 dark:bg-cyan-500/20',
    textClass: 'text-cyan-600 dark:text-cyan-400',
    isIncome: true,
    isDefault: true,
  },
  {
    id: 'cat_other_income',
    name: 'Other Income',
    iconName: 'CircleDollarSign',
    colorHex: '#14b8a6',
    bgClass: 'bg-teal-500/15 dark:bg-teal-500/20',
    textClass: 'text-teal-600 dark:text-teal-400',
    isIncome: true,
    isDefault: true,
  },
  {
    id: 'cat_investment',
    name: 'Mutual Funds & Stocks',
    iconName: 'TrendingUp',
    colorHex: '#fbbf24',
    bgClass: 'bg-amber-500/15 dark:bg-amber-500/20',
    textClass: 'text-amber-500 dark:text-amber-400',
    isInvestment: true,
    categoryType: 'SAVING',
    isDefault: true,
  },
  {
    id: 'cat_transfer',
    name: 'Transfer',
    iconName: 'ArrowLeftRight',
    colorHex: '#6366f1',
    bgClass: 'bg-indigo-500/15 dark:bg-indigo-500/20',
    textClass: 'text-indigo-600 dark:text-indigo-400',
    categoryType: null,
    isDefault: true,
  },
];

const FALLBACK_CATEGORY: Category = {
  id: 'cat_other',
  name: 'Other',
  iconName: 'CircleDollarSign',
  colorHex: '#94a3b8',
  bgClass: 'bg-slate-500/15 dark:bg-slate-700/30',
  textClass: 'text-slate-600 dark:text-slate-400',
  categoryType: 'WANT',
  isDefault: true,
};

// Fast O(1) indexed lookup map
const CATEGORY_MAP = new Map<string, Category>(
  DEFAULT_CATEGORIES.map((c) => [c.id, c])
);

// Map legacy numeric IDs to standard domain IDs for backward compatibility
CATEGORY_MAP.set('1', CATEGORY_MAP.get('cat_groceries')!);
CATEGORY_MAP.set('2', CATEGORY_MAP.get('cat_dining')!);
CATEGORY_MAP.set('3', CATEGORY_MAP.get('cat_bills')!);
CATEGORY_MAP.set('4', CATEGORY_MAP.get('cat_salary')!);
CATEGORY_MAP.set('5', CATEGORY_MAP.get('cat_freelance')!);

export function getCategoryById(id: string): Category {
  return CATEGORY_MAP.get(id) || FALLBACK_CATEGORY;
}

export const DEFAULT_EXPENSE_CATEGORIES = DEFAULT_CATEGORIES.filter(
  (c) => !c.isIncome && c.id !== 'cat_transfer'
);

export const DEFAULT_INCOME_CATEGORIES = DEFAULT_CATEGORIES.filter(
  (c) => !!c.isIncome
);

export const TRANSFER_CATEGORY = DEFAULT_CATEGORIES.find(
  (c) => c.id === 'cat_transfer'
) || {
  id: 'cat_transfer',
  name: 'Transfer',
  iconName: 'ArrowLeftRight',
  colorHex: '#6366f1',
  bgClass: 'bg-indigo-500/15 dark:bg-indigo-500/20',
  textClass: 'text-indigo-600 dark:text-indigo-400',
  categoryType: null,
  isDefault: true,
};

