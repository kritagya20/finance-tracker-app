import React, { useState, useEffect, useMemo } from 'react';
import {
  View,
  Text,
  Modal,
  Pressable,
  ScrollView,
  TextInput,
  StyleSheet,
  Platform,
  DimensionValue,
} from 'react-native';
import * as Haptics from 'expo-haptics';
import {
  ArrowLeft,
  Check,
  Plus,
  X,
} from '../icons';
import { SegmentedTabs } from '../ui/SegmentedTabs';
import { IntegerMoney, SplitContact, Transaction } from '@/domain/models/types';
import { formatCurrency } from '@/domain/engine/moneyUtils';
import {
  autoAdjustRemainingAllocation,
  calculateEqualMultiSplit,
  calculatePercentageMultiSplit,
  calculateSharesMultiSplit,
  getParticipantInitials,
  getTransactionPeerSplits,
  SELF_PARTICIPANT_ID,
} from '@/domain/engine/splitUtils';
import { getAvatarColor } from '../common/TransactionItem';
import { useTheme } from '../../context/ThemeContext';

export type SplitMode = 'EQUAL' | 'EXACT' | 'SHARES' | 'PERCENT';

export interface SplitConfiguration {
  mode: SplitMode;
  paidById: string; // SELF_PARTICIPANT_ID or contactId
  checkedIds: string[];
  allocationsByParticipantPaise: Record<string, IntegerMoney>;
  sharesById?: Record<string, number>;
  percentById?: Record<string, number>;
}

/**
 * Recomputes participant paise allocations whenever the top-level bill amount changes after configuring a split.
 */
export function recomputeSplitAllocations(
  config: SplitConfiguration,
  totalAmountPaise: IntegerMoney
): Record<string, IntegerMoney> {
  if (config.mode === 'EQUAL') {
    return calculateEqualMultiSplit(totalAmountPaise, config.checkedIds);
  }
  if (config.mode === 'SHARES' && config.sharesById) {
    return calculateSharesMultiSplit(totalAmountPaise, config.checkedIds, config.sharesById);
  }
  if (config.mode === 'PERCENT' && config.percentById) {
    return calculatePercentageMultiSplit(totalAmountPaise, config.checkedIds, config.percentById);
  }
  return config.allocationsByParticipantPaise;
}

/**
 * Hydrates a SplitConfiguration from an existing Transaction for editing.
 */
export function splitConfigurationFromTransaction(tx: Transaction): SplitConfiguration | null {
  const splits = getTransactionPeerSplits(tx);
  if (tx.type !== 'EXPENSE' || splits.length === 0) return null;

  const myShare =
    tx.personalShareAmount !== undefined ? tx.personalShareAmount : tx.amount;
  const paidById = tx.paidByContactId || SELF_PARTICIPANT_ID;
  const checkedIds: string[] = [];
  const allocations: Record<string, IntegerMoney> = {};

  if (myShare > 0) {
    checkedIds.push(SELF_PARTICIPANT_ID);
    allocations[SELF_PARTICIPANT_ID] = myShare;
  }

  splits.forEach((s) => {
    if (!checkedIds.includes(s.contactId)) {
      checkedIds.push(s.contactId);
    }
    allocations[s.contactId] = s.owedAmount;
  });

  if (paidById !== SELF_PARTICIPANT_ID && !checkedIds.includes(paidById)) {
    checkedIds.push(paidById);
    allocations[paidById] = Math.max(0, tx.amount - myShare);
  }

  // Detect if equal split
  const equalCheck = calculateEqualMultiSplit(tx.amount, checkedIds);
  const isEqual = checkedIds.every(
    (id) => Math.abs((allocations[id] || 0) - (equalCheck[id] || 0)) <= 1
  );

  return {
    mode: isEqual ? 'EQUAL' : 'EXACT',
    paidById,
    checkedIds,
    allocationsByParticipantPaise: allocations,
  };
}

interface SplitExpenseContentProps {
  totalAmountPaise: IntegerMoney;
  merchantName?: string;
  contacts: SplitContact[];
  initialConfig: SplitConfiguration | null;
  onApply: (config: SplitConfiguration) => void | Promise<void>;
  onClearSplit: () => void | Promise<void>;
  onCancel: () => void;
  onAddContact: (name: string) => Promise<SplitContact | null>;
}

