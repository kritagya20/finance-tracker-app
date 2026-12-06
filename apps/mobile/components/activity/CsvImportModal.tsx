import React, { useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  View,
} from 'react-native';
import { Upload, X, CheckCircle2, AlertTriangle } from '../icons';
import { useTheme } from '../../context/ThemeContext';
import { useReferenceData } from '../../context/ReferenceDataContext';
import {
  Account,
  Category,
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
import { useGuardedMutation } from '@/hooks/useGuardedMutation';
import { COPY } from '@/constants/copy';

interface CsvImportModalProps {
  visible: boolean;
  onClose: () => void;
  accounts: Account[];
  categories: Category[];
  existingTransactions: Transaction[];
  onImported: () => void;
}

export const CsvImportModal: React.FC<CsvImportModalProps> = ({
  visible,
  onClose,
  accounts,
  categories,
  existingTransactions,
  onImported,
}) => {
  const { colors, isDark } = useTheme();
  const { bankParsers, getOptions } = useReferenceData();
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
  const columnFields = getOptions('csv_column_field');

  const [csvText, setCsvText] = useState('');
  const [preset, setPreset] = useState<CsvBankPreset>('AUTO');
  const [selectedAccountId, setSelectedAccountId] = useState<string>(accounts[0]?.id || '');
  const [customMapping, setCustomMapping] = useState<CsvColumnMapping | undefined>(undefined);
  const [resultBanner, setResultBanner] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const activeAccountId = selectedAccountId || accounts[0]?.id || '';
  const defaultExpenseCatId = useMemo(
    () => categories.find((c) => !c.isIncome && c.name === 'Other')?.id || categories.find((c) => !c.isIncome)?.id || '',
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

  const parsed = useMemo(() => {
    if (!csvText.trim()) return null;
    return parseBankStatementCsv({
      csvText,
      preset,
      customMapping: preset === 'CUSTOM' ? customMapping : undefined,
      existingTransactions,
    });
  }, [csvText, preset, customMapping, existingTransactions]);

  const handlePickWebFile = () => {
    if (Platform.OS !== 'web' || typeof document === 'undefined') return;
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = '.csv,text/csv,text/plain';
    input.onchange = async (e: any) => {
      const file = e?.target?.files?.[0];
      if (!file) return;
      const text = await file.text();
      setCsvText(text);
      setResultBanner(null);
      setErrorMsg(null);
    };
    input.click();
  };

  const { execute: runImport, isSubmitting: isImporting } = useGuardedMutation(
    async ({ idempotencyKey }) => {
      if (!parsed || parsed.validCount === 0 || !activeAccountId) return;
      setErrorMsg(null);
      setResultBanner(null);

      try {
        const toImport = parsed.rows
          .filter((r) => !r.isDuplicate)
          .map((r) => {
            const isTransferWithTarget = r.type === 'TRANSFER' && Boolean(ccAccountId) && r.isCreditCardBill;
            const mappedType = r.type === 'TRANSFER' && !isTransferWithTarget ? 'EXPENSE' : r.type;
            const catId = mappedType === 'INCOME' ? defaultIncomeCatId : defaultExpenseCatId;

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
              notes: r.isRefund ? COPY.activity.csvImportModal.refundNote : undefined,
              isRefund: Boolean(r.isRefund),
              smsReferenceId: r.referenceId,
            };
          });

        const repo = FinanceService.getRepo();
        let imported = 0;
        let skipped = parsed.duplicateCount;

        if (repo instanceof ApiFinanceRepository) {
          const res = await repo.batchImportTransactions(toImport, { idempotencyKey });
          imported = res.imported_count;
          skipped += res.skipped_duplicates;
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

        setResultBanner(COPY.activity.csvImportModal.resultSummary(imported, skipped));
        onImported();
      } catch (err: any) {
        setErrorMsg(err?.message || COPY.activity.csvImportModal.importFailedFallback);
        throw err;
      }
    },
    {
      idempotent: true,
      payloadSignature: `${activeAccountId}:${preset}:${csvText.length}:${parsed?.validCount ?? 0}`,
      onError: () => {},
    }
  );

  const handleConfirmImport = () => {
    void runImport();
  };

  const activeMapping = customMapping || parsed?.mapping || {
    dateIndex: 0,
    narrationIndex: 1,
    debitIndex: 2,
    creditIndex: 3,
  };

  const cycleHeaderIdx = (key: keyof CsvColumnMapping, allowNeg = true) => {
    if (!parsed?.headers.length) return;
    const len = parsed.headers.length;
    const cur = activeMapping[key] ?? -1;
    const next = cur + 1 >= len ? (allowNeg ? -1 : 0) : cur + 1;
    setCustomMapping({ ...activeMapping, [key]: next });
  };

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <View style={{ flex: 1, backgroundColor: 'rgba(2, 6, 23, 0.72)', justifyContent: 'flex-end' }}>
        <View
          style={{
            backgroundColor: colors.bgCard,
            borderColor: colors.border,
            maxHeight: '90%',
            maxWidth: 540,
            width: '100%',
            alignSelf: 'center',
          }}
          className="rounded-t-3xl border p-5"
        >
          <View className="flex-row items-center justify-between pb-3 mb-3 border-b" style={{ borderBottomColor: colors.borderDivider }}>
            <View>
              <Text style={{ color: colors.textPrimary }} className="text-base font-bold font-sans">
                {COPY.activity.csvImportModal.title}
              </Text>
            </View>
            <Pressable
              onPress={onClose}
              style={{ backgroundColor: colors.bgCardSubtle }}
              className="size-8 rounded-full items-center justify-center"
            >
              <X size={16} color={colors.textSecondary} />
            </Pressable>
          </View>

          <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ gap: 14, paddingBottom: 16 }}>
            {/* Account Selector */}
            <View className="gap-y-1.5">
              <Text style={{ color: colors.textSecondary }} className="text-xs font-semibold font-sans">
                {COPY.activity.csvImportModal.targetAccountLabel}
              </Text>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
                {accounts.map((acc) => {
                  const active = acc.id === activeAccountId;
                  return (
                    <Pressable
                      key={acc.id}
                      onPress={() => setSelectedAccountId(acc.id)}
                      style={{
                        backgroundColor: active ? colors.primaryBg : colors.bgApp,
                        borderColor: active ? colors.primary : colors.border,
                      }}
                      className="px-3 py-2 rounded-xl border"
                    >
                      <Text style={{ color: active ? colors.primaryLight : colors.textPrimary }} className="text-xs font-semibold font-sans">
                        {acc.name}{acc.maskNumber ? ` ••${acc.maskNumber}` : ''}
                      </Text>
                    </Pressable>
                  );
                })}
              </ScrollView>
            </View>

            {/* Bank Format Preset */}
            <View className="gap-y-1.5">
              <Text style={{ color: colors.textSecondary }} className="text-xs font-semibold font-sans">
                {COPY.activity.csvImportModal.presetLabel}
              </Text>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
                {presets.map((p) => {
                  const active = preset === p.value;
                  return (
                    <Pressable
                      key={p.value}
                      onPress={() => setPreset(p.value)}
                      style={{
                        backgroundColor: active ? colors.primaryBg : colors.bgApp,
                        borderColor: active ? colors.primary : colors.border,
                      }}
                      className="px-3 py-1.5 rounded-full border"
                    >
                      <Text style={{ color: active ? colors.primaryLight : colors.textSecondary }} className="text-xs font-medium font-sans">
                        {p.label}
                      </Text>
                    </Pressable>
                  );
                })}
              </ScrollView>
            </View>

            {/* File Picker + Paste Input */}
            <View className="gap-y-2">
              {Platform.OS === 'web' && (
                <Pressable
                  onPress={handlePickWebFile}
                  style={{ backgroundColor: colors.bgApp, borderColor: colors.primaryBorder }}
                  className="h-11 rounded-xl border flex-row items-center justify-center gap-x-2"
                >
                  <Upload size={15} color={colors.primaryLight} />
                  <Text style={{ color: colors.primaryLight }} className="text-xs font-semibold font-sans">
                    {COPY.activity.csvImportModal.pickFileCta}
                  </Text>
                </Pressable>
              )}
              <TextInput
                value={csvText}
                onChangeText={(txt) => {
                  setCsvText(txt);
                  setResultBanner(null);
                  setErrorMsg(null);
                }}
                multiline
                numberOfLines={5}
                autoComplete="off"
                placeholder={COPY.activity.csvImportModal.pastePlaceholder}
                placeholderTextColor={colors.textMuted}
                className="outline-none input-bg-app"
                style={{
                  minHeight: 96,
                  maxHeight: 150,
                  borderRadius: 12,
                  borderWidth: 1,
                  borderColor: colors.border,
                  backgroundColor: colors.bgApp,
                  padding: 12,
                  color: colors.textPrimary,
                  fontSize: 11,
                  textAlignVertical: 'top',
                }}
              />
            </View>

            {/* Custom Column Mapping Controls */}
            {preset === 'CUSTOM' && parsed && parsed.headers.length > 0 && (
              <View style={{ backgroundColor: colors.bgApp, borderColor: colors.border }} className="p-3 rounded-2xl border gap-y-2">
                <Text style={{ color: colors.textPrimary }} className="text-xs font-bold font-sans">
                  {COPY.activity.csvImportModal.customMappingPrompt}
                </Text>
                <View className="flex-row flex-wrap gap-2">
                  {columnFields.map((col) => {
                    const key = col.value as keyof CsvColumnMapping;
                    const allowNeg = Boolean(col.metadata?.optional);
                    const idx = activeMapping[key] ?? -1;
                    const colName = idx >= 0 ? parsed.headers[idx] || `#${idx + 1}` : COPY.activity.csvImportModal.unmappedColumn;
                    return (
                      <Pressable
                        key={key}
                        onPress={() => cycleHeaderIdx(key, allowNeg)}
                        style={{ backgroundColor: colors.bgCard, borderColor: colors.border }}
                        className="px-2.5 py-1.5 rounded-lg border"
                      >
                        <Text style={{ color: colors.textSecondary }} className="text-[11px] font-sans">
                          {col.label}: <Text style={{ color: colors.primaryLight }} className="font-semibold">{colName}</Text>
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>
              </View>
            )}

            {/* Parsed Summary & Preview */}
            {parsed && (
              <View style={{ backgroundColor: colors.bgApp, borderColor: colors.border }} className="p-3.5 rounded-2xl border gap-y-2.5">
                <View className="flex-row items-center justify-between">
                  <Text style={{ color: colors.textPrimary }} className="text-xs font-bold font-sans">
                    {COPY.activity.csvImportModal.previewTitle(parsed.detectedBank)}
                  </Text>
                  <Text style={{ color: colors.textSecondary }} className="text-[11px] font-mono">
                    {COPY.activity.csvImportModal.previewStats(parsed.validCount, parsed.duplicateCount)}
                  </Text>
                </View>
                <View className="flex-row justify-between">
                  <Text style={{ color: colors.expense }} className="text-xs font-mono">
                    {COPY.activity.csvImportModal.debitsLabel(formatCurrency(parsed.totalDebitedPaise))}
                  </Text>
                  <Text style={{ color: colors.income }} className="text-xs font-mono">
                    {COPY.activity.csvImportModal.creditsLabel(formatCurrency(parsed.totalCreditedPaise))}
                  </Text>
                </View>

                {parsed.rows.slice(0, 6).map((row) => (
                  <View
                    key={row.rowIndex}
                    style={{ borderTopColor: colors.borderDivider, borderTopWidth: 1, opacity: row.isDuplicate ? 0.5 : 1 }}
                    className="pt-2 flex-row items-center justify-between"
                  >
                    <View className="flex-1 pr-2">
                      <Text style={{ color: colors.textPrimary }} className="text-xs font-medium font-sans" numberOfLines={1}>
                        {row.merchantName} {row.isDuplicate ? COPY.activity.csvImportModal.duplicateBadge : ''}
                      </Text>
                      <Text style={{ color: colors.textMuted }} className="text-[10px] font-mono">
                        {formatDateDDMMYYYY(row.date)} • {row.type}{row.referenceId ? ` • ${row.referenceId}` : ''}
                      </Text>
                    </View>
                    <Text
                      style={{ color: row.type === 'INCOME' ? colors.income : colors.textPrimary }}
                      className="text-xs font-mono font-semibold"
                    >
                      {row.type === 'INCOME' ? '+' : '-'}{formatCurrency(row.amount)}
                    </Text>
                  </View>
                ))}
              </View>
            )}

            {resultBanner ? (
              <View className="p-3 rounded-xl flex-row items-center gap-x-2" style={{ backgroundColor: colors.incomeBg }}>
                <CheckCircle2 size={16} color={colors.income} />
                <Text style={{ color: colors.income }} className="text-xs font-semibold font-sans">{resultBanner}</Text>
              </View>
            ) : null}

            {errorMsg ? (
              <View className="p-3 rounded-xl flex-row items-center gap-x-2" style={{ backgroundColor: isDark ? 'rgba(244,63,94,0.12)' : '#fff1f2' }}>
                <AlertTriangle size={16} color={colors.expense} />
                <Text style={{ color: colors.expense }} className="text-xs font-semibold font-sans">{errorMsg}</Text>
              </View>
            ) : null}

            <Pressable
              onPress={handleConfirmImport}
              disabled={!parsed || parsed.validCount === 0 || isImporting || !activeAccountId}
              style={{
                backgroundColor: colors.primary,
                opacity: !parsed || parsed.validCount === 0 || isImporting || !activeAccountId ? 0.5 : 1,
              }}
              className="h-12 rounded-xl items-center justify-center"
            >
              {isImporting ? (
                <ActivityIndicator size="small" color="#ffffff" />
              ) : (
                <Text className="text-white text-sm font-bold font-sans">
                  {COPY.activity.csvImportModal.importCta(parsed?.validCount || 0)}
                </Text>
              )}
            </Pressable>
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
};
