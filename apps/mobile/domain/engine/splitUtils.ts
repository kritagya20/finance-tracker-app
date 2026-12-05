import {
  Account,
  IntegerMoney,
  PeerSplitAllocation,
  PeerSplitDirection,
  SplitContact,
  Transaction,
} from '../models/types';
import { formatCurrency } from './moneyUtils';
import { formatDateDDMMYYYY } from './dateUtils';

export interface ContactLedgerSummary {
  contact: SplitContact;
  owedToYouOpen: IntegerMoney;
  youOweOpen: IntegerMoney;
  /** Positive => contact owes you; Negative => you owe contact; Zero => settled */
  netBalance: IntegerMoney;
  unsettledTransactions: Transaction[];
  settledTransactions: Transaction[];
  settlementHistory: Transaction[];
  unsettledCount: number;
  lastActivityAt: number;
}

export interface SettlementMatchSuggestion {
  contactId: string;
  contactName: string;
  netBalance: IntegerMoney;
  exactMatch: boolean;
}

/**
 * Returns the user's actual economic expense share for analytics, budgets, and activity totals.
 * - Settlements and refund records never count as new spending (returns 0).
 * - Split transactions count only `personalShareAmount` (falls back to `amount` when unsplit).
 * - Subtract any `refundedAmount` linked to this expense, clamped safely at 0.
 */
export function getEffectiveExpenseAmount(tx: Transaction): IntegerMoney {
  if (tx.type !== 'EXPENSE' || tx.isSettlement || tx.isRefund) return 0;
  const base =
    typeof tx.personalShareAmount === 'number' && tx.personalShareAmount >= 0
      ? tx.personalShareAmount
      : tx.amount;
  const refunded = Math.max(0, tx.refundedAmount || 0);
  return Math.max(0, base - refunded);
}

/**
 * Returns the user's true income for analytics.
 * Settlements (e.g., flatmate paying back ₹2,400 via UPI) and order refunds update bank/card
 * balance without inflating monthly Income or distorting Savings Rate.
 */
export function getEffectiveIncomeAmount(tx: Transaction): IntegerMoney {
  if (tx.type !== 'INCOME' || tx.isSettlement || tx.isRefund) return 0;
  return tx.amount;
}

/**
 * Normalizes both single (`peerSplit`) and multi-person (`peerSplits`) allocations on a transaction.
 */
export function getTransactionPeerSplits(tx: Transaction): PeerSplitAllocation[] {
  if (tx.peerSplits && tx.peerSplits.length > 0) {
    return tx.peerSplits;
  }
  if (tx.peerSplit) {
    return [tx.peerSplit];
  }
  return [];
}

/**
 * Returns remaining unsettled amount (in paise) on a transaction.
 * If `contactId` is specified, returns remaining amount strictly for that contact.
 */
export function getRemainingSplitAmount(tx: Transaction, contactId?: string): IntegerMoney {
  const splits = getTransactionPeerSplits(tx);
  if (splits.length === 0) return 0;

  return splits.reduce((sum, split) => {
    if (contactId && split.contactId !== contactId) return sum;
    if (split.status === 'SETTLED') return sum;
    return sum + Math.max(0, split.owedAmount - (split.settledAmount || 0));
  }, 0);
}

export const SELF_PARTICIPANT_ID = 'YOU';

/**
 * Splits `totalPaise` evenly across checked participant IDs using integer paise math (zero drift).
 * Any odd remainder paise are distributed 1 paise at a time from the start (`YOU` first if checked).
 */
export function calculateEqualMultiSplit(
  totalPaise: IntegerMoney,
  participantIds: string[]
): Record<string, IntegerMoney> {
  const result: Record<string, IntegerMoney> = {};
  const count = participantIds.length;
  if (count === 0) return result;

  const safeTotal = Math.max(0, Math.round(totalPaise));
  const base = Math.floor(safeTotal / count);
  let remainder = safeTotal - base * count;

  for (const pid of participantIds) {
    const extra = remainder > 0 ? 1 : 0;
    if (remainder > 0) remainder--;
    result[pid] = base + extra;
  }
  return result;
}

