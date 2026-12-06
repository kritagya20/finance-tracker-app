import React, { useState } from 'react';
import {
  View,
  Text,
  TextInput,
  Pressable,
  ScrollView,
  ActivityIndicator,
  Platform,
} from 'react-native';
import * as Haptics from 'expo-haptics';
import { DrawerShell } from '../ui/DrawerShell';
import { DrawerHeader } from '../ui/DrawerHeader';
import { CheckCircle2, AlertCircle, ShieldCheck } from '../icons';
import {
  submitBugReport,
  DeviceDiagnostics,
} from '@/services/BugReportService';
import { useTheme } from '../../context/ThemeContext';
import { COPY } from '@/constants/copy';

interface ReportBugDrawerProps {
  visible: boolean;
  onClose: () => void;
}

export const ReportBugDrawer: React.FC<ReportBugDrawerProps> = ({ visible, onClose }) => {
  const { colors, isDark } = useTheme();
  const [featureName, setFeatureName] = useState('');
  const [remarks, setRemarks] = useState('');
  const [featureTouched, setFeatureTouched] = useState(false);
  const [remarksTouched, setRemarksTouched] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submittedReportId, setSubmittedReportId] = useState<string | null>(null);
  const [submittedDeviceInfo, setSubmittedDeviceInfo] = useState<DeviceDiagnostics | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const isFeatureValid = featureName.trim().length >= 2 && featureName.trim().length <= 50;
  const isRemarksValid = remarks.trim().length >= 5 && remarks.trim().length <= 500;

  const showFeatureError = featureTouched && !isFeatureValid;
  const showRemarksError = remarksTouched && !isRemarksValid;

  const handleReset = () => {
    setFeatureName('');
    setRemarks('');
    setFeatureTouched(false);
    setRemarksTouched(false);
    setIsSubmitting(false);
    setSubmittedReportId(null);
    setSubmittedDeviceInfo(null);
    setErrorMsg(null);
  };

  const handleSubmit = async () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
    setFeatureTouched(true);
    setRemarksTouched(true);

    if (!isFeatureValid || !isRemarksValid) {
      setErrorMsg(COPY.profile.reportBugDrawer.validationIncomplete);
      return;
    }

    setErrorMsg(null);
    setIsSubmitting(true);

    try {
      const res = await submitBugReport({
        featureName: featureName.trim(),
        remarks: remarks.trim(),
      });
      setSubmittedReportId(res.reportId);
      setSubmittedDeviceInfo(res.deviceInfo || null);
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
    } catch (err: any) {
      setErrorMsg(err?.message || COPY.profile.reportBugDrawer.submitFailedFallback);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <DrawerShell
      visible={visible}
      onClose={() => {
        handleReset();
        onClose();
      }}
      header={
        <DrawerHeader
          title={
            submittedReportId
              ? COPY.profile.reportBugDrawer.submittedTitle
              : COPY.profile.reportBugDrawer.formTitle
          }
          subtitle={
            submittedReportId
              ? COPY.profile.reportBugDrawer.submittedSubtitle
              : COPY.profile.reportBugDrawer.formSubtitle
          }
          onClose={() => {
            handleReset();
            onClose();
          }}
        />
      }
    >
      {submittedReportId ? (
        <View className="items-center py-6 px-4">
          <View className="size-16 rounded-3xl bg-emerald-500/15 border border-emerald-500/30 items-center justify-center mb-4">
            <CheckCircle2 size={32} color="#34d399" />
          </View>
          <Text style={{ color: colors.textPrimary }} className="text-lg font-bold font-sans text-center mb-1">
            {COPY.profile.reportBugDrawer.submittedHeading}
          </Text>
          <Text style={{ color: colors.textSecondary }} className="text-xs font-sans text-center leading-relaxed mb-4 max-w-[320px]">
            {COPY.profile.reportBugDrawer.submittedBody}
          </Text>

          <View
            style={{ backgroundColor: colors.bgApp, borderColor: colors.border }}
            className="w-full p-4 rounded-2xl border mb-6 gap-y-2.5"
          >
            <View className="flex-row items-center justify-between pb-2 border-b" style={{ borderBottomColor: colors.borderDivider }}>
              <Text style={{ color: colors.textSecondary }} className="text-xs font-sans">{COPY.profile.reportBugDrawer.diagnosticsLabels.reportId}</Text>
              <Text className="text-violet-400 font-mono text-xs font-bold">{submittedReportId}</Text>
            </View>

            {submittedDeviceInfo && (
              <>
                <View className="flex-row items-center justify-between">
                  <Text style={{ color: colors.textSecondary }} className="text-xs font-sans">{COPY.profile.reportBugDrawer.diagnosticsLabels.osPlatform}</Text>
                  <Text style={{ color: colors.textPrimary }} className="text-xs font-mono font-medium">
                    {submittedDeviceInfo.osName} {submittedDeviceInfo.osVersion}
                  </Text>
                </View>
                <View className="flex-row items-center justify-between">
                  <Text style={{ color: colors.textSecondary }} className="text-xs font-sans">{COPY.profile.reportBugDrawer.diagnosticsLabels.deviceModel}</Text>
                  <Text style={{ color: colors.textPrimary }} className="text-xs font-mono font-medium">
                    {submittedDeviceInfo.brand} {submittedDeviceInfo.modelName}
                  </Text>
                </View>
                <View className="flex-row items-center justify-between">
                  <Text style={{ color: colors.textSecondary }} className="text-xs font-sans">{COPY.profile.reportBugDrawer.diagnosticsLabels.appVersion}</Text>
                  <Text style={{ color: colors.textPrimary }} className="text-xs font-mono font-medium">
                    {submittedDeviceInfo.appVersion}
                  </Text>
                </View>
              </>
            )}
          </View>

          <Pressable
            onPress={() => {
              handleReset();
              onClose();
            }}
            accessibilityRole="button"
            accessibilityLabel={COPY.common.actions.done}
            style={{ backgroundColor: colors.primary }}
            className="w-full h-12 rounded-2xl items-center justify-center active:scale-[0.98] shadow-md shadow-violet-600/30"
          >
            <Text className="text-white text-sm font-bold font-sans">
              {COPY.common.actions.done}
            </Text>
          </Pressable>
        </View>
      ) : (
        <ScrollView showsVerticalScrollIndicator={false} className="py-2">
          {errorMsg && (
            <View className="flex-row items-center p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 mb-4">
              <AlertCircle size={16} color="#fb7185" className="mr-2" />
              <Text className="text-rose-400 text-xs font-sans flex-1">
                {errorMsg}
              </Text>
            </View>
          )}

          {/* Feature / Screen Area */}
          <View className="mb-4">
            <Text style={{ color: colors.textSecondary }} className="text-xs font-semibold font-sans mb-1.5">
              {COPY.profile.reportBugDrawer.featureLabel} <Text className="text-rose-500 ml-0.5">*</Text>
            </Text>
            <TextInput
              value={featureName}
              onChangeText={(t) => {
                setFeatureName(t);
                if (errorMsg) setErrorMsg(null);
              }}
              onBlur={() => setFeatureTouched(true)}
              placeholder={COPY.profile.reportBugDrawer.featurePlaceholder}
              placeholderTextColor={colors.textMuted}
              autoComplete="off"
              maxLength={50}
              style={[
                { backgroundColor: colors.bgApp, borderColor: colors.border, color: colors.textPrimary },
                Platform.select({ web: { outlineStyle: 'none' } as any }),
              ]}
              className="px-3.5 py-2.5 rounded-xl border font-sans text-xs outline-none input-bg-app"
            />
            {showFeatureError && (
              <Text className="text-rose-400 text-[11px] font-sans mt-1">
                {COPY.profile.reportBugDrawer.featureValidationError}
              </Text>
            )}
          </View>

          {/* Remarks */}
          <View className="mb-4">
            <View className="flex-row items-center justify-between mb-1.5">
              <Text style={{ color: colors.textSecondary }} className="text-xs font-semibold font-sans">
                {COPY.profile.reportBugDrawer.descriptionLabel} <Text className="text-rose-500 ml-0.5">*</Text>
              </Text>
              <Text style={{ color: colors.textMuted }} className="text-[10px] font-mono">
                {remarks.length}/500
              </Text>
            </View>
            <TextInput
              value={remarks}
              onChangeText={(t) => {
                setRemarks(t);
                if (errorMsg) setErrorMsg(null);
              }}
              onBlur={() => setRemarksTouched(true)}
              multiline
              numberOfLines={4}
              maxLength={500}
              autoComplete="off"
              placeholder={COPY.profile.reportBugDrawer.descriptionPlaceholder}
              placeholderTextColor={colors.textMuted}
              style={[
                {
                  backgroundColor: colors.bgApp,
                  borderColor: colors.border,
                  color: colors.textPrimary,
                  textAlignVertical: 'top',
                },
                Platform.select({ web: { outlineStyle: 'none' } as any }),
              ]}
              className="w-full border rounded-xl p-3.5 text-xs font-sans min-h-[110px] outline-none input-bg-app"
            />
            {showRemarksError && (
              <Text className="text-rose-400 text-[11px] font-sans mt-1">
                {COPY.profile.reportBugDrawer.descriptionValidationError}
              </Text>
            )}
          </View>

          {/* Automatic Diagnostics Info Callout */}
          <View
            style={{
              backgroundColor: isDark ? 'rgba(51, 65, 85, 0.25)' : 'rgba(241, 245, 249, 0.9)',
              borderColor: colors.borderDivider,
            }}
            className="p-3 rounded-2xl border mb-5 flex-row items-center gap-x-2.5"
          >
            <View className="size-7 rounded-lg bg-sky-500/15 items-center justify-center">
              <ShieldCheck size={14} color="#38bdf8" />
            </View>
            <View className="flex-1">
              <Text style={{ color: colors.textPrimary }} className="text-[11px] font-bold font-sans">
                {COPY.profile.reportBugDrawer.diagnosticsBannerTitle}
              </Text>
              <Text style={{ color: colors.textSecondary }} className="text-[10px] font-sans mt-0.5 leading-tight">
                {COPY.profile.reportBugDrawer.diagnosticsBannerBody}
              </Text>
            </View>
          </View>

          {/* Submit CTA */}
          <Pressable
            onPress={handleSubmit}
            disabled={isSubmitting}
            accessibilityRole="button"
            accessibilityLabel={COPY.profile.reportBugDrawer.submitCta}
            style={{ backgroundColor: colors.primary }}
            className="w-full h-12 rounded-2xl items-center justify-center active:scale-[0.98] shadow-md shadow-violet-600/30"
          >
            {isSubmitting ? (
              <ActivityIndicator color="#ffffff" size="small" />
            ) : (
              <Text className="text-white text-sm font-bold font-sans">
                {COPY.profile.reportBugDrawer.submitCta}
              </Text>
            )}
          </Pressable>
        </ScrollView>
      )}
    </DrawerShell>
  );
};
