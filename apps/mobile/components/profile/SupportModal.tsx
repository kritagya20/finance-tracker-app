import React, { useState } from 'react';
import { Modal, View, Text, Pressable, ScrollView, StyleSheet, Linking } from 'react-native';
import { ArrowLeft, ShieldCheck, Bug, ChevronRight, X, Mail } from '../icons';
import { ReportBugDrawer } from './ReportBugDrawer';

interface SupportModalProps {
  visible: boolean;
  onClose: () => void;
}

export const SupportModal: React.FC<SupportModalProps> = ({ visible, onClose }) => {
  const [isReportBugOpen, setIsReportBugOpen] = useState(false);

  return (
    <>
      <Modal
        visible={visible}
        transparent
        animationType="slide"
        onRequestClose={onClose}
      >
        <View style={styles.backdrop}>
          <Pressable style={StyleSheet.absoluteFill} onPress={onClose} />

          <View style={styles.container}>
            {/* Header Bar */}
            <View className="flex-row items-center justify-between px-5 py-3.5 border-b border-slate-800">
              <View className="flex-row items-center space-x-3">
                <View className="size-8 rounded-xl bg-teal-500/15 border border-teal-500/30 items-center justify-center">
                  <ShieldCheck size={17} color="#2dd4bf" />
                </View>
                <Text className="text-white text-base font-bold font-sans">
                  Support & Guidance
                </Text>
              </View>

              <Pressable
                onPress={onClose}
                accessibilityRole="button"
                accessibilityLabel="Close"
                className="size-8 rounded-full bg-slate-800 items-center justify-center active:scale-90"
                hitSlop={8}
              >
                <X size={16} color="#94a3b8" />
              </Pressable>
            </View>

            {/* Body */}
            <ScrollView
              showsVerticalScrollIndicator={false}
              contentContainerStyle={{ padding: 20 }}
              className="flex-1 space-y-4"
            >
              {/* Privacy Banner */}
              <View className="p-4 rounded-2xl bg-gradient-to-r from-violet-600/15 via-indigo-600/15 to-violet-600/15 border border-violet-500/30 shadow-sm">
                <View className="flex-row items-start space-x-3">
                  <View className="size-9 rounded-xl bg-violet-500/20 items-center justify-center mt-0.5">
                    <ShieldCheck size={18} color="#a78bfa" />
                  </View>
                  <View className="flex-1">
                    <Text className="text-white text-xs font-bold font-sans">
                      100% Zero-Knowledge & Local
                    </Text>
                    <Text className="text-slate-300 text-[11px] font-sans mt-1 leading-relaxed">
                      Your financial records never touch external cloud servers. All SMS parsing and calculations remain strictly on-device.
                    </Text>
                  </View>
                </View>
              </View>

              {/* FAQs */}
              <View className="space-y-2">
                <Text className="text-slate-400 text-[10px] font-bold font-sans uppercase tracking-wider px-1">
                  Frequently Asked Questions
                </Text>

                <View className="rounded-2xl bg-slate-900 border border-slate-800 divide-y divide-slate-800/80 overflow-hidden shadow-sm">
                  <View className="p-3.5">
                    <Text className="text-white text-xs font-semibold font-sans">
                      How does SMS auto-capture work?
                    </Text>
                    <Text className="text-slate-400 text-[11px] font-sans mt-1 leading-relaxed">
                      The on-device parser inspects incoming bank SMS alerts matching Indian financial institutions (HDFC, ICICI, SBI, Axis) and records the transaction automatically.
                    </Text>
                  </View>

                  <View className="p-3.5">
                    <Text className="text-white text-xs font-semibold font-sans">
                      How do I add custom categories or bank cards?
                    </Text>
                    <Text className="text-slate-400 text-[11px] font-sans mt-1 leading-relaxed">
                      Go to Profile → Categories & Budgets or Payment Accounts, tap "+", customize the name, icon, and colors, and tap Save.
                    </Text>
                  </View>

                  <View className="p-3.5">
                    <Text className="text-white text-xs font-semibold font-sans">
                      Where is my data stored?
                    </Text>
                    <Text className="text-slate-400 text-[11px] font-sans mt-1 leading-relaxed">
                      Inside your device's AES-256 encrypted local SQLite database. You can export an encrypted JSON snapshot anytime from Backup & Vault.
                    </Text>
                  </View>
                </View>
              </View>

              {/* Report Bug Trigger Card */}
              <Pressable
                onPress={() => setIsReportBugOpen(true)}
                accessibilityRole="button"
                accessibilityLabel="Report a Bug or Issue"
                className="p-4 rounded-2xl bg-amber-500/10 border border-amber-500/25 flex-row items-center justify-between active:scale-[0.98] shadow-sm"
              >
                <View className="flex-row items-center space-x-3 flex-1 mr-2">
                  <View className="size-9 rounded-xl bg-amber-500/20 items-center justify-center">
                    <Bug size={18} color="#fbbf24" />
                  </View>
                  <View className="flex-1">
                    <Text className="text-white text-xs font-bold font-sans">
                      Report a Bug or Issue
                    </Text>
                    <Text className="text-slate-400 text-[11px] font-sans mt-0.5">
                      Submit steps to reproduce with diagnostics
                    </Text>
                  </View>
                </View>
                <ChevronRight size={16} color="#fbbf24" />
              </Pressable>

              {/* Direct Support Email */}
              <Pressable
                onPress={() => {
                  Linking.openURL('mailto:support@financetracker.app').catch(() => {});
                }}
                accessibilityRole="button"
                accessibilityLabel="Email Customer Support"
                className="h-11 rounded-xl bg-slate-800 border border-slate-700 flex-row items-center justify-center space-x-2 active:scale-95 shadow-sm"
              >
                <Mail size={15} color="#cbd5e1" />
                <Text className="text-slate-200 text-xs font-bold font-sans">
                  Email Customer Support
                </Text>
              </Pressable>
            </ScrollView>
          </View>
        </View>
      </Modal>

      <ReportBugDrawer
        visible={isReportBugOpen}
        onClose={() => setIsReportBugOpen(false)}
      />
    </>
  );
};

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.75)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 16,
  },
  container: {
    width: '100%',
    maxWidth: 440,
    maxHeight: '88%',
    backgroundColor: '#0f172a', // Slate-900 elevated surface
    borderRadius: 28,
    borderWidth: 1,
    borderColor: '#1e293b', // Slate-800
    overflow: 'hidden',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 12 },
    shadowOpacity: 0.6,
    shadowRadius: 24,
    elevation: 24,
  },
});
