import React, { useState } from 'react';
import {
  View,
  Text,
  SafeAreaView,
  Pressable,
  ScrollView,
  ActivityIndicator,
  Modal,
  StyleSheet,
  Platform,
} from 'react-native';
import { useRouter } from 'expo-router';
import * as Haptics from 'expo-haptics';
import { Key, ShieldAlert, Trash2, ChevronRight, X } from '../../../components/icons';
import { MpinInput } from '../../../components/ui/MpinInput';
import { ChangeMpinDrawer } from '../../../components/profile/ChangeMpinDrawer';
import { useTheme } from '../../../context/ThemeContext';
import { AuthService } from '@/services/AuthService';
import { ApiError } from '@/lib/apiClient';
import { COPY } from '@/constants/copy';

export default function SecurityScreen() {
  const router = useRouter();
  const { colors, isDark } = useTheme();

  const [isMpinDrawerOpen, setIsMpinDrawerOpen] = useState(false);
  const [isDeleteDrawerOpen, setIsDeleteDrawerOpen] = useState(false);
  const [deleteMpin, setDeleteMpin] = useState('');
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [isDeletingSubmitting, setIsDeletingSubmitting] = useState(false);

  const closeDeleteDrawer = () => {
    setIsDeleteDrawerOpen(false);
    setDeleteMpin('');
    setDeleteError(null);
    setIsDeletingSubmitting(false);
  };

  const handleDeleteAccount = async () => {
    if (deleteMpin.length !== 6 || isDeletingSubmitting) return;
    setDeleteError(null);
    setIsDeletingSubmitting(true);
    try {
      await AuthService.deleteAccount(deleteMpin);
      closeDeleteDrawer();
      router.replace('/(auth)');
    } catch (err: any) {
      setDeleteError(
        err instanceof ApiError
          ? err.message
          : COPY.profile.security.deleteFailedFallback
      );
    } finally {
      setIsDeletingSubmitting(false);
    }
  };

  const canConfirmDelete = deleteMpin.length === 6 && !isDeletingSubmitting;

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.bgApp }}>
      <View style={{ flex: 1, width: '100%', maxWidth: 500, alignSelf: 'center' }}>
        {/* Clean Header without Back Icon */}
        <View
          style={{ borderBottomColor: colors.borderDivider, backgroundColor: colors.bgApp }}
          className="px-4 py-3 border-b"
        >
          <Text style={{ color: colors.textPrimary }} className="text-lg font-bold font-sans">
            {COPY.profile.security.title}
          </Text>
          <Text style={{ color: colors.textSecondary }} className="text-xs font-sans mt-0.5">
            {COPY.profile.security.subtitle}
          </Text>
        </View>

        <ScrollView
          showsVerticalScrollIndicator={false}
          contentContainerStyle={{ padding: 16, gap: 20, paddingBottom: 40 }}
        >
          {/* Credentials Section */}
          <View className="gap-y-2">
            <Text
              style={{ color: colors.textMuted }}
              className="text-[11px] font-bold font-sans uppercase tracking-wider px-1"
            >
              {COPY.profile.security.passcodeSection}
            </Text>

            <View
              style={{ backgroundColor: colors.bgCard, borderColor: colors.border }}
              className="rounded-2xl border overflow-hidden"
            >
              <Pressable
                onPress={() => {
                  Haptics.selectionAsync().catch(() => {});
                  setIsMpinDrawerOpen(true);
                }}
                accessibilityRole="button"
                accessibilityLabel={COPY.profile.security.changeMpinTitle}
                style={({ pressed }) => ({
                  backgroundColor: pressed
                    ? isDark
                      ? 'rgba(255, 255, 255, 0.04)'
                      : 'rgba(0, 0, 0, 0.03)'
                    : 'transparent',
                })}
                className="p-4 flex-row items-center justify-between"
              >
                <View className="flex-row items-center gap-x-3.5 flex-1 mr-3">
                  <View
                    style={{
                      backgroundColor: colors.primaryBg,
                      borderColor: colors.primaryBorder,
                    }}
                    className="size-10 rounded-2xl border items-center justify-center"
                  >
                    <Key size={19} color={colors.primaryLight} />
                  </View>
                  <View className="flex-1">
                    <Text style={{ color: colors.textPrimary }} className="text-sm font-semibold font-sans">
                      {COPY.profile.security.changeMpinTitle}
                    </Text>
                    <Text style={{ color: colors.textSecondary }} className="text-xs font-sans mt-0.5">
                      {COPY.profile.security.changeMpinSubtitle}
                    </Text>
                  </View>
                </View>
                <ChevronRight size={16} color={colors.textMuted} />
              </Pressable>
            </View>
          </View>

          {/* Danger Zone Section */}
          <View className="gap-y-2">
            <Text
              style={{ color: colors.expense }}
              className="text-[11px] font-bold font-sans uppercase tracking-wider px-1"
            >
              {COPY.profile.security.dangerSection}
            </Text>

            <View
              style={{
                backgroundColor: colors.bgCard,
                borderColor: colors.expenseBorder,
              }}
              className="rounded-2xl border overflow-hidden"
            >
              <Pressable
                onPress={() => {
                  Haptics.selectionAsync().catch(() => {});
                  setDeleteMpin('');
                  setDeleteError(null);
                  setIsDeleteDrawerOpen(true);
                }}
                accessibilityRole="button"
                accessibilityLabel={COPY.profile.security.deleteAccountA11y}
                style={({ pressed }) => ({
                  backgroundColor: pressed
                    ? isDark
                      ? 'rgba(244, 63, 94, 0.08)'
                      : 'rgba(244, 63, 94, 0.05)'
                    : 'transparent',
                })}
                className="p-4 flex-row items-center justify-between"
              >
                <View className="flex-row items-center gap-x-3.5 flex-1 mr-3">
                  <View
                    style={{
                      backgroundColor: colors.expenseBg,
                      borderColor: colors.expenseBorder,
                    }}
                    className="size-10 rounded-2xl border items-center justify-center"
                  >
                    <Trash2 size={19} color={colors.expense} />
                  </View>
                  <View className="flex-1">
                    <Text style={{ color: colors.expense }} className="text-sm font-semibold font-sans">
                      {COPY.profile.security.deleteAccountTitle}
                    </Text>
                    <Text style={{ color: colors.textSecondary }} className="text-xs font-sans mt-0.5">
                      {COPY.profile.security.deleteAccountSubtitle}
                    </Text>
                  </View>
                </View>
                <ChevronRight size={16} color={colors.textMuted} />
              </Pressable>
            </View>
          </View>
        </ScrollView>
      </View>

      {/* Change 6-Digit MPIN Wizard Drawer */}
      <ChangeMpinDrawer
        visible={isMpinDrawerOpen}
        onClose={() => setIsMpinDrawerOpen(false)}
        onSuccess={() => {
          setIsMpinDrawerOpen(false);
          router.replace('/(auth)');
        }}
      />

      {/* Delete Account Confirmation Centered Modal */}
      <Modal
        visible={isDeleteDrawerOpen}
        transparent
        animationType="fade"
        presentationStyle="overFullScreen"
        statusBarTranslucent
        onRequestClose={() => {
          if (!isDeletingSubmitting) closeDeleteDrawer();
        }}
      >
        <View style={styles.confirmBackdrop}>
          <Pressable
            style={StyleSheet.absoluteFill}
            onPress={() => {
              if (!isDeletingSubmitting) closeDeleteDrawer();
            }}
          />
          <View
            style={[
              styles.confirmCard,
              { backgroundColor: colors.bgCard, borderColor: colors.border },
            ]}
          >
            <View className="flex-row items-start justify-between gap-x-3 mb-4">
              <View className="flex-row items-center gap-x-3 flex-1">
                <View
                  style={{
                    backgroundColor: colors.expenseBg,
                    borderColor: colors.expenseBorder,
                  }}
                  className="size-10 rounded-2xl border items-center justify-center flex-shrink-0"
                >
                  <ShieldAlert size={20} color={colors.expense} />
                </View>
                <View className="flex-1">
                  <Text style={{ color: colors.textPrimary }} className="text-base font-bold font-sans">
                    {COPY.profile.security.deleteAccountTitle}
                  </Text>
                  <Text style={{ color: colors.textSecondary }} className="text-[11px] font-sans mt-0.5">
                    {COPY.profile.security.deleteModalSubtitle}
                  </Text>
                </View>
              </View>
              <Pressable
                onPress={closeDeleteDrawer}
                disabled={isDeletingSubmitting}
                hitSlop={8}
                className="p-1"
                accessibilityRole="button"
                accessibilityLabel={COPY.profile.security.closeDeleteModalA11y}
              >
                <X size={18} color={colors.textMuted} />
              </Pressable>
            </View>

            <View
              style={{
                backgroundColor: colors.expenseBg,
                borderColor: colors.expenseBorder,
              }}
              className="p-3.5 rounded-2xl border mb-4"
            >
              <Text style={{ color: colors.textPrimary }} className="text-xs font-sans leading-relaxed">
                {COPY.profile.security.deleteModalWarning}
              </Text>
            </View>

            <View className="items-center py-1 mb-5">
              <Text style={{ color: colors.textSecondary }} className="text-xs font-medium font-sans mb-3">
                {COPY.profile.security.enterMpinPrompt}
              </Text>
              <MpinInput
                length={6}
                value={deleteMpin}
                hasError={Boolean(deleteError)}
                onChange={(val) => {
                  setDeleteMpin(val);
                  if (deleteError) setDeleteError(null);
                }}
              />
              {deleteError ? (
                <Text style={{ color: colors.expense }} className="text-xs font-sans text-center mt-2">
                  {deleteError}
                </Text>
              ) : null}
            </View>

            <View className="flex-row gap-x-2.5">
              <Pressable
                onPress={closeDeleteDrawer}
                disabled={isDeletingSubmitting}
                style={{ backgroundColor: colors.bgCardSubtle, borderColor: colors.border }}
                className="flex-1 h-11 rounded-xl border items-center justify-center active:opacity-80"
              >
                <Text style={{ color: colors.textSecondary }} className="text-xs font-semibold font-sans">
                  {COPY.common.actions.cancel}
                </Text>
              </Pressable>
              <Pressable
                onPress={handleDeleteAccount}
                disabled={!canConfirmDelete}
                style={{
                  backgroundColor: colors.expense,
                  opacity: canConfirmDelete ? 1 : 0.45,
                }}
                className="flex-[2] h-11 rounded-xl items-center justify-center active:scale-[0.98]"
                accessibilityRole="button"
                accessibilityLabel={COPY.profile.security.confirmDeleteA11y}
              >
                {isDeletingSubmitting ? (
                  <ActivityIndicator size="small" color="#ffffff" />
                ) : (
                  <Text className="text-white text-xs font-bold font-sans">
                    {COPY.profile.security.confirmDeleteCta}
                  </Text>
                )}
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  confirmBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.78)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 16,
    zIndex: 9999,
    elevation: 24,
  },
  confirmCard: {
    width: '100%',
    maxWidth: 400,
    borderRadius: 24,
    borderWidth: 1,
    padding: 20,
    ...Platform.select({
      ios: {
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 14 },
        shadowOpacity: 0.45,
        shadowRadius: 28,
      },
      android: {
        elevation: 24,
      },
      web: {
        boxShadow: '0 24px 48px rgba(0, 0, 0, 0.45)',
      },
    }),
  },
});
