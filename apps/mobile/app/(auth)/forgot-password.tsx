import React, { useState, useRef } from 'react';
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
import { ArrowLeft } from '../../components/icons';
import { MpinInput, MpinInputRef } from '../../components/ui/MpinInput';
import { useTheme } from '../../context/ThemeContext';
import { AuthService } from '../../services/AuthService';
import { ApiError } from '../../lib/apiClient';
import { useGuardedMutation } from '@/hooks/useGuardedMutation';
import { COPY, resolveCopyErrorMessage } from '@/constants/copy';

export default function ForgotPasswordScreen() {
  const router = useRouter();
  const { colors } = useTheme();
  const confirmMpinRef = useRef<MpinInputRef>(null);
  const [step, setStep] = useState<1 | 2>(1);
  const [identifier, setIdentifier] = useState('');
  const [otp, setOtp] = useState('');
  const [newMpin, setNewMpin] = useState('');
  const [confirmMpin, setConfirmMpin] = useState('');
  const [error, setError] = useState('');

  const { execute: runSendOtp, isSubmitting: isSendingOtp } = useGuardedMutation(async () => {
    if (!identifier.trim()) {
      setError(COPY.auth.forgotPassword.errors.missingIdentifier);
      return;
    }
    setError('');
    try {
      await AuthService.requestResetOtp(identifier);
      setStep(2);
    } catch (err: any) {
      setError(
        err instanceof ApiError ? resolveCopyErrorMessage(err) : COPY.auth.forgotPassword.errors.sendOtpFailedFallback
      );
    }
  });

  const { execute: runResetComplete, isSubmitting: isResetting } = useGuardedMutation(async () => {
    if (otp.length !== 6) {
      setError(COPY.auth.forgotPassword.errors.incompleteOtp);
      return;
    }
    if (newMpin.length !== 6) {
      setError(COPY.auth.forgotPassword.errors.mpinLength);
      return;
    }
    if (newMpin !== confirmMpin) {
      setError(COPY.auth.forgotPassword.errors.mpinMismatch);
      return;
    }

    setError('');
    try {
      await AuthService.resetMpin(identifier, otp, newMpin);
      router.replace('/(auth)');
    } catch (err: any) {
      setError(
        err instanceof ApiError ? resolveCopyErrorMessage(err) : COPY.auth.forgotPassword.errors.resetFailedFallback
      );
    }
  });

  const isSubmitting = isSendingOtp || isResetting;

  const handleSendOtp = () => {
    void runSendOtp();
  };

  const handleResetComplete = () => {
    void runResetComplete();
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
        <View style={{ paddingTop: Platform.OS === 'ios' ? 16 : 24 }}>
          <Pressable
            onPress={() => router.back()}
            accessibilityRole="button"
            accessibilityLabel={COPY.common.actions.back}
            style={{
              width: 38,
              height: 38,
              borderRadius: 12,
              backgroundColor: colors.bgCard,
              borderWidth: 1,
              borderColor: colors.border,
              alignItems: 'center',
              justifyContent: 'center',
              marginBottom: 16,
            }}
          >
            <ArrowLeft size={18} color={colors.textPrimary} />
          </Pressable>
        </View>

        <View style={{ marginVertical: 'auto', gap: 16 }}>
          <Text style={{ fontSize: 24, fontWeight: '700', color: colors.textPrimary, fontFamily: 'Inter-Bold' }}>
            {COPY.auth.forgotPassword.title}
          </Text>
          <Text style={{ fontSize: 13, color: colors.textSecondary, fontFamily: 'Inter-Regular' }}>
            {COPY.auth.forgotPassword.subtitle}
          </Text>

          {step === 1 ? (
            <View style={{ gap: 12, paddingTop: 8 }}>
              <Text style={{ fontSize: 12, fontWeight: '500', color: colors.textSecondary, fontFamily: 'Inter-Medium' }}>
                {COPY.auth.forgotPassword.identifierLabel} <Text style={{ color: colors.expense }}>*</Text>
              </Text>
              <TextInput
                value={identifier}
                onChangeText={setIdentifier}
                placeholder={COPY.auth.forgotPassword.identifierPlaceholder}
                placeholderTextColor={colors.textMuted}
                autoCapitalize="none"
                autoComplete="username"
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
              {error ? <Text style={{ fontSize: 12, color: colors.expense }}>{error}</Text> : null}
              <Pressable
                onPress={handleSendOtp}
                disabled={isSubmitting}
                accessibilityRole="button"
                accessibilityLabel={COPY.auth.forgotPassword.sendResetOtpCta}
                style={{
                  height: 48,
                  width: '100%',
                  alignItems: 'center',
                  justifyContent: 'center',
                  borderRadius: 12,
                  backgroundColor: colors.primary,
                  opacity: isSubmitting ? 0.65 : 1,
                  marginTop: 12,
                }}
              >
                {isSubmitting ? (
                  <ActivityIndicator size="small" color="#ffffff" />
                ) : (
                  <Text style={{ fontSize: 14, fontWeight: '600', color: '#ffffff', fontFamily: 'Inter-SemiBold' }}>{COPY.auth.forgotPassword.sendResetOtpCta}</Text>
                )}
              </Pressable>
            </View>
          ) : (
            <View style={{ gap: 16, paddingTop: 8 }}>
              <Text style={{ fontSize: 12, fontWeight: '500', color: colors.textSecondary, fontFamily: 'Inter-Medium' }}>
                {COPY.auth.forgotPassword.otpLabel} <Text style={{ color: colors.expense }}>*</Text>
              </Text>
              <MpinInput length={6} value={otp} onChange={setOtp} showValue={true} />

              <Text style={{ fontSize: 12, fontWeight: '500', color: colors.textSecondary, fontFamily: 'Inter-Medium', paddingTop: 8 }}>
                {COPY.auth.forgotPassword.newMpinLabel} <Text style={{ color: colors.expense }}>*</Text>
              </Text>
              <MpinInput
                length={6}
                value={newMpin}
                onChange={(val) => {
                  setNewMpin(val);
                  if (val.length < 6 && confirmMpin) {
                    setConfirmMpin('');
                  }
                }}
                onComplete={() => {
                  setTimeout(() => {
                    confirmMpinRef.current?.focus();
                  }, 50);
                }}
                autoFocus={false}
                showValue={false}
              />

              <Text
                style={{
                  fontSize: 12,
                  fontWeight: '500',
                  color: newMpin.length < 6 ? colors.textMuted : colors.textSecondary,
                  fontFamily: 'Inter-Medium',
                  paddingTop: 8,
                }}
              >
                {COPY.auth.forgotPassword.confirmNewMpinLabel} <Text style={{ color: colors.expense }}>*</Text>
              </Text>
              <MpinInput
                ref={confirmMpinRef}
                length={6}
                value={confirmMpin}
                onChange={setConfirmMpin}
                disabled={newMpin.length < 6}
                autoFocus={false}
                showValue={false}
              />

              {error ? <Text style={{ fontSize: 12, color: colors.expense, textAlign: 'center' }}>{error}</Text> : null}

              <Pressable
                onPress={handleResetComplete}
                accessibilityRole="button"
                accessibilityLabel={COPY.auth.forgotPassword.saveAndLoginA11y}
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
                <Text style={{ fontSize: 14, fontWeight: '600', color: '#ffffff', fontFamily: 'Inter-SemiBold' }}>{COPY.auth.forgotPassword.saveAndLoginCta}</Text>
              </Pressable>
            </View>
          )}
        </View>

        <View />
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
