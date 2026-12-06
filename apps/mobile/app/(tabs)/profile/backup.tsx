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
import { useTheme } from '../../../context/ThemeContext';
import { useToast } from '../../../context/ToastContext';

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
  const [isRestoring, setIsRestoring] = useState(false);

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
    if (!backupState.lastBackupAt) return 'Never';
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
          app: 'Finance Tracker',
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
        toast.success('Backup JSON exported', 'Backup');
        return;
      }

      const fileUri = `${FileSystem.cacheDirectory}finance_tracker_backup_${Date.now()}.json`;
      await FileSystem.writeAsStringAsync(fileUri, JSON.stringify(backupData, null, 2));

      if (await Sharing.isAvailableAsync()) {
        await Sharing.shareAsync(fileUri);
      }
      await loadBackupState();
      toast.success('Backup JSON exported', 'Backup');
    } catch (err) {
      toast.fromError(err, 'Unable to export backup');
    } finally {
      setIsExporting(false);
    }
  };

  const handleRestoreFromJson = async (rawText: string) => {
    if (isRestoring) return;
    let parsed: any;
    try {
      parsed = JSON.parse(rawText);
    } catch {
      toast.warning('Invalid JSON format; check your backup file', 'Invalid input');
      return;
    }

    const repo = FinanceService.getRepo();
    if (!(repo instanceof ApiFinanceRepository)) {
      toast.warning('Live server repository required for backup restore', 'Unavailable');
      return;
    }

    setIsRestoring(true);
    try {
      const res = await repo.importBackup(parsed);
      await loadBackupState();
      setIsRestoreOpen(false);
      setRestoreJsonText('');
      toast.success(
        `Restored ${res.imported_accounts} accounts and ${res.imported_transactions} transactions (${res.skipped_duplicates} skipped)`,
        'Restore complete'
      );
    } catch (err: any) {
      toast.fromError(err, 'Unable to restore backup file');
    } finally {
      setIsRestoring(false);
    }
  };

  const handlePickWebFileAndRestore = () => {
    if (Platform.OS !== 'web' || typeof document === 'undefined') {
      setIsRestoreOpen(true);
      return;
    }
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
            accessibilityLabel="Go Back"
            style={{ backgroundColor: colors.bgCardSubtle, borderColor: colors.border }}
            className="size-9 rounded-full border items-center justify-center active:scale-95"
          >
            <ArrowLeft size={18} color={colors.textPrimary} />
          </Pressable>

          <View className="flex-1">
            <Text style={{ color: colors.textPrimary }} className="text-base font-bold font-sans">
              Backup & Restore
            </Text>
            <Text style={{ color: colors.textSecondary }} className="text-xs font-sans mt-0.5">
              Standard Backup • End-to-End Encryption in v2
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
                  {backupState.isBackedUp ? 'Backup Status: Synced' : 'Backup Status: Not Exported'}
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
                  v1 Standard
                </Text>
              </View>
            </View>

            <Text style={{ color: colors.textSecondary }} className="text-xs font-sans leading-relaxed mb-4">
              Version 1 stores backups in standard format without encryption. We are working on End-to-End Encryption (E2EE) for the v2 release.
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
                  Last Backup
                </Text>
                <Text style={{ color: colors.textPrimary }} className="text-xs font-mono font-semibold mt-1" numberOfLines={1}>
                  {formattedBackupTime}
                </Text>
              </View>

              <View className="flex-1 pl-3.5">
                <Text style={{ color: colors.textSecondary }} className="text-[10px] font-sans uppercase font-bold tracking-wider">
                  Backup Size
                </Text>
                <Text style={{ color: colors.textPrimary }} className="text-xs font-mono font-semibold mt-1">
                  {(backupState.payloadSizeBytes / 1024).toFixed(0)} KB JSON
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
                    Automated Backup Sync
                  </Text>
                  <Text style={{ color: colors.textSecondary }} className="text-xs font-sans mt-0.5">
                    Sync changes when app is backgrounded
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
                    toast.fromError(err, 'Unable to update auto-backup preference');
                  }
                }}
                accessibilityLabel="Automated Backup Sync"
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
                    End-to-End Encryption
                  </Text>
                  <Text style={{ color: colors.textSecondary }} className="text-xs font-sans mt-0.5">
                    Not active in v1 • Coming in v2 release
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
                  v2 Planned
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
              accessibilityLabel="Export JSON Backup"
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
                    Export JSON Backup
                  </Text>
                </>
              )}
            </Pressable>

            {/* Import / Restore JSON Backup */}
            <Pressable
              onPress={handlePickWebFileAndRestore}
              onLongPress={() => setIsRestoreOpen(true)}
              disabled={isRestoring}
              accessibilityRole="button"
              accessibilityLabel="Restore JSON Backup"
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
                    Import / Restore JSON Backup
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
              Restore Backup JSON
            </Text>
            <Text style={{ color: colors.textSecondary }} className="text-xs font-sans">
              Paste your exported backup JSON below. Duplicate transactions and accounts are automatically skipped.
            </Text>
            <TextInput
              value={restoreJsonText}
              onChangeText={setRestoreJsonText}
              multiline
              numberOfLines={6}
              placeholder='{"schema_version": 1, "accounts": [...], "transactions": [...]}'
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
                onPress={() => setIsRestoreOpen(false)}
                style={{ borderColor: colors.border, backgroundColor: colors.bgCardSubtle }}
                className="flex-1 h-11 rounded-xl border items-center justify-center"
              >
                <Text style={{ color: colors.textSecondary }} className="text-xs font-semibold font-sans">Cancel</Text>
              </Pressable>
              <Pressable
                onPress={() => handleRestoreFromJson(restoreJsonText)}
                disabled={isRestoring || !restoreJsonText.trim()}
                style={{ backgroundColor: colors.primary, opacity: isRestoring || !restoreJsonText.trim() ? 0.55 : 1 }}
                className="flex-1 h-11 rounded-xl items-center justify-center"
              >
                <Text className="text-white text-xs font-bold font-sans">Restore Backup</Text>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>

      {/* Restore Modal */}
    </SafeAreaView>
  );
}
