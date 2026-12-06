import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Platform,
  Pressable,
  SafeAreaView,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import * as Haptics from 'expo-haptics';
import { CheckCircle2, FileSpreadsheet, Upload, X } from '../../../components/icons';
import { Account, Category, Transaction } from '@/domain/models/types';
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

export default function UploadStatementScreen() {
  const { colors, isDark } = useTheme();
  const { bankParsers, getOptions } = useReferenceData();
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
  const columnFields = getOptions('csv_column_field');

  const [accounts, setAccounts] = useState<Account[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [existingTransactions, setExistingTransactions] = useState<Transaction[]>([]);
  const [selectedAccountId, setSelectedAccountId] = useState<string>('');
  const [preset, setPreset] = useState<CsvBankPreset>('AUTO');
  const [customMapping, setCustomMapping] = useState<CsvColumnMapping | undefined>(undefined);
  const [csvText, setCsvText] = useState('');
  const [fileName, setFileName] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isImporting, setIsImporting] = useState(false);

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
      toast.error('Unable to load accounts for import', 'Import');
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

  const parsed = useMemo(() => {
    if (!csvText.trim()) return null;
    return parseBankStatementCsv({
      csvText,
      preset,
      customMapping: preset === 'CUSTOM' ? customMapping : undefined,
      existingTransactions,
    });
  }, [csvText, preset, customMapping, existingTransactions]);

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

  const handlePickWebFile = () => {
    if (Platform.OS !== 'web' || typeof document === 'undefined') return;
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = '.csv,text/csv,text/plain';
    input.onchange = async (e: any) => {
      const file = e?.target?.files?.[0];
      if (!file) return;
      const text = await file.text();
      setFileName(file.name);
      setCsvText(text);
    };
    input.click();
  };

  const handleClear = () => {
    setCsvText('');
    setFileName(null);
  };

  const handleImport = async () => {
    if (!parsed || parsed.validCount === 0 || !activeAccountId || isImporting) return;
    setIsImporting(true);
    try {
      const toImport = parsed.rows
        .filter((r) => !r.isDuplicate)
        .map((r) => {
          const isTransferWithTarget =
            r.type === 'TRANSFER' && Boolean(ccAccountId) && r.isCreditCardBill;
          const mappedType =
            r.type === 'TRANSFER' && !isTransferWithTarget ? 'EXPENSE' : r.type;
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
            notes: r.isRefund ? 'Refund imported from CSV' : undefined,
            isRefund: Boolean(r.isRefund),
            smsReferenceId: r.referenceId,
          };
        });

      let imported = 0;
      let skipped = parsed.duplicateCount;

      if (repo instanceof ApiFinanceRepository) {
        const res = await repo.batchImportTransactions(toImport);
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

      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
      toast.success(
        `${imported} imported${skipped > 0 ? ` • ${skipped} skipped` : ''}`,
        'Statement Imported'
      );
      setCsvText('');
      setFileName(null);
      await loadContext();
    } catch (err: any) {
      toast.error(err?.message || 'Unable to import statement', 'Import');
    } finally {
      setIsImporting(false);
    }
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
            Upload Statement
          </Text>
          <Text style={{ color: colors.textSecondary, fontFamily: 'Inter-Regular' }} className="text-xs mt-0.5">
            Import Bank CSV Statements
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
                  Account <Text style={{ color: '#f43f5e' }}>*</Text>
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
                  Format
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
                {Platform.OS === 'web' && (
                  <Pressable
                    onPress={handlePickWebFile}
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
                      <FileSpreadsheet size={18} color={colors.primaryLight} />
                    </View>
                    <Text style={{ color: colors.textPrimary, fontFamily: 'Inter-SemiBold' }} className="text-sm">
                      {fileName || 'Choose CSV File'}
                    </Text>
                    <Text style={{ color: colors.textMuted, fontFamily: 'Inter-Regular' }} className="text-[11px]">
                      Auto-detects bank columns & skips duplicates
                    </Text>
                  </Pressable>
                )}

                <View className="flex-row items-center justify-between">
                  <Text style={{ color: colors.textSecondary, fontFamily: 'Inter-SemiBold' }} className="text-xs">
                    {Platform.OS === 'web' ? 'Or Paste CSV Content' : 'Paste CSV Statement'}
                  </Text>
                  {csvText.length > 0 ? (
                    <Pressable onPress={handleClear} hitSlop={8}>
                      <View className="flex-row items-center gap-x-1">
                        <X size={12} color={colors.textMuted} />
                        <Text style={{ color: colors.textMuted, fontFamily: 'Inter-SemiBold' }} className="text-xs">
                          Clear
                        </Text>
                      </View>
                    </Pressable>
                  ) : null}
                </View>

                <TextInput
                  value={csvText}
                  onChangeText={setCsvText}
                  multiline
                  numberOfLines={4}
                  placeholder="Date, Narration, Debit, Credit..."
                  placeholderTextColor={colors.textMuted}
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

              {/* Custom Column Mapping */}
              {preset === 'CUSTOM' && parsed && parsed.headers.length > 0 && (
                <View
                  style={{ backgroundColor: colors.bgCard, borderColor: colors.border }}
                  className="p-3.5 rounded-2xl border gap-y-2"
                >
                  <Text style={{ color: colors.textSecondary, fontFamily: 'Inter-SemiBold' }} className="text-xs">
                    Column Mapping
                  </Text>
                  <View className="flex-row flex-wrap gap-2">
                    {columnFields.map((col) => {
                      const key = col.value as keyof CsvColumnMapping;
                      const allowNeg = Boolean(col.metadata?.optional);
                      const idx = activeMapping[key] ?? -1;
                      const colName = idx >= 0 ? parsed.headers[idx] || `#${idx + 1}` : 'None';
                      return (
                        <Pressable
                          key={key}
                          onPress={() => cycleHeaderIdx(key, allowNeg)}
                          style={{ backgroundColor: colors.bgCardSubtle, borderColor: colors.border }}
                          className="px-2.5 py-1.5 rounded-lg border"
                        >
                          <Text style={{ color: colors.textSecondary, fontFamily: 'Inter-Medium' }} className="text-[11px]">
                            {col.label}:{' '}
                            <Text style={{ color: colors.primaryLight, fontFamily: 'Inter-Bold' }}>
                              {colName}
                            </Text>
                          </Text>
                        </Pressable>
                      );
                    })}
                  </View>
                </View>
              )}

              {/* Live Preview Card */}
              {parsed && (
                <View
                  style={{ backgroundColor: colors.bgCard, borderColor: colors.border }}
                  className="p-4 rounded-2xl border gap-y-3"
                >
                  <View className="flex-row items-center justify-between">
                    <View className="flex-row items-center gap-x-1.5">
                      <CheckCircle2 size={14} color={colors.income} />
                      <Text style={{ color: colors.textPrimary, fontFamily: 'Inter-Bold' }} className="text-xs">
                        {parsed.detectedBank} •{' '}
                        <Text style={{ fontFamily: 'JetBrainsMono-Bold' }}>{parsed.validCount}</Text> ready
                      </Text>
                    </View>
                    {parsed.duplicateCount > 0 ? (
                      <Text style={{ color: colors.textMuted, fontFamily: 'JetBrainsMono-Medium' }} className="text-[11px]">
                        {parsed.duplicateCount} duplicates skipped
                      </Text>
                    ) : null}
                  </View>

                  <View className="flex-row items-center justify-between">
                    <Text style={{ color: colors.expense, fontFamily: 'JetBrainsMono-Bold' }} className="text-xs">
                      Out {formatCurrency(parsed.totalDebitedPaise, 'INR', 'auto')}
                    </Text>
                    <Text style={{ color: colors.income, fontFamily: 'JetBrainsMono-Bold' }} className="text-xs">
                      In {formatCurrency(parsed.totalCreditedPaise, 'INR', 'auto')}
                    </Text>
                  </View>

                  {parsed.rows.slice(0, 6).map((row) => (
                    <View
                      key={row.rowIndex}
                      style={{
                        borderTopColor: colors.borderDivider,
                        borderTopWidth: StyleSheet.hairlineWidth,
                        opacity: row.isDuplicate ? 0.45 : 1,
                      }}
                      className="pt-2.5 flex-row items-center justify-between"
                    >
                      <View className="flex-1 mr-3">
                        <Text
                          numberOfLines={1}
                          style={{ color: colors.textPrimary, fontFamily: 'Inter-SemiBold' }}
                          className="text-xs"
                        >
                          {row.merchantName}
                        </Text>
                        <Text style={{ color: colors.textMuted, fontFamily: 'JetBrainsMono-Medium' }} className="text-[10px] mt-0.5">
                          {formatDateDDMMYYYY(row.date)}
                          {row.isDuplicate ? ' • Duplicate' : ''}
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
            disabled={!parsed || parsed.validCount === 0 || isImporting || !activeAccountId}
            style={{
              backgroundColor: colors.primary,
              opacity: !parsed || parsed.validCount === 0 || isImporting || !activeAccountId ? 0.45 : 1,
            }}
            className="h-12 rounded-2xl flex-row items-center justify-center gap-x-2 active:scale-[0.98]"
          >
            {isImporting ? (
              <ActivityIndicator size="small" color="#ffffff" />
            ) : (
              <>
                <Upload size={16} color="#ffffff" />
                <Text style={{ color: '#ffffff', fontFamily: 'Inter-Bold' }} className="text-sm">
                  Import {parsed?.validCount || 0} Transactions
                </Text>
              </>
            )}
          </Pressable>
        </View>
      </View>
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
