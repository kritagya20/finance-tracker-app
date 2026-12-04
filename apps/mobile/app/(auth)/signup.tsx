import React, { useState, useEffect, useRef } from 'react';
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
import { MpinInput, MpinInputRef } from '../../components/ui/MpinInput';
import { useTheme } from '../../context/ThemeContext';

export default function SignupScreen() {
  const router = useRouter();
  const { colors } = useTheme();
  const confirmMpinRef = useRef<MpinInputRef>(null);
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
      style={{ flex: 1, backgroundColor: colors.bgApp }}
    >
      <ScrollView
        contentContainerStyle={{
          flexGrow: 1,
          justifyContent: 'space-between',
          padding: 24,
          maxWidth: 500,
          alignSelf: 'center',
          width: '100%',
        }}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        {/* Step Indicator Bar */}
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingTop: Platform.OS === 'ios' ? 16 : 24, paddingBottom: 16 }}>
          {[1, 2, 3, 4].map((i) => (
            <View
              key={i}
              style={{
                height: 6,
                flex: 1,
                borderRadius: 3,
                marginHorizontal: 4,
                backgroundColor: step >= i ? colors.primary : colors.border,
              }}
            />
          ))}
        </View>

        {/* Wizard Form Body */}
        <View style={{ marginVertical: 'auto' }}>
          {step === 1 && (
            <View style={{ gap: 16 }}>
              <Text style={{ fontSize: 24, fontWeight: '700', color: colors.textPrimary, fontFamily: 'Inter-Bold' }}>
                What is your name?
              </Text>
              <Text style={{ fontSize: 13, color: colors.textSecondary, fontFamily: 'Inter-Regular' }}>
                Your name will be used to personalize your encrypted financial ledger.
              </Text>
              <View style={{ gap: 6, paddingTop: 8 }}>
                <Text style={{ fontSize: 12, fontWeight: '500', color: colors.textSecondary, fontFamily: 'Inter-Medium' }}>
                  Full Name <Text style={{ color: colors.expense }}>*</Text>
                </Text>
                <TextInput
                  value={fullName}
                  onChangeText={setFullName}
                  placeholder="e.g. Alex Morgan"
                  placeholderTextColor={colors.textMuted}
                  style={[
                    {
                      height: 48,
                      width: '100%',
                      borderRadius: 12,
                      borderWidth: 1,
                      borderColor: colors.border,
                      backgroundColor: colors.bgCard,
                      paddingHorizontal: 16,
                      fontSize: 14,
                      fontWeight: '500',
                      color: colors.textPrimary,
                      fontFamily: 'Inter-Medium',
                    },
                    Platform.select({ web: { outlineStyle: 'none' } as any }),
                  ]}
                  className="outline-none"
                />
              </View>
              <Pressable
                onPress={handleStep1Submit}
                accessibilityRole="button"
                accessibilityLabel="Continue"
                style={{
                  height: 48,
                  width: '100%',
                  alignItems: 'center',
                  justifyContent: 'center',
                  borderRadius: 12,
                  backgroundColor: colors.primary,
                  marginTop: 16,
                }}
              >
                <Text style={{ fontSize: 14, fontWeight: '600', color: '#ffffff', fontFamily: 'Inter-SemiBold' }}>Continue</Text>
              </Pressable>
            </View>
          )}

          {step === 2 && (
            <View style={{ gap: 16 }}>
              <Text style={{ fontSize: 24, fontWeight: '700', color: colors.textPrimary, fontFamily: 'Inter-Bold' }}>
                Contact Details
              </Text>
              <Text style={{ fontSize: 13, color: colors.textSecondary, fontFamily: 'Inter-Regular' }}>
                Used strictly for account recovery and instant mobile security.
              </Text>
              <View style={{ gap: 6, paddingTop: 8 }}>
                <Text style={{ fontSize: 12, fontWeight: '500', color: colors.textSecondary, fontFamily: 'Inter-Medium' }}>
                  Mobile Number <Text style={{ color: colors.expense }}>*</Text>
                </Text>
                <TextInput
                  value={mobile}
                  onChangeText={setMobile}
                  keyboardType="phone-pad"
                  placeholder="10-digit mobile number"
                  placeholderTextColor={colors.textMuted}
                  style={[
                    {
                      height: 48,
                      width: '100%',
                      borderRadius: 12,
                      borderWidth: 1,
                      borderColor: colors.border,
                      backgroundColor: colors.bgCard,
                      paddingHorizontal: 16,
                      fontSize: 14,
                      fontWeight: '500',
                      color: colors.textPrimary,
                      fontFamily: 'Inter-Medium',
                    },
                    Platform.select({ web: { outlineStyle: 'none' } as any }),
                  ]}
                  className="outline-none"
                />
              </View>
              <View style={{ gap: 6 }}>
                <Text style={{ fontSize: 12, fontWeight: '500', color: colors.textSecondary, fontFamily: 'Inter-Medium' }}>
                  Email Address <Text style={{ color: colors.expense }}>*</Text>
                </Text>
                <TextInput
                  value={email}
                  onChangeText={setEmail}
                  keyboardType="email-address"
                  autoCapitalize="none"
                  placeholder="alex.morgan@example.com"
                  placeholderTextColor={colors.textMuted}
                  style={[
                    {
                      height: 48,
                      width: '100%',
                      borderRadius: 12,
                      borderWidth: 1,
                      borderColor: colors.border,
                      backgroundColor: colors.bgCard,
                      paddingHorizontal: 16,
                      fontSize: 14,
                      fontWeight: '500',
                      color: colors.textPrimary,
                      fontFamily: 'Inter-Medium',
                    },
                    Platform.select({ web: { outlineStyle: 'none' } as any }),
                  ]}
                  className="outline-none"
                />
              </View>
              <Pressable
                onPress={handleStep2Submit}
                accessibilityRole="button"
                accessibilityLabel="Send OTP Verification"
                style={{
                  height: 48,
                  width: '100%',
                  alignItems: 'center',
                  justifyContent: 'center',
                  borderRadius: 12,
                  backgroundColor: colors.primary,
                  marginTop: 16,
                }}
              >
                <Text style={{ fontSize: 14, fontWeight: '600', color: '#ffffff', fontFamily: 'Inter-SemiBold' }}>Send OTP Verification</Text>
              </Pressable>
            </View>
          )}

          {step === 3 && (
            <View style={{ gap: 16 }}>
              <Text style={{ fontSize: 24, fontWeight: '700', color: colors.textPrimary, fontFamily: 'Inter-Bold' }}>
                Verify Mobile Number
              </Text>
              <Text style={{ fontSize: 13, color: colors.textSecondary, fontFamily: 'Inter-Regular' }}>
                Enter the 4-digit code sent to <Text style={{ fontFamily: 'JetBrainsMono-Bold', color: colors.textPrimary }}>{mobile}</Text> (Demo OTP: <Text style={{ fontFamily: 'JetBrainsMono-Bold', color: colors.primary }}>1234</Text>).
              </Text>
              <View style={{ paddingTop: 8 }}>
                <MpinInput
                  length={4}
                  value={otp}
                  onChange={setOtp}
                  hasError={!!otpError}
                  showValue={true}
                />
                {otpError ? (
                  <Text style={{ fontSize: 12, color: colors.expense, textAlign: 'center', marginTop: 8 }}>{otpError}</Text>
                ) : null}
              </View>
              <Pressable
                onPress={handleStep3VerifyOtp}
                accessibilityRole="button"
                accessibilityLabel="Verify OTP"
                style={{
                  height: 48,
                  width: '100%',
                  alignItems: 'center',
                  justifyContent: 'center',
                  borderRadius: 12,
                  backgroundColor: colors.primary,
                  marginTop: 16,
                }}
              >
                <Text style={{ fontSize: 14, fontWeight: '600', color: '#ffffff', fontFamily: 'Inter-SemiBold' }}>Verify OTP</Text>
              </Pressable>
              <View style={{ alignItems: 'center', marginTop: 8 }}>
                {resendTimer > 0 ? (
                  <Text style={{ fontSize: 12, fontFamily: 'JetBrainsMono-Regular', color: colors.textMuted }}>
                    Resend code in {resendTimer}s
                  </Text>
                ) : (
                  <Pressable onPress={() => setResendTimer(30)}>
                    <Text style={{ fontSize: 12, fontWeight: '600', color: colors.primary }}>
                      Resend OTP Code
                    </Text>
                  </Pressable>
                )}
              </View>
            </View>
          )}

          {step === 4 && (
            <View style={{ gap: 16 }}>
              <Text style={{ fontSize: 24, fontWeight: '700', color: colors.textPrimary, fontFamily: 'Inter-Bold' }}>
                Set Security MPIN
              </Text>
              <Text style={{ fontSize: 13, color: colors.textSecondary, fontFamily: 'Inter-Regular' }}>
                Create a 6-digit PIN used to quickly unlock your application.
              </Text>
              <View style={{ gap: 12, paddingTop: 8 }}>
                <Text style={{ fontSize: 12, fontWeight: '500', color: colors.textSecondary, fontFamily: 'Inter-Medium' }}>
                  Enter 6-Digit MPIN <Text style={{ color: colors.expense }}>*</Text>
                </Text>
                <MpinInput
                  length={6}
                  value={mpin}
                  onChange={(val) => {
                    setMpin(val);
                    if (val.length < 6 && confirmMpin) {
                      setConfirmMpin('');
                    }
                  }}
                  onComplete={() => {
                    setTimeout(() => {
                      confirmMpinRef.current?.focus();
                    }, 50);
                  }}
                  autoFocus={true}
                  showValue={false}
                />

                <Text
                  style={{
                    fontSize: 12,
                    fontWeight: '500',
                    color: mpin.length < 6 ? colors.textMuted : colors.textSecondary,
                    fontFamily: 'Inter-Medium',
                    paddingTop: 8,
                  }}
                >
                  Confirm 6-Digit MPIN <Text style={{ color: colors.expense }}>*</Text>
                </Text>
                <MpinInput
                  ref={confirmMpinRef}
                  length={6}
                  value={confirmMpin}
                  onChange={setConfirmMpin}
                  disabled={mpin.length < 6}
                  autoFocus={false}
                  showValue={false}
                />

                {mpinError ? (
                  <Text style={{ fontSize: 12, color: colors.expense, textAlign: 'center', marginTop: 8 }}>{mpinError}</Text>
                ) : null}
              </View>

              <Pressable
                onPress={handleStep4Complete}
                accessibilityRole="button"
                accessibilityLabel="Complete Signup"
                style={{
                  height: 48,
                  width: '100%',
                  alignItems: 'center',
                  justifyContent: 'center',
                  borderRadius: 12,
                  backgroundColor: colors.primary,
                  marginTop: 16,
                }}
              >
                <Text style={{ fontSize: 14, fontWeight: '600', color: '#ffffff', fontFamily: 'Inter-SemiBold' }}>Complete Signup</Text>
              </Pressable>
            </View>
          )}
        </View>

        {/* Back to Login */}
        <View style={{ alignItems: 'center', marginVertical: 16 }}>
          <Pressable onPress={() => router.push('/(auth)')}>
            <Text style={{ fontSize: 12, color: colors.textSecondary, fontFamily: 'Inter-Regular' }}>
              Already have an account?{' '}
              <Text style={{ fontWeight: '600', color: colors.primary }}>
                Log In
              </Text>
            </Text>
          </Pressable>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