/**
 * Splits `totalPaise` proportionally according to percentages (`percentById`), reconciling integer rounding on the last non-zero share.
 */
export function calculatePercentageMultiSplit(
  totalPaise: IntegerMoney,
  participantIds: string[],
  percentById: Record<string, number>
): Record<string, IntegerMoney> {
  const result: Record<string, IntegerMoney> = {};
  if (participantIds.length === 0) return result;

  const safeTotal = Math.max(0, Math.round(totalPaise));
  let allocated = 0;
  let lastNonZeroId: string | null = null;

  for (const pid of participantIds) {
    const pct = Math.max(0, Number(percentById[pid]) || 0);
    const share = Math.round((safeTotal * pct) / 100);
    result[pid] = share;
    allocated += share;
    if (pct > 0) lastNonZeroId = pid;
  }

  const totalPct = participantIds.reduce((s, id) => s + Math.max(0, Number(percentById[id]) || 0), 0);
  if (Math.abs(totalPct - 100) < 0.01 && lastNonZeroId && allocated !== safeTotal) {
    result[lastNonZeroId] = Math.max(0, result[lastNonZeroId] + (safeTotal - allocated));
  }

  return result;
}

/**
 * Splits `totalPaise` proportionally by "Pie / No. of Shares" (e.g., 1 share, 2 shares, 1.5 shares).
 * Guarantees exact integer paise sum === `totalPaise`.
 */
export function calculateSharesMultiSplit(
  totalPaise: IntegerMoney,
  participantIds: string[],
  sharesById: Record<string, number>
): Record<string, IntegerMoney> {
  const result: Record<string, IntegerMoney> = {};
  if (participantIds.length === 0) return result;

  const safeTotal = Math.max(0, Math.round(totalPaise));
  const totalShares = participantIds.reduce(
    (s, id) => s + Math.max(0, Number(sharesById[id]) || 0),
    0
  );
  if (totalShares <= 0) {
    participantIds.forEach((id) => {
      result[id] = 0;
    });
    return result;
  }

  let allocated = 0;
  let lastPositiveId: string | null = null;

  for (const pid of participantIds) {
    const units = Math.max(0, Number(sharesById[pid]) || 0);
    const share = Math.floor((safeTotal * units) / totalShares);
    result[pid] = share;
    allocated += share;
    if (units > 0) lastPositiveId = pid;
  }

  if (lastPositiveId && allocated < safeTotal) {
    // Distribute rounding remainder 1 paise at a time across positive participants
    let rem = safeTotal - allocated;
    for (const pid of participantIds) {
      if (rem <= 0) break;
      if ((Number(sharesById[pid]) || 0) > 0) {
        result[pid] += 1;
        rem--;
      }
    }
  }

  return result;
}

/**
 * Builds persisted Transaction peer-split fields from per-participant paise allocations.
 */
export function buildMultiPeerSplitPayload(params: {
  totalAmountPaise: IntegerMoney;
  contacts: SplitContact[];
  allocationsByParticipantPaise: Record<string, IntegerMoney>;
  paidById: string; // SELF_PARTICIPANT_ID or contactId
}): {
  personalShareAmount: IntegerMoney;
  paidByContactId?: string;
  peerSplit?: PeerSplitAllocation;
  peerSplits: PeerSplitAllocation[];
} {
  const { totalAmountPaise, contacts, allocationsByParticipantPaise, paidById } = params;
  const contactMap = new Map(contacts.map((c) => [c.id, c]));
  const personalShareAmount = Math.max(0, Math.round(allocationsByParticipantPaise[SELF_PARTICIPANT_ID] || 0));

  if (paidById !== SELF_PARTICIPANT_ID) {
    const payer = contactMap.get(paidById);
    const payerName = payer?.name || 'Flatmate';
    const userOwesAmount = Math.min(Math.max(0, totalAmountPaise), personalShareAmount);
    const single: PeerSplitAllocation = {
      contactId: paidById,
      contactName: payerName,
      direction: 'YOU_OWE',
      owedAmount: userOwesAmount,
      settledAmount: 0,
      status: userOwesAmount > 0 ? 'OPEN' : 'SETTLED',
    };
    return {
      personalShareAmount: userOwesAmount,
      paidByContactId: paidById,
      peerSplit: single,
      peerSplits: userOwesAmount > 0 ? [single] : [],
    };
  }

  const peerSplits: PeerSplitAllocation[] = [];
  Object.entries(allocationsByParticipantPaise).forEach(([pid, amt]) => {
    if (pid === SELF_PARTICIPANT_ID) return;
    const owed = Math.max(0, Math.round(amt));
    if (owed <= 0) return;
    const contact = contactMap.get(pid);
    peerSplits.push({
      contactId: pid,
      contactName: contact?.name || 'Shared Contact',
      direction: 'OWED_TO_YOU',
      owedAmount: owed,
      settledAmount: 0,
      status: 'OPEN',
    });
  });

  return {
    personalShareAmount,
    paidByContactId: undefined,
    peerSplit: peerSplits[0],
    peerSplits,
  };
}

