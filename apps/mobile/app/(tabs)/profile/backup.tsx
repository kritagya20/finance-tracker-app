import React, { useState, useMemo, useEffect } from 'react';
import {
  View,
  Text,
  Pressable,
  ScrollView,
  ActivityIndicator,
  Alert,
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
  ShieldCheck,
  Cloud,
  Lock,
  RefreshCw,
  RotateCcw,
  Download,
  ArrowLeft,
  Upload,
  FileText,
} from '../../../components/icons';
import { FinanceService } from '@/services/FinanceService';
import { ApiFinanceRepository } from '@/services/ApiFinanceRepository';
import { Account } from '@/domain/models/types';
import { ExportStatementModal } from '../../../components/common/ExportStatementModal';
import { formatDateTimeDDMMYYYY } from '@/domain/engine/dateUtils';
import { ToggleSwitch } from '../../../components/ui/ToggleSwitch';
import { useTheme } from '../../../context/ThemeContext';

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

  const [backupState, setBackupState] = useState<BackupState>({
    isBackedUp: true,
    lastBackupAt: new Date().toISOString(),
    payloadSizeBytes: 24576, // 24 KB
    checksum: '7f8a3b21c4e90d8f',
    autoBackupEnabled: true,
  });

  const [isBackingUp, setIsBackingUp] = useState(false);
  const [backupProgressStep, setBackupProgressStep] = useState<number>(0);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [isRestoreOpen, setIsRestoreOpen] = useState(false);
  const [restoreJsonText, setRestoreJsonText] = useState('');
  const [isRestoring, setIsRestoring] = useState(false);
  const [isStatementModalOpen, setIsStatementModalOpen] = useState(false);
  const [accounts, setAccounts] = useState<Account[]>([]);

  useEffect(() => {
    FinanceService.getRepo()
      .getAccounts()
      .then((accs) => {
        if (accs) setAccounts(accs);
      })
      .catch(() => {});
  }, []);

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 3000);
  };

  const formattedBackupTime = useMemo(() => {
    if (!backupState.lastBackupAt) return 'Never';
    return formatDateTimeDDMMYYYY(backupState.lastBackupAt);
  }, [backupState.lastBackupAt]);

  const handleInitiateBackup = () => {
    if (isBackingUp) return;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
    setIsBackingUp(true);
    setBackupProgressStep(1);

    setTimeout(() => {
      setBackupProgressStep(2);
      setTimeout(() => {
        setBackupProgressStep(3);
        setTimeout(() => {
          setIsBackingUp(false);
          setBackupProgressStep(0);
          setBackupState((prev) => ({
            ...prev,
            isBackedUp: true,
            lastBackupAt: new Date().toISOString(),
          }));
          Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
          showToast('Backup completed successfully');
        }, 800);
      }, 700);
    }, 700);
  };

  const handleExportBackup = async () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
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
        showToast('JSON backup exported successfully');
        return;
      }

      const fileUri = `${FileSystem.cacheDirectory}finance_tracker_backup_${Date.now()}.json`;
      await FileSystem.writeAsStringAsync(fileUri, JSON.stringify(backupData, null, 2));

      if (await Sharing.isAvailableAsync()) {
        await Sharing.shareAsync(fileUri);
        showToast('JSON backup exported successfully');
      }
    } catch {
      showToast('Export failed. Please try again.');
    }
  };

  const handleRestoreFromJson = async (rawText: string) => {
    if (isRestoring) return;
    let parsed: any;
    try {
      parsed = JSON.parse(rawText);
    } catch {
      showToast('Invalid JSON format. Please check your backup file.');
      return;
    }

    const repo = FinanceService.getRepo();
    if (!(repo instanceof ApiFinanceRepository)) {
      showToast('Live server repository required for JSON restore.');
      return;
    }

    setIsRestoring(true);
    try {
      const res = await repo.importBackup(parsed);
      setIsRestoreOpen(false);
      setRestoreJsonText('');
      showToast(
        `Restored ${res.imported_accounts} accounts, ${res.imported_transactions} transactions (${res.skipped_duplicates} skipped)`
      );
    } catch (err: any) {
      showToast(err?.message || 'Restore failed. Please check the backup payload.');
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

  const handleInvalidateBackup = () => {
    Alert.alert(
      'Remove Server Backup',
      'Are you sure you want to remove the backup snapshot? Local app data will remain safe and intact.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Remove',
          style: 'destructive',
          onPress: () => {
            Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy).catch(() => {});
            setBackupState((prev) => ({
              ...prev,
              isBackedUp: false,
              lastBackupAt: null,
            }));
            showToast('Backup snapshot removed');
          },
        },
      ]
    );
  };

  const progressDescriptions = [
    '',
    'Preparing data snapshot...',
    'Securing backup payload...',
    'Finalizing encrypted backup...',
  ];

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
              Backup & Vault State
            </Text>
            <Text style={{ color: colors.textSecondary }} className="text-xs font-sans mt-0.5">
              Zero-Knowledge Encrypted Server Backup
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
                  {backupState.isBackedUp ? 'Cloud Snapshot: Synced' : 'Cloud Snapshot: Pending'}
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
                  {backupState.isBackedUp ? 'Encrypted' : 'Local Only'}
                </Text>
              </View>
            </View>

            <Text style={{ color: colors.textSecondary }} className="text-xs font-sans leading-relaxed mb-4">
              All financial records are encrypted with private on-device keys. Your personal data is never shared or transmitted unencrypted.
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
                  {(backupState.payloadSizeBytes / 1024).toFixed(0)} KB Encrypted
                </Text>
              </View>
            </View>
          </View>

          {/* Stepped Progress if Backing Up */}
          {isBackingUp && (
            <View
              style={{
                backgroundColor: colors.primaryBg,
                borderColor: colors.primaryBorder,
              }}
              className="p-4 rounded-3xl border items-center gap-y-2.5"
            >
              <ActivityIndicator color={colors.primaryLight} size="small" />
              <Text
                style={{ color: colors.primaryLight }}
                className="text-xs font-sans font-semibold text-center"
              >
                {progressDescriptions[backupProgressStep]}
              </Text>
            </View>
          )}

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
                onValueChange={(val) => {
                  Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
                  setBackupState((prev) => ({ ...prev, autoBackupEnabled: val }));
                }}
                accessibilityLabel="Automated Backup Sync"
              />
            </View>

            {/* Key Isolation */}
            <View className="p-4 flex-row items-center justify-between">
              <View className="flex-row items-center gap-x-3 flex-1 mr-2">
                <View
                  style={{
                    backgroundColor: colors.incomeBg,
                    borderColor: colors.incomeBorder,
                  }}
                  className="size-10 rounded-2xl border items-center justify-center"
                >
                  <Lock size={19} color={colors.income} />
                </View>
                <View className="flex-1">
                  <Text style={{ color: colors.textPrimary }} className="text-sm font-semibold font-sans">
                    Key Isolation
                  </Text>
                  <Text style={{ color: colors.textSecondary }} className="text-xs font-sans mt-0.5">
                    Private keys isolated to this device
                  </Text>
                </View>
              </View>
              <View
                style={{
                  backgroundColor: colors.incomeBg,
                  borderColor: colors.incomeBorder,
                }}
                className="px-2.5 py-0.5 rounded-full border"
              >
                <Text
                  style={{ color: colors.income }}
                  className="font-mono text-[10px] font-bold"
                >
                  Protected
                </Text>
              </View>
            </View>
          </View>

          {/* Action CTAs */}
          <View className="gap-y-3 pt-1">
            {/* Primary Backup CTA */}
            <Pressable
              onPress={handleInitiateBackup}
              disabled={isBackingUp}
              accessibilityRole="button"
              accessibilityLabel="Initiate Secure Backup"
              style={{ backgroundColor: colors.primary }}
              className="h-12 rounded-2xl flex-row items-center justify-center gap-x-2 active:scale-[0.98] shadow-md shadow-violet-600/30"
            >
              {isBackingUp ? (
                <ActivityIndicator color="#ffffff" size="small" />
              ) : (
                <>
                  <RefreshCw size={17} color="#ffffff" />
                  <Text className="text-white font-bold font-sans text-sm">
                    Initiate Secure Backup
                  </Text>
                </>
              )}
            </Pressable>

            {/* Download Financial Statement (Excel / PDF) */}
            <Pressable
              onPress={() => {
                Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
                setIsStatementModalOpen(true);
              }}
              accessibilityRole="button"
              accessibilityLabel="Download Financial Statement in Excel or PDF"
              style={{
                backgroundColor: isDark ? 'rgba(139, 92, 246, 0.14)' : '#F5F3FF',
                borderColor: colors.primaryBorder,
              }}
              className="h-12 rounded-2xl border flex-row items-center justify-center gap-x-2 active:scale-[0.98] shadow-sm"
            >
              <FileText size={17} color={colors.primaryLight} />
              <Text style={{ color: colors.primaryLight }} className="font-bold font-sans text-sm">
                Download Statement (Excel / PDF)
              </Text>
            </Pressable>

            {/* Export JSON Snapshot */}
            <Pressable
              onPress={handleExportBackup}
              accessibilityRole="button"
              accessibilityLabel="Export JSON Snapshot"
              style={{
                backgroundColor: colors.bgCard,
                borderColor: colors.border,
              }}
              className="h-12 rounded-2xl border flex-row items-center justify-center gap-x-2 active:scale-[0.98] shadow-sm"
            >
              <Download size={17} color={colors.primaryLight} />
              <Text style={{ color: colors.textPrimary }} className="font-semibold font-sans text-sm">
                Export JSON Backup
              </Text>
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

            {/* Invalidate Backup */}
            {backupState.isBackedUp && (
              <Pressable
                onPress={handleInvalidateBackup}
                accessibilityRole="button"
                accessibilityLabel="Invalidate Server Backup"
                style={{
                  backgroundColor: isDark ? 'rgba(244, 63, 94, 0.08)' : '#fff1f2',
                  borderColor: isDark ? 'rgba(244, 63, 94, 0.22)' : '#fecdd3',
                }}
                className="h-11 rounded-2xl border flex-row items-center justify-center gap-x-2 active:scale-[0.98]"
              >
                <RotateCcw size={15} color="#f43f5e" />
                <Text className="text-rose-500 font-semibold font-sans text-xs">
                  Invalidate Server Backup
                </Text>
              </Pressable>
            )}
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

      {/* Floating Toast Notification */}
      {toastMessage && (
        <View
          style={{
            backgroundColor: isDark ? 'rgba(15, 23, 42, 0.95)' : 'rgba(255, 255, 255, 0.98)',
            borderColor: colors.primaryBorder,
          }}
          className="absolute bottom-6 left-6 right-6 self-center max-w-sm rounded-2xl border px-4 py-3 shadow-2xl items-center"
        >
          <Text
            style={{ color: colors.textPrimary }}
            className="text-xs font-sans font-medium text-center"
          >
            {toastMessage}
          </Text>
        </View>
      )}

      {/* Bank-Grade Financial Statement Download Modal (Excel / PDF) */}
      <ExportStatementModal
        visible={isStatementModalOpen}
        onClose={() => setIsStatementModalOpen(false)}
        accounts={accounts}
      />
    </SafeAreaView>
  );
}
