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
import { useRouter, useLocalSearchParams, useFocusEffect } from 'expo-router';
import * as Haptics from 'expo-haptics';
import {
  ArrowLeft,
  Download,
  FileText,
  FileSpreadsheet,
  Calendar,
  ShieldCheck,
  CheckCircle2,
  AlertCircle,
  Check,
} from '../../../components/icons';
import { ToggleSwitch } from '../../../components/ui/ToggleSwitch';
import { useTheme } from '../../../context/ThemeContext';
import { Account, TransactionType } from '../../../domain/models/types';
import { formatDateDDMMYYYY } from '../../../domain/engine/dateUtils';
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

function toYMD(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function computePresetDates(preset: Exclude<DatePresetKey, 'CUSTOM'>): {
  start: string;
  end: string;
} {
  const now = new Date();
  if (preset === 'THIS_MONTH') {
    return {
      start: toYMD(new Date(now.getFullYear(), now.getMonth(), 1)),
      end: toYMD(now),
    };
  }
  if (preset === 'LAST_MONTH') {
    return {
      start: toYMD(new Date(now.getFullYear(), now.getMonth() - 1, 1)),
      end: toYMD(new Date(now.getFullYear(), now.getMonth(), 0)),
    };
  }
  if (preset === 'LAST_3_MONTHS') {
    return {
      start: toYMD(new Date(now.getFullYear(), now.getMonth() - 2, 1)),
      end: toYMD(now),
    };
  }
  if (preset === 'THIS_YEAR') {
    return {
      start: toYMD(new Date(now.getFullYear(), 0, 1)),
      end: toYMD(now),
    };
  }
  if (preset === 'ALL_TIME') {
    return {
      start: '2025-01-01',
      end: toYMD(now),
    };
  }
  // Indian Financial Year: April 1 to Today
  const fyStartYear = now.getMonth() >= 3 ? now.getFullYear() : now.getFullYear() - 1;
  return {
    start: toYMD(new Date(fyStartYear, 3, 1)),
    end: toYMD(now),
  };
}

const DATE_YMD_REGEX = /^\d{4}-\d{2}-\d{2}$/;

export default function DownloadReportScreen() {
  const router = useRouter();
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

  const initialPreset: DatePresetKey =
    params.startDate && params.endDate
      ? 'CUSTOM'
      : params.preset && ['THIS_MONTH', 'LAST_MONTH', 'LAST_3_MONTHS', 'THIS_YEAR', 'FINANCIAL_YEAR', 'ALL_TIME', 'CUSTOM'].includes(params.preset)
        ? (params.preset as DatePresetKey)
        : 'THIS_MONTH';

  const defaultRange = useMemo(
    () =>
      initialPreset === 'CUSTOM' && params.startDate && params.endDate
        ? { start: params.startDate, end: params.endDate }
        : computePresetDates(initialPreset === 'CUSTOM' ? 'THIS_MONTH' : initialPreset),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    []
  );

  const [accounts, setAccounts] = useState<Account[]>([]);
  const [format, setFormat] = useState<StatementFormat>('xlsx');
  const [preset, setPreset] = useState<DatePresetKey>(initialPreset);
  const [startDate, setStartDate] = useState(defaultRange.start);
  const [endDate, setEndDate] = useState(defaultRange.end);
  const [selectedAccountId, setSelectedAccountId] = useState<string | null>(
    params.accountId || null
  );
  const [includeSplits, setIncludeSplits] = useState(true);
  const [maskAccountNumbers, setMaskAccountNumbers] = useState(false);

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
      setStartDate(range.start);
      setEndDate(range.end);
    }
  };

  const isDateRangeValid =
    DATE_YMD_REGEX.test(startDate.trim()) &&
    DATE_YMD_REGEX.test(endDate.trim()) &&
    endDate.trim() >= startDate.trim();

  const buildRequest = useCallback((): ReportExportFilters => {
    return {
      format,
      startDate: startDate.trim(),
      endDate: endDate.trim(),
      type: filterType !== 'ALL' ? filterType : undefined,
      categoryIds: filterCategoryId ? [filterCategoryId] : undefined,
      accountId: selectedAccountId || undefined,
      source: filterSource && filterSource !== 'ALL' ? filterSource : undefined,
      q: filterQuery?.trim() || undefined,
      includeSplits,
      maskAccountNumbers,
    };
  }, [
    format,
    startDate,
    endDate,
    filterType,
    filterCategoryId,
    selectedAccountId,
    filterSource,
    filterQuery,
    includeSplits,
    maskAccountNumbers,
  ]);

  useEffect(() => {
    if (!isDateRangeValid) {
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
  }, [isDateRangeValid, buildRequest]);

  const isLimitBlocked =
    preview !== null &&
    (preview.matching_count === 0 ||
      (format === 'pdf' && !preview.can_export_pdf) ||
      (format === 'xlsx' && !preview.can_export_xlsx));

  const selectedAccountLabel = useMemo(() => {
    if (!selectedAccountId) return 'All Accounts';
    const acc = accounts.find((a) => a.id === selectedAccountId);
    if (!acc) return 'Selected Account';
    return acc.maskNumber ? `${acc.name} ••${acc.maskNumber}` : acc.name;
  }, [selectedAccountId, accounts]);

  const formattedDisplayRange = useMemo(() => {
    if (!isDateRangeValid) return 'Select valid dates';
    return `${formatDateDDMMYYYY(startDate.trim())} – ${formatDateDDMMYYYY(endDate.trim())}`;
  }, [isDateRangeValid, startDate, endDate]);

  const handleDownload = async () => {
    if (isDownloading || !isDateRangeValid || isLimitBlocked) return;

    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
    setIsDownloading(true);
    setErrorMsg(null);
    setSuccessMsg(null);

    try {
      const result = await ReportExportService.downloadAndSaveStatement(buildRequest());
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
      setSuccessMsg(
        `Statement ready: ${result.filename}${result.rowCount ? ` (${result.rowCount} rows)` : ''}`
      );
    } catch (err: any) {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error).catch(() => {});
      setErrorMsg(
        err instanceof ApiError
          ? err.message
          : err?.message || 'Unable to generate statement. Please verify your connection.'
      );
    } finally {
      setIsDownloading(false);
    }
  };

  const formatAccent = format === 'xlsx' ? colors.income : colors.primaryLight;
  const formatAccentBg = format === 'xlsx' ? colors.incomeBg : colors.primaryBg;
  const formatAccentBorder = format === 'xlsx' ? colors.incomeBorder : colors.primaryBorder;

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
          <Pressable
            onPress={() => {
              Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
              if (router.canGoBack()) {
                router.back();
              } else {
                router.replace('/(tabs)/profile');
              }
            }}
            accessibilityRole="button"
            accessibilityLabel="Go Back"
            style={[
              styles.backButton,
              { backgroundColor: colors.bgCardSubtle, borderColor: colors.border },
            ]}
          >
            <ArrowLeft size={18} color={colors.textPrimary} />
          </Pressable>

          <View style={{ flex: 1 }}>
            <Text style={[styles.headerTitle, { color: colors.textPrimary }]}>
              Download Report
            </Text>
            <Text style={[styles.headerSubtitle, { color: colors.textSecondary }]}>
              Bank-grade INR financial statements
            </Text>
          </View>

          <View
            style={[
              styles.headerBadge,
              { backgroundColor: formatAccentBg, borderColor: formatAccentBorder },
            ]}
          >
            <Text style={[styles.headerBadgeText, { color: formatAccent }]}>
              {format.toUpperCase()}
            </Text>
          </View>
        </View>

        <ScrollView
          style={{ flex: 1 }}
          showsVerticalScrollIndicator={false}
          contentContainerStyle={styles.scrollContent}
        >
          {/* Live Statement Summary Cover Card */}
          <View
            style={[
              styles.heroCard,
              {
                backgroundColor: colors.bgCard,
                borderColor: formatAccentBorder,
              },
            ]}
          >
            <View style={[styles.heroTopBar, { backgroundColor: formatAccent }]} />

            <View style={styles.heroHeaderRow}>
              <View style={{ flex: 1 }}>
                <Text style={[styles.heroOverline, { color: colors.textSecondary }]}>
                  STATEMENT PREVIEW
                </Text>
                <Text style={[styles.heroPeriodText, { color: colors.textPrimary }]}>
                  {formattedDisplayRange}
                </Text>
              </View>

              <View style={styles.heroCountCol}>
                {isPreviewLoading ? (
                  <ActivityIndicator size="small" color={formatAccent} />
                ) : (
                  <Text
                    style={[
                      styles.heroCountNumber,
                      {
                        color:
                          !isDateRangeValid || isLimitBlocked
                            ? colors.expense
                            : colors.textPrimary,
                      },
                    ]}
                  >
                    {preview ? preview.matching_count : '—'}
                  </Text>
                )}
                <Text style={[styles.heroCountLabel, { color: colors.textSecondary }]}>
                  records
                </Text>
              </View>
            </View>

            <View style={[styles.heroMetaRow, { borderTopColor: colors.borderDivider }]}>
              <View style={styles.heroMetaItem}>
                <ShieldCheck size={14} color={formatAccent} />
                <Text style={[styles.heroMetaText, { color: colors.textSecondary }]} numberOfLines={1}>
                  {selectedAccountLabel} • {includeSplits ? 'With Peer Splits' : 'Direct Ledger'}
                </Text>
              </View>

              {hasExtraFilters && (
                <Pressable onPress={handleResetContextualFilters} hitSlop={6}>
                  <Text style={[styles.resetLink, { color: colors.primaryLight }]}>
                    Clear filters
                  </Text>
                </Pressable>
              )}
            </View>
          </View>

          {/* 1. Export Format Selector */}
          <View style={styles.sectionBlock}>
            <Text style={[styles.sectionLabel, { color: colors.textSecondary }]}>
              EXPORT FORMAT
            </Text>

            <View style={styles.formatGrid}>
              <Pressable
                onPress={() => {
                  Haptics.selectionAsync().catch(() => {});
                  setFormat('xlsx');
                  setSuccessMsg(null);
                }}
                style={[
                  styles.formatCard,
                  {
                    backgroundColor: format === 'xlsx' ? colors.incomeBg : colors.bgCard,
                    borderColor: format === 'xlsx' ? colors.incomeBorder : colors.border,
                  },
                ]}
              >
                <View style={styles.formatCardTop}>
                  <View
                    style={[
                      styles.formatIconBox,
                      {
                        backgroundColor:
                          format === 'xlsx' ? 'rgba(16, 185, 129, 0.2)' : colors.bgCardSubtle,
                      },
                    ]}
                  >
                    <FileSpreadsheet
                      size={18}
                      color={format === 'xlsx' ? colors.income : colors.textSecondary}
                    />
                  </View>
                  {format === 'xlsx' && (
                    <View style={[styles.checkCircle, { backgroundColor: colors.income }]}>
                      <Check size={11} color="#ffffff" strokeWidth={3} />
                    </View>
                  )}
                </View>

                <Text style={[styles.formatTitle, { color: colors.textPrimary }]}>
                  Excel (.xlsx)
                </Text>
                <Text style={[styles.formatDesc, { color: colors.textSecondary }]}>
                  Multi-sheet workbook + SUM formulas
                </Text>
                <View
                  style={[
                    styles.limitTag,
                    { backgroundColor: colors.bgApp, borderColor: colors.border },
                  ]}
                >
                  <Text style={[styles.limitTagText, { color: colors.textSecondary }]}>
                    Up to 25,000 rows
                  </Text>
                </View>
              </Pressable>

              <Pressable
                onPress={() => {
                  Haptics.selectionAsync().catch(() => {});
                  setFormat('pdf');
                  setSuccessMsg(null);
                }}
                style={[
                  styles.formatCard,
                  {
                    backgroundColor: format === 'pdf' ? colors.primaryBg : colors.bgCard,
                    borderColor: format === 'pdf' ? colors.primaryBorder : colors.border,
                  },
                ]}
              >
                <View style={styles.formatCardTop}>
                  <View
                    style={[
                      styles.formatIconBox,
                      {
                        backgroundColor:
                          format === 'pdf' ? 'rgba(124, 58, 237, 0.2)' : colors.bgCardSubtle,
                      },
                    ]}
                  >
                    <FileText
                      size={18}
                      color={format === 'pdf' ? colors.primaryLight : colors.textSecondary}
                    />
                  </View>
                  {format === 'pdf' && (
                    <View style={[styles.checkCircle, { backgroundColor: colors.primary }]}>
                      <Check size={11} color="#ffffff" strokeWidth={3} />
                    </View>
                  )}
                </View>

                <Text style={[styles.formatTitle, { color: colors.textPrimary }]}>
                  PDF Statement
                </Text>
                <Text style={[styles.formatDesc, { color: colors.textSecondary }]}>
                  A4 printable bank statement layout
                </Text>
                <View
                  style={[
                    styles.limitTag,
                    { backgroundColor: colors.bgApp, borderColor: colors.border },
                  ]}
                >
                  <Text style={[styles.limitTagText, { color: colors.textSecondary }]}>
                    Up to 2,500 rows
                  </Text>
                </View>
              </Pressable>
            </View>
          </View>

          {/* 2. Statement Period Card */}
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

              <View style={[styles.cardDivider, { backgroundColor: colors.borderDivider }]} />

              <View style={styles.dateInputRow}>
                <View style={{ flex: 1 }}>
                  <Text style={[styles.inputLabel, { color: colors.textSecondary }]}>
                    From (YYYY-MM-DD)
                  </Text>
                  <View
                    style={[
                      styles.inputBox,
                      {
                        backgroundColor: colors.bgApp,
                        borderColor: !isDateRangeValid ? colors.expenseBorder : colors.border,
                      },
                    ]}
                  >
                    <Calendar size={14} color={colors.textSecondary} />
                    <TextInput
                      value={startDate}
                      onChangeText={(txt) => {
                        setPreset('CUSTOM');
                        setStartDate(txt);
                        setSuccessMsg(null);
                      }}
                      placeholder="2026-01-01"
                      placeholderTextColor={colors.textMuted}
                      style={[styles.dateInput, { color: colors.textPrimary }]}
                      maxLength={10}
                    />
                  </View>
                </View>

                <View style={{ width: 12 }} />

                <View style={{ flex: 1 }}>
                  <Text style={[styles.inputLabel, { color: colors.textSecondary }]}>
                    To (YYYY-MM-DD)
                  </Text>
                  <View
                    style={[
                      styles.inputBox,
                      {
                        backgroundColor: colors.bgApp,
                        borderColor: !isDateRangeValid ? colors.expenseBorder : colors.border,
                      },
                    ]}
                  >
                    <Calendar size={14} color={colors.textSecondary} />
                    <TextInput
                      value={endDate}
                      onChangeText={(txt) => {
                        setPreset('CUSTOM');
                        setEndDate(txt);
                        setSuccessMsg(null);
                      }}
                      placeholder="2026-12-31"
                      placeholderTextColor={colors.textMuted}
                      style={[styles.dateInput, { color: colors.textPrimary }]}
                      maxLength={10}
                    />
                  </View>
                </View>
              </View>
            </View>
          </View>

          {/* 3. Account Scope & Privacy */}
          <View style={styles.sectionBlock}>
            <Text style={[styles.sectionLabel, { color: colors.textSecondary }]}>
              ACCOUNT SCOPE & PRIVACY
            </Text>

            <View
              style={[
                styles.groupedCard,
                { backgroundColor: colors.bgCard, borderColor: colors.border },
              ]}
            >
              <View style={styles.chipsWrap}>
                <Pressable
                  onPress={() => {
                    Haptics.selectionAsync().catch(() => {});
                    setSelectedAccountId(null);
                    setSuccessMsg(null);
                  }}
                  style={[
                    styles.chip,
                    {
                      backgroundColor: !selectedAccountId ? colors.primary : colors.bgApp,
                      borderColor: !selectedAccountId ? colors.primary : colors.border,
                    },
                  ]}
                >
                  <Text
                    style={[
                      styles.chipText,
                      { color: !selectedAccountId ? '#FFFFFF' : colors.textPrimary },
                    ]}
                  >
                    All Accounts
                  </Text>
                </Pressable>

                {accounts.map((acc) => {
                  const active = selectedAccountId === acc.id;
                  const label = acc.maskNumber ? `${acc.name} ••${acc.maskNumber}` : acc.name;
                  return (
                    <Pressable
                      key={acc.id}
                      onPress={() => {
                        Haptics.selectionAsync().catch(() => {});
                        setSelectedAccountId(acc.id);
                        setSuccessMsg(null);
                      }}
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
                        {label}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>

              <View style={[styles.cardDivider, { backgroundColor: colors.borderDivider }]} />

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

              <View style={[styles.cardDivider, { backgroundColor: colors.borderDivider }]} />

              <View style={styles.toggleRow}>
                <View style={{ flex: 1, paddingRight: 12 }}>
                  <Text style={[styles.toggleTitle, { color: colors.textPrimary }]}>
                    Mask Account Digits
                  </Text>
                  <Text style={[styles.toggleSub, { color: colors.textSecondary }]}>
                    Hides last-4 card &amp; bank digits as ••••
                  </Text>
                </View>
                <ToggleSwitch
                  value={maskAccountNumbers}
                  onValueChange={setMaskAccountNumbers}
                />
              </View>
            </View>
          </View>

          {/* Status & Limit Feedback Banners */}
          {!isDateRangeValid && (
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
                Enter valid YYYY-MM-DD dates with end date on or after start date.
              </Text>
            </View>
          )}

          {isDateRangeValid && isLimitBlocked && preview && (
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
            disabled={isDownloading || !isDateRangeValid || isLimitBlocked}
            style={[
              styles.downloadBtn,
              {
                backgroundColor: colors.primary,
                opacity: isDownloading || !isDateRangeValid || isLimitBlocked ? 0.48 : 1,
              },
            ]}
            accessibilityRole="button"
            accessibilityLabel={`Download ${format.toUpperCase()} Statement`}
          >
            {isDownloading ? (
              <ActivityIndicator color="#FFFFFF" size="small" />
            ) : (
              <>
                <Download size={17} color="#FFFFFF" />
                <Text style={styles.downloadBtnText}>
                  Download {format === 'xlsx' ? 'Excel (.xlsx)' : 'PDF Statement (.pdf)'}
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
  backButton: {
    width: 38,
    height: 38,
    borderRadius: 19,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTitle: {
    fontSize: 18,
    fontFamily: 'Inter-Bold',
    letterSpacing: -0.3,
  },
  headerSubtitle: {
    fontSize: 12,
    fontFamily: 'Inter-Regular',
    marginTop: 1,
  },
  headerBadge: {
    borderWidth: 1,
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  headerBadgeText: {
    fontSize: 11,
    fontFamily: 'JetBrainsMono-Bold',
    letterSpacing: 0.5,
  },
  scrollContent: {
    padding: 16,
    paddingBottom: 28,
    gap: 18,
  },
  heroCard: {
    borderRadius: 22,
    borderWidth: 1,
    overflow: 'hidden',
    ...Platform.select({
      ios: {
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 4 },
        shadowOpacity: 0.08,
        shadowRadius: 12,
      },
      android: { elevation: 2 },
      web: { boxShadow: '0 4px 16px rgba(0, 0, 0, 0.06)' } as any,
    }),
  },
  heroTopBar: {
    height: 3,
    width: '100%',
  },
  heroHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 14,
    gap: 12,
  },
  heroOverline: {
    fontSize: 10.5,
    fontFamily: 'Inter-Bold',
    letterSpacing: 0.7,
  },
  heroPeriodText: {
    fontSize: 15,
    fontFamily: 'Inter-Bold',
    marginTop: 4,
    letterSpacing: -0.2,
  },
  heroCountCol: {
    alignItems: 'flex-end',
    minWidth: 58,
  },
  heroCountNumber: {
    fontSize: 24,
    fontFamily: 'JetBrainsMono-Bold',
    letterSpacing: -0.6,
  },
  heroCountLabel: {
    fontSize: 11,
    fontFamily: 'Inter-Medium',
    marginTop: -2,
  },
  heroMetaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderTopWidth: 1,
    gap: 8,
  },
  heroMetaItem: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  heroMetaText: {
    fontSize: 12,
    fontFamily: 'Inter-Medium',
    flex: 1,
  },
  resetLink: {
    fontSize: 12,
    fontFamily: 'Inter-SemiBold',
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
  formatGrid: {
    flexDirection: 'row',
    gap: 10,
  },
  formatCard: {
    flex: 1,
    borderRadius: 18,
    borderWidth: 1.5,
    padding: 14,
  },
  formatCardTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 10,
  },
  formatIconBox: {
    width: 36,
    height: 36,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  checkCircle: {
    width: 20,
    height: 20,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  formatTitle: {
    fontSize: 14,
    fontFamily: 'Inter-Bold',
    marginBottom: 3,
  },
  formatDesc: {
    fontSize: 11.5,
    fontFamily: 'Inter-Regular',
    lineHeight: 16,
    marginBottom: 10,
  },
  limitTag: {
    alignSelf: 'flex-start',
    borderWidth: 1,
    borderRadius: 999,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  limitTagText: {
    fontSize: 10.5,
    fontFamily: 'JetBrainsMono-Medium',
  },
  groupedCard: {
    borderRadius: 20,
    borderWidth: 1,
    padding: 14,
    gap: 12,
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
    paddingVertical: 2,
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