/**
 * Auto-adjusts remaining integer units (paise or tenths of a percent) across other participants
 * when one participant's value is edited.
 * - Prefers distributing remaining evenly across unedited (unpinned) peers.
 * - When all peers have been touched, adjusts the least-recently-edited peer.
 * - Never assigns negative values (clamps at 0 so validation can warn cleanly if edited total exceeds target).
 */
export function autoAdjustRemainingAllocation(params: {
  totalUnits: number;
  checkedIds: string[];
  editedId: string;
  editedUnits: number;
  currentUnitsById: Record<string, number>;
  pinnedIds: string[];
}): {
  nextUnitsById: Record<string, number>;
  nextPinnedIds: string[];
} {
  const {
    totalUnits,
    checkedIds,
    editedId,
    editedUnits,
    currentUnitsById,
    pinnedIds,
  } = params;

  const safeEdited = Math.max(0, Math.round(editedUnits));
  const nextUnitsById: Record<string, number> = {
    ...currentUnitsById,
    [editedId]: safeEdited,
  };

  // Move editedId to end of pinnedIds (most recently edited)
  const nextPinnedIds = [
    ...pinnedIds.filter((id) => id !== editedId && checkedIds.includes(id)),
    ...(checkedIds.includes(editedId) ? [editedId] : []),
  ];

  const others = checkedIds.filter((id) => id !== editedId);
  if (others.length === 0) {
    return { nextUnitsById, nextPinnedIds };
  }

  const unpinnedOthers = others.filter((id) => !nextPinnedIds.includes(id));

  if (unpinnedOthers.length > 0) {
    const pinnedOthersSum = others
      .filter((id) => nextPinnedIds.includes(id))
      .reduce((s, id) => s + Math.max(0, Math.round(nextUnitsById[id] || 0)), 0);
    const remaining = Math.max(0, Math.round(totalUnits) - safeEdited - pinnedOthersSum);
    const distributed = calculateEqualMultiSplit(remaining, unpinnedOthers);
    unpinnedOthers.forEach((id) => {
      nextUnitsById[id] = distributed[id] || 0;
    });
  } else {
    // All others were pinned; pick least-recently-edited other participant
    const targetId =
      nextPinnedIds.find((id) => id !== editedId) || others[others.length - 1];
    const otherPinnedSum = others
      .filter((id) => id !== targetId)
      .reduce((s, id) => s + Math.max(0, Math.round(nextUnitsById[id] || 0)), 0);
    nextUnitsById[targetId] = Math.max(0, Math.round(totalUnits) - safeEdited - otherPinnedSum);
  }

  return { nextUnitsById, nextPinnedIds };
}

/**
 * Builds an equal 50/50 split with zero paise-rounding drift.
 */
