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
import { useGuardedMutation } from '@/hooks/useGuardedMutation';
import { COPY, resolveCopyErrorMessage } from '@/constants/copy';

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
      setContactError(COPY.auth.signup.step2.errors.invalidMobile);
      return;
    }
    if (!email.includes('@')) {
      setContactError(COPY.auth.signup.step2.errors.invalidEmail);
      return;
    }
    void runStep2Next();
  };

  const { execute: runStep2Next, isSubmitting: isSendingOtp } = useGuardedMutation(async () => {
    try {
      await AuthService.sendSignupOtp(email);
      setResendTimer(30);
      setOtp('');
      setOtpError('');
      setStep(3);
    } catch (err: any) {
      setContactError(
        err instanceof ApiError ? resolveCopyErrorMessage(err) : COPY.auth.signup.step2.errors.sendOtpFailedFallback
      );
    }
  });

  const { execute: runStep3VerifyOtp, isSubmitting: isVerifyingOtp } = useGuardedMutation(async () => {
    if (otp.length !== 6) {
      setOtpError(COPY.auth.signup.step3.errors.incompleteOtp);
      return;
    }
    setOtpError('');
    try {
      await AuthService.verifyOtp(email, otp, 'SIGNUP');
      setStep(4);
    } catch (err: any) {
      setOtpError(
        err instanceof ApiError ? resolveCopyErrorMessage(err) : COPY.auth.signup.step3.errors.invalidOtpFallback
      );
    }
  });

  const { execute: runStep4Complete, isSubmitting: isSigningUp } = useGuardedMutation(
    async ({ idempotencyKey }) => {
      if (mpin.length !== 6) {
        setMpinError(COPY.auth.signup.step4.errors.mpinLength);
        return;
      }
      if (mpin !== confirmMpin) {
        setMpinError(COPY.auth.signup.step4.errors.mpinMismatch);
        return;
      }

      setMpinError('');
      try {
        await AuthService.signup({
          name: fullName,
          email,
          mobile,
          mpin,
          idempotencyKey,
        });
        router.replace('/(auth)/profile-setup');
      } catch (err: any) {
        setMpinError(
          err instanceof ApiError ? resolveCopyErrorMessage(err) : COPY.auth.signup.step4.errors.signupFailedFallback
        );
        throw err;
      }
    },
    {
      idempotent: true,
      payloadSignature: `${fullName.trim()}:${email.trim()}:${mobile.trim()}:${mpin}`,
      onError: () => {},
    }
  );

  const isSubmitting = isSendingOtp || isVerifyingOtp || isSigningUp;

  const handleStep3VerifyOtp = () => {
    void runStep3VerifyOtp();
  };

  const handleStep4Complete = () => {
    void runStep4Complete();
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
                {COPY.auth.signup.step1.title}
              </Text>
              <Text style={{ fontSize: 13, color: colors.textSecondary, fontFamily: 'Inter-Regular' }}>
                {COPY.auth.signup.step1.subtitle}
              </Text>
              <View style={{ gap: 6, paddingTop: 8 }}>
                <Text style={{ fontSize: 12, fontWeight: '500', color: colors.textSecondary, fontFamily: 'Inter-Medium' }}>
                  {COPY.auth.signup.step1.nameLabel} <Text style={{ color: colors.expense }}>*</Text>
                </Text>
                <TextInput
                  value={fullName}
                  onChangeText={setFullName}
                  placeholder={COPY.auth.signup.step1.namePlaceholder}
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
                accessibilityLabel={COPY.common.actions.continue}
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
                <Text style={{ fontSize: 14, fontWeight: '600', color: '#ffffff', fontFamily: 'Inter-SemiBold' }}>{COPY.common.actions.continue}</Text>
              </Pressable>
            </View>
          )}

          {step === 2 && (
            <View style={{ gap: 16 }}>
              <Text style={{ fontSize: 24, fontWeight: '700', color: colors.textPrimary, fontFamily: 'Inter-Bold' }}>
                {COPY.auth.signup.step2.title}
              </Text>
              <Text style={{ fontSize: 13, color: colors.textSecondary, fontFamily: 'Inter-Regular' }}>
                {COPY.auth.signup.step2.subtitle}
              </Text>
              <View style={{ gap: 6, paddingTop: 8 }}>
                <Text style={{ fontSize: 12, fontWeight: '500', color: colors.textSecondary, fontFamily: 'Inter-Medium' }}>
                  {COPY.auth.signup.step2.mobileLabel} <Text style={{ color: colors.expense }}>*</Text>
                </Text>
                <TextInput
                  value={mobile}
                  onChangeText={setMobile}
                  keyboardType="phone-pad"
                  placeholder={COPY.auth.signup.step2.mobilePlaceholder}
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
                  {COPY.auth.signup.step2.emailLabel} <Text style={{ color: colors.expense }}>*</Text>
                </Text>
                <TextInput
                  value={email}
                  onChangeText={setEmail}
                  keyboardType="email-address"
                  autoCapitalize="none"
                  autoComplete="email"
                  placeholder={COPY.auth.signup.step2.emailPlaceholder}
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
                accessibilityLabel={COPY.auth.signup.step2.sendOtpCta}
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
                  <Text style={{ fontSize: 14, fontWeight: '600', color: '#ffffff', fontFamily: 'Inter-SemiBold' }}>{COPY.auth.signup.step2.sendOtpCta}</Text>
                )}
              </Pressable>
            </View>
          )}

          {step === 3 && (
            <View style={{ gap: 16 }}>
              <Text style={{ fontSize: 24, fontWeight: '700', color: colors.textPrimary, fontFamily: 'Inter-Bold' }}>
                {COPY.auth.signup.step3.title}
              </Text>
              <Text style={{ fontSize: 13, color: colors.textSecondary, fontFamily: 'Inter-Regular' }}>
                {COPY.auth.signup.step3.subtitlePrefix}<Text style={{ fontFamily: 'JetBrainsMono-Bold', color: colors.textPrimary }}>{email}</Text>.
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
                accessibilityLabel={COPY.auth.signup.step3.verifyOtpCta}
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
                  <Text style={{ fontSize: 14, fontWeight: '600', color: '#ffffff', fontFamily: 'Inter-SemiBold' }}>{COPY.auth.signup.step3.verifyOtpCta}</Text>
                )}
              </Pressable>
              <View style={{ alignItems: 'center', marginTop: 8 }}>
                {resendTimer > 0 ? (
                  <Text style={{ fontSize: 12, fontFamily: 'JetBrainsMono-Regular', color: colors.textMuted }}>
                    {COPY.auth.signup.step3.resendCountdown(resendTimer)}
                  </Text>
                ) : (
                  <Pressable onPress={() => handleStep2Submit()}>
                    <Text style={{ fontSize: 12, fontWeight: '600', color: colors.primary }}>
                      {COPY.auth.signup.step3.resendCta}
                    </Text>
                  </Pressable>
                )}
              </View>
            </View>
          )}

          {step === 4 && (
            <View style={{ gap: 16 }}>
              <Text style={{ fontSize: 24, fontWeight: '700', color: colors.textPrimary, fontFamily: 'Inter-Bold' }}>
                {COPY.auth.signup.step4.title}
              </Text>
              <Text style={{ fontSize: 13, color: colors.textSecondary, fontFamily: 'Inter-Regular' }}>
                {COPY.auth.signup.step4.subtitle}
              </Text>
              <View style={{ gap: 12, paddingTop: 8 }}>
                <Text style={{ fontSize: 12, fontWeight: '500', color: colors.textSecondary, fontFamily: 'Inter-Medium' }}>
                  {COPY.auth.signup.step4.enterMpinLabel} <Text style={{ color: colors.expense }}>*</Text>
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
                  {COPY.auth.signup.step4.confirmMpinLabel} <Text style={{ color: colors.expense }}>*</Text>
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
                accessibilityLabel={COPY.auth.signup.step4.completeCta}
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
                  <Text style={{ fontSize: 14, fontWeight: '600', color: '#ffffff', fontFamily: 'Inter-SemiBold' }}>{COPY.auth.signup.step4.completeCta}</Text>
                )}
              </Pressable>
            </View>
          )}
        </View>

        {/* Back to Login */}
        <View style={{ alignItems: 'center', marginVertical: 16 }}>
          <Pressable onPress={() => router.push('/(auth)')}>
            <Text style={{ fontSize: 12, color: colors.textSecondary, fontFamily: 'Inter-Regular' }}>
              {COPY.auth.signup.existingAccountPrompt}{' '}
              <Text style={{ fontWeight: '600', color: colors.primary }}>
                {COPY.auth.signup.existingAccountLink}
              </Text>
            </Text>
          </Pressable>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
