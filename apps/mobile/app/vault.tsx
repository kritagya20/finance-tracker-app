import React, { useEffect, useState } from 'react';
import { View, Text, SafeAreaView, Pressable, ScrollView, Alert } from 'react-native';
import { ArrowLeft, Shield, Lock } from '../components/icons';
import { router } from 'expo-router';
import * as FileSystem from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import { FinanceService } from '@/services/FinanceService';
import { ApiFinanceRepository } from '@/services/ApiFinanceRepository';
import { formatDateTimeDDMMYYYY } from '@/domain/engine/dateUtils';

export default function VaultScreen() {
  const [isExporting, setIsExporting] = useState(false);
  const [lastBackupAt, setLastBackupAt] = useState<string | null>(null);
  const [lastChecksum, setLastChecksum] = useState<string | null>(null);
  const repo = React.useMemo(() => FinanceService.getRepo(), []);

  useEffect(() => {
    repo.getProfile().then((p) => {
      if (p.lastBackupAt) setLastBackupAt(p.lastBackupAt);
      if (p.lastBackupChecksum) setLastChecksum(p.lastBackupChecksum);
    }).catch(() => {});
  }, [repo]);

  const handleExportBackup = async () => {
    setIsExporting(true);
    try {
      const backupData =
        repo instanceof ApiFinanceRepository
          ? await repo.exportBackup()
          : {
              exported_at: new Date().toISOString(),
              transactions: await repo.getTransactions(),
              categories: await repo.getCategories(),
              budgets: await repo.getBudgets(),
              accounts: await repo.getAccounts(),
            };

      const fileUri = `${FileSystem.documentDirectory}finance_tracker_backup_${Date.now()}.json`;
      await FileSystem.writeAsStringAsync(fileUri, JSON.stringify(backupData, null, 2));

      const refreshedProfile = await repo.getProfile().catch(() => null);
      if (refreshedProfile?.lastBackupAt) setLastBackupAt(refreshedProfile.lastBackupAt);
      if (refreshedProfile?.lastBackupChecksum) setLastChecksum(refreshedProfile.lastBackupChecksum);

      if (await Sharing.isAvailableAsync()) {
        await Sharing.shareAsync(fileUri, {
          mimeType: 'application/json',
          dialogTitle: 'Export Financial Backup',
        });
      } else {
        Alert.alert('Backup Saved', `Saved to ${fileUri}`);
      }
    } catch {
      Alert.alert('Export Error', 'Failed to generate backup snapshot from backend.');
    } finally {
      setIsExporting(false);
    }
  };

  return (
    <SafeAreaView className="flex-1 bg-slate-950">
      {/* Header */}
      <View className="p-4 border-b border-slate-800 flex-row items-center justify-between">
        <Pressable
          onPress={() => router.back()}
          className="size-10 rounded-full items-center justify-center bg-slate-900 border border-slate-800 active:scale-95"
        >
          <ArrowLeft size={20} color="#f8fafc" />
        </Pressable>
        <Text className="text-white text-lg font-bold font-sans">
          Backup & Snapshot Export
        </Text>
        <View className="size-10" />
      </View>

      <ScrollView contentContainerStyle={{ padding: 20 }}>
        {/* Master Enclosure Container with Gradient Glow */}
        <View className="rounded-3xl border border-emerald-500/40 bg-slate-900 p-6 shadow-2xl mb-6">
          <View className="size-16 rounded-2xl bg-emerald-500/15 items-center justify-center mb-4 border border-emerald-500/30">
            <Shield size={32} color="#34d399" />
          </View>

          {/* Sync Status Header */}
          <View className="flex-row items-center gap-x-2 bg-emerald-500/10 border border-emerald-500/30 px-3 py-1.5 rounded-full self-start mb-3">
            <View className="size-2.5 rounded-full bg-emerald-400" />
            <Text className="text-emerald-300 font-mono text-xs font-semibold whitespace-nowrap">
              {lastBackupAt ? `Last Export: ${formatDateTimeDDMMYYYY(lastBackupAt)}` : 'PostgreSQL Live Synced'}
            </Text>
          </View>

          <Text className="text-white text-xl font-bold font-sans mb-2">
            Backend Snapshot Export
          </Text>

          <Text className="text-slate-400 text-xs font-sans leading-relaxed mb-6">
            Export your authoritative PostgreSQL ledger, categories, budgets, and accounts as a portable JSON snapshot.
            {lastChecksum ? ` SHA-256: ${lastChecksum.slice(0, 16)}...` : ''}
          </Text>

          <Pressable
            onPress={handleExportBackup}
            disabled={isExporting}
            accessibilityRole="button"
            accessibilityLabel="Export JSON Backup File"
            className="w-full h-14 rounded-2xl bg-violet-600 active:bg-violet-700 items-center justify-center shadow-xl active:scale-97"
          >
            <Text className="text-white text-base font-bold font-sans">
              {isExporting ? 'Generating Backup...' : 'Export JSON Backup'}
            </Text>
          </Pressable>
        </View>

        {/* Security Info Card */}
        <View className="rounded-3xl border border-slate-800 bg-slate-900 p-5">
          <View className="flex-row items-center gap-x-3 mb-3">
            <Lock size={20} color="#8b5cf6" />
            <Text className="text-white text-sm font-bold font-sans">
              Encryption Roadmap (v2)
            </Text>
          </View>
          <Text className="text-slate-400 text-xs font-sans leading-relaxed">
            Version 1 exports a standard unencrypted JSON backup that can be restored on any device. End-to-End Encryption (E2EE) is planned for our v2 release.
          </Text>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}