export function buildEqualPeerSplit(
  totalAmount: IntegerMoney,
  contact: SplitContact,
  paidByContact = false
): { personalShareAmount: IntegerMoney; peerSplit: PeerSplitAllocation } {
  const safeTotal = Math.max(0, Math.round(totalAmount));
  const halfFloor = Math.floor(safeTotal / 2);
  const remainder = safeTotal - halfFloor * 2;

  if (paidByContact) {
    // Flatmate paid total; user owes their half (take half + odd paise on user share or floor)
    const userShare = halfFloor;
    return {
      personalShareAmount: userShare,
      peerSplit: {
        contactId: contact.id,
        contactName: contact.name,
        direction: 'YOU_OWE',
        owedAmount: userShare,
        settledAmount: 0,
        status: userShare > 0 ? 'OPEN' : 'SETTLED',
      },
    };
  }

  // User paid total; friend owes halfFloor, user absorbs any odd 1 paise
  const personalShare = halfFloor + remainder;
  const friendOwed = safeTotal - personalShare;
  return {
    personalShareAmount: personalShare,
    peerSplit: {
      contactId: contact.id,
      contactName: contact.name,
      direction: 'OWED_TO_YOU',
      owedAmount: friendOwed,
      settledAmount: 0,
      status: friendOwed > 0 ? 'OPEN' : 'SETTLED',
    },
  };
}

/**
 * Builds a custom peer split given the user's chosen share in paise.
 */
export function buildCustomPeerSplit(
  totalAmount: IntegerMoney,
  myShareAmount: IntegerMoney,
  contact: SplitContact,
  paidByContact = false
): { personalShareAmount: IntegerMoney; peerSplit: PeerSplitAllocation } {
  const safeTotal = Math.max(0, Math.round(totalAmount));
  const clampedMyShare = Math.min(safeTotal, Math.max(0, Math.round(myShareAmount)));

  if (paidByContact) {
    return {
      personalShareAmount: clampedMyShare,
      peerSplit: {
        contactId: contact.id,
        contactName: contact.name,
        direction: 'YOU_OWE',
        owedAmount: clampedMyShare,
        settledAmount: 0,
        status: clampedMyShare > 0 ? 'OPEN' : 'SETTLED',
      },
    };
  }

  const friendOwed = safeTotal - clampedMyShare;
  return {
    personalShareAmount: clampedMyShare,
    peerSplit: {
      contactId: contact.id,
      contactName: contact.name,
      direction: 'OWED_TO_YOU',
      owedAmount: friendOwed,
      settledAmount: 0,
      status: friendOwed > 0 ? 'OPEN' : 'SETTLED',
    },
  };
}

/**
 * Computes per-contact open balances, unsettled split transactions, and settlement history.
 */
export function computeContactLedgers(
  transactions: Transaction[],
  contacts: SplitContact[]
): ContactLedgerSummary[] {
  const contactMap = new Map<string, SplitContact>();
  contacts.forEach((c) => contactMap.set(c.id, c));

  // Ensure any contact referenced on historical transactions still appears even if deleted/missing
  transactions.forEach((tx) => {
    getTransactionPeerSplits(tx).forEach((split) => {
      if (!contactMap.has(split.contactId)) {
        contactMap.set(split.contactId, {
          id: split.contactId,
          name: split.contactName || 'Shared Contact',
          createdAt: tx.createdAt || Date.now(),
        });
      }
    });
  });

  const summaries: ContactLedgerSummary[] = [];

  contactMap.forEach((contact) => {
    let owedToYouOpen = 0;
    let youOweOpen = 0;
    const unsettledTransactions: Transaction[] = [];
    const settledTransactions: Transaction[] = [];
    const settlementHistory: Transaction[] = [];
    let lastActivityAt = contact.createdAt || 0;

    transactions.forEach((tx) => {
      const txTime = new Date(tx.date).getTime() || tx.createdAt || 0;

      if (tx.isSettlement && tx.settlementContactId === contact.id) {
        settlementHistory.push(tx);
        if (txTime > lastActivityAt) lastActivityAt = txTime;
      }

      const contactSplit = getTransactionPeerSplits(tx).find(
        (s) => s.contactId === contact.id
      );
      if (contactSplit) {
        if (txTime > lastActivityAt) lastActivityAt = txTime;
        const remaining = getRemainingSplitAmount(tx, contact.id);
        if (remaining > 0 && contactSplit.status !== 'SETTLED') {
          unsettledTransactions.push(tx);
          if (contactSplit.direction === 'OWED_TO_YOU') {
            owedToYouOpen += remaining;
          } else {
            youOweOpen += remaining;
          }
        } else {
          settledTransactions.push(tx);
        }
      }
    });

    const sortDesc = (a: Transaction, b: Transaction) =>
      new Date(b.date).getTime() - new Date(a.date).getTime();

    unsettledTransactions.sort(sortDesc);
    settledTransactions.sort(sortDesc);
    settlementHistory.sort(sortDesc);

    summaries.push({
      contact,
      owedToYouOpen,
      youOweOpen,
      netBalance: owedToYouOpen - youOweOpen,
      unsettledTransactions,
      settledTransactions,
      settlementHistory,
      unsettledCount: unsettledTransactions.length,
      lastActivityAt,
    });
  });

  // Sort: open non-zero balances first, then default flatmate, then latest activity
  return summaries.sort((a, b) => {
    const aHasOpen = a.unsettledCount > 0 ? 1 : 0;
    const bHasOpen = b.unsettledCount > 0 ? 1 : 0;
    if (aHasOpen !== bHasOpen) return bHasOpen - aHasOpen;
    if (a.contact.isDefaultFlatmate !== b.contact.isDefaultFlatmate) {
      return a.contact.isDefaultFlatmate ? -1 : 1;
    }
    return b.lastActivityAt - a.lastActivityAt;
  });
}

