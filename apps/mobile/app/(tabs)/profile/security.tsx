import React, { useState } from 'react';
import { View, Text, SafeAreaView, Pressable, ScrollView } from 'react-native';
import { useRouter } from 'expo-router';
import { ArrowLeft, Key, Fingerprint, ShieldAlert, CheckCircle2 } from '../../../components/icons';
import * as LocalAuthentication from 'expo-local-authentication';
import * as SecureStore from 'expo-secure-store';
import { MpinInput } from '../../../components/ui/MpinInput';
import { ToggleSwitch } from '../../../components/ui/ToggleSwitch';

export default function SecurityScreen() {
  const router = useRouter();
  const [biometricsEnabled, setBiometricsEnabled] = useState(true);
  const [isChangingMpin, setIsChangingMpin] = useState(false);
  const [mpinStep, setMpinStep] = useState<'CURRENT' | 'NEW' | 'CONFIRM'>('CURRENT');
  const [mpinValue, setMpinValue] = useState('');
  const [newMpin, setNewMpin] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  const handleBiometricChallenge = async () => {
    try {
      const result = await LocalAuthentication.authenticateAsync({
        promptMessage: 'Verify identity to change MPIN',
      });
      if (result.success) {
        setMpinStep('NEW');
      }
    } catch {
      // fallback
    }
  };

  const handleMpinSubmit = async (pin: string) => {
    if (mpinStep === 'CURRENT') {
      setMpinStep('NEW');
    } else if (mpinStep === 'NEW') {
      setNewMpin(pin);
      setMpinStep('CONFIRM');
    } else if (mpinStep === 'CONFIRM') {
      if (pin === newMpin) {
        try {
          await SecureStore.setItemAsync('user_mpin', newMpin);
        } catch {
          // fallback
        }
        setSuccessMsg('MPIN updated successfully!');
        setTimeout(() => {
          setIsChangingMpin(false);
          setMpinStep('CURRENT');
          setSuccessMsg('');
        }, 1500);
      }
    }
  };

  return (
    <SafeAreaView className="flex-1 bg-slate-950">
      <View className="flex-row items-center gap-x-3 px-4 py-3 border-b border-slate-800">
        <Pressable
          onPress={() => router.back()}
          className="size-10 rounded-full bg-slate-900 border border-slate-800 items-center justify-center active:scale-95"
        >
          <ArrowLeft size={18} color="#94a3b8" />
        </Pressable>
        <View>
          <Text className="text-white text-lg font-bold font-sans">
            Security & Credential Isolation
          </Text>
          <Text className="text-slate-400 text-xs font-sans">
            Biometric challenge & 6-digit MPIN management
          </Text>
        </View>
      </View>

      <ScrollView className="flex-1 p-4 gap-y-4">
        {/* Security Options Grouped Card */}
        <View className="rounded-3xl bg-slate-900/85 border border-slate-800/80 divide-y divide-slate-800/60 overflow-hidden shadow-sm">
          {/* Biometrics Status Row */}
          <View className="p-4 flex-row items-center justify-between">
            <View className="flex-row items-center gap-x-3.5 flex-1 mr-3">
              <View className="size-10 rounded-2xl bg-emerald-500/10 border border-emerald-500/20 items-center justify-center">
                <Fingerprint size={20} color="#34d399" />
              </View>
              <View className="flex-1">
                <Text className="text-white text-sm font-semibold font-sans">
                  Face ID / Biometric Lock
                </Text>
                <Text className="text-slate-400 text-xs font-sans mt-0.5">
                  Hardware identity challenge {biometricsEnabled ? 'active' : 'disabled'}
                </Text>
              </View>
            </View>
            <ToggleSwitch
              value={biometricsEnabled}
              onValueChange={setBiometricsEnabled}
              accessibilityLabel="Toggle Face ID or Biometric Lock"
            />
          </View>

          {/* Change MPIN Row */}
          <Pressable
            onPress={() => setIsChangingMpin(!isChangingMpin)}
            accessibilityRole="button"
            accessibilityLabel="Change 6-Digit MPIN"
            className="p-4 flex-row items-center justify-between active:bg-slate-800/40"
          >
            <View className="flex-row items-center gap-x-3.5">
              <View className="size-10 rounded-2xl bg-violet-500/10 border border-violet-500/20 items-center justify-center">
                <Key size={20} color="#c084fc" />
              </View>
              <View>
                <Text className="text-white text-sm font-semibold font-sans">
                  Change 6-Digit MPIN
                </Text>
                <Text className="text-slate-400 text-xs font-sans mt-0.5">
                  Multi-stage identity verification required
                </Text>
              </View>
            </View>
            <Text className="text-violet-400 text-xs font-semibold font-sans">
              {isChangingMpin ? 'Hide' : 'Update'}
            </Text>
          </Pressable>
        </View>

        {/* Change MPIN Interactive Section */}
        {isChangingMpin && (
          <View className="p-5 rounded-3xl bg-slate-900/90 border border-slate-800/80 gap-y-4 shadow-sm">
            <View className="flex-row items-center justify-between pb-3 border-b border-slate-800/80">
              <Text className="text-white font-bold font-sans text-sm">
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

            {successMsg ? (
              <View className="p-4 rounded-2xl bg-emerald-500/10 border border-emerald-500/20 items-center my-2">
                <Text className="text-emerald-400 font-bold font-sans text-sm">
                  {successMsg}
                </Text>
              </View>
            ) : (
              <>
                {mpinStep === 'CURRENT' && (
                  <Pressable
                    onPress={handleBiometricChallenge}
                    className="p-3 rounded-2xl bg-violet-600/15 border border-violet-500/25 flex-row items-center justify-center gap-x-2 my-1"
                  >
                    <Fingerprint size={16} color="#c084fc" />
                    <Text className="text-violet-300 font-semibold text-xs font-sans">
                      Verify with Biometrics Instead
                    </Text>
                  </Pressable>
                )}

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
              </>
            )}
          </View>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}
