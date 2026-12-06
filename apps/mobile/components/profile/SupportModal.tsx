import React, { useState } from 'react';
import {
  Modal,
  View,
  Text,
  Pressable,
  ScrollView,
  StyleSheet,
  Linking,
  LayoutAnimation,
  Platform,
  UIManager,
} from 'react-native';
import * as Haptics from 'expo-haptics';
import {
  LifeBuoy,
  ShieldCheck,
  Bug,
  ChevronRight,
  ChevronDown,
  Mail,
  ArrowUpRight,
} from '../icons';
import { ReportBugDrawer } from './ReportBugDrawer';
import { useTheme } from '../../context/ThemeContext';
import { useReferenceData } from '../../context/ReferenceDataContext';
import { commonDrawerStyles } from '../ui/DrawerShell';
import { COPY } from '@/constants/copy';

if (Platform.OS === 'android' && UIManager.setLayoutAnimationEnabledExperimental) {
  UIManager.setLayoutAnimationEnabledExperimental(true);
}

interface SupportModalProps {
  visible: boolean;
  onClose: () => void;
}

export const SupportModal: React.FC<SupportModalProps> = ({ visible, onClose }) => {
  const { colors, isDark } = useTheme();
  const { getFaqs, getAppMeta } = useReferenceData();
  const faqs = getFaqs();
  const supportEmail = getAppMeta().supportEmail;
  const [isReportBugOpen, setIsReportBugOpen] = useState(false);
  const [expandedFaq, setExpandedFaq] = useState<string | null>(null);

  const toggleFaq = (id: string) => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
    setExpandedFaq(expandedFaq === id ? null : id);
  };

  return (
    <>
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
          accessibilityLabel={COPY.profile.supportModal.dismissA11y}
        />

        <View style={[styles.sheetContainer, { backgroundColor: colors.bgCard, borderColor: colors.border }]}>
          {/* Pull Handle */}
          <View style={styles.handleContainer}>
            <View style={[styles.handle, { backgroundColor: colors.borderSubtle }]} />
          </View>

          {/* Header Bar */}
          <View
            style={{ borderBottomColor: colors.borderDivider }}
            className="flex-row items-center px-5 pb-3.5 border-b"
          >
            <View className="flex-row items-center gap-x-3">
              <View className="size-10 rounded-2xl bg-indigo-500/15 border border-indigo-500/30 items-center justify-center">
                <LifeBuoy size={20} color="#818cf8" />
              </View>
              <View>
                <Text
                  style={{ fontFamily: 'Inter-Bold', color: colors.textPrimary }}
                  className="text-base font-bold font-sans"
                >
                  {COPY.profile.supportModal.title}
                </Text>
                <Text
                  style={{ fontFamily: 'Inter-Regular', color: colors.textSecondary }}
                  className="text-xs font-sans mt-0.5"
                >
                  {COPY.profile.supportModal.subtitle}
                </Text>
                </View>
              </View>
            </View>

            {/* Scrollable Body */}
            <ScrollView
              showsVerticalScrollIndicator={false}
              contentContainerStyle={{ padding: 20, paddingBottom: 36, gap: 18 }}
              className="flex-1"
            >
              {/* Privacy & Security Banner */}
              <View
                style={{
                  backgroundColor: isDark ? 'rgba(52, 211, 153, 0.08)' : '#f0fdf4',
                  borderColor: isDark ? 'rgba(52, 211, 153, 0.22)' : '#bbf7d0',
                }}
                className="p-4 rounded-3xl border"
              >
                <View className="flex-row items-start gap-x-3.5">
                  <View className="size-10 rounded-2xl bg-emerald-500/15 border border-emerald-500/30 items-center justify-center mt-0.5">
                    <ShieldCheck size={20} color="#34d399" />
                  </View>
                  <View className="flex-1">
                    <Text
                      style={{ fontFamily: 'Inter-Bold', color: colors.textPrimary }}
                      className="text-xs font-bold font-sans"
                    >
                      {COPY.profile.supportModal.bannerTitle}
                    </Text>
                    <Text
                      style={{ fontFamily: 'Inter-Regular', color: colors.textSecondary }}
                      className="text-[11px] font-sans mt-1 leading-relaxed"
                    >
                      {COPY.profile.supportModal.bannerBody}
                    </Text>
                  </View>
                </View>
              </View>

              {/* FAQs Section */}
              <View className="gap-y-2">
                <Text
                  style={{ fontFamily: 'Inter-Bold', color: colors.textSecondary }}
                  className="text-[10px] uppercase tracking-wider px-1 font-bold"
                >
                  {COPY.profile.supportModal.faqSection}
                </Text>

                <View
                  style={{ backgroundColor: colors.bgApp, borderColor: colors.border }}
                  className="rounded-3xl border overflow-hidden"
                >
                  {faqs.map((faq, index) => {
                    const isExpanded = expandedFaq === faq.id;
                    const isLast = index === faqs.length - 1;
                    return (
                      <View
                        key={faq.id}
                        style={{
                          borderBottomColor: colors.borderDivider,
                          borderBottomWidth: isLast ? 0 : 1,
                        }}
                      >
                        <Pressable
                          onPress={() => toggleFaq(faq.id)}
                          accessibilityRole="button"
                          accessibilityState={{ expanded: isExpanded }}
                          accessibilityLabel={faq.title}
                          className="p-4 flex-row items-center justify-between active:opacity-75"
                        >
                          <Text
                            style={{
                              fontFamily: 'Inter-SemiBold',
                              color: colors.textPrimary,
                            }}
                            className="text-xs font-sans flex-1 pr-3 leading-5"
                          >
                            {faq.title}
                          </Text>

                          <View
                            style={{
                              backgroundColor: colors.bgCardSubtle,
                            }}
                            className="size-7 rounded-full items-center justify-center"
                          >
                            <ChevronDown
                              size={14}
                              color={colors.textSecondary}
                              style={isExpanded ? { transform: [{ rotate: '180deg' }] } : undefined}
                            />
                          </View>
                        </Pressable>

                        {isExpanded && (
                          <View
                            style={{ borderTopColor: colors.borderDivider }}
                            className="px-4 pb-4 pt-1"
                          >
                            <Text
                              style={{ fontFamily: 'Inter-Regular', color: colors.textSecondary }}
                              className="text-xs font-sans leading-relaxed"
                            >
                              {faq.body}
                            </Text>
                          </View>
                        )}
                      </View>
                    );
                  })}
                </View>
              </View>

              {/* Support Actions Section */}
              <View className="gap-y-2">
                <Text
                  style={{ fontFamily: 'Inter-Bold', color: colors.textSecondary }}
                  className="text-[10px] uppercase tracking-wider px-1 font-bold"
                >
                  {COPY.profile.supportModal.helpSection}
                </Text>

                <View
                  style={{ backgroundColor: colors.bgApp, borderColor: colors.border }}
                  className="rounded-3xl border overflow-hidden"
                >
                  {/* Report Bug / Issue Row */}
                  <Pressable
                    onPress={() => {
                      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
                      setIsReportBugOpen(true);
                    }}
                    accessibilityRole="button"
                    accessibilityLabel={COPY.profile.supportModal.reportBugTitle}
                    style={{ borderBottomColor: colors.borderDivider, borderBottomWidth: 1 }}
                    className="p-4 flex-row items-center justify-between active:opacity-75"
                  >
                    <View className="flex-row items-center gap-x-3.5 flex-1 mr-2">
                      <View className="size-10 rounded-2xl bg-amber-500/15 border border-amber-500/30 items-center justify-center">
                        <Bug size={18} color="#fbbf24" />
                      </View>
                      <View className="flex-1">
                        <Text
                          style={{ fontFamily: 'Inter-Bold', color: colors.textPrimary }}
                          className="text-xs font-bold font-sans"
                        >
                          {COPY.profile.supportModal.reportBugTitle}
                        </Text>
                        <Text
                          style={{ fontFamily: 'Inter-Regular', color: colors.textSecondary }}
                          className="text-[11px] font-sans mt-0.5"
                        >
                          {COPY.profile.supportModal.reportBugSubtitle}
                        </Text>
                      </View>
                    </View>
                    <ChevronRight size={16} color={colors.textMuted} />
                  </Pressable>

                  {/* Email Support Row */}
                  {!!supportEmail && (
                  <Pressable
                    onPress={() => {
                      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
                      Linking.openURL(`mailto:${supportEmail}?subject=Finance%20Tracker%20Support`).catch(() => {});
                    }}
                    accessibilityRole="button"
                    accessibilityLabel={COPY.profile.supportModal.emailSupportA11y}
                    className="p-4 flex-row items-center justify-between active:opacity-75"
                  >
                    <View className="flex-row items-center gap-x-3.5 flex-1 mr-2">
                      <View className="size-10 rounded-2xl bg-indigo-500/15 border border-indigo-500/30 items-center justify-center">
                        <Mail size={18} color="#818cf8" />
                      </View>
                      <View className="flex-1">
                        <Text
                          style={{ fontFamily: 'Inter-Bold', color: colors.textPrimary }}
                          className="text-xs font-bold font-sans"
                        >
                          {COPY.profile.supportModal.emailSupportTitle}
                        </Text>
                      </View>
                    </View>
                    <ArrowUpRight size={16} color={colors.textMuted} />
                  </Pressable>
                  )}
                </View>
              </View>

              {/* Dismiss CTA */}
              <Pressable
                onPress={() => {
                  Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
                  onClose();
                }}
                accessibilityRole="button"
                accessibilityLabel={COPY.profile.supportModal.dismissA11y}
                style={{ backgroundColor: colors.primary }}
                className="h-12 rounded-2xl items-center justify-center active:scale-[0.98] shadow-md shadow-violet-600/30 mt-1"
              >
                <Text
                  style={{ fontFamily: 'Inter-Bold', color: '#ffffff' }}
                  className="text-sm font-bold font-sans"
                >
                  {COPY.common.actions.close}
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

const styles = commonDrawerStyles;