export interface SettlementPlanResult {
  updatedTransactions: Array<{
    id: string;
    peerSplit: PeerSplitAllocation;
    peerSplits: PeerSplitAllocation[];
  }>;
  settledTotalApplied: IntegerMoney;
}

/**
 * Pure FIFO allocator for settling open split items with a contact.
 * Supports multi-person split transactions cleanly by updating only `contactId`'s entry inside `peerSplits`.
 */
export function planFifoSettlement(
  transactions: Transaction[],
  contactId: string,
  settlementAmountPaise: IntegerMoney,
  settlementTxId?: string,
  nowMs = Date.now()
): SettlementPlanResult {
  const openItems = transactions
    .filter((tx) => getRemainingSplitAmount(tx, contactId) > 0)
    .sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime());

  const getContactSplit = (tx: Transaction) =>
    getTransactionPeerSplits(tx).find((s) => s.contactId === contactId)!;

  const owedToYouItems = openItems.filter(
    (t) => getContactSplit(t).direction === 'OWED_TO_YOU'
  );
  const youOweItems = openItems.filter(
    (t) => getContactSplit(t).direction === 'YOU_OWE'
  );

  const totalOwedToYou = owedToYouItems.reduce(
    (s, t) => s + getRemainingSplitAmount(t, contactId),
    0
  );
  const totalYouOwe = youOweItems.reduce(
    (s, t) => s + getRemainingSplitAmount(t, contactId),
    0
  );
  const netBalance = totalOwedToYou - totalYouOwe;

  const updatedTransactions: Array<{
    id: string;
    peerSplit: PeerSplitAllocation;
    peerSplits: PeerSplitAllocation[];
  }> = [];
  const cash = Math.max(0, Math.round(settlementAmountPaise));

  const applyToBucket = (items: Transaction[], budget: IntegerMoney): IntegerMoney => {
    let remainingBudget = budget;
    for (const tx of items) {
      if (remainingBudget <= 0) break;
      const allSplits = getTransactionPeerSplits(tx);
      const split = allSplits.find((s) => s.contactId === contactId);
      if (!split) continue;

      const itemOpen = Math.max(0, split.owedAmount - (split.settledAmount || 0));
      if (itemOpen <= 0) continue;

      const take = Math.min(itemOpen, remainingBudget);
      const nextSettled = (split.settledAmount || 0) + take;
      const isFullySettled = nextSettled >= split.owedAmount;
      const prevIds = split.settlementTxIds || [];
      const nextIds =
        settlementTxId && !prevIds.includes(settlementTxId)
          ? [...prevIds, settlementTxId]
          : prevIds;

      const updatedAllocation: PeerSplitAllocation = {
        ...split,
        settledAmount: nextSettled,
        status: isFullySettled ? 'SETTLED' : 'PARTIAL',
        settledAt: isFullySettled ? nowMs : split.settledAt,
        settlementTxIds: nextIds,
      };

      const nextSplits = allSplits.map((s) =>
        s.contactId === contactId ? updatedAllocation : s
      );

      updatedTransactions.push({
        id: tx.id,
        peerSplit: nextSplits[0],
        peerSplits: nextSplits,
      });
      remainingBudget -= take;
    }
    return budget - remainingBudget;
  };

  let settledTotalApplied = 0;

  if (netBalance === 0) {
    const crossOffset = Math.min(totalOwedToYou, totalYouOwe);
    settledTotalApplied += applyToBucket(owedToYouItems, crossOffset);
    applyToBucket(youOweItems, crossOffset);
  } else if (netBalance > 0) {
    const offsetBudget = Math.min(totalYouOwe, totalOwedToYou);
    applyToBucket(youOweItems, offsetBudget);
    settledTotalApplied = applyToBucket(owedToYouItems, cash + offsetBudget);
  } else {
    const offsetBudget = Math.min(totalOwedToYou, totalYouOwe);
    applyToBucket(owedToYouItems, offsetBudget);
    settledTotalApplied = applyToBucket(youOweItems, cash + offsetBudget);
  }

  return { updatedTransactions, settledTotalApplied };
}

