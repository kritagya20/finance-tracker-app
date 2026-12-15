import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import * as DocumentPicker from 'expo-document-picker';
import * as FileSystem from 'expo-file-system';
import * as Haptics from 'expo-haptics';
import {
  AlertCircle,
  Check,
  CheckCircle2,
  ChevronDown,
  FileSpreadsheet,
  Repeat,
  Upload,
  X,
} from '../../../components/icons';
import {
  Account,
  Category,
  ParsedStatementResult,
  StatementColumnMapping,
  Transaction,
} from '@/domain/models/types';
import {
  CsvBankPreset,
  CsvColumnMapping,
  parseBankStatementCsv,
} from '@/domain/parsers/csvStatementParser';
import { formatCurrency } from '@/domain/engine/moneyUtils';
import { formatDateDDMMYYYY } from '@/domain/engine/dateUtils';
import { FinanceService } from '@/services/FinanceService';
import { ApiFinanceRepository } from '@/services/ApiFinanceRepository';
import { useTheme } from '../../../context/ThemeContext';
import { useReferenceData } from '../../../context/ReferenceDataContext';
import { useToast } from '../../../context/ToastContext';
import { useGuardedMutation } from '@/hooks/useGuardedMutation';
import { COPY } from '@/constants/copy';

const MAX_UPLOAD_BYTES = 5 * 1024 * 1024;
const BATCH_CHUNK_SIZE = 1000;

function formatLabelBadge(fmt: string): string {
  if (fmt === 'HTML_XLS') return 'XLS';
  return fmt;
}

function colIndexToLetters(index: number): string {
  if (index < 0) return COPY.profile.importScreen.skipColumn;
  let n = index + 1;
  let letters = '';
  while (n > 0) {
    const rem = (n - 1) % 26;
    letters = String.fromCharCode(65 + rem) + letters;
    n = Math.floor((n - 1) / 26);
  }
  return COPY.profile.importScreen.colPrefix(letters);
}

const MAPPING_FIELD_META: Array<{
  key: keyof StatementColumnMapping;
  label: string;
  hint: string;
  required?: boolean;
}> = [
  { key: 'dateIndex', label: COPY.profile.importScreen.mappingFields.date.label, hint: COPY.profile.importScreen.mappingFields.date.hint, required: true },
  { key: 'narrationIndex', label: COPY.profile.importScreen.mappingFields.merchant.label, hint: COPY.profile.importScreen.mappingFields.merchant.hint, required: true },
  { key: 'debitIndex', label: COPY.profile.importScreen.mappingFields.debit.label, hint: COPY.profile.importScreen.mappingFields.debit.hint },
  { key: 'creditIndex', label: COPY.profile.importScreen.mappingFields.credit.label, hint: COPY.profile.importScreen.mappingFields.credit.hint },
  { key: 'amountIndex', label: COPY.profile.importScreen.mappingFields.amount.label, hint: COPY.profile.importScreen.mappingFields.amount.hint },
  { key: 'drCrIndex', label: COPY.profile.importScreen.mappingFields.type.label, hint: COPY.profile.importScreen.mappingFields.type.hint },
  { key: 'refIndex', label: COPY.profile.importScreen.mappingFields.reference.label, hint: COPY.profile.importScreen.mappingFields.reference.hint },
];

