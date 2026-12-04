import React from 'react';
import {
  Modal,
  View,
  Text,
  Pressable,
  ScrollView,
  StyleSheet,
  Linking,
  Platform,
  TouchableOpacity,
} from 'react-native';
import * as Haptics from 'expo-haptics';
import {
  ShieldCheck,
  Lock,
  Sparkles,
  Globe,
  Mail,
  User,
  Briefcase,
  ArrowUpRight,
  CheckCircle2,
} from '../icons';
import { useTheme } from '../../context/ThemeContext';
import { commonDrawerStyles } from '../ui/DrawerShell';

interface AboutModalProps {
  visible: boolean;
  onClose: () => void;
}

export const AboutModal: React.FC<AboutModalProps> = ({ visible, onClose }) => {
  const { colors, isDark } = useTheme();

  const handleOpenLink = (url: string) => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    Linking.openURL(url).catch(() => {});
  };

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
              <View
                style={{
                  backgroundColor: colors.primaryBg,
                  borderColor: colors.primaryBorder,
                }}
                className="size-9 rounded-2xl border items-center justify-center"
              >
                <ShieldCheck size={19} color={colors.primaryLight} />
              </View>
              <View>
                <Text
                  style={{ fontFamily: 'Inter-Bold', color: colors.textPrimary }}
                  className="text-base font-bold"
                >
                  About & Developer
                </Text>
                <Text
                  style={{ fontFamily: 'Inter-Regular', color: colors.textSecondary }}
                  className="text-xs mt-0.5"
                >
                  Application mission and creator details
                </Text>
              </View>
            </View>
          </View>

          {/* Scrollable Body */}
          <ScrollView
            showsVerticalScrollIndicator={false}
            contentContainerStyle={{ padding: 20, paddingBottom: 36, gap: 20 }}
            className="flex-1"
          >
            {/* App Hero Badge */}
            <View className="items-center text-center py-1">
              <View
                style={{
                  backgroundColor: colors.primaryBg,
                  borderColor: colors.primaryBorder,
                }}
                className="size-16 rounded-3xl border items-center justify-center mb-3 shadow-lg shadow-violet-500/20"
              >
                <ShieldCheck size={32} color={colors.primaryLight} />
              </View>

              <Text
                style={{ fontFamily: 'Inter-Bold', color: colors.textPrimary }}
                className="text-lg font-bold"
              >
                Finance Tracker
              </Text>

              <View className="flex-row items-center gap-x-2 mt-2">
                <View
                  style={{
                    backgroundColor: colors.primaryBg,
                    borderColor: colors.primaryBorder,
                  }}
                  className="px-2.5 py-0.5 rounded-full border"
                >
                  <Text
                    style={{ fontFamily: 'JetBrainsMono-Medium', color: colors.primaryLight }}
                    className="text-[11px]"
                  >
                    v1.0.0 (Release 52)
                  </Text>
                </View>
                <View className="flex-row items-center gap-x-1.5 px-2.5 py-0.5 rounded-full bg-emerald-500/15 border border-emerald-500/30">
                  <View className="size-1.5 rounded-full bg-emerald-400" />
                  <Text
                    style={{ fontFamily: 'Inter-Medium' }}
                    className="text-emerald-400 text-[11px]"
                  >
                    100% Private & Local
                  </Text>
                </View>
              </View>

              <Text
                style={{ fontFamily: 'Inter-Regular', color: colors.textSecondary }}
                className="text-xs text-center mt-3 leading-relaxed max-w-[320px]"
              >
                Built for complete financial sovereignty. Track income, expenses, and account balances seamlessly on your device without third-party bank connections.
              </Text>
            </View>

            {/* Developer Profile Section (Extracted from https://kritagya20.github.io/portfolio-website-react/) */}
            <View className="gap-y-2.5">
              <Text
                style={{ fontFamily: 'Inter-Bold', color: colors.textSecondary }}
                className="text-[10px] uppercase tracking-wider px-1 font-bold"
              >
                About the Developer
              </Text>

              <View
                style={{ backgroundColor: colors.bgCardSubtle, borderColor: colors.border }}
                className="p-4 rounded-3xl border gap-y-3.5"
              >
                {/* Developer Info Row */}
                <View className="flex-row items-center gap-x-3.5">
                  <View
                    style={{
                      backgroundColor: isDark ? 'rgba(124, 58, 237, 0.2)' : '#ede9fe',
                      borderColor: isDark ? 'rgba(139, 92, 246, 0.35)' : '#c4b5fd',
                    }}
                    className="size-12 rounded-2xl border items-center justify-center shadow-sm"
                  >
                    <Text
                      style={{
                        color: isDark ? '#c4b5fd' : '#5b21b6',
                        fontFamily: 'Inter-Bold',
                      }}
                      className="font-bold text-base"
                    >
                      KC
                    </Text>
                  </View>
                  <View className="flex-1">
                    <Text
                      style={{ color: colors.textPrimary }}
                      className="text-sm font-bold font-sans"
                    >
                      Kritagya Singh Chouhan
                    </Text>
                    <Text
                      style={{ color: colors.primaryLight }}
                      className="text-xs font-semibold font-sans mt-0.5"
                    >
                      Software Engineer
                    </Text>
                    <Text
                      style={{ color: colors.textSecondary }}
                      className="text-[11px] font-sans mt-0.5"
                    >
                      Backend Systems & Reliability • India
                    </Text>
                  </View>
                </View>

                {/* Social & Portfolio Links Grid */}
                <View className="flex-row flex-wrap gap-2 pt-1">
                  <TouchableOpacity
                    onPress={() => handleOpenLink('https://kritagya20.github.io/portfolio-website-react/')}
                    activeOpacity={0.8}
                    style={{
                      backgroundColor: colors.bgApp,
                      borderColor: colors.border,
                    }}
                    className="flex-1 min-w-[130px] p-2.5 rounded-xl border flex-row items-center justify-between"
                  >
                    <View className="flex-row items-center gap-x-2">
                      <Globe size={15} color="#8b5cf6" />
                      <Text style={{ color: colors.textPrimary }} className="text-xs font-semibold font-sans">
                        Portfolio
                      </Text>
                    </View>
                    <ArrowUpRight size={13} color={colors.textSecondary} />
                  </TouchableOpacity>

                  <TouchableOpacity
                    onPress={() => handleOpenLink('https://github.com/kritagya20')}
                    activeOpacity={0.8}
                    style={{
                      backgroundColor: colors.bgApp,
                      borderColor: colors.border,
                    }}
                    className="flex-1 min-w-[130px] p-2.5 rounded-xl border flex-row items-center justify-between"
                  >
                    <View className="flex-row items-center gap-x-2">
                      <Briefcase size={15} color="#38bdf8" />
                      <Text style={{ color: colors.textPrimary }} className="text-xs font-semibold font-sans">
                        GitHub
                      </Text>
                    </View>
                    <ArrowUpRight size={13} color={colors.textSecondary} />
                  </TouchableOpacity>

                  <TouchableOpacity
                    onPress={() => handleOpenLink('https://www.linkedin.com/in/kritagyachouhan/')}
                    activeOpacity={0.8}
                    style={{
                      backgroundColor: colors.bgApp,
                      borderColor: colors.border,
                    }}
                    className="flex-1 min-w-[130px] p-2.5 rounded-xl border flex-row items-center justify-between"
                  >
                    <View className="flex-row items-center gap-x-2">
                      <User size={15} color="#34d399" />
                      <Text style={{ color: colors.textPrimary }} className="text-xs font-semibold font-sans">
                        LinkedIn
                      </Text>
                    </View>
                    <ArrowUpRight size={13} color={colors.textSecondary} />
                  </TouchableOpacity>

                  <TouchableOpacity
                    onPress={() => handleOpenLink('mailto:kritagya2022@gmail.com')}
                    activeOpacity={0.8}
                    style={{
                      backgroundColor: colors.bgApp,
                      borderColor: colors.border,
                    }}
                    className="flex-1 min-w-[130px] p-2.5 rounded-xl border flex-row items-center justify-between"
                  >
                    <View className="flex-row items-center gap-x-2">
                      <Mail size={15} color="#f43f5e" />
                      <Text style={{ color: colors.textPrimary }} className="text-xs font-semibold font-sans">
                        Email
                      </Text>
                    </View>
                    <ArrowUpRight size={13} color={colors.textSecondary} />
                  </TouchableOpacity>
                </View>
              </View>
            </View>

            {/* Core Privacy & Feature Highlights (Zero Technical Jargon) */}
            <View className="gap-y-2.5">
              <Text
                style={{ fontFamily: 'Inter-Bold', color: colors.textSecondary }}
                className="text-[10px] uppercase tracking-wider px-1 font-bold"
              >
                Privacy & Capabilities
              </Text>

              <View
                style={{ backgroundColor: colors.bgCardSubtle, borderColor: colors.border }}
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
                      On-Device Privacy
                    </Text>
                    <Text
                      style={{ fontFamily: 'Inter-Regular', color: colors.textSecondary }}
                      className="text-[11px] mt-0.5 leading-relaxed"
                    >
                      All transaction ledgers and account balances stay strictly stored on your personal device.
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
                      Smart Bank SMS Parsing
                    </Text>
                    <Text
                      style={{ fontFamily: 'Inter-Regular', color: colors.textSecondary }}
                      className="text-[11px] mt-0.5 leading-relaxed"
                    >
                      Effortlessly logs expenses and income from your bank alerts with zero cloud sharing.
                    </Text>
                  </View>
                </View>

                <View className="flex-row items-start gap-x-3 p-3.5">
                  <View
                    style={{ backgroundColor: colors.primaryBg, borderColor: colors.primaryBorder }}
                    className="size-8 rounded-xl border items-center justify-center mt-0.5"
                  >
                    <CheckCircle2 size={15} color={colors.primaryLight} />
                  </View>
                  <View className="flex-1">
                    <Text
                      style={{ fontFamily: 'Inter-SemiBold', color: colors.textPrimary }}
                      className="text-xs font-semibold"
                    >
                      Visual Analytics & Insights
                    </Text>
                    <Text
                      style={{ fontFamily: 'Inter-Regular', color: colors.textSecondary }}
                      className="text-[11px] mt-0.5 leading-relaxed"
                    >
                      Dynamic spending velocity curves, category budget envelopes, and cash-flow trajectories.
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
              style={{ backgroundColor: colors.primary }}
              className="h-12 rounded-2xl items-center justify-center active:scale-[0.98] shadow-md shadow-violet-600/30"
            >
              <Text
                style={{ fontFamily: 'Inter-Bold', color: '#ffffff' }}
                className="text-sm font-bold font-sans"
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
  backdrop: commonDrawerStyles.backdrop,
  sheetContainer: {
    ...commonDrawerStyles.sheetContainer,
    maxHeight: '92%',
    flexDirection: 'column',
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
    backgroundColor: '#334155',
  },
});