/**
 * Generates a clean, WhatsApp-ready breakdown of unsettled split expenses for a contact.
 */
export function formatLedgerShareSummary(ledger: ContactLedgerSummary): string {
  const { contact, unsettledTransactions, netBalance } = ledger;
  if (unsettledTransactions.length === 0 && netBalance === 0) {
    return `All expenses with ${contact.name} are settled (₹0 pending).`;
  }

  const lines: string[] = [];
  lines.push(`*Split Summary — ${contact.name}*`);
  lines.push('');

  const chronological = [...unsettledTransactions].sort(
    (a, b) => new Date(a.date).getTime() - new Date(b.date).getTime()
  );

  chronological.forEach((tx) => {
    const split = getTransactionPeerSplits(tx).find((s) => s.contactId === contact.id);
    if (!split) return;
    const remaining = getRemainingSplitAmount(tx, contact.id);
    const dateStr = formatDateDDMMYYYY(tx.date);
    const totalStr = formatCurrency(tx.amount, tx.currency, 'auto');
    const remStr = formatCurrency(remaining, tx.currency, 'auto');
    const dirLabel: string =
      split.direction === 'OWED_TO_YOU'
        ? `you paid ${totalStr}, ${contact.name}'s share ${remStr}`
        : `${contact.name} paid ${totalStr}, your share ${remStr}`;
    lines.push(`• ${dateStr} — ${tx.merchantName}: ${dirLabel}`);
  });

  lines.push('');
  if (netBalance > 0) {
    lines.push(`*Net Payable by ${contact.name}: ${formatCurrency(netBalance, 'INR', 'auto')}*`);
  } else if (netBalance < 0) {
    lines.push(`*Net Payable by You: ${formatCurrency(Math.abs(netBalance), 'INR', 'auto')}*`);
  } else {
    lines.push('*Net Balance: ₹0 (All items offset each other)*');
  }

  return lines.join('\n');
}

/**
 * Detects whether an incoming credit transaction likely represents a flatmate settlement.
 */
