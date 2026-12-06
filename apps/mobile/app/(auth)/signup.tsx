import React, { useState, useEffect, useRef } from 'react';
import {
  View,
  Text,
  TextInput,
  Pressable,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  ActivityIndicator,
} from 'react-native';
import { useRouter } from 'expo-router';
import { MpinInput, MpinInputRef } from '../../components/ui/MpinInput';
import { useTheme } from '../../context/ThemeContext';
import { AuthService } from '../../services/AuthService';
import { ApiError } from '../../lib/apiClient';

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
  const [contactError, setContactError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Step 4: 6-Digit MPIN
  const [mpin, setMpin] = useState('');
  const [confirmMpin, setConfirmMpin] = useState('');
  const [mpinError, setMpinError] = useState('');

  // Resend OTP Countdown Timer
  useEffect(() => {
    let interval: ReturnType<typeof setInterval>;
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

  const handleStep2Submit = async () => {
    setContactError('');
    if (mobile.replace(/\D/g, '').length < 10) {
      setContactError('Enter a valid 10-digit mobile number.');
      return;
    }
    if (!email.includes('@')) {
      setContactError('Enter a valid email address.');
      return;
    }
    if (isSubmitting) return;
    setIsSubmitting(true);
    try {
      await AuthService.sendSignupOtp(email);
      setResendTimer(30);
      setOtp('');
      setOtpError('');
      setStep(3);
    } catch (err: any) {
      setContactError(err instanceof ApiError ? err.message : 'Failed to send verification code. Please retry.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleStep3VerifyOtp = async () => {
    if (otp.length !== 6) {
      setOtpError('Enter the 6-digit verification code sent to your email.');
      return;
    }
    if (isSubmitting) return;
    setIsSubmitting(true);
    setOtpError('');
    try {
      await AuthService.verifyOtp(email, otp, 'SIGNUP');
      setStep(4);
    } catch (err: any) {
      setOtpError(err instanceof ApiError ? err.message : 'Invalid verification code.');
    } finally {
      setIsSubmitting(false);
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
    if (isSubmitting) return;

    setIsSubmitting(true);
    setMpinError('');
    try {
      await AuthService.signup({
        name: fullName,
        email,
        mobile,
        mpin,
      });
      router.replace('/(auth)/profile-setup');
    } catch (err: any) {
      setMpinError(err instanceof ApiError ? err.message : 'Signup failed. Please try again.');
    } finally {
      setIsSubmitting(false);
    }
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
                  autoComplete="name"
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
                  autoComplete="tel"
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
                  autoComplete="email"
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
              {contactError ? (
                <Text style={{ fontSize: 12, color: colors.expense }}>{contactError}</Text>
              ) : null}
              <Pressable
                onPress={handleStep2Submit}
                disabled={isSubmitting}
                accessibilityRole="button"
                accessibilityLabel="Send OTP Verification"
                style={{
                  height: 48,
                  width: '100%',
                  alignItems: 'center',
                  justifyContent: 'center',
                  borderRadius: 12,
                  backgroundColor: colors.primary,
                  opacity: isSubmitting ? 0.65 : 1,
                  marginTop: 16,
                }}
              >
                {isSubmitting ? (
                  <ActivityIndicator size="small" color="#ffffff" />
                ) : (
                  <Text style={{ fontSize: 14, fontWeight: '600', color: '#ffffff', fontFamily: 'Inter-SemiBold' }}>Send OTP Verification</Text>
                )}
              </Pressable>
            </View>
          )}

          {step === 3 && (
            <View style={{ gap: 16 }}>
              <Text style={{ fontSize: 24, fontWeight: '700', color: colors.textPrimary, fontFamily: 'Inter-Bold' }}>
                Verify Email Address
              </Text>
              <Text style={{ fontSize: 13, color: colors.textSecondary, fontFamily: 'Inter-Regular' }}>
                Enter the 6-digit verification code sent to <Text style={{ fontFamily: 'JetBrainsMono-Bold', color: colors.textPrimary }}>{email}</Text>.
              </Text>
              <View style={{ paddingTop: 8 }}>
                <MpinInput
                  length={6}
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
                disabled={isSubmitting}
                accessibilityRole="button"
                accessibilityLabel="Verify OTP"
                style={{
                  height: 48,
                  width: '100%',
                  alignItems: 'center',
                  justifyContent: 'center',
                  borderRadius: 12,
                  backgroundColor: colors.primary,
                  opacity: isSubmitting ? 0.65 : 1,
                  marginTop: 16,
                }}
              >
                {isSubmitting ? (
                  <ActivityIndicator size="small" color="#ffffff" />
                ) : (
                  <Text style={{ fontSize: 14, fontWeight: '600', color: '#ffffff', fontFamily: 'Inter-SemiBold' }}>Verify OTP</Text>
                )}
              </Pressable>
              <View style={{ alignItems: 'center', marginTop: 8 }}>
                {resendTimer > 0 ? (
                  <Text style={{ fontSize: 12, fontFamily: 'JetBrainsMono-Regular', color: colors.textMuted }}>
                    Resend code in {resendTimer}s
                  </Text>
                ) : (
                  <Pressable onPress={() => handleStep2Submit()}>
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
                disabled={isSubmitting}
                accessibilityRole="button"
                accessibilityLabel="Complete Signup"
                style={{
                  height: 48,
                  width: '100%',
                  alignItems: 'center',
                  justifyContent: 'center',
                  borderRadius: 12,
                  backgroundColor: colors.primary,
                  opacity: isSubmitting ? 0.65 : 1,
                  marginTop: 16,
                }}
              >
                {isSubmitting ? (
                  <ActivityIndicator size="small" color="#ffffff" />
                ) : (
                  <Text style={{ fontSize: 14, fontWeight: '600', color: '#ffffff', fontFamily: 'Inter-SemiBold' }}>Complete Signup</Text>
                )}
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
