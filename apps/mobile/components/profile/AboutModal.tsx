import React from 'react';
import { Modal, View, Text, Pressable, ScrollView, StyleSheet } from 'react-native';
import { ArrowLeft, Shield, Lock, Cpu, Sparkles, Code2, X } from '../icons';

interface AboutModalProps {
  visible: boolean;
  onClose: () => void;
}

export const AboutModal: React.FC<AboutModalProps> = ({ visible, onClose }) => {
  return (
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
              <View className="size-8 rounded-xl bg-violet-500/15 border border-violet-500/30 items-center justify-center">
                <Shield size={17} color="#a78bfa" />
              </View>
              <Text className="text-white text-base font-bold font-sans">
                About Application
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
            className="flex-1 space-y-5"
          >
            {/* App Hero */}
            <View className="items-center text-center py-2">
              <View className="size-16 rounded-3xl bg-gradient-to-tr from-violet-600 to-indigo-600 items-center justify-center shadow-lg border border-violet-400/30 mb-3">
                <Shield size={32} color="#ffffff" />
              </View>
              <Text className="text-white text-lg font-bold font-sans">
                Finance Tracker
              </Text>
              <Text className="text-violet-400 font-mono text-xs mt-0.5">
                v1.0.0 (Release Build 52)
              </Text>
              <Text className="text-slate-400 text-xs font-sans text-center mt-2 leading-relaxed max-w-[280px]">
                Privacy-first personal finance application with zero cloud tracking and zero-knowledge local storage.
              </Text>
            </View>

            {/* System Pillars */}
            <View className="space-y-2">
              <Text className="text-slate-400 text-[11px] font-bold font-sans uppercase tracking-wider px-1">
                System Pillars
              </Text>

              <View className="rounded-2xl bg-slate-900 border border-slate-800 divide-y divide-slate-800/80 overflow-hidden shadow-sm">
                <View className="flex-row items-start space-x-3 p-3.5">
                  <View className="size-8 rounded-xl bg-emerald-500/15 border border-emerald-500/30 items-center justify-center mt-0.5">
                    <Lock size={16} color="#34d399" />
                  </View>
                  <View className="flex-1">
                    <Text className="text-white text-xs font-semibold font-sans">
                      100% Zero-Knowledge
                    </Text>
                    <Text className="text-slate-400 text-[11px] font-sans mt-0.5 leading-relaxed">
                      Financial transactions and balances never leave your device. Encrypted locally with AES-256.
                    </Text>
                  </View>
                </View>

                <View className="flex-row items-start space-x-3 p-3.5">
                  <View className="size-8 rounded-xl bg-violet-500/15 border border-violet-500/30 items-center justify-center mt-0.5">
                    <Cpu size={16} color="#a78bfa" />
                  </View>
                  <View className="flex-1">
                    <Text className="text-white text-xs font-semibold font-sans">
                      Integer Money Engine
                    </Text>
                    <Text className="text-slate-400 text-[11px] font-sans mt-0.5 leading-relaxed">
                      All calculations strictly use 64-bit integer minor units (paise) to completely eliminate floating-point drift.
                    </Text>
                  </View>
                </View>

                <View className="flex-row items-start space-x-3 p-3.5">
                  <View className="size-8 rounded-xl bg-sky-500/15 border border-sky-500/30 items-center justify-center mt-0.5">
                    <Sparkles size={16} color="#38bdf8" />
                  </View>
                  <View className="flex-1">
                    <Text className="text-white text-xs font-semibold font-sans">
                      On-Device SMS Parser
                    </Text>
                    <Text className="text-slate-400 text-[11px] font-sans mt-0.5 leading-relaxed">
                      Fast regex matching for Indian banking transaction SMS with automated category tagging.
                    </Text>
                  </View>
                </View>

                <View className="flex-row items-start space-x-3 p-3.5">
                  <View className="size-8 rounded-xl bg-amber-500/15 border border-amber-500/30 items-center justify-center mt-0.5">
                    <Code2 size={16} color="#fbbf24" />
                  </View>
                  <View className="flex-1">
                    <Text className="text-white text-xs font-semibold font-sans">
                      Open Architecture
                    </Text>
                    <Text className="text-slate-400 text-[11px] font-sans mt-0.5 leading-relaxed">
                      Transparent client codebase built with React Native and Expo SDK 52.
                    </Text>
                  </View>
                </View>
              </View>
            </View>

            {/* Close CTA */}
            <Pressable
              onPress={onClose}
              accessibilityRole="button"
              accessibilityLabel="Close About Modal"
              className="h-11 rounded-xl bg-slate-800 border border-slate-700 items-center justify-center active:scale-95 shadow-sm"
            >
              <Text className="text-slate-200 text-xs font-bold font-sans">
                Close
              </Text>
            </Pressable>
          </ScrollView>
        </View>
      </View>
    </Modal>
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
    maxHeight: '85%',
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
