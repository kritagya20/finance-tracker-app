import React from 'react';
import {
  Modal,
  View,
  Text,
  Pressable,
  ScrollView,
  StyleSheet,
  Platform,
} from 'react-native';
import {
  ShieldCheck,
  Lock,
  Cpu,
  Sparkles,
  Code2,
  X,
  CheckCircle2,
} from '../icons';
import { useTheme } from '../../context/ThemeContext';

interface AboutModalProps {
  visible: boolean;
  onClose: () => void;
}

export const AboutModal: React.FC<AboutModalProps> = ({ visible, onClose }) => {
  const { colors } = useTheme();

  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      onRequestClose={onClose}
    >
      <View style={styles.backdrop}>
        <Pressable
          style={StyleSheet.absoluteFill}
          onPress={onClose}
          accessibilityRole="button"
          accessibilityLabel="Dismiss About Modal"
        />

        <View style={[styles.sheetContainer, { backgroundColor: colors.bgCard, borderColor: colors.border }]}>
          {/* Pull Handle */}
          <View style={styles.handleContainer}>
            <View style={[styles.handle, { backgroundColor: colors.borderSubtle }]} />
          </View>

          {/* Header Bar */}
          <View style={{ borderBottomColor: colors.borderDivider }} className="flex-row items-center px-5 pb-3 border-b">
            <View className="flex-row items-center gap-x-3">
              <View className="size-9 rounded-xl bg-violet-500/15 border border-violet-500/30 items-center justify-center">
                <ShieldCheck size={19} color="#a78bfa" />
              </View>
              <View>
                <Text
                  style={{ fontFamily: 'Inter-Bold', color: colors.textPrimary }}
                  className="text-base font-bold"
                >
                  About Application
                </Text>
              </View>
            </View>
          </View>

          {/* Scrollable Body */}
          <ScrollView
            showsVerticalScrollIndicator={false}
            contentContainerStyle={{ padding: 20, paddingBottom: 32 }}
            className="flex-1 gap-y-5"
          >
            {/* App Hero Badge */}
            <View className="items-center text-center py-1">
              <View className="size-16 rounded-3xl bg-violet-600/20 border border-violet-500/40 items-center justify-center mb-3">
                <ShieldCheck size={32} color="#a78bfa" />
              </View>

              <Text
                style={{ fontFamily: 'Inter-Bold', color: colors.textPrimary }}
                className="text-lg font-bold"
              >
                Finance Tracker Mobile
              </Text>

              <View className="flex-row items-center gap-x-2 mt-1.5">
                <View className="px-2.5 py-0.5 rounded-full bg-violet-500/15 border border-violet-500/30">
                  <Text
                    style={{ fontFamily: 'JetBrainsMono-Medium' }}
                    className="text-violet-400 text-[11px]"
                  >
                    v1.0.0 (Release 52)
                  </Text>
                </View>
                <View className="flex-row items-center gap-x-1 px-2.5 py-0.5 rounded-full bg-emerald-500/15 border border-emerald-500/30">
                  <View className="size-1.5 rounded-full bg-emerald-400" />
                  <Text
                    style={{ fontFamily: 'Inter-Medium' }}
                    className="text-emerald-400 text-[11px]"
                  >
                    Zero-Knowledge
                  </Text>
                </View>
              </View>

              <Text
                style={{ fontFamily: 'Inter-Regular', color: colors.textSecondary }}
                className="text-xs text-center mt-3 leading-relaxed max-w-[320px]"
              >
                Engineered for strict financial sovereignty. All ledger data, banking SMS parses, and analytics remain strictly encrypted on your physical device.
              </Text>
            </View>

            {/* Core Architectural Pillars */}
            <View className="gap-y-2">
              <Text
                style={{ fontFamily: 'Inter-Bold', color: colors.textSecondary }}
                className="text-[10px] uppercase tracking-wider px-1"
              >
                Cryptographic & Core Foundations
              </Text>

              <View
                style={{ backgroundColor: colors.bgApp, borderColor: colors.border }}
                className="rounded-2xl border divide-y overflow-hidden"
              >
                <View style={{ borderBottomColor: colors.borderDivider }} className="flex-row items-start gap-x-3 p-3.5 border-b">
                  <View className="size-8 rounded-xl bg-emerald-500/15 border border-emerald-500/30 items-center justify-center mt-0.5">
                    <Lock size={15} color="#34d399" />
                  </View>
                  <View className="flex-1">
                    <Text
                      style={{ fontFamily: 'Inter-SemiBold', color: colors.textPrimary }}
                      className="text-xs font-semibold"
                    >
                      On-Device Hardware Enclave
                    </Text>
                    <Text
                      style={{ fontFamily: 'Inter-Regular', color: colors.textSecondary }}
                      className="text-[11px] mt-0.5 leading-relaxed"
                    >
                      Master keys derived via Argon2id. SQLite database protected with AES-256-GCM authenticated cipher. Zero server telemetry.
                    </Text>
                  </View>
                </View>

                <View style={{ borderBottomColor: colors.borderDivider }} className="flex-row items-start gap-x-3 p-3.5 border-b">
                  <View className="size-8 rounded-xl bg-violet-500/15 border border-violet-500/30 items-center justify-center mt-0.5">
                    <Cpu size={15} color="#a78bfa" />
                  </View>
                  <View className="flex-1">
                    <Text
                      style={{ fontFamily: 'Inter-SemiBold', color: colors.textPrimary }}
                      className="text-xs font-semibold"
                    >
                      Paise-Precision Integer Engine
                    </Text>
                    <Text
                      style={{ fontFamily: 'Inter-Regular', color: colors.textSecondary }}
                      className="text-[11px] mt-0.5 leading-relaxed"
                    >
                      Every balance, split, and velocity metric uses 64-bit integer minor currency units, completely eliminating IEEE-754 float drift.
                    </Text>
                  </View>
                </View>

                <View style={{ borderBottomColor: colors.borderDivider }} className="flex-row items-start gap-x-3 p-3.5 border-b">
                  <View className="size-8 rounded-xl bg-sky-500/15 border border-sky-500/30 items-center justify-center mt-0.5">
                    <Sparkles size={15} color="#38bdf8" />
                  </View>
                  <View className="flex-1">
                    <Text
                      style={{ fontFamily: 'Inter-SemiBold', color: colors.textPrimary }}
                      className="text-xs font-semibold"
                    >
                      Local-First Banking SMS Parser
                    </Text>
                    <Text
                      style={{ fontFamily: 'Inter-Regular', color: colors.textSecondary }}
                      className="text-[11px] mt-0.5 leading-relaxed"
                    >
                      Instant regex classification for HDFC, SBI, ICICI, Axis & UPI transactions without transmitting raw messages outside your phone.
                    </Text>
                  </View>
                </View>

                <View className="flex-row items-start gap-x-3 p-3.5">
                  <View className="size-8 rounded-xl bg-amber-500/15 border border-amber-500/30 items-center justify-center mt-0.5">
                    <Code2 size={15} color="#fbbf24" />
                  </View>
                  <View className="flex-1">
                    <Text
                      style={{ fontFamily: 'Inter-SemiBold', color: colors.textPrimary }}
                      className="text-xs font-semibold"
                    >
                      React Native 0.76 & Expo SDK 52
                    </Text>
                    <Text
                      style={{ fontFamily: 'Inter-Regular', color: colors.textSecondary }}
                      className="text-[11px] mt-0.5 leading-relaxed"
                    >
                      New Architecture Fabric renderer, TurboModules, and Hermes bytecode compilation for smooth 60/120 FPS performance.
                    </Text>
                  </View>
                </View>
              </View>
            </View>

            {/* Dismiss CTA */}
            <Pressable
              onPress={onClose}
              accessibilityRole="button"
              accessibilityLabel="Dismiss About Modal"
              style={{ backgroundColor: colors.bgCardSubtle, borderColor: colors.borderSubtle }}
              className="h-12 rounded-2xl border items-center justify-center active:scale-[0.98]"
            >
              <Text
                style={{ fontFamily: 'Inter-Bold', color: colors.textPrimary }}
                className="text-sm font-bold"
              >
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
    justifyContent: 'flex-end',
    alignItems: 'center',
    width: '100%',
  },
  sheetContainer: {
    width: '100%',
    maxWidth: 500,
    maxHeight: '90%',
    backgroundColor: '#0f172a', // Slate-900 elevated surface
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    borderTopWidth: 1,
    borderLeftWidth: 1,
    borderRightWidth: 1,
    borderColor: '#1e293b', // Slate-800
    overflow: 'hidden',
    ...Platform.select({
      ios: {
        shadowColor: '#000000',
        shadowOffset: { width: 0, height: -8 },
        shadowOpacity: 0.5,
        shadowRadius: 20,
      },
      android: {
        elevation: 24,
      },
      web: {
        boxShadow: '0 -8px 24px rgba(0, 0, 0, 0.6)',
      },
    }),
  },
  handleContainer: {
    paddingVertical: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  handle: {
    width: 36,
    height: 4,
    borderRadius: 2,
    backgroundColor: '#334155', // Slate-700
  },
});
