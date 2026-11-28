import React, { useState } from 'react';
import {
  Modal,
  View,
  Text,
  Pressable,
  ScrollView,
  StyleSheet,
  Linking,
  Platform,
} from 'react-native';
import {
  ShieldCheck,
  Bug,
  ChevronRight,
  X,
  Mail,
  LifeBuoy,
  Info,
  Lock,
  ChevronDown,
} from '../icons';
import { ReportBugDrawer } from './ReportBugDrawer';
import { useTheme } from '../../context/ThemeContext';

interface SupportModalProps {
  visible: boolean;
  onClose: () => void;
}

interface FaqItem {
  id: string;
  question: string;
  answer: string;
  badge?: string;
}

export const SupportModal: React.FC<SupportModalProps> = ({ visible, onClose }) => {
  const { colors } = useTheme();
  const [isReportBugOpen, setIsReportBugOpen] = useState(false);
  const [expandedFaq, setExpandedFaq] = useState<string | null>('faq-1');

  const faqs: FaqItem[] = [
    {
      id: 'faq-1',
      question: 'How does on-device SMS parsing work?',
      badge: 'Automatic',
      answer:
        'When enabled, the app uses an on-device regex engine to detect Indian banking SMS notifications (HDFC, SBI, ICICI, Axis, and UPI). No SMS content or numbers are ever transmitted across any network or cloud server.',
    },
    {
      id: 'faq-2',
      question: 'Can anyone access my ledger records?',
      badge: 'Zero-Knowledge',
      answer:
        'No. Your financial records are secured with Argon2id master key derivation and AES-256-GCM hardware encryption. Only your physical device with biometric authentication or your 6-digit MPIN can decrypt the ledger.',
    },
    {
      id: 'faq-3',
      question: 'How do I backup or transfer my data?',
      badge: 'Encrypted Snapshot',
      answer:
        'Navigate to Profile → Backup Data. You can generate an AES-256 encrypted JSON snapshot file at any time and store it in your personal Google Drive, iCloud, or local flash storage.',
    },
    {
      id: 'faq-4',
      question: 'How do I add custom categories or bank accounts?',
      badge: 'Customizable',
      answer:
        'Go to Profile → Preferences & Management. Under "Categories", tap "+" to create custom expense envelopes with unique icons and colors. Under "Payment Options", configure bank accounts, credit cards, or digital wallets.',
    },
  ];

  const toggleFaq = (id: string) => {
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
            accessibilityLabel="Dismiss Support Modal"
          />

          <View style={[styles.sheetContainer, { backgroundColor: colors.bgCard, borderColor: colors.border }]}>
            {/* Pull Handle */}
            <View style={styles.handleContainer}>
              <View style={[styles.handle, { backgroundColor: colors.borderSubtle }]} />
            </View>

            {/* Header Bar */}
            <View style={{ borderBottomColor: colors.borderDivider }} className="flex-row items-center px-5 pb-3 border-b">
              <View className="flex-row items-center gap-x-3">
                <View className="size-9 rounded-xl bg-teal-500/15 border border-teal-500/30 items-center justify-center">
                  <ShieldCheck size={19} color="#2dd4bf" />
                </View>
                <View>
                  <Text
                    style={{ fontFamily: 'Inter-Bold', color: colors.textPrimary }}
                    className="text-base font-bold"
                  >
                    Support & Guidelines
                  </Text>
                </View>
              </View>
            </View>

            {/* Scrollable Body */}
            <ScrollView
              showsVerticalScrollIndicator={false}
              contentContainerStyle={{ padding: 20, paddingBottom: 32 }}
              className="flex-1 gap-y-4"
            >
              {/* Privacy & Security Banner */}
              <View
                style={{ backgroundColor: colors.bgCardSubtle, borderColor: colors.border }}
                className="p-4 rounded-2xl border"
              >
                <View className="flex-row items-start gap-x-3">
                  <View className="size-8 rounded-xl bg-teal-500/20 items-center justify-center mt-0.5">
                    <ShieldCheck size={16} color="#2dd4bf" />
                  </View>
                  <View className="flex-1">
                    <Text
                      style={{ fontFamily: 'Inter-Bold', color: colors.textPrimary }}
                      className="text-xs font-bold"
                    >
                      Strict Local Device Isolation
                    </Text>
                    <Text
                      style={{ fontFamily: 'Inter-Regular', color: colors.textSecondary }}
                      className="text-[11px] mt-1 leading-relaxed"
                    >
                      Finance Tracker will never ask for your banking credentials, PINs, or cloud logins. All calculations and SMS parsing are conducted 100% on your local processor.
                    </Text>
                  </View>
                </View>
              </View>

              {/* FAQs Section */}
              <View className="gap-y-2">
                <Text
                  style={{ fontFamily: 'Inter-Bold', color: colors.textSecondary }}
                  className="text-[10px] uppercase tracking-wider px-1"
                >
                  Frequently Asked Questions
                </Text>

                <View
                  style={{ backgroundColor: colors.bgApp, borderColor: colors.border }}
                  className="rounded-2xl border divide-y overflow-hidden"
                >
                  {faqs.map((faq) => {
                    const isExpanded = expandedFaq === faq.id;
                    return (
                      <Pressable
                        key={faq.id}
                        onPress={() => toggleFaq(faq.id)}
                        className="p-3.5 active:opacity-80"
                      >
                        <View className="flex-row items-center justify-between">
                          <View className="flex-1 pr-2">
                            <Text
                              style={{ fontFamily: 'Inter-SemiBold', color: colors.textPrimary }}
                              className="text-xs font-semibold"
                            >
                              {faq.question}
                            </Text>
                            {faq.badge && (
                              <View
                                style={{ backgroundColor: colors.bgCardSubtle, borderColor: colors.borderSubtle }}
                                className="self-start mt-1 px-2 py-0.5 rounded-full border"
                              >
                                <Text
                                  style={{ fontFamily: 'Inter-Medium', color: colors.textSecondary }}
                                  className="text-[10px]"
                                >
                                  {faq.badge}
                                </Text>
                              </View>
                            )}
                          </View>

                          <View
                            style={{ backgroundColor: colors.bgCardSubtle }}
                            className={`size-6 rounded-full items-center justify-center transition-transform ${
                              isExpanded ? 'rotate-180' : ''
                            }`}
                          >
                            <ChevronDown size={14} color={colors.textSecondary} />
                          </View>
                        </View>

                        {isExpanded && (
                          <View style={{ borderTopColor: colors.borderDivider }} className="mt-2.5 pt-2 border-t">
                            <Text
                              style={{ fontFamily: 'Inter-Regular', color: colors.textSecondary }}
                              className="text-[11px] leading-relaxed"
                            >
                              {faq.answer}
                            </Text>
                          </View>
                        )}
                      </Pressable>
                    );
                  })}
                </View>
              </View>

              {/* Report Bug Trigger Card */}
              <Pressable
                onPress={() => setIsReportBugOpen(true)}
                accessibilityRole="button"
                accessibilityLabel="Report a Bug or Issue"
                style={{ backgroundColor: colors.bgCardSubtle, borderColor: colors.border }}
                className="p-4 rounded-2xl border flex-row items-center justify-between active:scale-[0.98]"
              >
                <View className="flex-row items-center gap-x-3 flex-1 mr-2">
                  <View className="size-9 rounded-xl bg-amber-500/20 items-center justify-center">
                    <Bug size={18} color="#fbbf24" />
                  </View>
                  <View className="flex-1">
                    <Text
                      style={{ fontFamily: 'Inter-Bold', color: colors.textPrimary }}
                      className="text-xs font-bold"
                    >
                      Report a Bug or Defect
                    </Text>
                    <Text
                      style={{ fontFamily: 'Inter-Regular', color: colors.textSecondary }}
                      className="text-[11px] mt-0.5"
                    >
                      Submit reproducible steps with sanitized logs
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
                style={{ backgroundColor: colors.bgCardSubtle, borderColor: colors.borderSubtle }}
                className="h-11 rounded-xl border flex-row items-center justify-center gap-x-2 active:scale-95"
              >
                <Mail size={15} color={colors.textSecondary} />
                <Text
                  style={{ fontFamily: 'Inter-Bold', color: colors.textPrimary }}
                  className="text-xs font-bold"
                >
                  Email Technical Support
                </Text>
              </Pressable>

              {/* Dismiss CTA */}
              <Pressable
                onPress={onClose}
                accessibilityRole="button"
                accessibilityLabel="Dismiss Support Modal"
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