export default function UploadStatementScreen() {
  const { colors, isDark } = useTheme();
  const { bankParsers } = useReferenceData();
  const toast = useToast();
  const repo = useMemo(() => FinanceService.getRepo(), []);

  const presets = useMemo(
    () =>
      bankParsers
        .filter((b) => b.csv_preset_enabled)
        .map((b) => ({
          label: b.csv_preset_label || b.display_name,
          value: b.bank_code as CsvBankPreset,
        })),
    [bankParsers]
  );

  const [accounts, setAccounts] = useState<Account[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [existingTransactions, setExistingTransactions] = useState<Transaction[]>([]);
  const [selectedAccountId, setSelectedAccountId] = useState<string>('');
  const [preset, setPreset] = useState<CsvBankPreset>('AUTO');
  const [selectedSheet, setSelectedSheet] = useState<string>('ALL');
  const [customMapping, setCustomMapping] = useState<StatementColumnMapping | undefined>(undefined);
  const [editingFieldKey, setEditingFieldKey] = useState<keyof StatementColumnMapping | null>(null);
  const [isMappingExpanded, setIsMappingExpanded] = useState(false);
  const [csvText, setCsvText] = useState('');
  const [selectedFile, setSelectedFile] = useState<any | null>(null);
  const [fileName, setFileName] = useState<string | null>(null);
  const [serverParsed, setServerParsed] = useState<ParsedStatementResult | null>(null);
  const [isParsingFile, setIsParsingFile] = useState(false);
  const [parseError, setParseError] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  const loadContext = useCallback(async () => {
    try {
      const [accs, cats, txs] = await Promise.all([
        repo.getAccounts(),
        repo.getCategories(),
        repo.getTransactions({ limit: 500 }),
      ]);
      const activeAccs = (accs || []).filter((a) => a.isActive);
      setAccounts(activeAccs);
      setCategories(cats || []);
      setExistingTransactions(txs || []);
      if (activeAccs.length > 0) {
        setSelectedAccountId((prev) => prev || activeAccs[0].id);
      }
    } catch {
      // keep quiet inline state on mount
    } finally {
      setIsLoading(false);
    }
  }, [repo, toast]);

  useEffect(() => {
    loadContext();
  }, [loadContext]);

  const activeAccountId = selectedAccountId || accounts[0]?.id || '';
  const defaultExpenseCatId = useMemo(
    () =>
      categories.find((c) => !c.isIncome && c.name === 'Other')?.id ||
      categories.find((c) => !c.isIncome)?.id ||
      '',
    [categories]
  );
  const defaultIncomeCatId = useMemo(
    () => categories.find((c) => c.isIncome)?.id || defaultExpenseCatId,
    [categories, defaultExpenseCatId]
  );
  const ccAccountId = useMemo(
    () => accounts.find((a) => a.type === 'CREDIT_CARD' && a.id !== activeAccountId)?.id,
    [accounts, activeAccountId]
  );

  useEffect(() => {
    if (!selectedFile || !(repo instanceof ApiFinanceRepository)) return;
    let cancelled = false;
    setIsParsingFile(true);
    setParseError(null);

    repo
      .parseStatementFile({
        file: selectedFile,
        accountId: activeAccountId || undefined,
        preset,
        sheetName: selectedSheet,
        customMapping: preset === 'CUSTOM' ? customMapping : undefined,
      })
      .then((res) => {
        if (!cancelled) {
          setServerParsed(res);
          setParseError(null);
        }
      })
      .catch((err: any) => {
        if (!cancelled) {
          setServerParsed(null);
          const baseMsg = err?.message || COPY.profile.importScreen.errors.parseFallback;
          const refNote =
            err?.requestId && (err?.status === 0 || (err?.status ?? 0) >= 500)
              ? COPY.profile.importScreen.refNoteSuffix(String(err.requestId).slice(0, 12))
              : '';
          setParseError(`${baseMsg}${refNote}`);
        }
      })
      .finally(() => {
        if (!cancelled) setIsParsingFile(false);
      });

    return () => {
      cancelled = true;
    };
  }, [selectedFile, activeAccountId, preset, selectedSheet, customMapping, repo]);

  const parsed: ParsedStatementResult | null = useMemo(() => {
    if (selectedFile) {
      return serverParsed;
    }
    if (!csvText.trim()) return null;
    const local = parseBankStatementCsv({
      csvText,
      preset,
      customMapping: preset === 'CUSTOM' ? (customMapping as CsvColumnMapping | undefined) : undefined,
      existingTransactions,
    });
    return {
      fileFormat: 'CSV',
      detectedBank: local.detectedBank,
      headers: local.headers,
      mapping: local.mapping,
      rows: local.rows.map((r) => ({
        ...r,
        isRefund: Boolean(r.isRefund),
        isCreditCardBill: Boolean(r.isCreditCardBill),
        isDuplicate: r.isDuplicate,
        duplicateReason: r.isDuplicate ? 'EXISTING' : undefined,
      })),
      validCount: local.validCount,
      duplicateCount: local.duplicateCount,
      skippedInvalidCount: 0,
      totalDebitedPaise: local.totalDebitedPaise,
      totalCreditedPaise: local.totalCreditedPaise,
    };
  }, [selectedFile, serverParsed, csvText, preset, customMapping, existingTransactions]);

  const activeMapping: StatementColumnMapping = customMapping || parsed?.mapping || {
    dateIndex: 0,
    narrationIndex: 1,
    debitIndex: 2,
    creditIndex: 3,
  };

  const selectColumnForField = (key: keyof StatementColumnMapping, colIdx: number) => {
    Haptics.selectionAsync().catch(() => {});
    const updated: StatementColumnMapping = { ...activeMapping };
    if (colIdx < 0) {
      if (key === 'amountIndex' || key === 'drCrIndex' || key === 'refIndex') {
        delete updated[key];
      } else {
        updated[key] = -1;
      }
    } else {
      updated[key] = colIdx;
    }
    setCustomMapping(updated);
    if (preset !== 'CUSTOM') {
      setPreset('CUSTOM');
    }
    setEditingFieldKey(null);
  };

  useEffect(() => {
    if (preset === 'CUSTOM' || serverParsed?.detectedBank === 'CUSTOM') {
      setIsMappingExpanded(true);
    }
  }, [preset, serverParsed?.detectedBank]);

  const inferMimeType = (name: string): string => {
    const lower = name.toLowerCase();
    if (lower.endsWith('.xlsx')) return 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
    if (lower.endsWith('.xls')) return 'application/vnd.ms-excel';
    if (lower.endsWith('.csv')) return 'text/csv';
    return 'text/plain';
  };

  const handlePickStatementFile = async () => {
    if (Platform.OS === 'web' && typeof document !== 'undefined') {
      const input = document.createElement('input');
      input.type = 'file';
      input.accept =
        '.xlsx,.xls,.csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.ms-excel,text/csv,text/plain';
      input.onchange = async (e: any) => {
        const file: File | undefined = e?.target?.files?.[0];
        if (!file) return;

        setParseError(null);
        setFileName(file.name);
        setSelectedSheet('ALL');
        setCustomMapping(undefined);

        if (file.size === 0) {
          setSelectedFile(null);
          setServerParsed(null);
          setCsvText('');
          setParseError(COPY.profile.importScreen.errors.emptyFile);
          return;
        }
        if (file.size > MAX_UPLOAD_BYTES) {
          setSelectedFile(null);
          setServerParsed(null);
          setCsvText('');
          setParseError(COPY.profile.importScreen.errors.fileTooLarge);
          return;
        }

        if (repo instanceof ApiFinanceRepository) {
          setCsvText('');
          setServerParsed(null);
          setSelectedFile(file);
          return;
        }

        const lowerName = file.name.toLowerCase();
        if (lowerName.endsWith('.csv') || lowerName.endsWith('.txt')) {
          const text = await file.text();
          setSelectedFile(null);
          setServerParsed(null);
          setCsvText(text);
        } else {
          setSelectedFile(null);
          setServerParsed(null);
          setParseError(COPY.profile.importScreen.errors.serverSessionRequired);
        }
      };
      input.click();
      return;
    }

    try {
      const result = await DocumentPicker.getDocumentAsync({
        type: [
          'text/csv',
          'text/plain',
          'text/comma-separated-values',
          'application/vnd.ms-excel',
          'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
          '*/*',
        ],
        copyToCacheDirectory: true,
        multiple: false,
      });
      if (result.canceled || !result.assets?.length) return;
      const asset = result.assets[0];
      const pickedName = asset.name || 'statement.csv';

      setParseError(null);
      setFileName(pickedName);
      setSelectedSheet('ALL');
      setCustomMapping(undefined);

      if (asset.size === 0) {
        setSelectedFile(null);
        setServerParsed(null);
        setCsvText('');
        setParseError(COPY.profile.importScreen.errors.emptyFile);
        return;
      }
      if (typeof asset.size === 'number' && asset.size > MAX_UPLOAD_BYTES) {
        setSelectedFile(null);
        setServerParsed(null);
        setCsvText('');
        setParseError(COPY.profile.importScreen.errors.fileTooLarge);
        return;
      }

      if (repo instanceof ApiFinanceRepository) {
        setCsvText('');
        setServerParsed(null);
        setSelectedFile({
          uri: asset.uri,
          name: pickedName,
          type: asset.mimeType || inferMimeType(pickedName),
        });
        return;
      }

      const lowerName = pickedName.toLowerCase();
      if (lowerName.endsWith('.csv') || lowerName.endsWith('.txt')) {
        const text = await FileSystem.readAsStringAsync(asset.uri);
        setSelectedFile(null);
        setServerParsed(null);
        setCsvText(text);
      } else {
        setSelectedFile(null);
        setServerParsed(null);
        setParseError(COPY.profile.importScreen.errors.serverSessionRequired);
      }
    } catch {
      setParseError(COPY.profile.importScreen.errors.parseFallback);
    }
  };

  const handleClear = () => {
    setCsvText('');
    setSelectedFile(null);
    setServerParsed(null);
    setFileName(null);
    setParseError(null);
    setSelectedSheet('ALL');
    setCustomMapping(undefined);
  };

  const { execute: runImport, isSubmitting: isImporting } = useGuardedMutation(
    async ({ idempotencyKey }) => {
      if (!parsed || parsed.validCount === 0 || !activeAccountId || isParsingFile) return;
      try {
        const toImport = parsed.rows
          .filter((r) => !r.isDuplicate)
          .map((r) => {
            const isTransferWithTarget =
              r.type === 'TRANSFER' && Boolean(ccAccountId) && r.isCreditCardBill;
            const mappedType =
              r.type === 'TRANSFER' && !isTransferWithTarget ? 'EXPENSE' : r.type;
            const catId = mappedType === 'INCOME' ? defaultIncomeCatId : defaultExpenseCatId;
            const importNote = r.isRefund
              ? COPY.profile.importScreen.refundNote(formatLabelBadge(parsed.fileFormat))
              : undefined;

            return {
              accountId: activeAccountId,
              destinationAccountId: isTransferWithTarget ? ccAccountId : undefined,
              categoryId: catId,
              type: mappedType,
              amount: r.amount,
              currency: 'INR',
              merchantName: r.merchantName,
              date: r.date,
              source: 'CSV_IMPORT' as const,
              notes: importNote,
              isRefund: Boolean(r.isRefund),
              smsReferenceId: r.referenceId,
              recurringSeriesId: r.suggestedSeriesId,
            };
          });

        let imported = 0;
        let skipped = parsed.duplicateCount;

        if (repo instanceof ApiFinanceRepository) {
          for (let i = 0; i < toImport.length; i += BATCH_CHUNK_SIZE) {
            const chunk = toImport.slice(i, i + BATCH_CHUNK_SIZE);
            const res = await repo.batchImportTransactions(chunk, {
              idempotencyKey: idempotencyKey ? `${idempotencyKey}_c${i}` : undefined,
            });
            imported += res.imported_count;
            skipped += res.skipped_duplicates;
          }
        } else {
          for (const item of toImport) {
            try {
              await repo.addTransaction(item);
              imported++;
            } catch {
              skipped++;
            }
          }
        }

        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
        toast.success(
          COPY.profile.importScreen.toasts.importedSummary(imported, skipped),
          COPY.profile.importScreen.toasts.importedTitle
        );
        handleClear();
        await loadContext();
      } catch (err: any) {
        toast.error(err?.message || COPY.profile.importScreen.errors.importFallback, COPY.profile.importScreen.scopeTitle);
        throw err;
      }
    },
    {
      idempotent: true,
      payloadSignature: `${activeAccountId}:${fileName || csvText.length}:${parsed?.validCount ?? 0}`,
      onError: () => {},
    }
  );

  const handleImport = () => {
    void runImport();
  };

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.bgApp }}>
      <View style={styles.container}>
        {/* Header Bar */}
        <View
          style={{ borderBottomColor: colors.borderDivider, backgroundColor: colors.bgApp }}
          className="px-4 py-3 border-b"
        >
          <Text style={{ color: colors.textPrimary, fontFamily: 'Inter-Bold' }} className="text-lg">
            {COPY.profile.importScreen.title}
          </Text>
          <Text style={{ color: colors.textSecondary, fontFamily: 'Inter-Regular' }} className="text-xs mt-0.5">
            {COPY.profile.importScreen.subtitle}
          </Text>
        </View>

        <ScrollView
          style={{ flex: 1 }}
          contentContainerStyle={{ padding: 16, gap: 16, paddingBottom: 100 }}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
        >
          {isLoading ? (
            <View className="py-12 items-center">
              <ActivityIndicator size="small" color={colors.primaryLight} />
            </View>
          ) : (
            <>
              {/* Account Selection */}
              <View className="gap-y-2">
                <Text style={{ color: colors.textSecondary, fontFamily: 'Inter-SemiBold' }} className="text-xs">
                  {COPY.profile.importScreen.accountLabel} <Text style={{ color: '#f43f5e' }}>*</Text>
                </Text>
                <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
                  {accounts.map((acc) => {
                    const active = acc.id === activeAccountId;
                    return (
                      <TouchableOpacity
                        key={acc.id}
                        onPress={() => {
                          Haptics.selectionAsync().catch(() => {});
                          setSelectedAccountId(acc.id);
                        }}
                        activeOpacity={0.8}
                        style={{
                          backgroundColor: active ? colors.primaryBg : colors.bgCard,
                          borderColor: active ? colors.primary : colors.border,
                        }}
                        className="px-3.5 py-2 rounded-xl border"
                      >
                        <Text
                          style={{
                            color: active ? colors.primaryLight : colors.textPrimary,
                            fontFamily: 'Inter-SemiBold',
                          }}
                          className="text-xs"
                        >
                          {acc.name}
                          {acc.maskNumber ? ` ••${acc.maskNumber}` : ''}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </ScrollView>
              </View>

              {/* Format Presets */}
              <View className="gap-y-2">
                <Text style={{ color: colors.textSecondary, fontFamily: 'Inter-SemiBold' }} className="text-xs">
                  {COPY.profile.importScreen.formatLabel}
                </Text>
                <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
                  {presets.map((p) => {
                    const active = preset === p.value;
                    return (
                      <TouchableOpacity
                        key={p.value}
                        onPress={() => {
                          Haptics.selectionAsync().catch(() => {});
                          setPreset(p.value);
                        }}
                        activeOpacity={0.8}
                        style={{
                          backgroundColor: active ? colors.primary : colors.bgCardSubtle,
                          borderColor: active ? colors.primary : colors.border,
                        }}
                        className="px-3.5 py-1.5 rounded-full border"
                      >
                        <Text
                          style={{
                            color: active ? '#ffffff' : colors.textSecondary,
                            fontFamily: 'Inter-SemiBold',
                          }}
                          className="text-xs"
                        >
                          {p.label}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </ScrollView>
              </View>

              {/* File Upload & Text Input */}
              <View className="gap-y-2.5">
                <Pressable
                  onPress={() => void handlePickStatementFile()}
                  style={{
                    backgroundColor: colors.bgCard,
                    borderColor: fileName ? colors.primaryBorder : colors.borderSubtle,
                    borderStyle: 'dashed',
                  }}
                  className="py-5 px-4 rounded-2xl border items-center justify-center gap-y-1.5 active:opacity-80"
                >
                  <View
                    style={{ backgroundColor: colors.primaryBg, borderColor: colors.primaryBorder }}
                    className="size-10 rounded-full border items-center justify-center mb-1"
                  >
                    {isParsingFile ? (
                      <ActivityIndicator size="small" color={colors.primaryLight} />
                    ) : (
                      <FileSpreadsheet size={18} color={colors.primaryLight} />
                    )}
                  </View>
                  <Text style={{ color: colors.textPrimary, fontFamily: 'Inter-SemiBold' }} className="text-sm">
                    {isParsingFile ? COPY.profile.importScreen.readingStatement : fileName || COPY.profile.importScreen.chooseFile}
                  </Text>
                  <Text style={{ color: colors.textMuted, fontFamily: 'Inter-Regular' }} className="text-[11px]">
                    {COPY.profile.importScreen.maxFileSize}
                  </Text>
                </Pressable>

                {parseError ? (
                  <View
                    style={{
                      backgroundColor: isDark ? 'rgba(244,63,94,0.12)' : 'rgba(244,63,94,0.08)',
                      borderColor: 'rgba(244,63,94,0.35)',
                    }}
                    className="p-3 rounded-2xl border flex-row items-start gap-x-2.5"
                  >
                    <AlertCircle size={16} color="#f43f5e" style={{ marginTop: 1 }} />
                    <Text style={{ color: '#f43f5e', fontFamily: 'Inter-Medium' }} className="text-xs flex-1 leading-4">
                      {parseError}
                    </Text>
                  </View>
                ) : null}

                <View className="flex-row items-center justify-between">
                  <Text style={{ color: colors.textSecondary, fontFamily: 'Inter-SemiBold' }} className="text-xs">
                    {Platform.OS === 'web' ? COPY.profile.importScreen.pasteWebLabel : COPY.profile.importScreen.pasteNativeLabel}
                  </Text>
                  {csvText.length > 0 || selectedFile !== null || fileName !== null ? (
                    <Pressable onPress={handleClear} hitSlop={8}>
                      <View className="flex-row items-center gap-x-1">
                        <X size={12} color={colors.textMuted} />
                        <Text style={{ color: colors.textMuted, fontFamily: 'Inter-SemiBold' }} className="text-xs">
                          {COPY.profile.importScreen.clearCta}
                        </Text>
                      </View>
                    </Pressable>
                  ) : null}
                </View>

                <TextInput
                  value={csvText}
                  onChangeText={(text) => {
                    if (selectedFile || serverParsed || fileName || parseError) {
                      setSelectedFile(null);
                      setServerParsed(null);
                      setFileName(null);
                      setParseError(null);
                    }
                    setCsvText(text);
                  }}
                  multiline
                  numberOfLines={4}
                  placeholder={COPY.profile.importScreen.pastePlaceholder}
                  placeholderTextColor={colors.textMuted}
                  autoComplete="off"
                  className="outline-none"
                  style={[
                    {
                      minHeight: 92,
                      maxHeight: 160,
                      borderRadius: 16,
                      borderWidth: 1,
                      borderColor: colors.border,
                      backgroundColor: colors.bgCard,
                      padding: 12,
                      color: colors.textPrimary,
                      fontFamily: 'JetBrainsMono-Regular',
                      fontSize: 11,
                      textAlignVertical: 'top',
                    },
                    Platform.select({ web: { outlineStyle: 'none' } as any }),
                  ]}
                />
              </View>

              {/* Sheet Selector for multi-sheet Excel workbooks */}
              {parsed?.availableSheets && parsed.availableSheets.length > 1 && (
                <View className="gap-y-2">
                  <Text style={{ color: colors.textSecondary, fontFamily: 'Inter-SemiBold' }} className="text-xs">
                    {COPY.profile.importScreen.sheetsCount(parsed.availableSheets.length)}
                  </Text>
                  <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
                    {['ALL', ...parsed.availableSheets].map((sheet) => {
                      const active = selectedSheet === sheet;
                      return (
                        <TouchableOpacity
                          key={sheet}
                          onPress={() => {
                            Haptics.selectionAsync().catch(() => {});
                            setSelectedSheet(sheet);
                          }}
                          activeOpacity={0.8}
                          style={{
                            backgroundColor: active ? colors.primaryBg : colors.bgCardSubtle,
                            borderColor: active ? colors.primary : colors.border,
                          }}
                          className="px-3 py-1.5 rounded-full border"
                        >
                          <Text
                            style={{
                              color: active ? colors.primaryLight : colors.textSecondary,
                              fontFamily: 'Inter-SemiBold',
                            }}
                            className="text-xs"
                          >
                            {sheet === 'ALL' ? COPY.profile.importScreen.allSheets : sheet}
                          </Text>
                        </TouchableOpacity>
                      );
                    })}
                  </ScrollView>
                </View>
              )}

              {/* Interactive Column Mapping Card */}
              {parsed && parsed.headers.length > 0 && (
                <View
                  style={{ backgroundColor: colors.bgCard, borderColor: colors.border }}
                  className="rounded-2xl border overflow-hidden"
                >
                  <Pressable
                    onPress={() => setIsMappingExpanded((v) => !v)}
                    className="p-3.5 flex-row items-center justify-between gap-x-2 active:opacity-80"
                  >
                    <View className="flex-1">
                      <Text style={{ color: colors.textPrimary, fontFamily: 'Inter-Bold' }} className="text-xs">
                        {COPY.profile.importScreen.matchColumnsTitle}
                      </Text>
                      <Text style={{ color: colors.textMuted, fontFamily: 'Inter-Regular' }} className="text-[11px] mt-0.5">
                        {isMappingExpanded
                          ? COPY.profile.importScreen.matchColumnsExpandedHint
                          : COPY.profile.importScreen.matchColumnsCollapsedHint(parsed.detectedBank)}
                      </Text>
                    </View>
                    <View className="flex-row items-center gap-x-2">
                      {customMapping ? (
                        <Pressable
                          onPress={(e) => {
                            e.stopPropagation();
                            setCustomMapping(undefined);
                            if (preset === 'CUSTOM') setPreset('AUTO');
                          }}
                          hitSlop={8}
                          style={{ backgroundColor: colors.bgCardSubtle, borderColor: colors.border }}
                          className="px-2 py-1 rounded-lg border"
                        >
                          <Text style={{ color: colors.textSecondary, fontFamily: 'Inter-SemiBold' }} className="text-[11px]">
                            {COPY.common.actions.reset}
                          </Text>
                        </Pressable>
                      ) : null}
                      <ChevronDown
                        size={16}
                        color={colors.textSecondary}
                        style={{ transform: [{ rotate: isMappingExpanded ? '180deg' : '0deg' }] }}
                      />
                    </View>
                  </Pressable>

                  {isMappingExpanded ? (
                    <View style={{ borderTopColor: colors.borderDivider, borderTopWidth: StyleSheet.hairlineWidth }}>
                      {MAPPING_FIELD_META.map((field, fIdx) => {
                        const rawVal = activeMapping[field.key];
                        const idx = typeof rawVal === 'number' ? rawVal : -1;
                        const isMapped = idx >= 0 && idx < parsed.headers.length;
                        const colHeader = isMapped
                          ? parsed.headers[idx]?.trim() || COPY.profile.importScreen.emptyHeader
                          : COPY.profile.importScreen.notMapped;
                        return (
                          <Pressable
                            key={field.key}
                            onPress={() => {
                              Haptics.selectionAsync().catch(() => {});
                              setEditingFieldKey(field.key);
                            }}
                            style={{
                              borderTopColor: colors.borderDivider,
                              borderTopWidth: fIdx === 0 ? 0 : StyleSheet.hairlineWidth,
                            }}
                            className="px-3.5 py-2.5 flex-row items-center justify-between gap-x-3 active:opacity-75"
                          >
                            <View className="flex-1">
                              <Text style={{ color: colors.textPrimary, fontFamily: 'Inter-SemiBold' }} className="text-xs">
                                {field.label}
                                {field.required ? <Text style={{ color: '#f43f5e' }}> *</Text> : null}
                              </Text>
                              <Text style={{ color: colors.textMuted, fontFamily: 'Inter-Regular' }} className="text-[11px]">
                                {field.hint}
                              </Text>
                            </View>

                            <View
                              style={{
                                backgroundColor: isMapped ? colors.primaryBg : colors.bgCardSubtle,
                                borderColor: isMapped ? colors.primaryBorder : colors.border,
                                maxWidth: '58%',
                              }}
                              className="px-2.5 py-1.5 rounded-xl border flex-row items-center gap-x-1.5"
                            >
                              {isMapped ? (
                                <Text style={{ color: colors.primaryLight, fontFamily: 'JetBrainsMono-Bold' }} className="text-[10px]">
                                  {colIndexToLetters(idx)}
                                </Text>
                              ) : null}
                              <Text
                                numberOfLines={1}
                                style={{
                                  color: isMapped ? colors.textPrimary : colors.textMuted,
                                  fontFamily: 'Inter-SemiBold',
                                }}
                                className="text-xs flex-shrink"
                              >
                                {colHeader}
                              </Text>
                              <ChevronDown size={13} color={isMapped ? colors.primaryLight : colors.textMuted} />
                            </View>
                          </Pressable>
                        );
                      })}
                    </View>
                  ) : null}
                </View>
              )}

              {/* Live Preview Card */}
              {parsed && (
                <View
                  style={{ backgroundColor: colors.bgCard, borderColor: colors.border }}
                  className="p-4 rounded-2xl border gap-y-3"
                >
                  <View className="flex-row items-center justify-between gap-x-2">
                    <View className="flex-row items-center gap-x-1.5 flex-1 flex-wrap">
                      <CheckCircle2 size={14} color={colors.income} />
                      <View
                        style={{ backgroundColor: colors.primaryBg, borderColor: colors.primaryBorder }}
                        className="px-1.5 py-0.5 rounded border"
                      >
                        <Text style={{ color: colors.primaryLight, fontFamily: 'JetBrainsMono-Bold' }} className="text-[10px]">
                          {formatLabelBadge(parsed.fileFormat)}
                        </Text>
                      </View>
                      <Text style={{ color: colors.textPrimary, fontFamily: 'Inter-Bold' }} className="text-xs">
                        {COPY.profile.importScreen.previewHeader(parsed.detectedBank, parsed.validCount)}
                      </Text>
                      {parsed.sheetName ? (
                        <Text style={{ color: colors.textMuted, fontFamily: 'Inter-Medium' }} className="text-[11px]">
                          ({parsed.sheetName})
                        </Text>
                      ) : null}
                    </View>
                    {parsed.duplicateCount > 0 ? (
                      <Text style={{ color: colors.textMuted, fontFamily: 'JetBrainsMono-Medium' }} className="text-[11px]">
                        {COPY.profile.importScreen.duplicatesSkipped(parsed.duplicateCount)}
                      </Text>
                    ) : null}
                  </View>

                  <View className="flex-row items-center justify-between">
                    <Text style={{ color: colors.expense, fontFamily: 'JetBrainsMono-Bold' }} className="text-xs">
                      {COPY.profile.importScreen.outPrefix(formatCurrency(parsed.totalDebitedPaise, 'INR', 'auto'))}
                    </Text>
                    <Text style={{ color: colors.income, fontFamily: 'JetBrainsMono-Bold' }} className="text-xs">
                      {COPY.profile.importScreen.inPrefix(formatCurrency(parsed.totalCreditedPaise, 'INR', 'auto'))}
                    </Text>
                  </View>

                  {parsed.rows.slice(0, 6).map((row, idx) => (
                    <View
                      key={`${row.sheetName || 'sheet'}-${row.rowIndex}-${idx}`}
                      style={{
                        borderTopColor: colors.borderDivider,
                        borderTopWidth: StyleSheet.hairlineWidth,
                        opacity: row.isDuplicate ? 0.45 : 1,
                      }}
                      className="pt-2.5 flex-row items-center justify-between"
                    >
                      <View className="flex-1 mr-3">
                        <View className="flex-row items-center gap-x-1.5">
                          <Text
                            numberOfLines={1}
                            style={{ color: colors.textPrimary, fontFamily: 'Inter-SemiBold' }}
                            className="text-xs flex-shrink"
                          >
                            {row.merchantName}
                          </Text>
                          {row.suggestedSeriesTitle && !row.isDuplicate ? (
                            <View
                              style={{ backgroundColor: colors.primaryBg }}
                              className="px-1.5 py-0.5 rounded flex-row items-center gap-x-1"
                            >
                              <Repeat size={10} color={colors.primaryLight} />
                              <Text style={{ color: colors.primaryLight, fontFamily: 'Inter-SemiBold' }} className="text-[10px]">
                                {row.suggestedSeriesTitle}
                              </Text>
                            </View>
                          ) : null}
                        </View>
                        <Text style={{ color: colors.textMuted, fontFamily: 'JetBrainsMono-Medium' }} className="text-[10px] mt-0.5">
                          {formatDateDDMMYYYY(row.date)}
                          {row.sheetName && selectedSheet === 'ALL' && (parsed.availableSheets?.length ?? 0) > 1
                            ? ` • ${row.sheetName}`
                            : ''}
                          {row.isDuplicate
                            ? `${COPY.profile.importScreen.duplicateSuffix}${
                                row.duplicateReason === 'REF_ID'
                                  ? COPY.profile.importScreen.duplicateRefIdSuffix
                                  : row.duplicateReason === 'EXACT_MATCH'
                                  ? COPY.profile.importScreen.duplicateExactSuffix
                                  : ''
                              }`
                            : ''}
                        </Text>
                      </View>
                      <Text
                        style={{
                          color: row.type === 'INCOME' ? colors.income : colors.textPrimary,
                          fontFamily: 'JetBrainsMono-Bold',
                        }}
                        className="text-xs"
                      >
                        {row.type === 'INCOME' ? '+ ' : ''}
                        {formatCurrency(row.amount, 'INR', 'auto')}
                      </Text>
                    </View>
                  ))}
                  {parsed.rows.length > 6 ? (
                    <Text style={{ color: colors.textMuted, fontFamily: 'JetBrainsMono-Medium' }} className="text-[11px] pt-1">
                      {COPY.profile.importScreen.moreRows(parsed.rows.length - 6)}
                    </Text>
                  ) : null}
                </View>
              )}
            </>
          )}
        </ScrollView>

        {/* Pinned Bottom CTA */}
        <View
          style={{ backgroundColor: colors.bgApp, borderTopColor: colors.borderDivider }}
          className="px-4 py-3 border-t"
        >
          <Pressable
            onPress={handleImport}
            disabled={!parsed || parsed.validCount === 0 || isImporting || isParsingFile || !activeAccountId}
            style={{
              backgroundColor: colors.primary,
              opacity: !parsed || parsed.validCount === 0 || isImporting || isParsingFile || !activeAccountId ? 0.45 : 1,
            }}
            className="h-12 rounded-2xl flex-row items-center justify-center gap-x-2 active:scale-[0.98]"
          >
            {isImporting ? (
              <ActivityIndicator size="small" color="#ffffff" />
            ) : (
              <>
                <Upload size={16} color="#ffffff" />
                <Text style={{ color: '#ffffff', fontFamily: 'Inter-Bold' }} className="text-sm">
                  {COPY.profile.importScreen.importCta(parsed?.validCount || 0)}
                </Text>
              </>
            )}
          </Pressable>
        </View>
      </View>

      {/* Column Selection Bottom Sheet Modal */}
      <Modal
        visible={Boolean(editingFieldKey && parsed)}
        transparent
        animationType="fade"
        onRequestClose={() => setEditingFieldKey(null)}
      >
        <Pressable
          onPress={() => setEditingFieldKey(null)}
          style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.62)', justifyContent: 'flex-end', alignItems: 'center' }}
        >
          <Pressable
            onPress={() => {}}
            style={{
              width: '100%',
              maxWidth: 500,
              maxHeight: '72%',
              backgroundColor: colors.bgCard,
              borderTopColor: colors.border,
            }}
            className="rounded-t-3xl border-t overflow-hidden"
          >
            {(() => {
              const fieldMeta = MAPPING_FIELD_META.find((m) => m.key === editingFieldKey);
              const currentIdx =
                editingFieldKey && typeof activeMapping[editingFieldKey] === 'number'
                  ? (activeMapping[editingFieldKey] as number)
                  : -1;
              return (
                <>
                  <View
                    style={{ borderBottomColor: colors.borderDivider }}
                    className="px-4 py-3.5 border-b flex-row items-center justify-between"
                  >
                    <View>
                      <Text style={{ color: colors.textPrimary, fontFamily: 'Inter-Bold' }} className="text-sm">
                        {COPY.profile.importScreen.columnPickerTitle(
                          fieldMeta?.label || COPY.profile.importScreen.columnPickerFieldFallback
                        )}
                      </Text>
                      <Text style={{ color: colors.textMuted, fontFamily: 'Inter-Regular' }} className="text-[11px] mt-0.5">
                        {COPY.profile.importScreen.columnPickerSubtitle}
                      </Text>
                    </View>
                    <Pressable onPress={() => setEditingFieldKey(null)} hitSlop={10} className="p-1">
                      <X size={18} color={colors.textMuted} />
                    </Pressable>
                  </View>

                  <ScrollView contentContainerStyle={{ padding: 12, gap: 8 }}>
                    {!fieldMeta?.required && editingFieldKey ? (
                      <Pressable
                        onPress={() => selectColumnForField(editingFieldKey, -1)}
                        style={{
                          backgroundColor: currentIdx < 0 ? colors.primaryBg : colors.bgCardSubtle,
                          borderColor: currentIdx < 0 ? colors.primaryBorder : colors.border,
                        }}
                        className="px-3.5 py-2.5 rounded-xl border flex-row items-center justify-between"
                      >
                        <View>
                          <Text style={{ color: colors.textPrimary, fontFamily: 'Inter-SemiBold' }} className="text-xs">
                            {COPY.profile.importScreen.unmappedOptionTitle}
                          </Text>
                          <Text style={{ color: colors.textMuted, fontFamily: 'Inter-Regular' }} className="text-[11px]">
                            {COPY.profile.importScreen.unmappedOptionSubtitle}
                          </Text>
                        </View>
                        {currentIdx < 0 ? <Check size={16} color={colors.primaryLight} /> : null}
                      </Pressable>
                    ) : null}

                    {(parsed?.headers || []).map((hdr, colIdx) => {
                      const selected = currentIdx === colIdx;
                      const sampleVal = parsed?.sampleRow?.[colIdx];
                      return (
                        <Pressable
                          key={`${colIdx}-${hdr}`}
                          onPress={() => editingFieldKey && selectColumnForField(editingFieldKey, colIdx)}
                          style={{
                            backgroundColor: selected ? colors.primaryBg : colors.bgCardSubtle,
                            borderColor: selected ? colors.primaryBorder : colors.border,
                          }}
                          className="px-3.5 py-2.5 rounded-xl border flex-row items-center justify-between gap-x-3"
                        >
                          <View className="flex-row items-center gap-x-2.5 flex-1">
                            <View
                              style={{
                                backgroundColor: selected ? colors.primary : colors.bgCard,
                                borderColor: selected ? colors.primary : colors.border,
                              }}
                              className="px-2 py-1 rounded-lg border"
                            >
                              <Text
                                style={{
                                  color: selected ? '#ffffff' : colors.primaryLight,
                                  fontFamily: 'JetBrainsMono-Bold',
                                }}
                                className="text-[10px]"
                              >
                                {colIndexToLetters(colIdx)}
                              </Text>
                            </View>
                            <View className="flex-1">
                              <Text
                                numberOfLines={1}
                                style={{ color: colors.textPrimary, fontFamily: 'Inter-SemiBold' }}
                                className="text-xs"
                              >
                                {hdr?.trim() || COPY.profile.importScreen.emptyHeader}
                              </Text>
                              {sampleVal ? (
                                <Text
                                  numberOfLines={1}
                                  style={{ color: colors.textMuted, fontFamily: 'JetBrainsMono-Regular' }}
                                  className="text-[10px] mt-0.5"
                                >
                                  {COPY.profile.importScreen.sampleValue(sampleVal)}
                                </Text>
                              ) : null}
                            </View>
                          </View>
                          {selected ? <Check size={16} color={colors.primaryLight} /> : null}
                        </Pressable>
                      );
                    })}
                  </ScrollView>
                </>
              );
            })()}
          </Pressable>
        </Pressable>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    width: '100%',
    maxWidth: 500,
    alignSelf: 'center',
  },
});
