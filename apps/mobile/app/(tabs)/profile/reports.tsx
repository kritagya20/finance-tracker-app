import React, { useState, useEffect, useMemo, useCallback } from 'react';
import {
  View,
  Text,
  SafeAreaView,
  ScrollView,
  Pressable,
  TextInput,
  ActivityIndicator,
  StyleSheet,
  Platform,
} from 'react-native';
import { useLocalSearchParams, useFocusEffect } from 'expo-router';
import * as Haptics from 'expo-haptics';
import {
  Download,
  FileText,
  FileSpreadsheet,
  Calendar,
  CheckCircle2,
  AlertCircle,
} from '../../../components/icons';
import { ToggleSwitch } from '../../../components/ui/ToggleSwitch';
import { useTheme } from '../../../context/ThemeContext';
import { useReferenceData } from '../../../context/ReferenceDataContext';
import { useToast, normalizeApiToast } from '../../../context/ToastContext';
import { Account, TransactionType } from '../../../domain/models/types';
import { formatDateDDMMYYYY, parseDDMMYYYYToYMD } from '../../../domain/engine/dateUtils';
import { FinanceService } from '../../../services/FinanceService';
import { ApiError } from '../../../lib/apiClient';
import {
  ReportExportFilters,
  ReportExportService,
  ReportPreviewResult,
  StatementFormat,
} from '../../../services/ReportExportService';

export type DatePresetKey =
  | 'THIS_MONTH'
  | 'LAST_MONTH'
  | 'LAST_3_MONTHS'
  | 'THIS_YEAR'
  | 'FINANCIAL_YEAR'
  | 'ALL_TIME'
  | 'CUSTOM';

type AccountSelection = 'ALL' | string | null;

