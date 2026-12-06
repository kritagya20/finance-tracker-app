import React, { useMemo, useState } from 'react';
import { ActivityIndicator, Pressable, SafeAreaView, Text, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { ArrowLeft, CheckCircle2, ShieldAlert } from '../components/icons';
import { useTheme } from '../context/ThemeContext';
import { SmsService } from '../services/SmsService';
import { formatCurrency } from '@/domain/engine/moneyUtils';

export default function IngestDeepLinkScreen() {
  const router = useRouter();
  const { colors } = useTheme();
  const params = useLocalSearchParams<{
    sender?: string;
    body?: string;
    text?: string;
    timestamp?: string;
  }>();

  const rawBody = String(params.body || params.text || '');
  const sender = params.sender ? String(params.sender) : '';
  const parsed = useMemo(() => SmsService.parseSms(rawBody), [rawBody]);

  const [isSaving, setIsSaving] = useState(false);
  const [savedDone, setSavedDone] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleIngest = async () => {
    if (!parsed.success || isSaving) return;
    setIsSaving(true);
    setErrorMsg(null);
    try {
      const outcome = await SmsService.captureSmsAlert({
        sender,
        body: rawBody,
        timestamp: params.timestamp ? String(params.timestamp) : undefined,
      });
      if (!outcome.ingested) {
        setErrorMsg(outcome.reason || 'Could not ingest alert.');
      } else {
        setSavedDone(true);
      }
    } catch (err: any) {
      setErrorMsg(err?.message || 'Failed to save transaction to server.');
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.bgApp }}>
      <View style={{ flex: 1, maxWidth: 480, width: '100%', alignSelf: 'center', padding: 20 }}>
        <View className="flex-row items-center gap-x-3 mb-6">
          <Pressable
            onPress={() => router.replace('/(tabs)/activity')}
            style={{ backgroundColor: colors.bgCard, borderColor: colors.border }}
            className="size-10 rounded-full border items-center justify-center"
          >
            <ArrowLeft size={18} color={colors.textPrimary} />
          </Pressable>
          <View>
            <Text style={{ color: colors.textPrimary }} className="text-lg font-bold font-sans">
              SMS / Alert Auto-Capture
            </Text>
            <Text style={{ color: colors.textSecondary }} className="text-xs font-sans">
              Source: {sender}
            </Text>
          </View>
        </View>

        <View style={{ backgroundColor: colors.bgCard, borderColor: colors.border }} className="p-5 rounded-3xl border gap-y-4">
          {!rawBody ? (
            <Text style={{ color: colors.textSecondary }} className="text-xs font-sans">
              Waiting for alert payload via financetracker://ingest?sender=...&body=...
            </Text>
          ) : !parsed.success ? (
            <View className="gap-y-2 items-center py-4">
              <ShieldAlert size={32} color={colors.expense} />
              <Text style={{ color: colors.textPrimary }} className="text-sm font-bold font-sans text-center">
                Alert Ignored Safely
              </Text>
              <Text style={{ color: colors.textSecondary }} className="text-xs font-sans text-center">
                {parsed.rejectedReason || 'Detected non-transaction notification (OTP / Reminder / Declined).'}
              </Text>
            </View>
          ) : savedDone ? (
            <View className="gap-y-3 items-center py-4">
              <CheckCircle2 size={36} color={colors.income} />
              <Text style={{ color: colors.textPrimary }} className="text-base font-bold font-sans">
                Transaction Recorded
              </Text>
              <Pressable
                onPress={() => router.replace('/(tabs)/activity')}
                style={{ backgroundColor: colors.primary }}
                className="w-full h-11 rounded-xl items-center justify-center mt-2"
              >
                <Text className="text-white text-sm font-bold font-sans">View Activity</Text>
              </Pressable>
            </View>
          ) : (
            <>
              <View className="flex-row items-center justify-between">
                <Text style={{ color: colors.textSecondary }} className="text-xs font-semibold font-sans uppercase">
                  {parsed.type}{parsed.isRefund ? ' • REFUND' : ''}
                </Text>
                {parsed.accountMask ? (
                  <Text style={{ color: colors.primaryLight }} className="text-xs font-mono">
                    A/C ••{parsed.accountMask}
                  </Text>
                ) : null}
              </View>
              <Text style={{ color: colors.textPrimary }} className="text-2xl font-bold font-mono">
                {formatCurrency(parsed.amount)}
              </Text>
              <Text style={{ color: colors.textPrimary }} className="text-sm font-semibold font-sans">
                {parsed.merchantName}
              </Text>
              <Text style={{ color: colors.textMuted }} className="text-xs font-sans">
                {rawBody}
              </Text>
              {errorMsg ? (
                <Text style={{ color: colors.expense }} className="text-xs font-sans">
                  {errorMsg}
                </Text>
              ) : null}
              <Pressable
                onPress={handleIngest}
                disabled={isSaving}
                style={{ backgroundColor: colors.primary, opacity: isSaving ? 0.6 : 1 }}
                className="h-12 rounded-xl items-center justify-center mt-2"
              >
                {isSaving ? (
                  <ActivityIndicator size="small" color="#ffffff" />
                ) : (
                  <Text className="text-white text-sm font-bold font-sans">
                    Save Captured Transaction
                  </Text>
                )}
              </Pressable>
            </>
          )}
        </View>
      </View>
    </SafeAreaView>
  );
}
