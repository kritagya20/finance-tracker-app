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
import { ShieldCheck, ArrowRight, RotateCcw, Eye, EyeOff } from '../../components/icons';
import { MpinInput } from '../../components/ui/MpinInput';
import { useTheme } from '../../context/ThemeContext';
import { AuthService } from '../../services/AuthService';
import { ApiError, AUTH_ACCESS_TOKEN_KEY } from '../../lib/apiClient';
import { useGuardedMutation } from '@/hooks/useGuardedMutation';
import { getSecureItem } from '../../lib/secureStorage';
import { COPY, resolveCopyErrorMessage } from '@/constants/copy';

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
  const [authError, setAuthError] = useState<string | null>(null);

  useEffect(() => {
    async function loadActiveUserFromServer() {
      try {
        const token = await getSecureItem(AUTH_ACCESS_TOKEN_KEY);
        if (!token) return;
        const user = await AuthService.getMe();
        if (user) {
          setSavedUser({
            identifier: user.email || user.mobile || '',
            displayName: user.name || '',
          });
        }
      } catch {
        // No active authenticated session
      }
    }
    loadActiveUserFromServer();
  }, []);

  const activeIdentifier = (!isSwitchedMode && savedUser) ? savedUser.identifier : identifier;

  const { execute: runSubmit, isSubmitting } = useGuardedMutation(async () => {
    setHasSubmitted(true);
    setAuthError(null);
    if (!activeIdentifier.trim()) {
      setAuthError(COPY.auth.login.errors.missingIdentifier);
      return;
    }
    if (mpin.length !== 6) return;

    try {
      await AuthService.login(activeIdentifier, mpin);
      router.replace('/(tabs)');
    } catch (err: any) {
      if (err instanceof ApiError) {
        setAuthError(resolveCopyErrorMessage(err));
      } else {
        setAuthError(COPY.auth.login.errors.loginFailedFallback);
      }
    }
  });

  const handleSubmit = () => {
    void runSubmit();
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
                {COPY.auth.login.switchAccount}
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
              {COPY.auth.login.welcomeBackTitle(savedUser.displayName.split(' ')[0])}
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
                {COPY.auth.login.welcomeTitle}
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
                {COPY.auth.login.subtitle}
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
                {COPY.auth.login.identifierLabel} <Text style={{ color: colors.expense }}>*</Text>
              </Text>
              <TextInput
                value={identifier}
                onChangeText={setIdentifier}
                onBlur={() => setHasSubmitted(true)}
                placeholder={COPY.auth.login.identifierPlaceholder}
                placeholderTextColor={colors.textMuted}
                autoCapitalize="none"
                autoComplete="username"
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
                className="outline-none input-bg-app"
              />
            </View>
          )}

          {/* 6-Digit MPIN Input */}
          <View style={{ gap: 6, paddingTop: 4 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
              <Text style={{ fontSize: 12, fontWeight: '500', color: colors.textSecondary, fontFamily: 'Inter-Medium' }}>
                {COPY.auth.login.mpinLabel} <Text style={{ color: colors.expense }}>*</Text>
              </Text>
              <Pressable
                onPress={() => setShowMpin(!showMpin)}
                hitSlop={8}
                accessibilityRole="button"
                accessibilityLabel={showMpin ? COPY.auth.login.hideMpinA11y : COPY.auth.login.showMpinA11y}
                style={{ alignItems: 'center', justifyContent: 'center', padding: 2 }}
              >
                {showMpin ? <EyeOff size={20} color={colors.primary} /> : <Eye size={20} color={colors.primary} />}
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
            accessibilityLabel={COPY.auth.login.submitCta}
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
                <Text style={{ fontSize: 14, fontWeight: '700', color: '#ffffff', fontFamily: 'Inter-Bold' }}>{COPY.auth.login.submitCta}</Text>
                <ArrowRight size={16} color="#ffffff" />
              </>
            )}
          </Pressable>

          {/* Forgot MPIN? */}
          <View style={{ alignItems: 'center', paddingTop: 4 }}>
            <Pressable onPress={() => router.push('/(auth)/forgot-password')}>
              <Text style={{ fontSize: 12, fontWeight: '500', color: colors.primary, fontFamily: 'Inter-Medium' }}>
                {COPY.auth.login.forgotMpinCta}
              </Text>
            </Pressable>
          </View>
        </View>

        {/* Navigation to Signup */}
        <View style={{ alignItems: 'center', marginVertical: 16 }}>
          <Pressable onPress={() => router.push('/(auth)/signup')}>
            <Text style={{ fontSize: 12, color: colors.textSecondary, fontFamily: 'Inter-Regular' }}>
              {COPY.auth.login.signupPrompt}{' '}
              <Text style={{ fontWeight: '600', color: colors.primary, fontFamily: 'Inter-SemiBold' }}>
                {COPY.auth.login.signupLink}
              </Text>
            </Text>
          </Pressable>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
