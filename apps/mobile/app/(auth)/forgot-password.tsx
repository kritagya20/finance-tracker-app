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
      className="flex-1 bg-theme-app"
    >
      <ScrollView
        contentContainerStyle={{ flexGrow: 1, justifyContent: 'space-between', padding: 24 }}
        keyboardShouldPersistTaps="handled"
      >
        <View className="pt-8 flex flex-row items-center">
          <Pressable onPress={() => router.back()}>
            <Text className="text-sm font-semibold text-violet-600">Back</Text>
          </Pressable>
        </View>

        <View className="my-auto space-y-4">
          <Text className="text-2xl font-bold text-theme-primary">
            Reset Security MPIN
          </Text>
          <Text className="text-xs text-theme-muted">
            Verify your registered identity to reset your lock screen PIN.
          </Text>

          {step === 1 ? (
            <View className="space-y-3 pt-2">
              <Text className="text-xs font-medium text-theme-secondary">
                Mobile Number or Email <Text className="text-rose-500">*</Text>
              </Text>
              <TextInput
                value={identifier}
                onChangeText={setIdentifier}
                placeholder="Enter registered mobile or email"
                placeholderTextColor="#64748b"
                className="h-12 w-full rounded-xl border border-theme-border/60 bg-theme-input px-4 text-sm font-medium text-theme-primary"
              />
              {error ? <Text className="text-xs text-rose-500">{error}</Text> : null}
              <Pressable
                onPress={handleSendOtp}
                className="h-12 w-full items-center justify-center rounded-xl bg-gradient-to-r from-violet-600 to-violet-500 shadow-md mt-3"
              >
                <Text className="text-sm font-semibold text-white">Send Reset OTP</Text>
              </Pressable>
            </View>
          ) : (
            <View className="space-y-4 pt-2">
              <Text className="text-xs font-medium text-theme-secondary">
                Enter 4-Digit OTP Code (Demo: <Text className="font-mono text-violet-500">1234</Text>) <Text className="text-rose-500">*</Text>
              </Text>
              <MpinInput length={4} value={otp} onChange={setOtp} showValue={true} />

              <Text className="text-xs font-medium text-theme-secondary pt-2">
                New 6-Digit MPIN <Text className="text-rose-500">*</Text>
              </Text>
              <MpinInput length={6} value={newMpin} onChange={setNewMpin} showValue={false} />

              <Text className="text-xs font-medium text-theme-secondary pt-2">
                Confirm New 6-Digit MPIN <Text className="text-rose-500">*</Text>
              </Text>
              <MpinInput length={6} value={confirmMpin} onChange={setConfirmMpin} showValue={false} />

              {error ? <Text className="text-xs text-rose-500 text-center">{error}</Text> : null}

              <Pressable
                onPress={handleResetComplete}
                className="h-12 w-full items-center justify-center rounded-xl bg-gradient-to-r from-violet-600 to-violet-500 shadow-md mt-4"
              >
                <Text className="text-sm font-semibold text-white">Save New MPIN & Log In</Text>
              </Pressable>
            </View>
          )}
        </View>

        <View />
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