export function findSuggestedSettlementMatch(
  tx: Transaction,
  ledgers: ContactLedgerSummary[]
): SettlementMatchSuggestion | null {
  if (tx.type !== 'INCOME' || tx.isSettlement || tx.amount <= 0) return null;

  const text = `${tx.merchantName} ${tx.notes || ''} ${tx.rawSmsText || ''}`.toLowerCase();

  let bestMatch: SettlementMatchSuggestion | null = null;
  for (const ledger of ledgers) {
    if (ledger.netBalance <= 0) continue;
    const diff = Math.abs(ledger.netBalance - tx.amount);
    const exactMatch = diff === 0;
    const closeAmount = diff <= Math.max(100, Math.round(ledger.netBalance * 0.02));
    const firstName = ledger.contact.name.trim().toLowerCase().split(/\s+/)[0];
    const nameMentioned = firstName.length >= 3 && text.includes(firstName);

    if (exactMatch || closeAmount || nameMentioned) {
      if (!bestMatch || exactMatch || (!bestMatch.exactMatch && closeAmount)) {
        bestMatch = {
          contactId: ledger.contact.id,
          contactName: ledger.contact.name,
          netBalance: ledger.netBalance,
          exactMatch,
        };
      }
    }
  }

  return bestMatch;
}

/**
 * Returns 1–2 uppercase initials for a split participant avatar.
 */
export function getParticipantInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length >= 2) {
    return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  }
  return (name.trim().slice(0, 2) || 'U').toUpperCase();
}

/**
 * Sums actual cash held across calibrated active asset accounts (never counts CREDIT_CARD headroom as cash).
 */
export function computeLiquidBankBalance(accounts: Account[]): IntegerMoney {
  return accounts
    .filter((a) => a.isActive && a.isBalanceCalibrated !== false && a.type !== 'CREDIT_CARD')
    .reduce((sum, a) => sum + (Number(a.currentBalance) || 0), 0);
}

/**
 * Sums outstanding liabilities (positive dues owed) across calibrated active CREDIT_CARD accounts.
 * Card balances are stored negative when debt is owed (e.g., -500000 paise -> ₹5,000 dues).
 */
export function computeTotalCreditCardDues(accounts: Account[]): IntegerMoney {
  return accounts
    .filter((a) => a.isActive && a.isBalanceCalibrated !== false && a.type === 'CREDIT_CARD')
    .reduce((sum, a) => sum + Math.max(0, -(Number(a.currentBalance) || 0)), 0);
}

/**
 * Finds the best matching original EXPENSE transaction for an incoming refund credit.
 * Matches recent non-refund expenses within 60 days sharing merchant tokens and unrefunded capacity.
 */
export function findMatchingExpenseForRefund(
  refund: Pick<Transaction, 'amount' | 'merchantName' | 'date' | 'accountId'>,
  candidates: Transaction[]
): Transaction | null {
  const refundTime = new Date(refund.date).getTime();
  const sixtyDaysMs = 60 * 24 * 60 * 60 * 1000;
  const refundTokens = refund.merchantName
    .toLowerCase()
    .replace(/\b(refund|reversal|cancelled|return|order|from|by)\b/g, ' ')
    .split(/[^a-z0-9]+/)
    .filter((t) => t.length >= 3);

  const eligible = candidates.filter((tx) => {
    if (tx.type !== 'EXPENSE' || tx.isRefund || tx.isSettlement) return false;
    const txTime = new Date(tx.date).getTime();
    if (!isNaN(refundTime) && !isNaN(txTime)) {
      if (refundTime < txTime || refundTime - txTime > sixtyDaysMs) return false;
    }
    const base =
      typeof tx.personalShareAmount === 'number' && tx.personalShareAmount >= 0
        ? tx.personalShareAmount
        : tx.amount;
    const unrefunded = Math.max(0, base - (tx.refundedAmount || 0));
    return unrefunded > 0;
  });

  if (eligible.length === 0) return null;

  let best: Transaction | null = null;
  let bestScore = 0;

  for (const tx of eligible) {
    let score = 0;
    const lowerMerchant = tx.merchantName.toLowerCase();
    const tokenMatched = refundTokens.some((tok) => lowerMerchant.includes(tok));
    if (tokenMatched) score += 50;
    if (tx.accountId === refund.accountId) score += 20;
    const exactMatch = tx.amount === refund.amount;
    if (exactMatch) score += 40;
    if (tokenMatched || (exactMatch && tx.accountId === refund.accountId)) {
      if (score > bestScore) {
        bestScore = score;
        best = tx;
      }
    }
  }

  return best;
}
