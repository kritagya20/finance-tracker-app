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
];

export function getCategoryById(id: string): Category {
  return (
    DEFAULT_CATEGORIES.find((c) => c.id === id) || {
      id: 'cat_other',
      name: 'Other',
      iconName: 'CircleDollarSign',
      colorHex: '#94a3b8',
      bgClass: 'bg-slate-500/15 dark:bg-slate-700/30',
      textClass: 'text-slate-600 dark:text-slate-400',
    }
  );
}
