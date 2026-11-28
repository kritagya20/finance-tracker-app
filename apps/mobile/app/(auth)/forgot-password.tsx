import React, { useState } from 'react';
import {
  View,
  Text,
  TextInput,
  Pressable,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
} from 'react-native';
import { useRouter } from 'expo-router';
import * as SecureStore from 'expo-secure-store';
import { MpinInput } from '../../components/ui/MpinInput';

export default function ForgotPasswordScreen() {
  const router = useRouter();
  const [step, setStep] = useState<1 | 2>(1);
  const [identifier, setIdentifier] = useState('');
  const [otp, setOtp] = useState('');
  const [newMpin, setNewMpin] = useState('');
  const [confirmMpin, setConfirmMpin] = useState('');
  const [error, setError] = useState('');

  const handleSendOtp = () => {
    if (!identifier.trim()) {
      setError('Please enter your mobile or email.');
      return;
    }
    setError('');
    setStep(2);
  };

  const handleResetComplete = async () => {
    if (otp !== '1234' && otp.length !== 4) {
      setError('Invalid OTP code. Enter 1234 for demo verification.');
      return;
    }
    if (newMpin.length !== 6) {
      setError('New MPIN must be 6 digits.');
      return;
    }
    if (newMpin !== confirmMpin) {
      setError('MPINs do not match.');
      return;
    }

    try {
      await SecureStore.setItemAsync('user_mpin', newMpin);
    } catch {
      // fallback
    }

    router.replace('/(auth)');
  };

  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      className="flex-1 bg-slate-950"
    >
      <ScrollView
        contentContainerStyle={{ flexGrow: 1, justifyContent: 'space-between', padding: 24, maxWidth: 500, alignSelf: 'center', width: '100%' }}
        keyboardShouldPersistTaps="handled"
      >
        <View className="pt-8 flex flex-row items-center">
          <Pressable onPress={() => router.back()}>
            <Text className="text-sm font-semibold text-violet-400 font-sans">Back</Text>
          </Pressable>
        </View>

        <View className="my-auto gap-y-4">
          <Text className="text-2xl font-bold text-white font-sans">
            Reset Security MPIN
          </Text>
          <Text className="text-xs text-slate-400 font-sans">
            Verify your registered identity to reset your lock screen PIN.
          </Text>

          {step === 1 ? (
            <View className="gap-y-3 pt-2">
              <Text className="text-xs font-medium text-slate-300 font-sans">
                Mobile Number or Email <Text className="text-rose-500">*</Text>
              </Text>
              <TextInput
                value={identifier}
                onChangeText={setIdentifier}
                placeholder="Enter registered mobile or email"
                placeholderTextColor="#64748b"
                className="h-12 w-full rounded-xl border border-slate-800 bg-slate-900 px-4 text-sm font-medium text-white"
              />
              {error ? <Text className="text-xs text-rose-500">{error}</Text> : null}
              <Pressable
                onPress={handleSendOtp}
                accessibilityRole="button"
                accessibilityLabel="Send Reset OTP"
                className="h-12 w-full items-center justify-center rounded-xl bg-violet-600 active:bg-violet-700 shadow-md mt-3"
              >
                <Text className="text-sm font-semibold text-white font-sans">Send Reset OTP</Text>
              </Pressable>
            </View>
          ) : (
            <View className="gap-y-4 pt-2">
              <Text className="text-xs font-medium text-slate-300 font-sans">
                Enter 4-Digit OTP Code (Demo: <Text className="font-mono text-violet-400">1234</Text>) <Text className="text-rose-500">*</Text>
              </Text>
              <MpinInput length={4} value={otp} onChange={setOtp} showValue={true} />

              <Text className="text-xs font-medium text-slate-300 font-sans pt-2">
                New 6-Digit MPIN <Text className="text-rose-500">*</Text>
              </Text>
              <MpinInput length={6} value={newMpin} onChange={setNewMpin} showValue={false} />

              <Text className="text-xs font-medium text-slate-300 font-sans pt-2">
                Confirm New 6-Digit MPIN <Text className="text-rose-500">*</Text>
              </Text>
              <MpinInput length={6} value={confirmMpin} onChange={setConfirmMpin} showValue={false} />

              {error ? <Text className="text-xs text-rose-500 text-center">{error}</Text> : null}

              <Pressable
                onPress={handleResetComplete}
                accessibilityRole="button"
                accessibilityLabel="Save New MPIN and Log In"
                className="h-12 w-full items-center justify-center rounded-xl bg-violet-600 active:bg-violet-700 shadow-md mt-4"
              >
                <Text className="text-sm font-semibold text-white font-sans">Save New MPIN & Log In</Text>
              </Pressable>
            </View>
          )}
        </View>

        <View />
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
