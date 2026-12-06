import React, { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Pressable, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { ArrowLeft, CheckCircle2, ShieldAlert } from '../components/icons';
import { useTheme } from '../context/ThemeContext';
import { SmsService } from '../services/SmsService';
import { useGuardedMutation } from '@/hooks/useGuardedMutation';
import { formatCurrency } from '@/domain/engine/moneyUtils';
import { COPY, resolveCopyErrorMessage } from '@/constants/copy';
import { AUTH_ACCESS_TOKEN_KEY, AUTH_REFRESH_TOKEN_KEY } from '@/lib/apiClient';
import { getSecureItem } from '@/lib/secureStorage';

function normalizeParamString(val: string | string[] | undefined, maxLen: number): string {
  const first = Array.isArray(val) ? val[0] : val;
  if (typeof first !== 'string') return '';
  return first.slice(0, maxLen).trim();
}

export default function IngestDeepLinkScreen() {
  const router = useRouter();
  const { colors } = useTheme();
  const params = useLocalSearchParams<{
    sender?: string;
    body?: string;
    text?: string;
    timestamp?: string;
  }>();

  const rawBody = normalizeParamString(params.body || params.text, 1000);
  const sender = normalizeParamString(params.sender, 40).replace(/[\r\n\t]+/g, ' ');
  const safeTimestamp = useMemo(() => {
    const rawTs = normalizeParamString(params.timestamp, 40);
    if (!rawTs) return undefined;
    const ms = Date.parse(rawTs);
    return Number.isFinite(ms) ? new Date(ms).toISOString() : undefined;
  }, [params.timestamp]);
  const parsed = useMemo(() => SmsService.parseSms(rawBody), [rawBody]);

  const [savedDone, setSavedDone] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [authChecked, setAuthChecked] = useState(false);

  useEffect(() => {
    let active = true;
    Promise.all([
      getSecureItem(AUTH_ACCESS_TOKEN_KEY),
      getSecureItem(AUTH_REFRESH_TOKEN_KEY),
    ]).then(([acc, ref]) => {
      if (!active) return;
      if (!acc && !ref) {
        router.replace('/(auth)');
        return;
      }
      setAuthChecked(true);
    });
    return () => {
      active = false;
    };
  }, [router]);

  const { execute: runIngest, isSubmitting: isSaving } = useGuardedMutation(
    async ({ idempotencyKey }) => {
      if (!parsed.success || !authChecked) return;
      setErrorMsg(null);
      try {
        const outcome = await SmsService.captureSmsAlert({
          sender: sender || 'SMS-CAPTURE',
          body: rawBody,
          timestamp: safeTimestamp,
          idempotencyKey,
        });
        if (!outcome.ingested) {
          setErrorMsg(outcome.reason || COPY.activity.ingest.ingestFailedFallback);
        } else {
          setSavedDone(true);
        }
      } catch (err: any) {
        setErrorMsg(resolveCopyErrorMessage(err, COPY.activity.ingest.saveServerFailedFallback));
        throw err;
      }
    },
    { idempotent: true, payloadSignature: `${sender}:${rawBody}`, onError: () => {} }
  );

  const handleIngest = () => {
    void runIngest();
  };

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.bgApp }} edges={['top', 'left', 'right']}>
      <View style={{ flex: 1, maxWidth: 480, width: '100%', alignSelf: 'center', padding: 20 }}>
        <View className="flex-row items-center gap-x-3 mb-6">
          <Pressable
            onPress={() => (router.canGoBack() ? router.back() : router.replace('/(tabs)/activity'))}
            style={{ backgroundColor: colors.bgCard, borderColor: colors.border }}
            className="size-10 rounded-full border items-center justify-center"
          >
            <ArrowLeft size={18} color={colors.textPrimary} />
          </Pressable>
          <View>
            <Text style={{ color: colors.textPrimary }} className="text-lg font-bold font-sans">
              {COPY.activity.ingest.title}
            </Text>
            <Text style={{ color: colors.textSecondary }} className="text-xs font-sans">
              {COPY.activity.ingest.sourcePrefix(sender)}
            </Text>
          </View>
        </View>

        <View style={{ backgroundColor: colors.bgCard, borderColor: colors.border }} className="p-5 rounded-3xl border gap-y-4">
          {!rawBody ? (
            <Text style={{ color: colors.textSecondary }} className="text-xs font-sans">
              {COPY.activity.ingest.waitingPayload}
            </Text>
          ) : !parsed.success ? (
            <View className="gap-y-2 items-center py-4">
              <ShieldAlert size={32} color={colors.expense} />
              <Text style={{ color: colors.textPrimary }} className="text-sm font-bold font-sans text-center">
                {COPY.activity.ingest.ignoredTitle}
              </Text>
              <Text style={{ color: colors.textSecondary }} className="text-xs font-sans text-center">
                {parsed.rejectedReason || COPY.activity.ingest.ignoredFallback}
              </Text>
            </View>
          ) : savedDone ? (
            <View className="gap-y-3 items-center py-4">
              <CheckCircle2 size={36} color={colors.income} />
              <Text style={{ color: colors.textPrimary }} className="text-base font-bold font-sans">
                {COPY.activity.ingest.recordedTitle}
              </Text>
              <Pressable
                onPress={() => router.replace('/(tabs)/activity')}
                style={{ backgroundColor: colors.primary }}
                className="w-full h-11 rounded-xl items-center justify-center mt-2"
              >
                <Text className="text-white text-sm font-bold font-sans">{COPY.activity.ingest.viewActivityCta}</Text>
              </Pressable>
            </View>
          ) : (
            <>
              <View className="flex-row items-center justify-between">
                <Text style={{ color: colors.textSecondary }} className="text-xs font-semibold font-sans uppercase">
                  {parsed.type}{parsed.isRefund ? COPY.activity.ingest.refundTag : ''}
                </Text>
                {parsed.accountMask ? (
                  <Text style={{ color: colors.primaryLight }} className="text-xs font-mono">
                    {COPY.activity.ingest.accountMaskPrefix(parsed.accountMask)}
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
                    {COPY.activity.ingest.saveCapturedCta}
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
