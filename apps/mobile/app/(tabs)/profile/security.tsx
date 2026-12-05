import React, { useState } from 'react';
import { View, Text, SafeAreaView, Pressable, ScrollView, ActivityIndicator } from 'react-native';
import { useRouter } from 'expo-router';
import { Key, Fingerprint, ShieldAlert, Trash2 } from '../../../components/icons';
import { MpinInput } from '../../../components/ui/MpinInput';
import { ToggleSwitch } from '../../../components/ui/ToggleSwitch';
import { useTheme } from '../../../context/ThemeContext';
import { AuthService } from '@/services/AuthService';
import { ApiError } from '@/lib/apiClient';

export default function SecurityScreen() {
  const router = useRouter();
  const { colors } = useTheme();
  const [biometricsEnabled, setBiometricsEnabled] = useState(true);
  const [isChangingMpin, setIsChangingMpin] = useState(false);
  const [mpinStep, setMpinStep] = useState<'CURRENT' | 'NEW' | 'CONFIRM'>('CURRENT');
  const [mpinValue, setMpinValue] = useState('');
  const [currentMpin, setCurrentMpin] = useState('');
  const [newMpin, setNewMpin] = useState('');
  const [mpinError, setMpinError] = useState<string | null>(null);
  const [isSavingMpin, setIsSavingMpin] = useState(false);

  const [isDeletingAccount, setIsDeletingAccount] = useState(false);
  const [deleteMpin, setDeleteMpin] = useState('');
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [isDeletingSubmitting, setIsDeletingSubmitting] = useState(false);

  const handleMpinSubmit = async (pin: string) => {
    setMpinError(null);
    if (mpinStep === 'CURRENT') {
      setCurrentMpin(pin);
      setMpinStep('NEW');
      return;
    }
    if (mpinStep === 'NEW') {
      setNewMpin(pin);
      setMpinStep('CONFIRM');
      return;
    }
    if (mpinStep === 'CONFIRM') {
      if (pin !== newMpin) {
        setMpinError('New MPIN confirmation does not match.');
        setMpinStep('NEW');
        setNewMpin('');
        return;
      }
      if (isSavingMpin) return;
      setIsSavingMpin(true);
      try {
        await AuthService.changeMpin(currentMpin, newMpin);
        setIsChangingMpin(false);
        setMpinStep('CURRENT');
        setCurrentMpin('');
        setNewMpin('');
        router.replace('/(auth)');
      } catch (err: any) {
        setMpinError(err instanceof ApiError ? err.message : 'Failed to update MPIN. Check your current MPIN and retry.');
        setMpinStep('CURRENT');
        setCurrentMpin('');
        setNewMpin('');
      } finally {
        setIsSavingMpin(false);
      }
    }
  };

  const handleDeleteAccount = async () => {
    if (deleteMpin.length !== 6 || isDeletingSubmitting) return;
    setDeleteError(null);
    setIsDeletingSubmitting(true);
    try {
      await AuthService.deleteAccount(deleteMpin);
      router.replace('/(auth)');
    } catch (err: any) {
      setDeleteError(err instanceof ApiError ? err.message : 'Unable to delete account. Verify your MPIN and retry.');
    } finally {
      setIsDeletingSubmitting(false);
    }
  };

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.bgApp }}>
      <View style={{ borderBottomColor: colors.borderDivider, backgroundColor: colors.bgApp }} className="px-4 py-3 border-b">
        <Text style={{ color: colors.textPrimary }} className="text-lg font-bold font-sans">
          Security & Privacy
        </Text>
        <Text style={{ color: colors.textSecondary }} className="text-xs font-sans mt-0.5">
          Biometric lock, 6-digit MPIN management & account removal
        </Text>
      </View>

      <ScrollView className="flex-1 p-4 gap-y-4">
        <View style={{ backgroundColor: colors.bgCard, borderColor: colors.border }} className="rounded-3xl border overflow-hidden shadow-sm">
          <View style={{ borderBottomColor: colors.borderDivider, borderBottomWidth: 1 }} className="p-4 flex-row items-center justify-between">
            <View className="flex-row items-center gap-x-3.5 flex-1 mr-3">
              <View className="size-10 rounded-2xl bg-emerald-500/10 border border-emerald-500/20 items-center justify-center">
                <Fingerprint size={20} color="#34d399" />
              </View>
              <View className="flex-1">
                <Text style={{ color: colors.textPrimary }} className="text-sm font-semibold font-sans">
                  Face ID / Biometric Lock
                </Text>
                <Text style={{ color: colors.textSecondary }} className="text-xs font-sans mt-0.5">
                  Biometric unlock {biometricsEnabled ? 'enabled' : 'disabled'}
                </Text>
              </View>
            </View>
            <ToggleSwitch
              value={biometricsEnabled}
              onValueChange={setBiometricsEnabled}
              accessibilityLabel="Toggle Face ID or Biometric Lock"
            />
          </View>

          <Pressable
            onPress={() => {
              setIsChangingMpin(!isChangingMpin);
              setMpinStep('CURRENT');
              setMpinValue('');
              setMpinError(null);
            }}
            accessibilityRole="button"
            accessibilityLabel="Change 6-Digit MPIN"
            className="p-4 flex-row items-center justify-between active:opacity-75"
          >
            <View className="flex-row items-center gap-x-3.5">
              <View className="size-10 rounded-2xl bg-violet-500/10 border border-violet-500/20 items-center justify-center">
                <Key size={20} color="#c084fc" />
              </View>
              <View>
                <Text style={{ color: colors.textPrimary }} className="text-sm font-semibold font-sans">
                  Change 6-Digit MPIN
                </Text>
                <Text style={{ color: colors.textSecondary }} className="text-xs font-sans mt-0.5">
                  Update your personal security PIN
                </Text>
              </View>
            </View>
            <Text className="text-violet-400 text-xs font-semibold font-sans">
              {isChangingMpin ? 'Hide' : 'Update'}
            </Text>
          </Pressable>
        </View>

        {isChangingMpin && (
          <View style={{ backgroundColor: colors.bgCardSubtle, borderColor: colors.border }} className="p-5 rounded-3xl border gap-y-4 shadow-sm">
            <View style={{ borderBottomColor: colors.borderDivider }} className="flex-row items-center justify-between pb-3 border-b">
              <Text style={{ color: colors.textPrimary }} className="font-bold font-sans text-sm">
                {mpinStep === 'CURRENT' && 'Step 1: Enter Current MPIN'}
                {mpinStep === 'NEW' && 'Step 2: Enter New 6-Digit MPIN'}
                {mpinStep === 'CONFIRM' && 'Step 3: Confirm New MPIN'}
              </Text>
              <Pressable
                onPress={() => setIsChangingMpin(false)}
                className="px-2.5 py-1 rounded-full bg-slate-800/80"
              >
                <Text className="text-slate-400 text-xs font-sans">Cancel</Text>
              </Pressable>
            </View>

            {mpinError ? (
              <Text style={{ color: colors.expense }} className="text-xs font-sans text-center">
                {mpinError}
              </Text>
            ) : null}

            {isSavingMpin ? (
              <ActivityIndicator size="small" color={colors.primary} />
            ) : (
              <MpinInput
                length={6}
                value={mpinValue}
                onChange={(val) => {
                  setMpinValue(val);
                  if (val.length === 6) {
                    handleMpinSubmit(val);
                    setMpinValue('');
                  }
                }}
              />
            )}
          </View>
        )}

        {/* Delete Account Compliance Section */}
        <View style={{ backgroundColor: colors.bgCard, borderColor: 'rgba(244, 63, 94, 0.3)' }} className="rounded-3xl border overflow-hidden shadow-sm mt-2">
          <Pressable
            onPress={() => {
              setIsDeletingAccount(!isDeletingAccount);
              setDeleteMpin('');
              setDeleteError(null);
            }}
            accessibilityRole="button"
            accessibilityLabel="Delete Account Permanently"
            className="p-4 flex-row items-center justify-between active:opacity-75"
          >
            <View className="flex-row items-center gap-x-3.5 flex-1 mr-3">
              <View className="size-10 rounded-2xl bg-rose-500/10 border border-rose-500/20 items-center justify-center">
                <Trash2 size={20} color="#fb7185" />
              </View>
              <View className="flex-1">
                <Text className="text-rose-400 text-sm font-semibold font-sans">
                  Delete Account & Data
                </Text>
                <Text style={{ color: colors.textSecondary }} className="text-xs font-sans mt-0.5">
                  Permanently erase your user profile, ledger, and tokens
                </Text>
              </View>
            </View>
            <Text className="text-rose-400 text-xs font-semibold font-sans">
              {isDeletingAccount ? 'Hide' : 'Erase'}
            </Text>
          </Pressable>

          {isDeletingAccount && (
            <View style={{ borderTopColor: colors.borderDivider, borderTopWidth: 1 }} className="p-4 gap-y-3">
              <View className="flex-row items-center gap-x-2">
                <ShieldAlert size={16} color="#fb7185" />
                <Text style={{ color: colors.textPrimary }} className="text-xs font-semibold font-sans">
                  Confirm with your 6-digit MPIN to permanently delete
                </Text>
              </View>
              <MpinInput
                length={6}
                value={deleteMpin}
                onChange={(val) => {
                  setDeleteMpin(val);
                  if (deleteError) setDeleteError(null);
                }}
              />
              {deleteError ? (
                <Text style={{ color: colors.expense }} className="text-xs font-sans text-center">
                  {deleteError}
                </Text>
              ) : null}
              <Pressable
                onPress={handleDeleteAccount}
                disabled={deleteMpin.length !== 6 || isDeletingSubmitting}
                className="h-11 rounded-xl items-center justify-center"
                style={{
                  backgroundColor: '#e11d48',
                  opacity: deleteMpin.length !== 6 || isDeletingSubmitting ? 0.5 : 1,
                }}
              >
                {isDeletingSubmitting ? (
                  <ActivityIndicator size="small" color="#ffffff" />
                ) : (
                  <Text className="text-white text-xs font-bold font-sans">
                    Permanently Delete My Account
                  </Text>
                )}
              </Pressable>
            </View>
          )}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}
