import React, { useState, useEffect } from 'react';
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
import { ShieldCheck, ArrowRight, Fingerprint, RotateCcw, Eye, EyeOff } from '../../components/icons';
import * as LocalAuthentication from 'expo-local-authentication';
import { MpinInput } from '../../components/ui/MpinInput';
import { useTheme } from '../../context/ThemeContext';
import { AuthService } from '../../services/AuthService';
import { ApiError } from '../../lib/apiClient';

interface SavedUser {
  identifier: string;
  displayName: string;
}

export default function LoginScreen() {
  const router = useRouter();
  const { colors, isDark } = useTheme();
  const [savedUser, setSavedUser] = useState<SavedUser | null>(null);
  const [isSwitchedMode, setIsSwitchedMode] = useState(false);
  const [identifier, setIdentifier] = useState('');
  const [mpin, setMpin] = useState('');
  const [showMpin, setShowMpin] = useState(false);
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  useEffect(() => {
    async function loadSavedUser() {
      const user = await AuthService.getSavedUser();
      if (user) {
        setSavedUser({ identifier: user.identifier, displayName: user.displayName });
      }
    }
    loadSavedUser();
  }, []);

  const activeIdentifier = (!isSwitchedMode && savedUser) ? savedUser.identifier : identifier;
  const activeDisplayName = (!isSwitchedMode && savedUser) 
    ? savedUser.displayName 
    : (identifier.includes('@') ? identifier.split('@')[0] : 'User');

  const handleSubmit = async () => {
    setHasSubmitted(true);
    setAuthError(null);
    if (!activeIdentifier.trim()) {
      setAuthError('Please enter your registered email or mobile number.');
      return;
    }
    if (mpin.length !== 6 || isSubmitting) return;

    setIsSubmitting(true);
    try {
      await AuthService.login(activeIdentifier, mpin);
      router.replace('/(tabs)');
    } catch (err: any) {
      if (err instanceof ApiError) {
        setAuthError(err.message);
      } else {
        setAuthError('Login failed. Please check your connection and try again.');
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleBiometricAuth = async () => {
    try {
      const hasHardware = await LocalAuthentication.hasHardwareAsync();
      const isEnrolled = await LocalAuthentication.isEnrolledAsync();

      if (hasHardware && isEnrolled) {
        const result = await LocalAuthentication.authenticateAsync({
          promptMessage: 'Unlock Ledger Finance Tracker',
          fallbackLabel: 'Use MPIN',
        });
        if (result.success) {
          const valid = await AuthService.restoreSession();
          if (valid) {
            router.replace('/(tabs)');
          } else {
            setAuthError('Session expired. Please sign in with your 6-digit MPIN.');
          }
        }
      }
    } catch {
      // Intentionally do nothing on biometric cancellation/failure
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
        {/* Top Header Row with Pinned Switch Account Trigger */}
        <View style={{ flexDirection: 'row', justifyContent: 'flex-end', alignItems: 'center', paddingTop: Platform.OS === 'ios' ? 16 : 24, minHeight: 36 }}>
          {!isSwitchedMode && savedUser && (
            <Pressable
              onPress={() => {
                setIsSwitchedMode(true);
                setMpin('');
              }}
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                gap: 6,
                paddingHorizontal: 12,
                paddingVertical: 6,
                borderRadius: 9999,
                borderWidth: 1,
                borderColor: colors.border,
                backgroundColor: colors.bgCard,
              }}
            >
              <RotateCcw size={12} color={colors.textSecondary} />
              <Text style={{ fontSize: 12, fontWeight: '500', color: colors.textSecondary, fontFamily: 'Inter-Medium' }}>
                Switch account
              </Text>
            </Pressable>
          )}
        </View>

        {/* Brand Header */}
        <View style={{ alignItems: 'center', marginVertical: 24 }}>
          <View
            style={{
              position: 'relative',
              width: 64,
              height: 64,
              alignItems: 'center',
              justifyContent: 'center',
              borderRadius: 24,
              backgroundColor: colors.primary,
              borderWidth: 1,
              borderColor: 'rgba(255, 255, 255, 0.2)',
              ...Platform.select({
                ios: {
                  shadowColor: colors.primary,
                  shadowOffset: { width: 0, height: 6 },
                  shadowOpacity: 0.35,
                  shadowRadius: 10,
                },
                android: {
                  elevation: 6,
                },
                web: {
                  boxShadow: '0 6px 16px rgba(124, 58, 237, 0.35)',
                },
              }),
            }}
          >
            <ShieldCheck size={36} color="#ffffff" />
            <View
              style={{
                position: 'absolute',
                top: -2,
                right: -2,
                width: 14,
                height: 14,
                borderRadius: 7,
                backgroundColor: '#10b981',
                borderWidth: 2,
                borderColor: colors.bgApp,
              }}
            />
          </View>

          {!isSwitchedMode && savedUser ? (
            <Text
              style={{
                marginTop: 16,
                fontSize: 24,
                fontWeight: '700',
                color: colors.textPrimary,
                textAlign: 'center',
                fontFamily: 'Inter-Bold',
                letterSpacing: -0.5,
              }}
            >
              Welcome back, {savedUser.displayName.split(' ')[0]}!
            </Text>
          ) : (
            <>
              <Text
                style={{
                  marginTop: 16,
                  fontSize: 24,
                  fontWeight: '700',
                  color: colors.textPrimary,
                  textAlign: 'center',
                  fontFamily: 'Inter-Bold',
                  letterSpacing: -0.5,
                }}
              >
                Welcome to Ledger
              </Text>
              <Text
                style={{
                  marginTop: 4,
                  fontSize: 12,
                  color: colors.textSecondary,
                  textAlign: 'center',
                  maxWidth: 260,
                  fontFamily: 'Inter-Regular',
                }}
              >
                Private, local-first personal finance app.
              </Text>
            </>
          )}
        </View>

        {/* Main Login Card */}
        <View
          style={{
            borderRadius: 24,
            borderWidth: 1,
            borderColor: colors.border,
            backgroundColor: colors.bgCard,
            padding: 20,
            gap: 16,
            ...Platform.select({
              ios: {
                shadowColor: colors.cardShadow,
                shadowOffset: { width: 0, height: 4 },
                shadowOpacity: 0.15,
                shadowRadius: 12,
              },
              android: {
                elevation: 3,
              },
              web: {
                boxShadow: '0 4px 16px rgba(0, 0, 0, 0.08)',
              },
            }),
          }}
        >
          {(isSwitchedMode || !savedUser) && (
            <View style={{ gap: 6 }}>
              <Text style={{ fontSize: 12, fontWeight: '500', color: colors.textSecondary, fontFamily: 'Inter-Medium' }}>
                Email or Mobile Number <Text style={{ color: colors.expense }}>*</Text>
              </Text>
              <TextInput
                value={identifier}
                onChangeText={setIdentifier}
                onBlur={() => setHasSubmitted(true)}
                placeholder="Email or 10-digit Mobile"
                placeholderTextColor={colors.textMuted}
                autoCapitalize="none"
                style={[
                  {
                    height: 48,
                    width: '100%',
                    borderRadius: 14,
                    borderWidth: 1,
                    borderColor: colors.border,
                    backgroundColor: colors.bgApp,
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
          )}

          {/* 6-Digit MPIN Input */}
          <View style={{ gap: 6, paddingTop: 4 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
              <Text style={{ fontSize: 12, fontWeight: '500', color: colors.textSecondary, fontFamily: 'Inter-Medium' }}>
                MPIN <Text style={{ color: colors.expense }}>*</Text>
              </Text>
              <Pressable
                onPress={() => setShowMpin(!showMpin)}
                style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}
              >
                {showMpin ? <EyeOff size={14} color={colors.primary} /> : <Eye size={14} color={colors.primary} />}
                <Text style={{ fontSize: 12, fontWeight: '500', color: colors.primary, fontFamily: 'Inter-Medium' }}>
                  {showMpin ? 'Hide' : 'Show'}
                </Text>
              </Pressable>
            </View>

            <MpinInput
              length={6}
              value={mpin}
              onChange={(val) => {
                setMpin(val);
                if (authError) setAuthError(null);
              }}
              hasError={Boolean(authError) || (hasSubmitted && mpin.length !== 6)}
              isSuccess={!authError && mpin.length === 6}
              showValue={showMpin}
              autoFocus={true}
            />
          </View>

          {authError ? (
            <View
              style={{
                borderRadius: 10,
                paddingHorizontal: 12,
                paddingVertical: 8,
                backgroundColor: 'rgba(244, 63, 94, 0.12)',
                borderWidth: 1,
                borderColor: 'rgba(244, 63, 94, 0.35)',
              }}
            >
              <Text style={{ fontSize: 12, color: colors.expense, fontFamily: 'Inter-Medium' }}>
                {authError}
              </Text>
            </View>
          ) : null}

          {/* Submit Log In CTA */}
          <Pressable
            onPress={handleSubmit}
            disabled={isSubmitting}
            accessibilityRole="button"
            accessibilityLabel="Log In"
            style={{
              height: 48,
              width: '100%',
              flexDirection: 'row',
              alignItems: 'center',
              justifyContent: 'center',
              gap: 8,
              borderRadius: 14,
              backgroundColor: colors.primary,
              opacity: isSubmitting ? 0.65 : 1,
              marginTop: 8,
              ...Platform.select({
                ios: {
                  shadowColor: colors.primary,
                  shadowOffset: { width: 0, height: 4 },
                  shadowOpacity: 0.3,
                  shadowRadius: 8,
                },
                android: {
                  elevation: 4,
                },
                web: {
                  boxShadow: '0 4px 12px rgba(124, 58, 237, 0.3)',
                },
              }),
            }}
          >
            {isSubmitting ? (
              <ActivityIndicator size="small" color="#ffffff" />
            ) : (
              <>
                <Text style={{ fontSize: 14, fontWeight: '700', color: '#ffffff', fontFamily: 'Inter-Bold' }}>Log In</Text>
                <ArrowRight size={16} color="#ffffff" />
              </>
            )}
          </Pressable>

          {/* Forgot MPIN? */}
          <View style={{ alignItems: 'center', paddingTop: 4 }}>
            <Pressable onPress={() => router.push('/(auth)/forgot-password')}>
              <Text style={{ fontSize: 12, fontWeight: '500', color: colors.primary, fontFamily: 'Inter-Medium' }}>
                Forgot MPIN?
              </Text>
            </Pressable>
          </View>

          {/* Divider */}
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 4 }}>
            <View style={{ height: 1, flex: 1, backgroundColor: colors.border }} />
            <Text
              style={{
                fontSize: 11,
                fontWeight: '500',
                textTransform: 'uppercase',
                letterSpacing: 0.8,
                color: colors.textMuted,
                fontFamily: 'Inter-Medium',
              }}
            >
              or instant access
            </Text>
            <View style={{ height: 1, flex: 1, backgroundColor: colors.border }} />
          </View>

          {/* Biometric Quick Unlock */}
          <Pressable
            onPress={handleBiometricAuth}
            style={{
              height: 48,
              width: '100%',
              flexDirection: 'row',
              alignItems: 'center',
              justifyContent: 'center',
              gap: 8,
              borderRadius: 14,
              borderWidth: 1,
              borderColor: colors.border,
              backgroundColor: colors.bgApp,
            }}
          >
            <Fingerprint size={18} color="#10b981" />
            <Text style={{ fontSize: 12, fontWeight: '600', color: colors.textPrimary, fontFamily: 'Inter-SemiBold' }}>
              Biometric Passkey / Face ID
            </Text>
          </Pressable>
        </View>

        {/* Navigation to Signup */}
        <View style={{ alignItems: 'center', marginVertical: 16 }}>
          <Pressable onPress={() => router.push('/(auth)/signup')}>
            <Text style={{ fontSize: 12, color: colors.textSecondary, fontFamily: 'Inter-Regular' }}>
              Don't have an account yet?{' '}
              <Text style={{ fontWeight: '600', color: colors.primary, fontFamily: 'Inter-SemiBold' }}>
                Create Account
              </Text>
            </Text>
          </Pressable>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
