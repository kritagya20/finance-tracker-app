export interface CategorySpendInput {
  id: string;
  name: string;
  total: number;
  colorHex?: string;
  isIncome?: boolean;
}

export interface GroupedCategorySlice {
  id: string;
  ids?: string[];
  name: string;
  total: number;
  color: string;
}

export const DONUT_PALETTE = [
  '#f43f5e', // Coral / Rose
  '#8b5cf6', // Violet / Purple
  '#38bdf8', // Sky / Cyan
  '#10b981', // Emerald
  '#f59e0b', // Amber / Orange
  '#ec4899', // Pink
  '#6366f1', // Indigo
];

export const OTHER_GROUP_COLOR = '#64748b';
export const MIN_CATEGORY_SHARE = 0.05;
export const MAX_PRIMARY_CATEGORIES = 6;

function isExplicitOtherCategory(cat: CategorySpendInput): boolean {
  const idLower = (cat.id || '').trim().toLowerCase();
  const nameLower = (cat.name || '').trim().toLowerCase();
  return idLower === 'cat_other' || idLower === 'other' || nameLower === 'other';
}

function pickDistinctColor(preferredHex: string | undefined, usedColors: Set<string>, fallbackIdx: number): string {
  if (preferredHex) {
    const normalized = preferredHex.trim().toLowerCase();
    if (normalized && !usedColors.has(normalized)) {
      usedColors.add(normalized);
      return preferredHex;
    }
  }
  const unused = DONUT_PALETTE.find((c) => !usedColors.has(c.toLowerCase()));
  const chosen = unused || DONUT_PALETTE[fallbackIdx % DONUT_PALETTE.length];
  usedColors.add(chosen.toLowerCase());
  return chosen;
}

/**
 * Groups active expense categories for the Category Breakdown donut chart.
 * Only clubs categories into "Other" when:
 * 1. A category accounts for strictly less than 5% of total outflow, OR
 * 2. More than MAX_PRIMARY_CATEGORIES (6) categories remain (overflow tail).
 */
export function buildCategoryDonutGroups(
  categorySpending: CategorySpendInput[],
  totalExpense: number
): GroupedCategorySlice[] {
  const active = categorySpending
    .filter((c) => c.total > 0 && !c.isIncome)
    .sort((a, b) => b.total - a.total);

  if (active.length === 0) return [];

  const activeSum = active.reduce((sum, c) => sum + c.total, 0);
  const denominator = totalExpense > 0 ? totalExpense : activeSum;
  if (denominator <= 0) return [];

  const primary: CategorySpendInput[] = [];
  const clubbed: CategorySpendInput[] = [];

  for (const cat of active) {
    const share = cat.total / denominator;
    const isBelowThreshold = primary.length > 0 && share < MIN_CATEGORY_SHARE;
    const isOverflow = primary.length >= MAX_PRIMARY_CATEGORIES;

    if (isBelowThreshold || isOverflow) {
      clubbed.push(cat);
    } else {
      primary.push(cat);
    }
  }

  // Avoid showing two "Other" rows if an explicit "Other" category exists alongside clubbed items
  if (clubbed.length > 0) {
    const explicitOtherIdx = primary.findIndex(isExplicitOtherCategory);
    if (explicitOtherIdx !== -1) {
      const [explicitOther] = primary.splice(explicitOtherIdx, 1);
      clubbed.unshift(explicitOther);
    }
  }

  const usedColors = new Set<string>();
  const result: GroupedCategorySlice[] = primary.map((cat, idx) => ({
    id: cat.id,
    name: cat.name,
    total: cat.total,
    color: pickDistinctColor(cat.colorHex, usedColors, idx),
  }));

  if (clubbed.length > 0) {
    const clubbedTotal = clubbed.reduce((sum, c) => sum + c.total, 0);
    result.push({
      id: 'other',
      ids: clubbed.map((c) => c.id),
      name: 'Other',
      total: clubbedTotal,
      color: pickDistinctColor(OTHER_GROUP_COLOR, usedColors, result.length),
    });
  }

  return result;
}
