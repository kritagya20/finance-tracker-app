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
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleSendOtp = async () => {
    if (!identifier.trim()) {
      setError('Please enter your registered mobile or email.');
      return;
    }
    if (isSubmitting) return;
    setError('');
    setIsSubmitting(true);
    try {
      await AuthService.requestResetOtp(identifier);
      setStep(2);
    } catch (err: any) {
      setError(err instanceof ApiError ? err.message : 'Unable to send OTP. Please check your details.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleResetComplete = async () => {
    if (otp.length !== 6) {
      setError('Enter the 6-digit verification code.');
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
    if (isSubmitting) return;

    setError('');
    setIsSubmitting(true);
    try {
      await AuthService.resetMpin(identifier, otp, newMpin);
      router.replace('/(auth)');
    } catch (err: any) {
      setError(err instanceof ApiError ? err.message : 'MPIN reset failed. Please retry.');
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
        <View style={{ paddingTop: Platform.OS === 'ios' ? 16 : 24 }}>
          <Pressable
            onPress={() => router.back()}
            accessibilityRole="button"
            accessibilityLabel="Go back"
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
            Reset Security MPIN
          </Text>
          <Text style={{ fontSize: 13, color: colors.textSecondary, fontFamily: 'Inter-Regular' }}>
            Verify your registered identity to reset your lock screen PIN.
          </Text>

          {step === 1 ? (
            <View style={{ gap: 12, paddingTop: 8 }}>
              <Text style={{ fontSize: 12, fontWeight: '500', color: colors.textSecondary, fontFamily: 'Inter-Medium' }}>
                Mobile Number or Email <Text style={{ color: colors.expense }}>*</Text>
              </Text>
              <TextInput
                value={identifier}
                onChangeText={setIdentifier}
                placeholder="Enter registered mobile or email"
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
                accessibilityLabel="Send Reset OTP"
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
                  <Text style={{ fontSize: 14, fontWeight: '600', color: '#ffffff', fontFamily: 'Inter-SemiBold' }}>Send Reset OTP</Text>
                )}
              </Pressable>
            </View>
          ) : (
            <View style={{ gap: 16, paddingTop: 8 }}>
              <Text style={{ fontSize: 12, fontWeight: '500', color: colors.textSecondary, fontFamily: 'Inter-Medium' }}>
                Enter 6-Digit Verification Code <Text style={{ color: colors.expense }}>*</Text>
              </Text>
              <MpinInput length={6} value={otp} onChange={setOtp} showValue={true} />

              <Text style={{ fontSize: 12, fontWeight: '500', color: colors.textSecondary, fontFamily: 'Inter-Medium', paddingTop: 8 }}>
                New 6-Digit MPIN <Text style={{ color: colors.expense }}>*</Text>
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
                Confirm New 6-Digit MPIN <Text style={{ color: colors.expense }}>*</Text>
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
                accessibilityLabel="Save New MPIN and Log In"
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
                <Text style={{ fontSize: 14, fontWeight: '600', color: '#ffffff', fontFamily: 'Inter-SemiBold' }}>Save New MPIN & Log In</Text>
              </Pressable>
            </View>
          )}
        </View>

        <View />
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
