import React, { useState, useEffect } from 'react';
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

export default function SignupScreen() {
  const router = useRouter();
  const [step, setStep] = useState<1 | 2 | 3 | 4>(1);

  // Step 1: Full Name
  const [fullName, setFullName] = useState('');

  // Step 2: Mobile & Email
  const [mobile, setMobile] = useState('');
  const [email, setEmail] = useState('');

  // Step 3: OTP Verification
  const [otp, setOtp] = useState('');
  const [resendTimer, setResendTimer] = useState(30);
  const [otpError, setOtpError] = useState('');

  // Step 4: 6-Digit MPIN
  const [mpin, setMpin] = useState('');
  const [confirmMpin, setConfirmMpin] = useState('');
  const [mpinError, setMpinError] = useState('');

  // Resend OTP Countdown Timer
  useEffect(() => {
    let interval: NodeJS.Timeout;
    if (step === 3 && resendTimer > 0) {
      interval = setInterval(() => {
        setResendTimer((prev) => prev - 1);
      }, 1000);
    }
    return () => clearInterval(interval);
  }, [step, resendTimer]);

  const handleStep1Submit = () => {
    if (!fullName.trim()) return;
    setStep(2);
  };

  const handleStep2Submit = () => {
    if (mobile.length < 10 || !email.includes('@')) return;
    setResendTimer(30);
    setOtp('');
    setOtpError('');
    setStep(3);
  };

  const handleStep3VerifyOtp = () => {
    if (otp === '1234' || otp.length === 4) {
      setOtpError('');
      setStep(4);
    } else {
      setOtpError('Invalid OTP. Enter 1234 for demo verification.');
    }
  };

  const handleStep4Complete = async () => {
    if (mpin.length !== 6) {
      setMpinError('MPIN must be exactly 6 digits.');
      return;
    }
    if (mpin !== confirmMpin) {
      setMpinError('MPINs do not match. Please re-enter.');
      return;
    }

    try {
      const userPayload = {
        identifier: email || mobile,
        displayName: fullName,
        mobile,
        email,
      };
      await SecureStore.setItemAsync('ledger_last_user', JSON.stringify(userPayload));
      await SecureStore.setItemAsync('user_mpin', mpin);
    } catch {
      // fallback
    }

    router.replace('/(auth)/profile-setup');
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
        {/* Step Indicator Bar */}
        <View className="flex flex-row items-center justify-between pt-8 pb-4">
          {[1, 2, 3, 4].map((i) => (
            <View
              key={i}
              className={`h-1.5 flex-1 rounded-full mx-1 ${
                step >= i ? 'bg-violet-500' : 'bg-slate-800'
              }`}
            />
          ))}
        </View>

        {/* Wizard Form Body */}
        <View className="my-auto">
          {step === 1 && (
            <View className="gap-y-4">
              <Text className="text-2xl font-bold text-white font-sans">
                What is your name?
              </Text>
              <Text className="text-xs text-slate-400 font-sans">
                Your name will be used to personalize your encrypted financial ledger.
              </Text>
              <View className="gap-y-1.5 pt-2">
                <Text className="text-xs font-medium text-slate-300 font-sans">
                  Full Name <Text className="text-rose-500">*</Text>
                </Text>
                <TextInput
                  value={fullName}
                  onChangeText={setFullName}
                  placeholder="e.g. Alex Morgan"
                  placeholderTextColor="#64748b"
                  className="h-12 w-full rounded-xl border border-slate-800 bg-slate-900 px-4 text-sm font-medium text-white"
                />
              </View>
              <Pressable
                onPress={handleStep1Submit}
                accessibilityRole="button"
                accessibilityLabel="Continue"
                className="h-12 w-full items-center justify-center rounded-xl bg-violet-600 active:bg-violet-700 shadow-md mt-4"
              >
                <Text className="text-sm font-semibold text-white font-sans">Continue</Text>
              </Pressable>
            </View>
          )}

          {step === 2 && (
            <View className="gap-y-4">
              <Text className="text-2xl font-bold text-white font-sans">
                Contact Details
              </Text>
              <Text className="text-xs text-slate-400 font-sans">
                Used strictly for account recovery and instant mobile security.
              </Text>
              <View className="gap-y-1.5 pt-2">
                <Text className="text-xs font-medium text-slate-300 font-sans">
                  Mobile Number <Text className="text-rose-500">*</Text>
                </Text>
                <TextInput
                  value={mobile}
                  onChangeText={setMobile}
                  keyboardType="phone-pad"
                  placeholder="10-digit mobile number"
                  placeholderTextColor="#64748b"
                  className="h-12 w-full rounded-xl border border-slate-800 bg-slate-900 px-4 text-sm font-medium text-white"
                />
              </View>
              <View className="gap-y-1.5">
                <Text className="text-xs font-medium text-slate-300 font-sans">
                  Email Address <Text className="text-rose-500">*</Text>
                </Text>
                <TextInput
                  value={email}
                  onChangeText={setEmail}
                  keyboardType="email-address"
                  autoCapitalize="none"
                  placeholder="alex.morgan@example.com"
                  placeholderTextColor="#64748b"
                  className="h-12 w-full rounded-xl border border-slate-800 bg-slate-900 px-4 text-sm font-medium text-white"
                />
              </View>
              <Pressable
                onPress={handleStep2Submit}
                accessibilityRole="button"
                accessibilityLabel="Send OTP Verification"
                className="h-12 w-full items-center justify-center rounded-xl bg-violet-600 active:bg-violet-700 shadow-md mt-4"
              >
                <Text className="text-sm font-semibold text-white font-sans">Send OTP Verification</Text>
              </Pressable>
            </View>
          )}

          {step === 3 && (
            <View className="gap-y-4">
              <Text className="text-2xl font-bold text-white font-sans">
                Verify Mobile Number
              </Text>
              <Text className="text-xs text-slate-400 font-sans">
                Enter the 4-digit code sent to <Text className="font-mono text-white">{mobile}</Text> (Demo OTP: <Text className="font-mono font-bold text-violet-400">1234</Text>).
              </Text>
              <View className="pt-2">
                <MpinInput
                  length={4}
                  value={otp}
                  onChange={setOtp}
                  hasError={!!otpError}
                  showValue={true}
                />
                {otpError ? (
                  <Text className="text-xs text-rose-500 text-center mt-2">{otpError}</Text>
                ) : null}
              </View>
              <Pressable
                onPress={handleStep3VerifyOtp}
                accessibilityRole="button"
                accessibilityLabel="Verify OTP"
                className="h-12 w-full items-center justify-center rounded-xl bg-violet-600 active:bg-violet-700 shadow-md mt-4"
              >
                <Text className="text-sm font-semibold text-white font-sans">Verify OTP</Text>
              </Pressable>
              <View className="items-center mt-2">
                {resendTimer > 0 ? (
                  <Text className="text-xs font-mono text-slate-400">
                    Resend code in {resendTimer}s
                  </Text>
                ) : (
                  <Pressable onPress={() => setResendTimer(30)}>
                    <Text className="text-xs font-semibold text-violet-400">
                      Resend OTP Code
                    </Text>
                  </Pressable>
                )}
              </View>
            </View>
          )}

          {step === 4 && (
            <View className="gap-y-4">
              <Text className="text-2xl font-bold text-white font-sans">
                Set Security MPIN
              </Text>
              <Text className="text-xs text-slate-400 font-sans">
                Create a 6-digit PIN used to quickly unlock your application.
              </Text>
              <View className="gap-y-3 pt-2">
                <Text className="text-xs font-medium text-slate-300 font-sans">
                  Enter 6-Digit MPIN <Text className="text-rose-500">*</Text>
                </Text>
                <MpinInput
                  length={6}
                  value={mpin}
                  onChange={setMpin}
                  showValue={false}
                />

                <Text className="text-xs font-medium text-slate-300 font-sans pt-2">
                  Confirm 6-Digit MPIN <Text className="text-rose-500">*</Text>
                </Text>
                <MpinInput
                  length={6}
                  value={confirmMpin}
                  onChange={setConfirmMpin}
                  showValue={false}
                />

                {mpinError ? (
                  <Text className="text-xs text-rose-500 text-center mt-2">{mpinError}</Text>
                ) : null}
              </View>

              <Pressable
                onPress={handleStep4Complete}
                accessibilityRole="button"
                accessibilityLabel="Complete Signup"
                className="h-12 w-full items-center justify-center rounded-xl bg-violet-600 active:bg-violet-700 shadow-md mt-4"
              >
                <Text className="text-sm font-semibold text-white font-sans">Complete Signup</Text>
              </Pressable>
            </View>
          )}
        </View>

        {/* Back to Login */}
        <View className="items-center my-4">
          <Pressable onPress={() => router.push('/(auth)')}>
            <Text className="text-xs text-slate-400 font-sans">
              Already have an account?{' '}
              <Text className="font-semibold text-violet-400">
                Log In
              </Text>
            </Text>
          </Pressable>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
