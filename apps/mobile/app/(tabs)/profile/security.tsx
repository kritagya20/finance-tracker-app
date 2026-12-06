import React, { useState } from 'react';
import {
  View,
  Text,
  SafeAreaView,
  Pressable,
  ScrollView,
  ActivityIndicator,
} from 'react-native';
import { useRouter } from 'expo-router';
import * as Haptics from 'expo-haptics';
import { Key, ShieldAlert, Trash2, ChevronRight } from '../../../components/icons';
import { MpinInput } from '../../../components/ui/MpinInput';
import { DrawerShell } from '../../../components/ui/DrawerShell';
import { DrawerHeader } from '../../../components/ui/DrawerHeader';
import { ChangeMpinDrawer } from '../../../components/profile/ChangeMpinDrawer';
import { useTheme } from '../../../context/ThemeContext';
import { AuthService } from '@/services/AuthService';
import { ApiError } from '@/lib/apiClient';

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
          : 'Unable to delete account. Verify your MPIN and retry.'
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
            Security & Privacy
          </Text>
          <Text style={{ color: colors.textSecondary }} className="text-xs font-sans mt-0.5">
            6-digit MPIN management & account removal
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
              Passcode & Access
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
                accessibilityLabel="Change 6-Digit MPIN"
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
                      Change 6-Digit MPIN
                    </Text>
                    <Text style={{ color: colors.textSecondary }} className="text-xs font-sans mt-0.5">
                      Update your personal security PIN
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
              Danger Zone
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
                accessibilityLabel="Delete Account Permanently"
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
                      Delete Account & Data
                    </Text>
                    <Text style={{ color: colors.textSecondary }} className="text-xs font-sans mt-0.5">
                      Permanently erase your user profile, ledger, and tokens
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

      {/* Delete Account Confirmation Drawer */}
      <DrawerShell
        visible={isDeleteDrawerOpen}
        onClose={closeDeleteDrawer}
        header={
          <DrawerHeader
            title="Delete Account & Data"
            subtitle="Permanent action • Cannot be undone"
            onClose={closeDeleteDrawer}
          />
        }
        footer={
          <View className="flex-row gap-x-2.5">
            <Pressable
              onPress={closeDeleteDrawer}
              disabled={isDeletingSubmitting}
              style={{ backgroundColor: colors.bgCardSubtle, borderColor: colors.border }}
              className="flex-1 h-11 rounded-xl border items-center justify-center active:opacity-80"
            >
              <Text style={{ color: colors.textSecondary }} className="text-xs font-semibold font-sans">
                Cancel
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
              accessibilityLabel="Confirm Permanent Account Deletion"
            >
              {isDeletingSubmitting ? (
                <ActivityIndicator size="small" color="#ffffff" />
              ) : (
                <Text className="text-white text-xs font-bold font-sans">
                  Permanently Delete Account
                </Text>
              )}
            </Pressable>
          </View>
        }
      >
        <View className="gap-y-4 py-1">
          <View
            style={{
              backgroundColor: colors.expenseBg,
              borderColor: colors.expenseBorder,
            }}
            className="p-3.5 rounded-2xl border flex-row items-start gap-x-2.5"
          >
            <ShieldAlert size={18} color={colors.expense} style={{ marginTop: 1 }} />
            <Text style={{ color: colors.textPrimary }} className="text-xs font-sans flex-1 leading-relaxed">
              This will permanently erase your profile, transactions, split ledgers, and active sessions from this device and server.
            </Text>
          </View>

          <View className="items-center py-2">
            <Text style={{ color: colors.textSecondary }} className="text-xs font-medium font-sans mb-3">
              Enter your 6-digit MPIN to confirm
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
        </View>
      </DrawerShell>
    </SafeAreaView>
  );
}
