import React, { useState, useMemo, useEffect } from 'react';
import {
  View,
  Text,
  Pressable,
  ScrollView,
  ActivityIndicator,
  Platform,
  Modal,
  TextInput,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import * as Haptics from 'expo-haptics';
import * as DocumentPicker from 'expo-document-picker';
import * as FileSystem from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import {
  Cloud,
  Lock,
  Download,
  ArrowLeft,
  Upload,
} from '../../../components/icons';
import { FinanceService } from '@/services/FinanceService';
import { ApiFinanceRepository } from '@/services/ApiFinanceRepository';
import { formatDateTimeDDMMYYYY } from '@/domain/engine/dateUtils';
import { ToggleSwitch } from '../../../components/ui/ToggleSwitch';
import { ActionButton } from '../../../components/ui/ActionButton';
import { useTheme } from '../../../context/ThemeContext';
import { useToast } from '../../../context/ToastContext';
import { useGuardedMutation } from '@/hooks/useGuardedMutation';
import { COPY } from '@/constants/copy';

interface BackupState {
  isBackedUp: boolean;
  lastBackupAt: string | null;
  payloadSizeBytes: number;
  checksum: string;
  autoBackupEnabled: boolean;
}

export default function BackupScreen() {
  const router = useRouter();
  const { colors, isDark } = useTheme();
  const toast = useToast();

  const [backupState, setBackupState] = useState<BackupState>({
    isBackedUp: false,
    lastBackupAt: null,
    payloadSizeBytes: 0,
    checksum: '',
    autoBackupEnabled: false,
  });

  const [isExporting, setIsExporting] = useState(false);
  const [isRestoreOpen, setIsRestoreOpen] = useState(false);
  const [restoreJsonText, setRestoreJsonText] = useState('');

  const loadBackupState = React.useCallback(async () => {
    const repo = FinanceService.getRepo();
    try {
      const prof = await repo.getProfile();
      if (prof) {
        setBackupState({
          isBackedUp: Boolean(prof.lastBackupAt),
          lastBackupAt: prof.lastBackupAt || null,
          payloadSizeBytes: Number(prof.lastBackupSizeBytes ?? 0),
          checksum: prof.lastBackupChecksum || '',
          autoBackupEnabled: Boolean(prof.autoBackupEnabled),
        });
      }
    } catch {
      // ignore offline error
    }
  }, []);

  useEffect(() => {
    loadBackupState();
  }, [loadBackupState]);

  const formattedBackupTime = useMemo(() => {
    if (!backupState.lastBackupAt) return COPY.profile.backup.neverValue;
    return formatDateTimeDDMMYYYY(backupState.lastBackupAt);
  }, [backupState.lastBackupAt]);

  const handleExportBackup = async () => {
    if (isExporting) return;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    setIsExporting(true);
    try {
      const repo = FinanceService.getRepo();
      let backupData: any;
      if (repo instanceof ApiFinanceRepository) {
        backupData = await repo.exportBackup();
      } else {
        const [txs, cats, accs] = await Promise.all([
          repo.getTransactions(),
          repo.getCategories(),
          repo.getAccounts(),
        ]);
        backupData = {
          app: COPY.profile.aboutModal.fallbackAppTitle,
          version: '1.0.0',
          timestamp: new Date().toISOString(),
          transactions: txs,
          categories: cats,
          accounts: accs,
        };
      }

      if (Platform.OS === 'web') {
        const jsonStr = JSON.stringify(backupData, null, 2);
        const blob = new Blob([jsonStr], { type: 'application/json' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `finance_tracker_backup_${Date.now()}.json`;
        a.click();
        URL.revokeObjectURL(url);
        await loadBackupState();
        toast.success(COPY.profile.backup.toasts.exported, COPY.profile.backup.toasts.scope);
        return;
      }

      const fileUri = `${FileSystem.cacheDirectory}finance_tracker_backup_${Date.now()}.json`;
      await FileSystem.writeAsStringAsync(fileUri, JSON.stringify(backupData, null, 2));

      if (await Sharing.isAvailableAsync()) {
        await Sharing.shareAsync(fileUri);
      }
      await loadBackupState();
      toast.success(COPY.profile.backup.toasts.exported, COPY.profile.backup.toasts.scope);
    } catch (err) {
      toast.fromError(err, COPY.profile.backup.toasts.exportFailed);
    } finally {
      setIsExporting(false);
    }
  };

  const { execute: runRestoreFromJson, isSubmitting: isRestoring } = useGuardedMutation(
    async ({ idempotencyKey }, rawText: string) => {
      let parsed: any;
      try {
        parsed = JSON.parse(rawText);
      } catch {
        toast.warning(COPY.profile.backup.toasts.invalidJson, COPY.profile.backup.toasts.invalidInputTitle);
        return;
      }

      const repo = FinanceService.getRepo();
      if (!(repo instanceof ApiFinanceRepository)) {
        toast.warning(COPY.profile.backup.toasts.serverRequired, COPY.profile.backup.toasts.unavailableTitle);
        return;
      }

      try {
        const res = await repo.importBackup(parsed, { idempotencyKey });
        await loadBackupState();
        setIsRestoreOpen(false);
        setRestoreJsonText('');
        toast.success(
          COPY.profile.backup.toasts.restored(
            res.imported_accounts,
            res.imported_transactions,
            res.skipped_duplicates
          ),
          COPY.profile.backup.toasts.restoreTitle
        );
      } catch (err: any) {
        toast.fromError(err, COPY.profile.backup.toasts.restoreFailed);
        throw err;
      }
    },
    { idempotent: true, payloadSignature: restoreJsonText.trim(), onError: () => {} }
  );

  const handleRestoreFromJson = (rawText: string) => runRestoreFromJson(rawText);

  const handlePickFileAndRestore = async () => {
    if (Platform.OS === 'web' && typeof document !== 'undefined') {
      const input = document.createElement('input');
      input.type = 'file';
      input.accept = 'application/json,.json';
      input.onchange = async (e: any) => {
        const file = e?.target?.files?.[0];
        if (!file) return;
        const text = await file.text();
        await handleRestoreFromJson(text);
      };
      input.click();
      return;
    }

    try {
      const result = await DocumentPicker.getDocumentAsync({
        type: ['application/json', 'text/plain', '*/*'],
        copyToCacheDirectory: true,
        multiple: false,
      });
      if (result.canceled || !result.assets?.length) {
        return;
      }
      const asset = result.assets[0];
      if (!asset?.uri) {
        setIsRestoreOpen(true);
        return;
      }
      const text = await FileSystem.readAsStringAsync(asset.uri);
      await handleRestoreFromJson(text);
    } catch {
      setIsRestoreOpen(true);
    }
  };

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.bgApp }} edges={['top', 'left', 'right']}>
      <View style={{ flex: 1, width: '100%', maxWidth: 520, alignSelf: 'center' }}>
        {/* Header Bar */}
        <View
          style={{ borderBottomColor: colors.borderDivider, backgroundColor: colors.bgApp }}
          className="px-5 py-3.5 border-b flex-row items-center gap-x-3.5"
        >
          <Pressable
            onPress={() => {
              Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
              router.back();
            }}
            accessibilityRole="button"
            accessibilityLabel={COPY.profile.backup.goBackA11y}
            style={{ backgroundColor: colors.bgCardSubtle, borderColor: colors.border }}
            className="size-9 rounded-full border items-center justify-center active:scale-95"
          >
            <ArrowLeft size={18} color={colors.textPrimary} />
          </Pressable>

          <View className="flex-1">
            <Text style={{ color: colors.textPrimary }} className="text-base font-bold font-sans">
              {COPY.profile.backup.title}
            </Text>
            <Text style={{ color: colors.textSecondary }} className="text-xs font-sans mt-0.5">
              {COPY.profile.backup.subtitle}
            </Text>
          </View>
        </View>

        <ScrollView
          showsVerticalScrollIndicator={false}
          contentContainerStyle={{ paddingHorizontal: 20, paddingTop: 16, paddingBottom: 48, gap: 16 }}
          className="flex-1"
        >
          {/* Status Boundary Card */}
          <View
            style={{
              backgroundColor: colors.bgCard,
              borderColor: backupState.isBackedUp
                ? isDark
                  ? 'rgba(16, 185, 129, 0.3)'
                  : 'rgba(16, 185, 129, 0.4)'
                : isDark
                ? 'rgba(245, 158, 11, 0.3)'
                : 'rgba(245, 158, 11, 0.4)',
            }}
            className="p-5 rounded-3xl border shadow-sm"
          >
            <View className="flex-row items-center justify-between mb-3">
              <View className="flex-row items-center gap-x-2.5">
                <View
                  style={{
                    backgroundColor: backupState.isBackedUp ? colors.income : colors.investment,
                  }}
                  className="size-2.5 rounded-full"
                />
                <Text
                  style={{
                    color: backupState.isBackedUp ? colors.income : colors.investment,
                  }}
                  className="font-sans font-bold text-sm"
                >
                  {backupState.isBackedUp
                    ? COPY.profile.backup.statusSynced
                    : COPY.profile.backup.statusNotExported}
                </Text>
              </View>

              <View
                style={{
                  backgroundColor: backupState.isBackedUp ? colors.incomeBg : colors.investmentBg,
                  borderColor: backupState.isBackedUp ? colors.incomeBorder : colors.investmentBorder,
                }}
                className="px-2.5 py-0.5 rounded-full border"
              >
                <Text
                  style={{
                    color: backupState.isBackedUp ? colors.income : colors.investment,
                  }}
                  className="font-mono text-[11px] font-bold"
                >
                  {COPY.profile.backup.versionPill}
                </Text>
              </View>
            </View>

            <Text style={{ color: colors.textSecondary }} className="text-xs font-sans leading-relaxed mb-4">
              {COPY.profile.backup.versionBody}
            </Text>

            {/* Metrics Grid */}
            <View
              style={{
                backgroundColor: colors.bgCardSubtle,
                borderColor: colors.border,
              }}
              className="flex-row p-3.5 rounded-2xl border"
            >
              <View
                style={{ borderRightColor: colors.borderDivider, borderRightWidth: 1 }}
                className="flex-1 pr-3"
              >
                <Text style={{ color: colors.textSecondary }} className="text-[10px] font-sans uppercase font-bold tracking-wider">
                  {COPY.profile.backup.lastBackupLabel}
                </Text>
                <Text style={{ color: colors.textPrimary }} className="text-xs font-mono font-semibold mt-1" numberOfLines={1}>
                  {formattedBackupTime}
                </Text>
              </View>

              <View className="flex-1 pl-3.5">
                <Text style={{ color: colors.textSecondary }} className="text-[10px] font-sans uppercase font-bold tracking-wider">
                  {COPY.profile.backup.sizeLabel}
                </Text>
                <Text style={{ color: colors.textPrimary }} className="text-xs font-mono font-semibold mt-1">
                  {COPY.profile.backup.sizeValue((backupState.payloadSizeBytes / 1024).toFixed(0))}
                </Text>
              </View>
            </View>
          </View>

          {/* Settings Section */}
          <View
            style={{ backgroundColor: colors.bgCard, borderColor: colors.border }}
            className="rounded-3xl border overflow-hidden shadow-sm"
          >
            {/* Auto Backup Toggle */}
            <View
              style={{ borderBottomColor: colors.borderDivider, borderBottomWidth: 1 }}
              className="p-4 flex-row items-center justify-between"
            >
              <View className="flex-row items-center gap-x-3 flex-1 mr-2">
                <View
                  style={{
                    backgroundColor: colors.primaryBg,
                    borderColor: colors.primaryBorder,
                  }}
                  className="size-10 rounded-2xl border items-center justify-center"
                >
                  <Cloud size={19} color={colors.primaryLight} />
                </View>
                <View className="flex-1">
                  <Text style={{ color: colors.textPrimary }} className="text-sm font-semibold font-sans">
                    {COPY.profile.backup.autoSyncLabel}
                  </Text>
                  <Text style={{ color: colors.textSecondary }} className="text-xs font-sans mt-0.5">
                    {COPY.profile.backup.autoSyncSubtitle}
                  </Text>
                </View>
              </View>
              <ToggleSwitch
                value={backupState.autoBackupEnabled}
                onValueChange={async (val) => {
                  Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
                  setBackupState((prev) => ({ ...prev, autoBackupEnabled: val }));
                  try {
                    await FinanceService.getRepo().updateProfile({ autoBackupEnabled: val });
                  } catch (err) {
                    toast.fromError(err, COPY.profile.backup.toasts.autoBackupFailed);
                  }
                }}
                accessibilityLabel={COPY.profile.backup.autoSyncLabel}
              />
            </View>

            {/* v2 Encryption Roadmap */}
            <View className="p-4 flex-row items-center justify-between">
              <View className="flex-row items-center gap-x-3 flex-1 mr-2">
                <View
                  style={{
                    backgroundColor: colors.investmentBg,
                    borderColor: colors.investmentBorder,
                  }}
                  className="size-10 rounded-2xl border items-center justify-center"
                >
                  <Lock size={19} color={colors.investment} />
                </View>
                <View className="flex-1">
                  <Text style={{ color: colors.textPrimary }} className="text-sm font-semibold font-sans">
                    {COPY.profile.backup.e2eeLabel}
                  </Text>
                  <Text style={{ color: colors.textSecondary }} className="text-xs font-sans mt-0.5">
                    {COPY.profile.backup.e2eeSubtitle}
                  </Text>
                </View>
              </View>
              <View
                style={{
                  backgroundColor: colors.investmentBg,
                  borderColor: colors.investmentBorder,
                }}
                className="px-2.5 py-0.5 rounded-full border"
              >
                <Text
                  style={{ color: colors.investment }}
                  className="font-mono text-[10px] font-bold"
                >
                  {COPY.profile.backup.v2Badge}
                </Text>
              </View>
            </View>
          </View>

          {/* Action CTAs */}
          <View className="gap-y-3 pt-1">
            {/* Primary Export Backup CTA */}
            <Pressable
              onPress={handleExportBackup}
              disabled={isExporting}
              accessibilityRole="button"
              accessibilityLabel={COPY.profile.backup.exportCta}
              style={{
                backgroundColor: colors.primary,
                opacity: isExporting ? 0.65 : 1,
              }}
              className="h-12 rounded-2xl flex-row items-center justify-center gap-x-2 active:scale-[0.98] shadow-md shadow-violet-600/30"
            >
              {isExporting ? (
                <ActivityIndicator color="#ffffff" size="small" />
              ) : (
                <>
                  <Download size={17} color="#ffffff" />
                  <Text className="text-white font-bold font-sans text-sm">
                    {COPY.profile.backup.exportCta}
                  </Text>
                </>
              )}
            </Pressable>

            {/* Import / Restore JSON Backup */}
            <Pressable
              onPress={() => void handlePickFileAndRestore()}
              onLongPress={() => setIsRestoreOpen(true)}
              disabled={isRestoring}
              accessibilityRole="button"
              accessibilityLabel={COPY.profile.backup.restoreA11y}
              style={{
                backgroundColor: colors.bgCard,
                borderColor: colors.border,
                opacity: isRestoring ? 0.6 : 1,
              }}
              className="h-12 rounded-2xl border flex-row items-center justify-center gap-x-2 active:scale-[0.98] shadow-sm"
            >
              {isRestoring ? (
                <ActivityIndicator size="small" color={colors.primaryLight} />
              ) : (
                <>
                  <Upload size={17} color={colors.income} />
                  <Text style={{ color: colors.textPrimary }} className="font-semibold font-sans text-sm">
                    {COPY.profile.backup.restoreCta}
                  </Text>
                </>
              )}
            </Pressable>
          </View>
        </ScrollView>
      </View>

      {/* Paste / Restore JSON Modal */}
      <Modal
        visible={isRestoreOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setIsRestoreOpen(false)}
      >
        <View style={{ flex: 1, backgroundColor: 'rgba(2, 6, 23, 0.72)', justifyContent: 'center', padding: 20 }}>
          <View
            style={{ backgroundColor: colors.bgCard, borderColor: colors.border, maxWidth: 460, width: '100%', alignSelf: 'center' }}
            className="rounded-3xl border p-5 gap-y-4"
          >
            <Text style={{ color: colors.textPrimary }} className="text-base font-bold font-sans">
              {COPY.profile.backup.restoreModalTitle}
            </Text>
            <Text style={{ color: colors.textSecondary }} className="text-xs font-sans">
              {COPY.profile.backup.restoreModalBody}
            </Text>
            <TextInput
              value={restoreJsonText}
              onChangeText={setRestoreJsonText}
              multiline
              numberOfLines={6}
              placeholder={COPY.profile.backup.restorePlaceholder}
              placeholderTextColor={colors.textMuted}
              autoComplete="off"
              className="outline-none input-bg-app"
              style={{
                minHeight: 120,
                maxHeight: 220,
                borderRadius: 12,
                borderWidth: 1,
                borderColor: colors.border,
                backgroundColor: colors.bgApp,
                padding: 12,
                color: colors.textPrimary,
                fontSize: 12,
                textAlignVertical: 'top',
              }}
            />
            <View className="flex-row gap-x-3">
              <Pressable
                onPress={() => {
                  if (!isRestoring) setIsRestoreOpen(false);
                }}
                disabled={isRestoring}
                style={{ borderColor: colors.border, backgroundColor: colors.bgCardSubtle }}
                className="flex-1 h-11 rounded-xl border items-center justify-center"
              >
                <Text style={{ color: colors.textSecondary }} className="text-xs font-semibold font-sans">{COPY.common.actions.cancel}</Text>
              </Pressable>
              <ActionButton
                onPress={() => handleRestoreFromJson(restoreJsonText)}
                isLoading={isRestoring}
                disabled={!restoreJsonText.trim()}
                label={COPY.profile.backup.restoreConfirmCta}
                style={{ flex: 1, height: 44, borderRadius: 12 }}
                textStyle={{ fontSize: 12 }}
              />
            </View>
          </View>
        </View>
      </Modal>

      {/* Restore Modal */}
    </SafeAreaView>
  );
}