export const SplitExpenseSheetContent: React.FC<SplitExpenseContentProps> = ({
  totalAmountPaise,
  merchantName,
  contacts,
  initialConfig,
  onApply,
  onClearSplit,
  onCancel,
  onAddContact,
}) => {
  const { colors, isDark } = useTheme();

  const defaultFlatmateId =
    contacts.find((c) => c.isDefaultFlatmate)?.id ||
    contacts[0]?.id ||
    'contact_flatmate';

  const [mode, setMode] = useState<SplitMode>(initialConfig?.mode || 'EQUAL');
  const [paidById, setPaidById] = useState<string>(
    initialConfig?.paidById || SELF_PARTICIPANT_ID
  );
  const [checkedIds, setCheckedIds] = useState<string[]>(
    initialConfig?.checkedIds && initialConfig.checkedIds.length > 0
      ? initialConfig.checkedIds
      : [SELF_PARTICIPANT_ID, defaultFlatmateId]
  );
  const [showPayerPicker, setShowPayerPicker] = useState(false);

  // Per-mode state maps
  const [exactRupeesById, setExactRupeesById] = useState<Record<string, string>>({});
  const [sharesById, setSharesById] = useState<Record<string, number>>({});
  const [percentTextById, setPercentTextById] = useState<Record<string, string>>({});
  const [pinnedIds, setPinnedIds] = useState<string[]>([]);
  const [hasCustomExactEdits, setHasCustomExactEdits] = useState<boolean>(
    initialConfig?.mode === 'EXACT'
  );
  const [hasCustomPercentEdits, setHasCustomPercentEdits] = useState<boolean>(
    initialConfig?.mode === 'PERCENT'
  );

  const sanitizeDecimalInput = (raw: string): string => {
    const stripped = raw.replace(/[^0-9.]/g, '');
    const firstDot = stripped.indexOf('.');
    if (firstDot === -1) return stripped;
    return stripped.slice(0, firstDot + 1) + stripped.slice(firstDot + 1).replace(/\./g, '');
  };

  const formatPaiseInput = (paise: number): string => {
    const safe = Math.max(0, Math.round(paise));
    if (safe === 0) return '0';
    return (safe / 100).toFixed(safe % 100 !== 0 ? 2 : 0);
  };

  const formatTenthsInput = (tenths: number): string => {
    const safe = Math.max(0, Math.round(tenths));
    return safe % 10 === 0 ? (safe / 10).toString() : (safe / 10).toFixed(1);
  };

  // Add person inline form
  const [isAddingPerson, setIsAddingPerson] = useState(false);
  const [newPersonName, setNewPersonName] = useState('');
  const [isApplying, setIsApplying] = useState(false);
  const [applyError, setApplyError] = useState<string | null>(null);

  // Ensure initial default contacts if list had none
  const allParticipants = useMemo(() => {
    const friendList: Array<{ id: string; name: string; isSelf?: boolean }> =
      contacts.length > 0
        ? contacts.map((c) => ({ id: c.id, name: c.name }))
        : [{ id: 'contact_flatmate', name: 'Flatmate' }];
    return [{ id: SELF_PARTICIPANT_ID, name: 'You', isSelf: true }, ...friendList];
  }, [contacts]);

  const buildDefaultExactInputs = (ids: string[]): Record<string, string> => {
    const next: Record<string, string> = {};
    allParticipants.forEach((p) => {
      next[p.id] = '';
    });
    if (ids.length === 2) {
      const eq = calculateEqualMultiSplit(totalAmountPaise, ids);
      ids.forEach((pid) => {
        next[pid] = formatPaiseInput(eq[pid] || 0);
      });
    }
    return next;
  };

  const buildDefaultPercentInputs = (ids: string[]): Record<string, string> => {
    const next: Record<string, string> = {};
    allParticipants.forEach((p) => {
      next[p.id] = '';
    });
    if (ids.length === 2) {
      const pctEq = calculateEqualMultiSplit(1000, ids);
      ids.forEach((pid) => {
        next[pid] = formatTenthsInput(pctEq[pid] || 0);
      });
    }
    return next;
  };

  // Initialize per-mode values cleanly on mount
  useEffect(() => {
    const nextExact =
      initialConfig?.mode === 'EXACT' && initialConfig.allocationsByParticipantPaise
        ? allParticipants.reduce<Record<string, string>>((acc, p) => {
          const isChecked = checkedIds.includes(p.id);
          const paise = initialConfig.allocationsByParticipantPaise[p.id] || 0;
          acc[p.id] = isChecked && paise > 0 ? formatPaiseInput(paise) : '';
          return acc;
        }, {})
        : buildDefaultExactInputs(checkedIds);

    const nextShares: Record<string, number> = {};
    allParticipants.forEach((p) => {
      const isChecked = checkedIds.includes(p.id);
      if (initialConfig?.sharesById?.[p.id] !== undefined) {
        nextShares[p.id] = initialConfig.sharesById[p.id];
      } else {
        nextShares[p.id] = isChecked ? 1 : 0;
      }
    });

    const nextPct =
      initialConfig?.mode === 'PERCENT' && initialConfig.percentById
        ? allParticipants.reduce<Record<string, string>>((acc, p) => {
          const isChecked = checkedIds.includes(p.id);
          const pct = initialConfig.percentById?.[p.id] || 0;
          acc[p.id] = isChecked && pct > 0 ? pct.toString() : '';
          return acc;
        }, {})
        : buildDefaultPercentInputs(checkedIds);

    setExactRupeesById(nextExact);
    setSharesById(nextShares);
    setPercentTextById(nextPct);
  }, []);

  // Replace placeholder 'contact_flatmate' once real backend contacts arrive
  useEffect(() => {
    if (contacts.length === 0) return;
    const realDefaultId =
      contacts.find((c) => c.isDefaultFlatmate)?.id || contacts[0].id;
    if (!realDefaultId || realDefaultId === 'contact_flatmate') return;

    const remapId = (id: string) => (id === 'contact_flatmate' ? realDefaultId : id);

    setPaidById((prev) => remapId(prev));
    setCheckedIds((prev) => {
      if (!prev.includes('contact_flatmate')) return prev;
      return Array.from(new Set(prev.map(remapId)));
    });
    setPinnedIds((prev) =>
      prev.includes('contact_flatmate') ? Array.from(new Set(prev.map(remapId))) : prev
    );
    setExactRupeesById((prev) => {
      if (!('contact_flatmate' in prev)) return prev;
      const next = { ...prev };
      if (!next[realDefaultId]) next[realDefaultId] = next['contact_flatmate'];
      delete next['contact_flatmate'];
      return next;
    });
    setSharesById((prev) => {
      if (!('contact_flatmate' in prev)) return prev;
      const next = { ...prev };
      if (next[realDefaultId] === undefined) next[realDefaultId] = next['contact_flatmate'];
      delete next['contact_flatmate'];
      return next;
    });
    setPercentTextById((prev) => {
      if (!('contact_flatmate' in prev)) return prev;
      const next = { ...prev };
      if (!next[realDefaultId]) next[realDefaultId] = next['contact_flatmate'];
      delete next['contact_flatmate'];
      return next;
    });
  }, [contacts]);

  // Toggle participant without wiping custom amounts/percentages for existing participants
  const handleToggleParticipant = (id: string) => {
    Haptics.selectionAsync().catch(() => { });
    setPinnedIds([]);
    setCheckedIds((prev) => {
      const exists = prev.includes(id);
      const next = exists ? prev.filter((item) => item !== id) : [...prev, id];
      if (next.length === 0) return prev; // Keep at least 1 checked

      setSharesById((sPrev) => ({
        ...sPrev,
        [id]: !exists ? Math.max(1, sPrev[id] || 1) : 0,
      }));

      if (hasCustomExactEdits) {
        setExactRupeesById((ePrev) => ({
          ...ePrev,
          [id]: exists ? '' : '',
        }));
      } else {
        setExactRupeesById(buildDefaultExactInputs(next));
      }

      if (hasCustomPercentEdits) {
        setPercentTextById((pPrev) => ({
          ...pPrev,
          [id]: exists ? '' : '',
        }));
      } else {
        setPercentTextById(buildDefaultPercentInputs(next));
      }

      return next;
    });
  };

  const handleModeSwitch = (nextMode: SplitMode) => {
    Haptics.selectionAsync().catch(() => { });
    setMode(nextMode);
    setPinnedIds([]);

    if (nextMode === 'PERCENT') {
      if (!hasCustomPercentEdits) {
        setPercentTextById(buildDefaultPercentInputs(checkedIds));
      }
    } else if (nextMode === 'SHARES') {
      setSharesById((prev) => {
        const next = { ...prev };
        checkedIds.forEach((id) => {
          if (!next[id] || next[id] <= 0) next[id] = 1;
        });
        return next;
      });
    } else if (nextMode === 'EXACT') {
      if (!hasCustomExactEdits) {
        setExactRupeesById(buildDefaultExactInputs(checkedIds));
      }
    }
  };

  // Auto-adjust remaining participant ONLY when splitting between 2 people;
  // for 3+ people, preserve every entered value cleanly without overwriting peers.
  const handleExactAmountChange = (editedId: string, rawText: string) => {
    const cleaned = sanitizeDecimalInput(rawText);
    setHasCustomExactEdits(true);

    if (checkedIds.length !== 2) {
      setExactRupeesById((prev) => ({ ...prev, [editedId]: cleaned }));
      return;
    }

    const editedPaise = Math.max(0, Math.round((parseFloat(cleaned) || 0) * 100));
    const currentPaiseById: Record<string, number> = {};
    checkedIds.forEach((id) => {
      currentPaiseById[id] = Math.max(
        0,
        Math.round((parseFloat(exactRupeesById[id] || '0') || 0) * 100)
      );
    });

    const { nextUnitsById, nextPinnedIds } = autoAdjustRemainingAllocation({
      totalUnits: totalAmountPaise,
      checkedIds,
      editedId,
      editedUnits: editedPaise,
      currentUnitsById: currentPaiseById,
      pinnedIds,
    });

    setPinnedIds(nextPinnedIds);
    setExactRupeesById((prev) => {
      const updated = { ...prev, [editedId]: cleaned };
      checkedIds.forEach((id) => {
        if (id !== editedId) {
          updated[id] = formatPaiseInput(nextUnitsById[id] || 0);
        }
      });
      return updated;
    });
  };

  const handlePercentChange = (editedId: string, rawText: string) => {
    const cleaned = sanitizeDecimalInput(rawText);
    setHasCustomPercentEdits(true);

    if (checkedIds.length !== 2) {
      setPercentTextById((prev) => ({ ...prev, [editedId]: cleaned }));
      return;
    }

    const editedTenths = Math.max(0, Math.round((parseFloat(cleaned) || 0) * 10));
    const currentTenthsById: Record<string, number> = {};
    checkedIds.forEach((id) => {
      currentTenthsById[id] = Math.max(
        0,
        Math.round((parseFloat(percentTextById[id] || '0') || 0) * 10)
      );
    });

    const { nextUnitsById, nextPinnedIds } = autoAdjustRemainingAllocation({
      totalUnits: 1000,
      checkedIds,
      editedId,
      editedUnits: editedTenths,
      currentUnitsById: currentTenthsById,
      pinnedIds,
    });

    setPinnedIds(nextPinnedIds);
    setPercentTextById((prev) => {
      const updated = { ...prev, [editedId]: cleaned };
      checkedIds.forEach((id) => {
        if (id !== editedId) {
          updated[id] = formatTenthsInput(nextUnitsById[id] || 0);
        }
      });
      return updated;
    });
  };

  const handleSaveNewPerson = async () => {
    const trimmed = newPersonName.trim();
    if (!trimmed) return;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => { });
    const created = await onAddContact(trimmed);
    setNewPersonName('');
    setIsAddingPerson(false);
    if (created) {
      setPinnedIds([]);
      const nextChecked = checkedIds.includes(created.id)
        ? checkedIds
        : [...checkedIds, created.id];
      setCheckedIds(nextChecked);
      setSharesById((prev) => ({ ...prev, [created.id]: 1 }));

      if (hasCustomExactEdits) {
        setExactRupeesById((prev) => ({ ...prev, [created.id]: '' }));
      } else {
        setExactRupeesById(buildDefaultExactInputs(nextChecked));
      }

      if (hasCustomPercentEdits) {
        setPercentTextById((prev) => ({ ...prev, [created.id]: '' }));
      } else {
        setPercentTextById(buildDefaultPercentInputs(nextChecked));
      }
    }
  };

  const handleClearModeInputs = () => {
    Haptics.selectionAsync().catch(() => { });
    setPinnedIds([]);
    if (mode === 'EXACT') {
      setHasCustomExactEdits(false);
      const cleared: Record<string, string> = {};
      allParticipants.forEach((p) => {
        cleared[p.id] = '';
      });
      setExactRupeesById(cleared);
    } else if (mode === 'PERCENT') {
      setHasCustomPercentEdits(false);
      const cleared: Record<string, string> = {};
      allParticipants.forEach((p) => {
        cleared[p.id] = '';
      });
      setPercentTextById(cleared);
    }
  };

  // Live computed paise allocation per participant across the active mode
  const {
    allocationsByParticipantPaise,
    validationMessage,
    isValid,
    remainingPaise,
    remainingTenths,
  } = useMemo(() => {
    if (checkedIds.length === 0) {
      return {
        allocationsByParticipantPaise: {} as Record<string, IntegerMoney>,
        validationMessage: 'Select at least one person to split with',
        isValid: false,
        remainingPaise: 0,
        remainingTenths: 0,
      };
    }

    if (mode === 'EQUAL') {
      const map = calculateEqualMultiSplit(totalAmountPaise, checkedIds);
      const hasAnyOther =
        paidById !== SELF_PARTICIPANT_ID ||
        checkedIds.some((id) => id !== SELF_PARTICIPANT_ID && (map[id] || 0) > 0);
      return {
        allocationsByParticipantPaise: map,
        validationMessage: hasAnyOther
          ? `Split evenly across ${checkedIds.length} ${checkedIds.length === 1 ? 'person' : 'people'}`
          : 'Select a friend to split with',
        isValid: totalAmountPaise > 0 && hasAnyOther,
        remainingPaise: 0,
        remainingTenths: 0,
      };
    }

    if (mode === 'EXACT') {
      const map: Record<string, IntegerMoney> = {};
      let sum = 0;
      checkedIds.forEach((id) => {
        const paise = Math.max(0, Math.round((parseFloat(exactRupeesById[id] || '0') || 0) * 100));
        map[id] = paise;
        sum += paise;
      });
      const diff = totalAmountPaise - sum;
      const hasFriendShare =
        paidById !== SELF_PARTICIPANT_ID ||
        checkedIds.some((id) => id !== SELF_PARTICIPANT_ID && (map[id] || 0) > 0);
      const valid = diff === 0 && totalAmountPaise > 0 && hasFriendShare;
      return {
        allocationsByParticipantPaise: map,
        validationMessage: !hasFriendShare
          ? 'Select a friend to split with'
          : diff === 0
            ? '100% of amount assigned ✓'
            : diff > 0
              ? `${formatCurrency(diff, 'INR', 'auto')} left to assign`
              : `${formatCurrency(Math.abs(diff), 'INR', 'auto')} over total bill`,
        isValid: valid,
        remainingPaise: Math.max(0, diff),
        remainingTenths: 0,
      };
    }

    if (mode === 'SHARES') {
      const totalShares = checkedIds.reduce((s, id) => s + Math.max(0, sharesById[id] || 0), 0);
      const map = calculateSharesMultiSplit(totalAmountPaise, checkedIds, sharesById);
      const hasFriendShare =
        paidById !== SELF_PARTICIPANT_ID ||
        checkedIds.some((id) => id !== SELF_PARTICIPANT_ID && (map[id] || 0) > 0);
      return {
        allocationsByParticipantPaise: map,
        validationMessage:
          totalShares <= 0
            ? 'Assign at least 1 share'
            : !hasFriendShare
              ? 'Select a friend to split with'
              : `${totalShares} total ${totalShares === 1 ? 'share' : 'shares'} • Exact split ✓`,
        isValid: totalShares > 0 && totalAmountPaise > 0 && hasFriendShare,
        remainingPaise: 0,
        remainingTenths: 0,
      };
    }

    // PERCENT mode
    const pctNumMap: Record<string, number> = {};
    let totalPct = 0;
    checkedIds.forEach((id) => {
      const val = Math.max(0, parseFloat(percentTextById[id] || '0') || 0);
      pctNumMap[id] = val;
      totalPct += val;
    });
    const map = calculatePercentageMultiSplit(totalAmountPaise, checkedIds, pctNumMap);
    const roundedTotalPct = Math.round(totalPct * 10) / 10;
    const diffPct = +(100 - roundedTotalPct).toFixed(1);
    const remainingT = Math.max(0, 1000 - Math.round(roundedTotalPct * 10));
    const hasFriendShare =
      paidById !== SELF_PARTICIPANT_ID ||
      checkedIds.some((id) => id !== SELF_PARTICIPANT_ID && (map[id] || 0) > 0);
    const valid = Math.abs(diffPct) < 0.05 && totalAmountPaise > 0 && hasFriendShare;
    return {
      allocationsByParticipantPaise: map,
      validationMessage: !hasFriendShare
        ? 'Select a friend to split with'
        : Math.abs(diffPct) < 0.05
          ? '100% allocated ✓'
          : diffPct > 0
            ? `${diffPct}% left to assign (${roundedTotalPct}% / 100%)`
            : `${Math.abs(diffPct)}% over 100% (${roundedTotalPct}%)`,
      isValid: valid,
      remainingPaise: 0,
      remainingTenths: remainingT,
    };
  }, [
    mode,
    checkedIds,
    totalAmountPaise,
    exactRupeesById,
    sharesById,
    percentTextById,
    paidById,
  ]);

  const paidByName =
    allParticipants.find((p) => p.id === paidById)?.name || 'You';

  const totalSharesCount = checkedIds.reduce(
    (s, id) => s + Math.max(0, sharesById[id] || 0),
    0
  );

  const handleConfirm = async () => {
    if (!isValid || isApplying) return;
    setApplyError(null);
    setIsApplying(true);
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => { });

    try {
      let resolvedPaidById = paidById;
      let resolvedCheckedIds = [...checkedIds];
      let resolvedAllocations = { ...allocationsByParticipantPaise };
      let resolvedShares = { ...sharesById };
      const pctRecord: Record<string, number> = {};
      checkedIds.forEach((id) => {
        pctRecord[id] = parseFloat(percentTextById[id] || '0') || 0;
      });

      // Ensure placeholder 'contact_flatmate' is backed by a real DB contact UUID before saving
      const needsPlaceholderPersist =
        resolvedPaidById === 'contact_flatmate' ||
        resolvedCheckedIds.includes('contact_flatmate');

      if (needsPlaceholderPersist) {
        const existingReal =
          contacts.find((c) => c.isDefaultFlatmate) || contacts[0] || null;
        const realContact = existingReal || (await onAddContact('Flatmate'));
        if (!realContact) {
          setApplyError('Unable to create default split contact. Please add a person first.');
          return;
        }
        const realId = realContact.id;
        if (resolvedPaidById === 'contact_flatmate') {
          resolvedPaidById = realId;
        }
        resolvedCheckedIds = Array.from(
          new Set(resolvedCheckedIds.map((id) => (id === 'contact_flatmate' ? realId : id)))
        );
        if ('contact_flatmate' in resolvedAllocations) {
          resolvedAllocations[realId] =
            (resolvedAllocations[realId] || 0) + resolvedAllocations['contact_flatmate'];
          delete resolvedAllocations['contact_flatmate'];
        }
        if ('contact_flatmate' in resolvedShares) {
          resolvedShares[realId] = resolvedShares['contact_flatmate'];
          delete resolvedShares['contact_flatmate'];
        }
        if ('contact_flatmate' in pctRecord) {
          pctRecord[realId] = pctRecord['contact_flatmate'];
          delete pctRecord['contact_flatmate'];
        }
      }

      await onApply({
        mode,
        paidById: resolvedPaidById,
        checkedIds: resolvedCheckedIds,
        allocationsByParticipantPaise: resolvedAllocations,
        sharesById: resolvedShares,
        percentById: pctRecord,
      });
    } catch (err: any) {
      setApplyError(err?.message || 'Unable to save split. Please try again.');
    } finally {
      setIsApplying(false);
    }
  };

  return (
    <View style={{ flex: 1 }}>
      {/* Pull Handle */}
      <View
        style={{ backgroundColor: colors.borderSubtle }}
        className="w-9 h-1 rounded-full mx-auto mb-3"
      />

      {/* Top Navigation Bar */}
      <View
        style={{ borderBottomColor: colors.borderDivider }}
        className="pb-3.5 border-b flex-row items-center justify-between"
      >
        <View className="flex-row items-center gap-x-3">
          <Pressable
            onPress={() => {
              Haptics.selectionAsync().catch(() => { });
              onCancel();
            }}
            style={{ backgroundColor: colors.bgCardSubtle, borderColor: colors.border }}
            className="size-9 rounded-full border items-center justify-center active:scale-95"
            accessibilityRole="button"
            accessibilityLabel="Back to Transaction"
          >
            <ArrowLeft size={16} color={colors.textPrimary} />
          </Pressable>
          <View>
            <Text style={{ color: colors.textPrimary }} className="text-base font-bold font-sans">
              Split Expense
            </Text>
            <Text style={{ color: colors.textSecondary }} className="text-xs font-sans">
              {merchantName?.trim() ? merchantName.trim() : 'Shared expense'}
            </Text>
          </View>
        </View>

        {initialConfig && (
          <Pressable
            onPress={() => {
              Haptics.selectionAsync().catch(() => { });
              onClearSplit();
            }}
            style={{ backgroundColor: colors.expenseBg, borderColor: colors.expenseBorder }}
            className="px-3 py-1.5 rounded-full border active:opacity-80"
          >
            <Text style={{ color: colors.expense }} className="text-xs font-semibold font-sans">
              Remove Split
            </Text>
          </Pressable>
        )}
      </View>

      {/* Scrollable Body */}
      <ScrollView
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ paddingTop: 14, paddingBottom: 16 }}
        className="flex-1"
      >
        {/* Centered Amount Hero & Payer Selector */}
        <View className="items-center mb-4">
          <Text style={{ color: colors.textMuted }} className="text-[11px] font-medium font-sans uppercase tracking-wider">
            Total Bill to Split
          </Text>
          <Text style={{ color: colors.textPrimary }} className="text-3xl font-bold font-mono mt-1">
            {formatCurrency(totalAmountPaise, 'INR', 'auto')}
          </Text>

          <Pressable
            onPress={() => {
              Haptics.selectionAsync().catch(() => { });
              setShowPayerPicker((prev) => !prev);
            }}
            style={{
              backgroundColor: paidById === SELF_PARTICIPANT_ID ? colors.bgCardSubtle : colors.expenseBg,
              borderColor: paidById === SELF_PARTICIPANT_ID ? colors.border : colors.expenseBorder,
            }}
            className="mt-2.5 px-3.5 py-1.5 rounded-full border flex-row items-center gap-x-1.5 active:opacity-80"
          >
            <Text style={{ color: colors.textSecondary }} className="text-xs font-sans">
              Paid by:
            </Text>
            <Text
              style={{ color: paidById === SELF_PARTICIPANT_ID ? colors.textPrimary : colors.expense }}
              className="text-xs font-bold font-sans"
            >
              {paidByName}
            </Text>
          </Pressable>

          {showPayerPicker && (
            <View className="flex-row flex-wrap justify-center gap-1.5 mt-2.5 px-2">
              {allParticipants.map((p) => {
                const selected = paidById === p.id;
                return (
                  <Pressable
                    key={p.id}
                    onPress={() => {
                      Haptics.selectionAsync().catch(() => { });
                      setPaidById(p.id);
                      if (!checkedIds.includes(p.id)) {
                        handleToggleParticipant(p.id);
                      }
                      setShowPayerPicker(false);
                    }}
                    style={{
                      backgroundColor: selected ? colors.primaryBg : colors.bgCardSubtle,
                      borderColor: selected ? colors.primaryBorder : colors.border,
                    }}
                    className="px-3 py-1 rounded-full border"
                  >
                    <Text
                      style={{ color: selected ? colors.primaryLight : colors.textPrimary }}
                      className="text-xs font-semibold font-sans"
                    >
                      {p.name}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          )}
        </View>

        {/* 4 Split Mode Tabs (Equal | Amount | Shares | Percent) */}
        <View className="mb-4">
          <SegmentedTabs
            size="md"
            showIcons={false}
            activeTab={mode}
            onTabChange={(key) => handleModeSwitch(key as SplitMode)}
            tabs={[
              { key: 'EQUAL', label: 'Equal' },
              { key: 'EXACT', label: 'Amount' },
              { key: 'SHARES', label: 'Shares' },
              { key: 'PERCENT', label: 'Percent' },
            ]}
          />
        </View>

        {/* Section Header + Clear / Add Person Trigger */}
        <View className="flex-row items-center justify-between mb-3 px-0.5 gap-x-2">
          <Text
            style={{ color: colors.textPrimary }}
            className="text-xs font-bold font-sans flex-1"
            numberOfLines={1}
          >
            {mode === 'EQUAL'
              ? 'Split evenly'
              : mode === 'EXACT'
                ? 'Exact amounts per person'
                : mode === 'SHARES'
                  ? 'By shares (Pie slices)'
                  : 'By percentage (%)'}
          </Text>

          <View className="flex-row items-center gap-x-2">
            {checkedIds.length >= 3 &&
              ((mode === 'EXACT' &&
                checkedIds.some((id) => (exactRupeesById[id] || '').trim() !== '')) ||
                (mode === 'PERCENT' &&
                  checkedIds.some((id) => (percentTextById[id] || '').trim() !== ''))) && (
                <Pressable
                  onPress={handleClearModeInputs}
                  className="px-2 py-1.5 active:opacity-70"
                  accessibilityRole="button"
                  accessibilityLabel="Clear split amounts"
                >
                  <Text style={{ color: colors.textMuted }} className="text-xs font-semibold font-sans">
                    Clear
                  </Text>
                </Pressable>
              )}

            <Pressable
              onPress={() => setIsAddingPerson((p) => !p)}
              style={{ backgroundColor: colors.bgCardSubtle, borderColor: colors.border }}
              className="px-3.5 py-2 rounded-full border flex-row items-center gap-x-1.5 active:opacity-80"
            >
              <Plus size={14} color={colors.primaryLight} />
              <Text style={{ color: colors.primaryLight }} className="text-xs font-semibold font-sans">
                Add person
              </Text>
            </Pressable>
          </View>
        </View>

        {/* Inline Add Person Input */}
        {isAddingPerson && (
          <View className="flex-row items-center gap-x-2 mb-3.5">
            <TextInput
              value={newPersonName}
              onChangeText={setNewPersonName}
              placeholder="Enter friend or flatmate name..."
              placeholderTextColor={colors.textMuted}
              returnKeyType="done"
              onSubmitEditing={handleSaveNewPerson}
              autoFocus
              style={[
                {
                  backgroundColor: colors.bgApp,
                  borderColor: colors.border,
                  color: colors.textPrimary,
                  height: 46,
                  fontSize: 14,
                  fontFamily: 'Inter-Medium',
                },
                Platform.select({ web: { outlineStyle: 'none' } as any }),
              ]}
              className="flex-1 px-4 rounded-xl border"
            />
            <Pressable
              onPress={handleSaveNewPerson}
              style={{ backgroundColor: colors.primary, height: 46 }}
              className="px-4 rounded-xl items-center justify-center active:opacity-90"
            >
              <Text className="text-white text-sm font-bold font-sans">Add</Text>
            </Pressable>
            <Pressable
              onPress={() => {
                setIsAddingPerson(false);
                setNewPersonName('');
              }}
              style={{
                backgroundColor: colors.bgCardSubtle,
                borderColor: colors.border,
                height: 46,
                width: 46,
              }}
              className="rounded-xl border items-center justify-center"
            >
              <X size={16} color={colors.textSecondary} />
            </Pressable>
          </View>
        )}

        {/* Participant Rows */}
        <View
          style={{ backgroundColor: colors.bgApp, borderColor: colors.border }}
          className="rounded-2xl border overflow-hidden"
        >
          {allParticipants.map((person, index) => {
            const isChecked = checkedIds.includes(person.id);
            const isLast = index === allParticipants.length - 1;
            const allocPaise = isChecked ? (allocationsByParticipantPaise[person.id] || 0) : 0;
            const avatarColor = person.isSelf ? colors.primary : getAvatarColor(person.name);
            const shareUnits = sharesById[person.id] || 0;
            const rawExact = (exactRupeesById[person.id] || '').trim();
            const isExactZero = rawExact === '' || (parseFloat(rawExact) || 0) === 0;
            const rawPct = (percentTextById[person.id] || '').trim();
            const isPctZero = rawPct === '' || (parseFloat(rawPct) || 0) === 0;

            return (
              <View
                key={person.id}
                style={{
                  borderBottomColor: colors.borderDivider,
                  borderBottomWidth: isLast ? 0 : 1,
                  opacity: isChecked ? 1 : 0.5,
                }}
                className="px-3.5 py-3 flex-row items-center justify-between"
              >
                {/* Left: Checkbox + Avatar + Name (non-nested Pressables) */}
                <View className="flex-row items-center gap-x-3 flex-1 mr-2">
                  <Pressable
                    onPress={() => handleToggleParticipant(person.id)}
                    className="flex-row items-center gap-x-3 active:opacity-80"
                  >
                    <View
                      style={{
                        backgroundColor: isChecked ? colors.primary : 'transparent',
                        borderColor: isChecked ? colors.primary : colors.borderSubtle,
                      }}
                      className="size-5 rounded-full border-2 items-center justify-center"
                    >
                      {isChecked && <Check size={12} color="#ffffff" strokeWidth={3} />}
                    </View>

                    <View
                      style={{ backgroundColor: avatarColor }}
                      className="size-9 rounded-full items-center justify-center"
                    >
                      <Text className="text-white text-xs font-bold font-sans">
                        {getParticipantInitials(person.name)}
                      </Text>
                    </View>
                  </Pressable>

                  <View className="flex-1">
                    <Pressable
                      onPress={() => handleToggleParticipant(person.id)}
                      className="active:opacity-80"
                    >
                      <Text style={{ color: colors.textPrimary }} className="text-sm font-semibold font-sans" numberOfLines={1}>
                        {person.name}
                      </Text>
                    </Pressable>

                    {mode === 'SHARES' && isChecked && totalSharesCount > 0 && (
                      <Text style={{ color: colors.textSecondary }} className="text-[11px] font-mono mt-0.5">
                        {formatCurrency(allocPaise, 'INR', 'auto')} ({Math.round((shareUnits / totalSharesCount) * 100)}%)
                      </Text>
                    )}

                    {mode === 'EXACT' && checkedIds.length >= 3 && isChecked && isExactZero && remainingPaise > 0 && (
                      <Pressable
                        onPress={() => {
                          Haptics.selectionAsync().catch(() => { });
                          handleExactAmountChange(person.id, formatPaiseInput(remainingPaise));
                        }}
                        className="mt-0.5 self-start active:opacity-70"
                      >
                        <Text style={{ color: colors.primaryLight }} className="text-[11px] font-semibold font-sans">
                          + Fill {formatCurrency(remainingPaise, 'INR', 'auto')}
                        </Text>
                      </Pressable>
                    )}

                    {mode === 'PERCENT' && isChecked && (
                      checkedIds.length >= 3 && isPctZero && remainingTenths > 0 ? (
                        <Pressable
                          onPress={() => {
                            Haptics.selectionAsync().catch(() => { });
                            handlePercentChange(person.id, formatTenthsInput(remainingTenths));
                          }}
                          className="mt-0.5 self-start active:opacity-70"
                        >
                          <Text style={{ color: colors.primaryLight }} className="text-[11px] font-semibold font-sans">
                            + Fill {formatTenthsInput(remainingTenths)}%
                          </Text>
                        </Pressable>
                      ) : (
                        <Text style={{ color: colors.textSecondary }} className="text-[11px] font-mono mt-0.5">
                          {formatCurrency(allocPaise, 'INR', 'auto')}
                        </Text>
                      )
                    )}
                  </View>
                </View>

                {/* Right: Mode-Specific Allocation Control */}
                {mode === 'EQUAL' && (
                  <Text
                    style={{ color: isChecked ? colors.textPrimary : colors.textMuted }}
                    className="text-sm font-bold font-mono"
                  >
                    {formatCurrency(allocPaise, 'INR', 'auto')}
                  </Text>
                )}

                {mode === 'EXACT' && (
                  <View
                    style={{
                      backgroundColor: colors.bgCard,
                      borderColor: colors.border,
                    }}
                    className="flex-row items-center px-2.5 h-9 rounded-xl border min-w-[92px]"
                  >
                    <Text style={{ color: colors.textMuted }} className="text-xs font-mono mr-1">
                      ₹
                    </Text>
                    <TextInput
                      editable={isChecked}
                      value={isChecked ? (exactRupeesById[person.id] ?? '') : '0'}
                      onChangeText={(t) => handleExactAmountChange(person.id, t)}
                      selectTextOnFocus
                      keyboardType="decimal-pad"
                      placeholder="0"
                      placeholderTextColor={colors.textMuted}
                      style={[
                        { color: colors.textPrimary, textAlign: 'right', minWidth: 56 },
                        Platform.select({ web: { outlineStyle: 'none' } as any }),
                      ]}
                      className="text-xs font-mono font-bold"
                    />
                  </View>
                )}

                {mode === 'SHARES' && (
                  <View className="flex-row items-center gap-x-1.5">
                    <Pressable
                      disabled={!isChecked || shareUnits <= 0}
                      onPress={() => {
                        Haptics.selectionAsync().catch(() => { });
                        setSharesById((prev) => ({
                          ...prev,
                          [person.id]: Math.max(0, (prev[person.id] || 0) - 1),
                        }));
                      }}
                      style={{
                        backgroundColor: colors.bgCard,
                        borderColor: colors.border,
                        opacity: !isChecked || shareUnits <= 0 ? 0.4 : 1,
                      }}
                      className="size-7 rounded-lg border items-center justify-center"
                    >
                      <Text style={{ color: colors.textPrimary }} className="text-sm font-bold">
                        −
                      </Text>
                    </Pressable>

                    <View
                      style={{ backgroundColor: colors.bgCard, borderColor: colors.border }}
                      className="px-2.5 h-7 rounded-lg border items-center justify-center min-w-[34px]"
                    >
                      <Text style={{ color: colors.textPrimary }} className="text-xs font-mono font-bold">
                        {isChecked ? shareUnits : 0}x
                      </Text>
                    </View>

                    <Pressable
                      disabled={!isChecked}
                      onPress={() => {
                        Haptics.selectionAsync().catch(() => { });
                        setSharesById((prev) => ({
                          ...prev,
                          [person.id]: (prev[person.id] || 0) + 1,
                        }));
                      }}
                      style={{
                        backgroundColor: colors.bgCard,
                        borderColor: colors.border,
                        opacity: !isChecked ? 0.4 : 1,
                      }}
                      className="size-7 rounded-lg border items-center justify-center"
                    >
                      <Text style={{ color: colors.textPrimary }} className="text-sm font-bold">
                        +
                      </Text>
                    </Pressable>
                  </View>
                )}

                {mode === 'PERCENT' && (
                  <View
                    style={{
                      backgroundColor: colors.bgCard,
                      borderColor: colors.border,
                    }}
                    className="flex-row items-center px-2.5 h-9 rounded-xl border min-w-[78px]"
                  >
                    <TextInput
                      editable={isChecked}
                      value={isChecked ? (percentTextById[person.id] ?? '') : '0'}
                      onChangeText={(t) => handlePercentChange(person.id, t)}
                      selectTextOnFocus
                      keyboardType="decimal-pad"
                      placeholder="0"
                      placeholderTextColor={colors.textMuted}
                      style={[
                        { color: colors.textPrimary, textAlign: 'right', minWidth: 42 },
                        Platform.select({ web: { outlineStyle: 'none' } as any }),
                      ]}
                      className="text-xs font-mono font-bold"
                    />
                    <Text style={{ color: colors.textMuted }} className="text-xs font-mono ml-1">
                      %
                    </Text>
                  </View>
                )}
              </View>
            );
          })}
        </View>
      </ScrollView>

      {/* Pinned Footer: Error Hint (only when invalid or submit error) & Apply Split CTA */}
      <View style={{ borderTopColor: colors.borderDivider }} className="pt-3 border-t gap-y-2">
        {(!isValid || applyError) && (
          <Text
            style={{ color: colors.expense }}
            className="text-xs font-semibold font-sans text-center"
          >
            {applyError || validationMessage}
          </Text>
        )}

        <Pressable
          onPress={handleConfirm}
          disabled={!isValid || isApplying}
          accessibilityRole="button"
          accessibilityLabel="Apply Split"
          style={{
            backgroundColor: colors.primary,
            opacity: isValid && !isApplying ? 1 : 0.45,
          }}
          className="h-12 rounded-xl items-center justify-center active:scale-[0.98]"
        >
          <Text className="text-white font-bold font-sans text-sm">
            {isApplying ? 'Applying Split...' : 'Apply Split'}
          </Text>
        </Pressable>
      </View>
    </View>
  );
};

interface SplitExpenseDrawerProps extends SplitExpenseContentProps {
  visible: boolean;
  height?: DimensionValue;
}

/**
 * Standalone Modal wrapper for opening Split Expense directly (e.g. from TransactionDetailDrawer).
 */
export const SplitExpenseDrawer: React.FC<SplitExpenseDrawerProps> = ({
  visible,
  height,
  onCancel,
  ...contentProps
}) => {
  const { colors } = useTheme();

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onCancel}>
      <View style={styles.backdrop}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onCancel} />
        <View
          style={[
            styles.sheetContainer,
            { backgroundColor: colors.bgCard, borderColor: colors.border },
            height ? { height } : { height: '85%' },
          ]}
        >
          <SplitExpenseSheetContent onCancel={onCancel} {...contentProps} />
        </View>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.75)',
    justifyContent: 'flex-end',
    alignItems: 'center',
    width: '100%',
  },
  sheetContainer: {
    width: '100%',
    maxWidth: 500,
    alignSelf: 'center',
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    borderTopWidth: 1,
    borderLeftWidth: 1,
    borderRightWidth: 1,
    padding: 20,
    maxHeight: '90%',
    ...Platform.select({
      ios: {
        shadowColor: '#000000',
        shadowOffset: { width: 0, height: -10 },
        shadowOpacity: 0.5,
        shadowRadius: 20,
      },
      android: {
        elevation: 24,
      },
      web: {
        boxShadow: '0 -10px 20px rgba(0, 0, 0, 0.5)',
      },
    }),
  },
});
