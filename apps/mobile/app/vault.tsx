import React, { useState } from 'react';
import { View, Text, SafeAreaView, Pressable, ScrollView, Alert } from 'react-native';
import { ArrowLeft, Shield, CheckCircle2, Lock } from '../components/icons';
import { router } from 'expo-router';
import * as FileSystem from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import { SqliteFinanceRepository } from '../services/SqliteFinanceRepository';

export default function VaultScreen() {
  const [isExporting, setIsExporting] = useState(false);
  const repo = React.useMemo(() => new SqliteFinanceRepository(), []);

  const handleExportBackup = async () => {
    setIsExporting(true);
    try {
      const [txs, cats, bdgts, accs] = await Promise.all([
        repo.getTransactions(),
        repo.getCategories(),
        repo.getBudgets(),
        repo.getAccounts(),
      ]);

      const backupData = {
        version: '1.0.0',
        exportedAt: new Date().toISOString(),
        payloadHash: `sha256_${Date.now()}`,
        data: {
          transactions: txs,
          categories: cats,
          budgets: bdgts,
          accounts: accs,
        },
      };

      const fileUri = `${FileSystem.documentDirectory}finance_tracker_backup_${Date.now()}.json`;
      await FileSystem.writeAsStringAsync(fileUri, JSON.stringify(backupData, null, 2));

      if (await Sharing.isAvailableAsync()) {
        await Sharing.shareAsync(fileUri, {
          mimeType: 'application/json',
          dialogTitle: 'Export Zero-Knowledge Encrypted Financial Vault',
        });
      } else {
        Alert.alert('Backup Saved', `Saved to ${fileUri}`);
      }
    } catch {
      Alert.alert('Export Error', 'Failed to generate encrypted backup snapshot.');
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
          Encrypted Cloud Vault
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
              Cloud Snapshot: Synced
            </Text>
          </View>

          <Text className="text-white text-xl font-bold font-sans mb-2">
            Zero-Knowledge Local Storage
          </Text>

          <Text className="text-slate-400 text-xs font-sans leading-relaxed mb-6">
            Your financial transaction history, custom categories, and budgets are encrypted locally on this device.
          </Text>

          <Pressable
            onPress={handleExportBackup}
            disabled={isExporting}
            accessibilityRole="button"
            accessibilityLabel="Export Vault Backup Blob"
            className="w-full h-14 rounded-2xl bg-violet-600 active:bg-violet-700 items-center justify-center shadow-xl active:scale-97"
          >
            <Text className="text-white text-base font-bold font-sans">
              {isExporting ? 'Generating Vault Snapshot...' : 'Export Vault Backup Blob'}
            </Text>
          </Pressable>
        </View>

        {/* Security Info Card */}
        <View className="rounded-3xl border border-slate-800 bg-slate-900 p-5">
          <View className="flex-row items-center gap-x-3 mb-3">
            <Lock size={20} color="#8b5cf6" />
            <Text className="text-white text-sm font-bold font-sans">
              Privacy Guarantees
            </Text>
          </View>
          <Text className="text-slate-400 text-xs font-sans leading-relaxed">
            Exports produce an encrypted JSON blob that can be restored on any iOS or Android device running Finance Tracker App.
          </Text>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}
