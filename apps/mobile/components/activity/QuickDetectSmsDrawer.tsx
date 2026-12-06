import React, { useEffect, useMemo, useState } from 'react';
import {
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import * as Haptics from 'expo-haptics';
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  Copy,
  Sparkles,
} from '../icons';
import { Account } from '@/domain/models/types';
import { ParsedSmsResult } from '@/domain/parsers/smsParser';
import { SmsService } from '@/services/SmsService';
import { formatCurrency } from '@/domain/engine/moneyUtils';
import { useTheme } from '@/context/ThemeContext';
import { ActionButton } from '../ui/ActionButton';
import { COPY } from '@/constants/copy';

export interface QuickDetectSmsSheetContentProps {
  accounts: Account[];
  initialText?: string;
  onApply: (parsed: ParsedSmsResult, rawText: string) => void;
  onBack: () => void;
}

export const QuickDetectSmsSheetContent: React.FC<QuickDetectSmsSheetContentProps> = ({
  accounts,
  initialText = '',
  onApply,
  onBack,
}) => {
  const { colors, isDark } = useTheme();
  const [smsText, setSmsText] = useState(initialText);
  const [fromClipboard, setFromClipboard] = useState(false);

  const tryReadClipboard = async (onlyIfEmpty: boolean) => {
    try {
      let clipText = '';
      if (Platform.OS === 'web') {
        if (typeof navigator === 'undefined' || !navigator.clipboard?.readText) return;
        clipText = await navigator.clipboard.readText();
      } else {
        // On iOS 16+/Android 12+, only read OS clipboard on explicit user tap (never unprompted on mount)
        if (onlyIfEmpty) return;
        const Clipboard = require('expo-clipboard');
        if (typeof Clipboard.getStringAsync !== 'function') return;
        clipText = await Clipboard.getStringAsync();
      }
      if (!clipText || clipText.trim().length < 15) return;
      if (onlyIfEmpty && smsText.trim().length > 0) return;
      const testParse = SmsService.parseSms(clipText);
      if (!onlyIfEmpty || testParse.success) {
        setSmsText(clipText);
        setFromClipboard(true);
      }
    } catch {
      // Clipboard permission unavailable; user can paste manually
    }
  };

  useEffect(() => {
    if (!initialText.trim()) {
      void tryReadClipboard(true);
    }
    // Run once on drawer open
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const parsed = useMemo(() => {
    if (!smsText.trim()) return null;
    return SmsService.parseSms(smsText);
  }, [smsText]);

  const matchedAccount = useMemo(() => {
    if (!parsed?.accountMask) return null;
    return (
      accounts.find((a) => a.maskNumber?.replace(/\*/g, '') === parsed.accountMask) ||
      null
    );
  }, [accounts, parsed?.accountMask]);

  const typeBadge = useMemo(() => {
    if (!parsed) return null;
    if (parsed.type === 'INCOME') {
      return {
        label: COPY.activity.transactionForm.types.income,
        bg: colors.incomeBg,
        border: colors.incomeBorder,
        text: colors.income,
      };
    }
    if (parsed.type === 'TRANSFER') {
      return {
        label: COPY.activity.transactionForm.types.transfer,
        bg: colors.transferBg,
        border: colors.transferBorder,
        text: colors.transfer,
      };
    }
    return {
      label: COPY.activity.transactionForm.types.expense,
      bg: colors.expenseBg,
      border: colors.expenseBorder,
      text: colors.expense,
    };
  }, [parsed, colors]);

  const handleApply = () => {
    if (!parsed || !parsed.success) return;
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
    onApply(parsed, smsText);
  };

  const canPasteClipboard =
    Platform.OS !== 'web' ||
    (typeof navigator !== 'undefined' && Boolean(navigator.clipboard?.readText));

  return (
    <View style={styles.container}>
      {/* Pull Handle */}
      <View
        style={[
          styles.pullHandle,
          { backgroundColor: colors.borderSubtle },
        ]}
      />

      {/* Header with Back Arrow */}
      <View
        style={[
          styles.header,
          { borderBottomColor: colors.borderDivider },
        ]}
      >
        <View style={styles.headerLeft}>
          <Pressable
            onPress={() => {
              Haptics.selectionAsync().catch(() => {});
              onBack();
            }}
            accessibilityRole="button"
            accessibilityLabel={COPY.activity.transactionForm.sms.backToTransactionA11y}
            style={[
              styles.backBtn,
              { backgroundColor: colors.bgCardSubtle, borderColor: colors.border },
            ]}
          >
            <ArrowLeft size={16} color={colors.textPrimary} />
          </Pressable>
          <View style={styles.headerTitles}>
            <Text style={[styles.title, { color: colors.textPrimary }]}>
              {COPY.activity.transactionForm.sms.drawerTitle}
            </Text>
            <Text style={[styles.subtitle, { color: colors.textSecondary }]} numberOfLines={1}>
              {COPY.activity.transactionForm.sms.drawerSubtitle}
            </Text>
          </View>
        </View>

        {smsText.trim().length > 0 ? (
          <Pressable
            onPress={() => {
              Haptics.selectionAsync().catch(() => {});
              setSmsText('');
              setFromClipboard(false);
            }}
            style={[
              styles.headerChip,
              { backgroundColor: colors.bgCardSubtle, borderColor: colors.border },
            ]}
          >
            <Text style={[styles.headerChipText, { color: colors.textSecondary }]}>
              {COPY.activity.transactionForm.sms.clearCta}
            </Text>
          </Pressable>
        ) : null}
      </View>

      {/* Body */}
      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
      >
        {/* Label Row + Clipboard Helper */}
        <View style={styles.labelRow}>
          <Text style={[styles.fieldLabel, { color: colors.textSecondary }]}>
            {COPY.activity.transactionForm.sms.inputLabel}{' '}
            <Text style={{ color: '#f43f5e' }}>*</Text>
          </Text>
          {fromClipboard ? (
            <View
              style={[
                styles.detectedPill,
                { backgroundColor: colors.primaryBg, borderColor: colors.primaryBorder },
              ]}
            >
              <Sparkles size={11} color={colors.primaryLight} />
              <Text style={[styles.detectedPillText, { color: colors.primaryLight }]}>
                {COPY.activity.transactionForm.sms.clipboardDetectedBadge}
              </Text>
            </View>
          ) : canPasteClipboard ? (
            <Pressable
              onPress={() => {
                Haptics.selectionAsync().catch(() => {});
                void tryReadClipboard(false);
              }}
              style={[
                styles.detectedPill,
                { backgroundColor: colors.bgCardSubtle, borderColor: colors.border },
              ]}
            >
              <Copy size={11} color={colors.textSecondary} />
              <Text style={[styles.detectedPillText, { color: colors.textSecondary }]}>
                {COPY.activity.transactionForm.sms.pasteFromClipboardCta}
              </Text>
            </Pressable>
          ) : null}
        </View>

        {/* SMS Input Box */}
        <View
          style={[
            styles.inputBox,
            { backgroundColor: colors.bgApp, borderColor: colors.border },
          ]}
        >
          <TextInput
            value={smsText}
            onChangeText={(t) => {
              setSmsText(t);
              if (fromClipboard) setFromClipboard(false);
            }}
            multiline
            autoComplete="off"
            placeholder={COPY.activity.transactionForm.sms.pastePlaceholder}
            placeholderTextColor={colors.textMuted}
            textAlignVertical="top"
            style={[
              styles.textInput,
              { color: colors.textPrimary },
              Platform.select({ web: { outlineStyle: 'none' } as any }),
            ]}
          />
        </View>

        {/* Live Parse Preview / Rejection Card */}
        {parsed && parsed.success && typeBadge ? (
          <View
            style={[
              styles.previewCard,
              {
                backgroundColor: isDark ? 'rgba(16, 185, 129, 0.08)' : '#f0fdf4',
                borderColor: colors.incomeBorder,
              },
            ]}
          >
            <View style={styles.previewTopRow}>
              <View style={styles.previewHeaderLeft}>
                <CheckCircle2 size={16} color={colors.income} />
                <Text style={[styles.previewTitle, { color: colors.income }]}>
                  {COPY.activity.transactionForm.sms.previewReadyTitle}
                </Text>
              </View>
              <View
                style={[
                  styles.typeBadge,
                  { backgroundColor: typeBadge.bg, borderColor: typeBadge.border },
                ]}
              >
                <Text style={[styles.typeBadgeText, { color: typeBadge.text }]}>
                  {typeBadge.label}
                </Text>
              </View>
            </View>

            <Text style={[styles.previewAmount, { color: colors.textPrimary }]}>
              {formatCurrency(parsed.amount)}
            </Text>

            <View style={styles.previewMetaGrid}>
              {parsed.merchantName ? (
                <View style={styles.previewMetaRow}>
                  <Text style={[styles.previewMetaLabel, { color: colors.textSecondary }]}>
                    {COPY.activity.transactionForm.sms.previewMerchantLabel}
                  </Text>
                  <Text
                    style={[styles.previewMetaVal, { color: colors.textPrimary }]}
                    numberOfLines={1}
                  >
                    {parsed.merchantName}
                  </Text>
                </View>
              ) : null}

              {matchedAccount || parsed.accountMask ? (
                <View style={styles.previewMetaRow}>
                  <Text style={[styles.previewMetaLabel, { color: colors.textSecondary }]}>
                    {COPY.activity.transactionForm.sms.previewAccountLabel}
                  </Text>
                  <Text style={[styles.previewMetaVal, { color: colors.textPrimary }]}>
                    {matchedAccount
                      ? `${matchedAccount.name}${matchedAccount.maskNumber ? ` ••${matchedAccount.maskNumber}` : ''}`
                      : `••${parsed.accountMask}`}
                  </Text>
                </View>
              ) : null}
            </View>
          </View>
        ) : parsed && !parsed.success ? (
          <View
            style={[
              styles.errorCard,
              {
                backgroundColor: isDark ? 'rgba(244, 63, 94, 0.1)' : '#fff1f2',
                borderColor: colors.expenseBorder,
              },
            ]}
          >
            <AlertCircle size={16} color={colors.expense} />
            <Text style={[styles.errorText, { color: colors.expense }]}>
              {parsed.rejectedReason || COPY.activity.transactionForm.sms.rejectedFallback}
            </Text>
          </View>
        ) : null}
      </ScrollView>

      {/* Pinned Footer CTA */}
      <View style={[styles.footer, { borderTopColor: colors.borderDivider }]}>
        <ActionButton
          onPress={handleApply}
          disabled={!parsed?.success}
          label={COPY.activity.transactionForm.sms.autoFillCta}
          accessibilityLabel={COPY.activity.transactionForm.sms.autoFillCta}
          leftIcon={<Sparkles size={16} color="#ffffff" />}
        />
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    minHeight: 380,
  },
  pullHandle: {
    width: 36,
    height: 4,
    borderRadius: 9999,
    alignSelf: 'center',
    marginBottom: 12,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingBottom: 14,
    borderBottomWidth: 1,
    gap: 8,
  },
  headerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    flex: 1,
    minWidth: 0,
  },
  backBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  headerTitles: {
    flex: 1,
    minWidth: 0,
  },
  title: {
    fontSize: 16,
    fontFamily: 'Inter-Bold',
    fontWeight: '700',
  },
  subtitle: {
    fontSize: 12,
    fontFamily: 'Inter-Regular',
    marginTop: 2,
  },
  headerChip: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 9999,
    borderWidth: 1,
  },
  headerChipText: {
    fontSize: 11,
    fontFamily: 'Inter-SemiBold',
    fontWeight: '600',
  },
  scroll: {
    flex: 1,
  },
  scrollContent: {
    paddingVertical: 16,
    gap: 12,
  },
  labelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  fieldLabel: {
    fontSize: 12,
    fontFamily: 'Inter-SemiBold',
    fontWeight: '600',
  },
  detectedPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 9999,
    borderWidth: 1,
  },
  detectedPillText: {
    fontSize: 11,
    fontFamily: 'Inter-SemiBold',
    fontWeight: '600',
  },
  inputBox: {
    borderRadius: 16,
    borderWidth: 1,
    padding: 14,
  },
  textInput: {
    fontSize: 13,
    lineHeight: 19,
    fontFamily: 'Inter-Regular',
    minHeight: 110,
  },
  previewCard: {
    borderRadius: 16,
    borderWidth: 1,
    padding: 14,
    gap: 10,
  },
  previewTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  previewHeaderLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  previewTitle: {
    fontSize: 12,
    fontFamily: 'Inter-Bold',
    fontWeight: '700',
  },
  typeBadge: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 9999,
    borderWidth: 1,
  },
  typeBadgeText: {
    fontSize: 11,
    fontFamily: 'Inter-SemiBold',
    fontWeight: '600',
  },
  previewAmount: {
    fontSize: 22,
    fontFamily: 'JetBrainsMono-Bold',
    fontWeight: '700',
  },
  previewMetaGrid: {
    gap: 6,
  },
  previewMetaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  previewMetaLabel: {
    fontSize: 12,
    fontFamily: 'Inter-Regular',
  },
  previewMetaVal: {
    fontSize: 12,
    fontFamily: 'Inter-SemiBold',
    fontWeight: '600',
    flexShrink: 1,
  },
  errorCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderRadius: 14,
    borderWidth: 1,
    padding: 12,
  },
  errorText: {
    fontSize: 12,
    fontFamily: 'Inter-Medium',
    flex: 1,
  },
  footer: {
    paddingTop: 12,
    borderTopWidth: 1,
  },
});
