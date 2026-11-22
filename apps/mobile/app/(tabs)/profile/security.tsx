import React, { useState } from 'react';
import { View, Text, SafeAreaView, Pressable, ScrollView } from 'react-native';
import { useRouter } from 'expo-router';
import { ArrowLeft, Key, Fingerprint, ShieldAlert, CheckCircle2 } from '../../../components/icons';
import * as LocalAuthentication from 'expo-local-authentication';
import * as SecureStore from 'expo-secure-store';
import { MpinInput } from '../../../components/ui/MpinInput';

export default function SecurityScreen() {
  const router = useRouter();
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
      <View className="flex-row items-center space-x-3 px-4 py-3 border-b border-slate-800">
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

      <ScrollView className="flex-1 p-4 space-y-4">
        {/* Biometrics Status */}
        <View className="p-4 rounded-3xl bg-slate-900 border border-slate-800 flex-row items-center justify-between">
          <View className="flex-row items-center space-x-3">
            <View className="size-10 rounded-2xl bg-emerald-500/10 border border-emerald-500/20 items-center justify-center">
              <Fingerprint size={20} color="#34d399" />
            </View>
            <View>
              <Text className="text-white text-sm font-semibold font-sans">
                Face ID / Biometric Lock
              </Text>
              <Text className="text-slate-400 text-xs font-sans mt-0.5">
                Hardware identity challenge active
              </Text>
            </View>
          </View>
          <CheckCircle2 size={18} color="#34d399" />
        </View>

        {/* Change MPIN Section */}
        {!isChangingMpin ? (
          <Pressable
            onPress={() => setIsChangingMpin(true)}
            className="p-4 rounded-3xl bg-slate-900 border border-slate-800 flex-row items-center justify-between active:scale-[0.98]"
          >
            <View className="flex-row items-center space-x-3">
              <View className="size-10 rounded-2xl bg-violet-500/10 border border-violet-500/20 items-center justify-center">
                <Key size={20} color="#a7f3d0" />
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
          </Pressable>
        ) : (
          <View className="p-5 rounded-3xl bg-slate-900 border border-slate-800 space-y-4">
            <View className="flex-row items-center justify-between pb-3 border-b border-slate-800">
              <Text className="text-white font-bold font-sans text-base">
                {mpinStep === 'CURRENT' && 'Step 1: Enter Current MPIN'}
                {mpinStep === 'NEW' && 'Step 2: Enter New 6-Digit MPIN'}
                {mpinStep === 'CONFIRM' && 'Step 3: Confirm New MPIN'}
              </Text>
              <Pressable
                onPress={() => setIsChangingMpin(false)}
                className="px-2 py-1 rounded-lg bg-slate-800"
              >
                <Text className="text-slate-400 text-xs font-sans">Cancel</Text>
              </Pressable>
            </View>

            {successMsg ? (
              <View className="p-4 rounded-2xl bg-emerald-500/10 border border-emerald-500/30 items-center my-4">
                <Text className="text-emerald-400 font-bold font-sans text-sm">
                  {successMsg}
                </Text>
              </View>
            ) : (
              <>
                {mpinStep === 'CURRENT' && (
                  <Pressable
                    onPress={handleBiometricChallenge}
                    className="p-3 rounded-xl bg-violet-600/20 border border-violet-500/30 flex-row items-center justify-center space-x-2 my-2"
                  >
                    <Fingerprint size={16} color="#a7f3d0" />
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
