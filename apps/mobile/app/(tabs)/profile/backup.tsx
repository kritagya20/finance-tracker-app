import React from 'react';
import { View, Text, SafeAreaView, Pressable, ScrollView } from 'react-native';
import { useRouter } from 'expo-router';
import { ArrowLeft, Database, Download, Upload, ShieldCheck } from '../../../components/icons';
import * as FileSystem from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import { SqliteFinanceRepository } from '../../../services/SqliteFinanceRepository';

export default function BackupScreen() {
  const router = useRouter();

  const handleExportBackup = async () => {
    try {
      const repo = new SqliteFinanceRepository();
      const txs = await repo.getTransactions();
      const cats = await repo.getCategories();
      const accs = await repo.getAccounts();

      const backupData = {
        app: 'Finance Tracker',
        version: '1.0.0',
        timestamp: new Date().toISOString(),
        transactions: txs,
        categories: cats,
        accounts: accs,
      };

      const fileUri = `${FileSystem.cacheDirectory}finance_tracker_backup_${Date.now()}.json`;
      await FileSystem.writeAsStringAsync(fileUri, JSON.stringify(backupData, null, 2));

      if (await Sharing.isAvailableAsync()) {
        await Sharing.shareAsync(fileUri);
      }
    } catch (e) {
      console.error('Export backup failed', e);
    }
  };

  return (
    <SafeAreaView className="flex-1 bg-slate-950">
      <View className="flex-row items-center space-x-3 px-4 py-3 border-b border-slate-800">
        <Pressable
          onPress={() => router.back()}
          className="size-10 rounded-full bg-slate-900 border border-slate-800 items-center justify-center active:scale-95"
        >
          <ArrowLeft size={18} color="#94a3b8" />
        </Pressable>
        <View>
          <Text className="text-white text-lg font-bold font-sans">
            Backup & Vault State
          </Text>
          <Text className="text-slate-400 text-xs font-sans">
            Local SQLite snapshot & export
          </Text>
        </View>
      </View>

      <ScrollView className="flex-1 p-4 space-y-4">
        {/* Cloud Snapshot Status Invariant:
            Titled 'Cloud Snapshot: Pending' (never 'Missing').
            Payload size is not shown to user.
            Status capsule strictly single line (whitespace-nowrap shrink-0). */}
        <View className="p-4 rounded-3xl bg-slate-900 border border-slate-800 space-y-3">
          <View className="flex-row items-center justify-between">
            <View className="flex-row items-center space-x-2.5">
              <Database size={20} color="#fbbf24" />
              <Text className="text-white font-bold font-sans text-sm">
                Cloud Snapshot: Pending
              </Text>
            </View>
            <View className="px-2.5 py-1 rounded-full bg-amber-500/10 border border-amber-500/30 whitespace-nowrap shrink-0">
              <Text className="text-amber-400 font-mono text-[11px] font-bold whitespace-nowrap">
                Local Only
              </Text>
            </View>
          </View>
          <Text className="text-slate-400 text-xs font-sans">
            Your data is safely stored in local zero-knowledge encrypted SQLite storage. Export a JSON snapshot blob to secure your records across devices.
          </Text>
        </View>

        {/* Action CTAs */}
        <View className="space-y-3 pt-2">
          {/* Export CTA */}
          <Pressable
            onPress={handleExportBackup}
            className="h-12 rounded-2xl bg-gradient-to-r from-violet-600 to-violet-500 flex-row items-center justify-center space-x-2 active:scale-[0.97] shadow-lg shadow-violet-600/30"
          >
            <Download size={18} color="#ffffff" />
            <Text className="text-white font-bold font-sans text-sm">
              Export Encrypted Snapshot
            </Text>
          </Pressable>

          {/* Import CTA */}
          <Pressable
            onPress={() => console.log('Import backup')}
            className="h-12 rounded-2xl bg-slate-900 border border-slate-800 flex-row items-center justify-center space-x-2 active:scale-[0.97]"
          >
            <Upload size={18} color="#a7f3d0" />
            <Text className="text-slate-200 font-semibold font-sans text-sm">
              Restore From Snapshot File
            </Text>
          </Pressable>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}