function toYMD(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function computePresetDates(preset: Exclude<DatePresetKey, 'CUSTOM'>): {
  startYMD: string;
  endYMD: string;
  startDisplay: string;
  endDisplay: string;
} {
  const now = new Date();
  let startYMD = '';
  let endYMD = toYMD(now);

  if (preset === 'THIS_MONTH') {
    startYMD = toYMD(new Date(now.getFullYear(), now.getMonth(), 1));
  } else if (preset === 'LAST_MONTH') {
    startYMD = toYMD(new Date(now.getFullYear(), now.getMonth() - 1, 1));
    endYMD = toYMD(new Date(now.getFullYear(), now.getMonth(), 0));
  } else if (preset === 'LAST_3_MONTHS') {
    startYMD = toYMD(new Date(now.getFullYear(), now.getMonth() - 2, 1));
  } else if (preset === 'THIS_YEAR') {
    startYMD = toYMD(new Date(now.getFullYear(), 0, 1));
  } else if (preset === 'ALL_TIME') {
    startYMD = '2025-01-01';
  } else {
    // Indian Financial Year: April 1 to Today
    const fyStartYear = now.getMonth() >= 3 ? now.getFullYear() : now.getFullYear() - 1;
    startYMD = toYMD(new Date(fyStartYear, 3, 1));
  }

  return {
    startYMD,
    endYMD,
    startDisplay: formatDateDDMMYYYY(startYMD),
    endDisplay: formatDateDDMMYYYY(endYMD),
  };
}

function formatCredentialMask(maskNumber?: string): string | null {
  if (!maskNumber) return null;
  const trimmed = maskNumber.trim();
  if (!trimmed) return null;
  return `••••${trimmed.slice(-4)}`;
}

export default function DownloadReportScreen() {
  const params = useLocalSearchParams<{
    preset?: string;
    startDate?: string;
    endDate?: string;
    type?: string;
    categoryId?: string;
    accountId?: string;
    source?: string;
    q?: string;
  }>();
  const { colors, isDark } = useTheme();
  const { getOptions } = useReferenceData();
  const toast = useToast();
  const exportFormatOptions = getOptions('export_format');

  const initialPreset: DatePresetKey | null =
    params.startDate && params.endDate
      ? 'CUSTOM'
      : params.preset &&
          ['THIS_MONTH', 'LAST_MONTH', 'LAST_3_MONTHS', 'THIS_YEAR', 'FINANCIAL_YEAR', 'ALL_TIME', 'CUSTOM'].includes(
            params.preset
          )
        ? (params.preset as DatePresetKey)
        : null;

  const initialDates = useMemo(() => {
    if (initialPreset === 'CUSTOM' && params.startDate && params.endDate) {
      return {
        startDisplay: formatDateDDMMYYYY(params.startDate),
        endDisplay: formatDateDDMMYYYY(params.endDate),
      };
    }
    if (initialPreset && initialPreset !== 'CUSTOM') {
      const r = computePresetDates(initialPreset);
      return { startDisplay: r.startDisplay, endDisplay: r.endDisplay };
    }
    return { startDisplay: '', endDisplay: '' };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const [accounts, setAccounts] = useState<Account[]>([]);
  const [format, setFormat] = useState<StatementFormat | null>(null);
  const [preset, setPreset] = useState<DatePresetKey | null>(initialPreset);
  const [startInput, setStartInput] = useState(initialDates.startDisplay);
  const [endInput, setEndInput] = useState(initialDates.endDisplay);
  const [accountSelection, setAccountSelection] = useState<AccountSelection>(
    params.accountId ? params.accountId : null
  );
  const [includeSplits, setIncludeSplits] = useState(true);

  // Optional contextual filters passed from Activity
  const [filterType, setFilterType] = useState<TransactionType | 'ALL'>(
    params.type === 'EXPENSE' || params.type === 'INCOME' || params.type === 'TRANSFER'
      ? params.type
      : 'ALL'
  );
  const [filterCategoryId, setFilterCategoryId] = useState<string | undefined>(params.categoryId);
  const [filterSource, setFilterSource] = useState<string | undefined>(params.source);
  const [filterQuery, setFilterQuery] = useState<string | undefined>(params.q);

  const [preview, setPreview] = useState<ReportPreviewResult | null>(null);
  const [isPreviewLoading, setIsPreviewLoading] = useState(false);
  const [isDownloading, setIsDownloading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  useFocusEffect(
    useCallback(() => {
      let active = true;
      FinanceService.getRepo()
        .getAccounts()
        .then((accs) => {
          if (active && Array.isArray(accs)) setAccounts(accs);
        })
        .catch(() => {});
      return () => {
        active = false;
      };
    }, [])
  );

  const hasExtraFilters =
    filterType !== 'ALL' || Boolean(filterCategoryId) || Boolean(filterSource) || Boolean(filterQuery?.trim());

  const handleResetContextualFilters = () => {
    setFilterType('ALL');
    setFilterCategoryId(undefined);
    setFilterSource(undefined);
    setFilterQuery(undefined);
  };

  const handleSelectPreset = (key: DatePresetKey) => {
    Haptics.selectionAsync().catch(() => {});
    setPreset(key);
    setErrorMsg(null);
    setSuccessMsg(null);
    if (key !== 'CUSTOM') {
      const range = computePresetDates(key);
      setStartInput(range.startDisplay);
      setEndInput(range.endDisplay);
    }
  };

  const startYMD = useMemo(() => parseDDMMYYYYToYMD(startInput), [startInput]);
  const endYMD = useMemo(() => parseDDMMYYYYToYMD(endInput), [endInput]);
  const isDateRangeValid = Boolean(startYMD && endYMD && endYMD >= startYMD);
  const isAllSelected = Boolean(format && preset && isDateRangeValid && accountSelection !== null);

  const buildRequest = useCallback((): ReportExportFilters => {
    return {
      format: format || 'xlsx',
      startDate: startYMD || '',
      endDate: endYMD || '',
      type: filterType !== 'ALL' ? filterType : undefined,
      categoryIds: filterCategoryId ? [filterCategoryId] : undefined,
      accountId: accountSelection && accountSelection !== 'ALL' ? accountSelection : undefined,
      source: filterSource && filterSource !== 'ALL' ? filterSource : undefined,
      q: filterQuery?.trim() || undefined,
      includeSplits,
      // Keep default backend credential masking enabled (email/mobile + last 4 digits only)
      maskAccountNumbers: false,
    };
  }, [
    format,
    startYMD,
    endYMD,
    filterType,
    filterCategoryId,
    accountSelection,
    filterSource,
    filterQuery,
    includeSplits,
  ]);

  useEffect(() => {
    if (!isAllSelected) {
      setPreview(null);
      return;
    }

    let cancelled = false;
    const timer = setTimeout(async () => {
      setIsPreviewLoading(true);
      setErrorMsg(null);
      try {
        const res = await ReportExportService.previewStatement(buildRequest());
        if (!cancelled) setPreview(res);
      } catch (err: any) {
        if (!cancelled) {
          setPreview(null);
          if (err instanceof ApiError && err.code === 'INVALID_DATE_RANGE') {
            setErrorMsg(err.message);
          }
        }
      } finally {
        if (!cancelled) setIsPreviewLoading(false);
      }
    }, 220);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [isAllSelected, buildRequest]);

  const isLimitBlocked =
    preview !== null &&
    (preview.matching_count === 0 ||
      (format === 'pdf' && !preview.can_export_pdf) ||
      (format === 'xlsx' && !preview.can_export_xlsx));

  const isDownloadEnabled =
    isAllSelected && !isDownloading && !isPreviewLoading && preview !== null && !isLimitBlocked;

  const selectedAccountLabel = useMemo(() => {
    if (accountSelection === null) return 'Select an account';
    if (accountSelection === 'ALL') return 'All Accounts';
    const acc = accounts.find((a) => a.id === accountSelection);
    if (!acc) return 'Selected Account';
    const masked = formatCredentialMask(acc.maskNumber);
    return masked ? `${acc.name} (${masked})` : acc.name;
  }, [accountSelection, accounts]);

  const formattedDisplayRange = useMemo(() => {
    if (!isDateRangeValid) return 'Select valid dates';
    return `${startInput.trim()} – ${endInput.trim()}`;
  }, [isDateRangeValid, startInput, endInput]);

  const handleDownload = async () => {
    if (!isDownloadEnabled) return;

    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
    setIsDownloading(true);
    setErrorMsg(null);
    setSuccessMsg(null);

    try {
      const result = await ReportExportService.downloadAndSaveStatement(buildRequest());
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
      const message = `Statement ready: ${result.filename}${result.rowCount ? ` (${result.rowCount} rows)` : ''}`;
      setSuccessMsg(message);
      toast.success(message, 'Statement exported');
    } catch (err: any) {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error).catch(() => {});
      const normalized = normalizeApiToast(err, 'Unable to generate statement; please check your connection');
      setErrorMsg(normalized.message);
      toast.show(normalized);
    } finally {
      setIsDownloading(false);
    }
  };

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.bgApp }}>
      <View style={styles.responsiveShell}>
        {/* Header Bar */}
        <View
          style={[
            styles.headerBar,
            { borderBottomColor: colors.borderDivider, backgroundColor: colors.bgApp },
          ]}
        >
          <View style={{ flex: 1 }}>
            <Text style={[styles.headerTitle, { color: colors.textPrimary }]}>
              Download Report
            </Text>
          </View>
        </View>

        <ScrollView
          style={{ flex: 1 }}
          showsVerticalScrollIndicator={false}
          contentContainerStyle={styles.scrollContent}
        >
          {/* 1. Export Format (Simple 1-Liner List) */}
          <View style={styles.sectionBlock}>
            <Text style={[styles.sectionLabel, { color: colors.textSecondary }]}>
              EXPORT FORMAT
            </Text>

            <View
              style={[
                styles.groupedCard,
                { backgroundColor: colors.bgCard, borderColor: colors.border, padding: 0 },
              ]}
            >
              {exportFormatOptions
                .map((opt) => ({
                  key: opt.value as StatementFormat,
                  title: opt.label,
                  meta:
                    opt.value === 'xlsx'
                      ? `Up to ${(preview?.max_xlsx_rows ?? 25000).toLocaleString()} rows`
                      : `Up to ${(preview?.max_pdf_rows ?? 2500).toLocaleString()} rows`,
                  icon: opt.value === 'xlsx' ? FileSpreadsheet : FileText,
                  accent: opt.value === 'xlsx' ? colors.income : colors.primaryLight,
                  accentBg: opt.value === 'xlsx' ? colors.incomeBg : colors.primaryBg,
                }))
                .map((item, idx) => {
                const active = format === item.key;
                const Icon = item.icon;
                return (
                  <React.Fragment key={item.key}>
                    {idx > 0 && (
                      <View
                        style={[styles.rowDivider, { backgroundColor: colors.borderDivider }]}
                      />
                    )}
                    <Pressable
                      onPress={() => {
                        Haptics.selectionAsync().catch(() => {});
                        setFormat(item.key);
                        setSuccessMsg(null);
                      }}
                      style={styles.listRow}
                      accessibilityRole="radio"
                      accessibilityState={{ selected: active }}
                    >
                      <View style={styles.listRowLeft}>
                        <View
                          style={[
                            styles.rowIconBox,
                            {
                              backgroundColor: active ? item.accentBg : colors.bgCardSubtle,
                            },
                          ]}
                        >
                          <Icon
                            size={16}
                            color={active ? item.accent : colors.textSecondary}
                          />
                        </View>
                        <Text style={[styles.listRowTitle, { color: colors.textPrimary }]}>
                          {item.title}
                        </Text>
                        <Text style={[styles.listRowMeta, { color: colors.textSecondary }]}>
                          • {item.meta}
                        </Text>
                      </View>

                      <View
                        style={[
                          styles.radioOuter,
                          { borderColor: active ? colors.primary : colors.borderSubtle },
                        ]}
                      >
                        {active && (
                          <View
                            style={[styles.radioInner, { backgroundColor: colors.primary }]}
                          />
                        )}
                      </View>
                    </Pressable>
                  </React.Fragment>
                );
              })}
            </View>
          </View>

          {/* 2. Statement Period */}
          <View style={styles.sectionBlock}>
            <Text style={[styles.sectionLabel, { color: colors.textSecondary }]}>
              STATEMENT PERIOD
            </Text>

            <View
              style={[
                styles.groupedCard,
                { backgroundColor: colors.bgCard, borderColor: colors.border },
              ]}
            >
              <View style={styles.chipsWrap}>
                {(
                  [
                    { key: 'THIS_MONTH', label: 'This Month' },
                    { key: 'LAST_MONTH', label: 'Last Month' },
                    { key: 'LAST_3_MONTHS', label: 'Last 3 Months' },
                    { key: 'THIS_YEAR', label: 'This Year' },
                    { key: 'FINANCIAL_YEAR', label: 'Financial Year' },
                    { key: 'ALL_TIME', label: 'All Time' },
                    { key: 'CUSTOM', label: 'Custom' },
                  ] as { key: DatePresetKey; label: string }[]
                ).map((item) => {
                  const active = preset === item.key;
                  return (
                    <Pressable
                      key={item.key}
                      onPress={() => handleSelectPreset(item.key)}
                      style={[
                        styles.chip,
                        {
                          backgroundColor: active ? colors.primary : colors.bgApp,
                          borderColor: active ? colors.primary : colors.border,
                        },
                      ]}
                    >
                      <Text
                        style={[
                          styles.chipText,
                          { color: active ? '#FFFFFF' : colors.textPrimary },
                        ]}
                      >
                        {item.label}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>

              {preset === 'CUSTOM' && (
                <>
                  <View
                    style={[
                      styles.cardDivider,
                      { backgroundColor: colors.borderDivider, marginVertical: 12 },
                    ]}
                  />
                  <View style={styles.dateInputRow}>
                    <View style={{ flex: 1 }}>
                      <Text style={[styles.inputLabel, { color: colors.textSecondary }]}>
                        From (DD-MM-YYYY)
                      </Text>
                      <View
                        style={[
                          styles.inputBox,
                          {
                            backgroundColor: colors.bgApp,
                            borderColor:
                              startInput.length > 0 && !isDateRangeValid
                                ? colors.expenseBorder
                                : colors.border,
                          },
                        ]}
                      >
                        <Calendar size={14} color={colors.textSecondary} />
                        <TextInput
                          value={startInput}
                          onChangeText={(txt) => {
                            setStartInput(txt);
                            setSuccessMsg(null);
                          }}
                          placeholder="DD-MM-YYYY"
                          placeholderTextColor={colors.textMuted}
                          autoComplete="off"
                          style={[styles.dateInput, { color: colors.textPrimary }]}
                          className="outline-none input-bg-app"
                          maxLength={10}
                          keyboardType="numbers-and-punctuation"
                        />
                      </View>
                    </View>

                    <View style={{ width: 12 }} />

                    <View style={{ flex: 1 }}>
                      <Text style={[styles.inputLabel, { color: colors.textSecondary }]}>
                        To (DD-MM-YYYY)
                      </Text>
                      <View
                        style={[
                          styles.inputBox,
                          {
                            backgroundColor: colors.bgApp,
                            borderColor:
                              endInput.length > 0 && !isDateRangeValid
                                ? colors.expenseBorder
                                : colors.border,
                          },
                        ]}
                      >
                        <Calendar size={14} color={colors.textSecondary} />
                        <TextInput
                          value={endInput}
                          onChangeText={(txt) => {
                            setEndInput(txt);
                            setSuccessMsg(null);
                          }}
                          placeholder="DD-MM-YYYY"
                          placeholderTextColor={colors.textMuted}
                          autoComplete="off"
                          style={[styles.dateInput, { color: colors.textPrimary }]}
                          className="outline-none input-bg-app"
                          maxLength={10}
                          keyboardType="numbers-and-punctuation"
                        />
                      </View>
                    </View>
                  </View>
                </>
              )}
            </View>
          </View>

          {/* 3. Account (Simple List) */}
          <View style={styles.sectionBlock}>
            <Text style={[styles.sectionLabel, { color: colors.textSecondary }]}>
              ACCOUNT
            </Text>

            <View
              style={[
                styles.groupedCard,
                { backgroundColor: colors.bgCard, borderColor: colors.border, padding: 0 },
              ]}
            >
              <Pressable
                onPress={() => {
                  Haptics.selectionAsync().catch(() => {});
                  setAccountSelection('ALL');
                  setSuccessMsg(null);
                }}
                style={styles.listRow}
                accessibilityRole="radio"
                accessibilityState={{ selected: accountSelection === 'ALL' }}
              >
                <Text style={[styles.listRowTitle, { color: colors.textPrimary }]}>
                  All Accounts
                </Text>
                <View
                  style={[
                    styles.radioOuter,
                    {
                      borderColor:
                        accountSelection === 'ALL' ? colors.primary : colors.borderSubtle,
                    },
                  ]}
                >
                  {accountSelection === 'ALL' && (
                    <View style={[styles.radioInner, { backgroundColor: colors.primary }]} />
                  )}
                </View>
              </Pressable>

              {accounts.map((acc) => {
                const active = accountSelection === acc.id;
                const maskedDigits = formatCredentialMask(acc.maskNumber);
                return (
                  <React.Fragment key={acc.id}>
                    <View style={[styles.rowDivider, { backgroundColor: colors.borderDivider }]} />
                    <Pressable
                      onPress={() => {
                        Haptics.selectionAsync().catch(() => {});
                        setAccountSelection(acc.id);
                        setSuccessMsg(null);
                      }}
                      style={styles.listRow}
                      accessibilityRole="radio"
                      accessibilityState={{ selected: active }}
                    >
                      <View style={styles.listRowLeft}>
                        <Text style={[styles.listRowTitle, { color: colors.textPrimary }]}>
                          {acc.name}
                        </Text>
                        {maskedDigits && (
                          <Text style={[styles.accountMaskText, { color: colors.textSecondary }]}>
                            {maskedDigits}
                          </Text>
                        )}
                      </View>

                      <View
                        style={[
                          styles.radioOuter,
                          { borderColor: active ? colors.primary : colors.borderSubtle },
                        ]}
                      >
                        {active && (
                          <View style={[styles.radioInner, { backgroundColor: colors.primary }]} />
                        )}
                      </View>
                    </Pressable>
                  </React.Fragment>
                );
              })}
            </View>
          </View>

          {/* Compact Split Toggle Row */}
          <View
            style={[
              styles.groupedCard,
              {
                backgroundColor: colors.bgCard,
                borderColor: colors.border,
                paddingHorizontal: 14,
                paddingVertical: 12,
              },
            ]}
          >
            <View style={styles.toggleRow}>
              <View style={{ flex: 1, paddingRight: 12 }}>
                <Text style={[styles.toggleTitle, { color: colors.textPrimary }]}>
                  Include Shared Balances
                </Text>
                <Text style={[styles.toggleSub, { color: colors.textSecondary }]}>
                  Adds peer split &amp; settlement breakdown
                </Text>
              </View>
              <ToggleSwitch value={includeSplits} onValueChange={setIncludeSplits} />
            </View>
          </View>

          {/* Status & Limit Feedback Banners */}
          {preset === 'CUSTOM' && (startInput.length > 0 || endInput.length > 0) && !isDateRangeValid && (
            <View
              style={[
                styles.banner,
                {
                  backgroundColor: isDark ? 'rgba(244,63,94,0.12)' : '#FFF1F2',
                  borderColor: colors.expenseBorder,
                },
              ]}
            >
              <AlertCircle size={16} color={colors.expense} />
              <Text style={[styles.bannerText, { color: colors.expense }]}>
                Enter valid DD-MM-YYYY dates with end date on or after start date.
              </Text>
            </View>
          )}

          {isAllSelected && isLimitBlocked && preview && (
            <View
              style={[
                styles.banner,
                {
                  backgroundColor: isDark ? 'rgba(245,158,11,0.12)' : '#FFFBEB',
                  borderColor: colors.investmentBorder,
                },
              ]}
            >
              <AlertCircle size={16} color={colors.investment} />
              <Text style={[styles.bannerText, { color: colors.investment }]}>
                {preview.matching_count === 0
                  ? 'No matching transactions found for this period.'
                  : format === 'pdf' && !preview.can_export_pdf
                    ? `${preview.matching_count} rows exceed the 2,500 PDF row limit. Switch to Excel (.xlsx) or narrow your range.`
                    : `${preview.matching_count} rows exceed the 25,000 Excel row limit. Narrow your date range.`}
              </Text>
            </View>
          )}

          {errorMsg && (
            <View
              style={[
                styles.banner,
                {
                  backgroundColor: isDark ? 'rgba(244,63,94,0.12)' : '#FFF1F2',
                  borderColor: colors.expenseBorder,
                },
              ]}
            >
              <AlertCircle size={16} color={colors.expense} />
              <Text style={[styles.bannerText, { color: colors.expense }]}>{errorMsg}</Text>
            </View>
          )}

          {successMsg && (
            <View
              style={[
                styles.banner,
                { backgroundColor: colors.incomeBg, borderColor: colors.incomeBorder },
              ]}
            >
              <CheckCircle2 size={16} color={colors.income} />
              <Text style={[styles.bannerText, { color: colors.income }]}>{successMsg}</Text>
            </View>
          )}

          {/* Summary Preview Card at Bottom of Screen */}
          {isAllSelected && (
            <View
              style={[
                styles.summaryCard,
                {
                  backgroundColor: colors.bgCard,
                  borderColor: colors.border,
                },
              ]}
            >
              <View style={{ flex: 1 }}>
                <Text style={[styles.summaryDate, { color: colors.textPrimary }]}>
                  {formattedDisplayRange}
                </Text>
                <View style={styles.summaryMetaRow}>
                  <Text style={[styles.summaryMeta, { color: colors.textSecondary }]} numberOfLines={1}>
                    {selectedAccountLabel}
                  </Text>
                  {hasExtraFilters && (
                    <Pressable onPress={handleResetContextualFilters} hitSlop={6}>
                      <Text style={[styles.resetLink, { color: colors.primaryLight }]}>
                        • Clear filters
                      </Text>
                    </Pressable>
                  )}
                </View>
              </View>

              <View style={styles.summaryCountCol}>
                {isPreviewLoading ? (
                  <ActivityIndicator size="small" color={colors.primaryLight} />
                ) : (
                  <Text
                    style={[
                      styles.summaryCountNum,
                      {
                        color:
                          isLimitBlocked ? colors.expense : colors.textPrimary,
                      },
                    ]}
                  >
                    {preview ? preview.matching_count : '—'}
                  </Text>
                )}
                <Text style={[styles.summaryCountLabel, { color: colors.textSecondary }]}>
                  records
                </Text>
              </View>
            </View>
          )}
        </ScrollView>

        {/* Pinned Download Footer */}
        <View
          style={[
            styles.footer,
            { backgroundColor: colors.bgApp, borderTopColor: colors.borderDivider },
          ]}
        >
          <Pressable
            onPress={handleDownload}
            disabled={!isDownloadEnabled}
            style={[
              styles.downloadBtn,
              {
                backgroundColor: colors.primary,
                opacity: isDownloadEnabled ? 1 : 0.45,
              },
            ]}
            accessibilityRole="button"
            accessibilityLabel={
              format
                ? `Download ${format.toUpperCase()} Statement`
                : 'Select format, period, and account to download'
            }
          >
            {isDownloading ? (
              <ActivityIndicator color="#FFFFFF" size="small" />
            ) : (
              <>
                <Download size={17} color="#FFFFFF" />
                <Text style={styles.downloadBtnText}>
                  {format === 'xlsx'
                    ? 'Download Excel (.xlsx)'
                    : format === 'pdf'
                      ? 'Download PDF Statement (.pdf)'
                      : 'Select Options to Download'}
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
  responsiveShell: {
    flex: 1,
    width: '100%',
    maxWidth: 500,
    alignSelf: 'center',
  },
  headerBar: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 14,
    borderBottomWidth: 1,
    gap: 12,
  },
  headerTitle: {
    fontSize: 19,
    fontFamily: 'Inter-Bold',
    letterSpacing: -0.3,
  },
  scrollContent: {
    padding: 16,
    paddingBottom: 28,
    gap: 18,
  },
  summaryCard: {
    borderRadius: 18,
    borderWidth: 1,
    paddingHorizontal: 16,
    paddingVertical: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  summaryDate: {
    fontSize: 15,
    fontFamily: 'Inter-Bold',
    letterSpacing: -0.2,
  },
  summaryMetaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 3,
  },
  summaryMeta: {
    fontSize: 12,
    fontFamily: 'Inter-Medium',
  },
  resetLink: {
    fontSize: 12,
    fontFamily: 'Inter-SemiBold',
  },
  summaryCountCol: {
    alignItems: 'flex-end',
    minWidth: 52,
  },
  summaryCountNum: {
    fontSize: 22,
    fontFamily: 'JetBrainsMono-Bold',
    letterSpacing: -0.5,
  },
  summaryCountLabel: {
    fontSize: 11,
    fontFamily: 'Inter-Medium',
    marginTop: -2,
  },
  sectionBlock: {
    gap: 8,
  },
  sectionLabel: {
    fontSize: 11,
    fontFamily: 'Inter-Bold',
    letterSpacing: 0.6,
    paddingHorizontal: 4,
  },
  groupedCard: {
    borderRadius: 18,
    borderWidth: 1,
    padding: 14,
    overflow: 'hidden',
  },
  listRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    paddingVertical: 13,
    gap: 12,
  },
  listRowLeft: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  rowIconBox: {
    width: 30,
    height: 30,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
  },
  listRowTitle: {
    fontSize: 14,
    fontFamily: 'Inter-SemiBold',
  },
  listRowMeta: {
    fontSize: 12,
    fontFamily: 'Inter-Regular',
  },
  accountMaskText: {
    fontSize: 12,
    fontFamily: 'JetBrainsMono-Medium',
  },
  rowDivider: {
    height: 1,
    marginHorizontal: 14,
  },
  radioOuter: {
    width: 20,
    height: 20,
    borderRadius: 10,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  radioInner: {
    width: 10,
    height: 10,
    borderRadius: 5,
  },
  chipsWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  chip: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 999,
    borderWidth: 1,
  },
  chipText: {
    fontSize: 12,
    fontFamily: 'Inter-SemiBold',
  },
  cardDivider: {
    height: 1,
  },
  dateInputRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  inputLabel: {
    fontSize: 11,
    fontFamily: 'Inter-Medium',
    marginBottom: 5,
  },
  inputBox: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 10,
    height: 42,
    gap: 7,
  },
  dateInput: {
    flex: 1,
    fontSize: 13,
    fontFamily: 'JetBrainsMono-Medium',
  },
  toggleRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  toggleTitle: {
    fontSize: 13.5,
    fontFamily: 'Inter-SemiBold',
  },
  toggleSub: {
    fontSize: 11.5,
    fontFamily: 'Inter-Regular',
    marginTop: 2,
  },
  banner: {
    borderRadius: 14,
    borderWidth: 1,
    paddingHorizontal: 13,
    paddingVertical: 11,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
  },
  bannerText: {
    flex: 1,
    fontSize: 12,
    fontFamily: 'Inter-Medium',
    lineHeight: 17,
  },
  footer: {
    paddingHorizontal: 16,
    paddingTop: 12,
    paddingBottom: Platform.OS === 'ios' ? 20 : 16,
    borderTopWidth: 1,
  },
  downloadBtn: {
    height: 50,
    borderRadius: 16,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  downloadBtnText: {
    color: '#FFFFFF',
    fontSize: 15,
    fontFamily: 'Inter-Bold',
  },
});
