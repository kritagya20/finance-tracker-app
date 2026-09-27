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
import * as LocalAuthentication from 'expo-local-authentication';
import { MpinInput } from '../../components/ui/MpinInput';

interface SavedUser {
  identifier: string;
  displayName: string;
}

export default function LoginScreen() {
  const router = useRouter();
  const [savedUser, setSavedUser] = useState<SavedUser | null>(null);
  const [isSwitchedMode, setIsSwitchedMode] = useState(false);
  const [identifier, setIdentifier] = useState('');
  const [mpin, setMpin] = useState('');
  const [showMpin, setShowMpin] = useState(false);
  const [hasSubmitted, setHasSubmitted] = useState(false);

  useEffect(() => {
    async function loadSavedUser() {
      try {
        const raw = await SecureStore.getItemAsync('ledger_last_user');
        if (raw) {
          setSavedUser(JSON.parse(raw));
        }
      } catch {
        // fallback
      }
    }
    loadSavedUser();
  }, []);

  const activeIdentifier = (!isSwitchedMode && savedUser) ? savedUser.identifier : identifier;
  const activeDisplayName = (!isSwitchedMode && savedUser) ? savedUser.displayName : identifier.split('@')[0] || 'User';

  const handleLoginSuccess = async () => {
    try {
      const userPayload: SavedUser = {
        identifier: activeIdentifier,
        displayName: activeDisplayName,
      };
      await SecureStore.setItemAsync('ledger_last_user', JSON.stringify(userPayload));
      await SecureStore.setItemAsync('is_authenticated', 'true');
    } catch {
      // fallback
    }

    router.replace('/(tabs)');
  };

  const handleSubmit = () => {
    setHasSubmitted(true);
    if (mpin.length !== 6) return;
    handleLoginSuccess();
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
          handleLoginSuccess();
        }
      } else {
        handleLoginSuccess();
      }
    } catch {
      handleLoginSuccess();
    }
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
        {/* Top Header Row with Sleek Low-Attraction Switch Account Trigger */}
        <View className="flex flex-row justify-between items-center pt-8">
          <View />
          {!isSwitchedMode && savedUser && (
            <Pressable
              onPress={() => {
                setIsSwitchedMode(true);
                setMpin('');
              }}
              className="flex flex-row items-center space-x-1.5 px-3 py-1.5 rounded-full border border-theme-border/40 bg-theme-card-subtle/50 active:bg-theme-card-hover"
            >
              <Text className="text-xs font-medium text-theme-muted">Switch account</Text>
            </Pressable>
          )}
        </View>

        {/* Brand Header */}
        <View className="items-center my-6">
          <View className="flex size-16 items-center justify-center rounded-3xl bg-gradient-to-br from-violet-600 via-violet-500 to-indigo-600 shadow-xl">
            <Text className="text-white text-2xl font-bold">L</Text>
          </View>

          {!isSwitchedMode && savedUser ? (
            <Text className="mt-4 text-2xl font-bold text-theme-primary text-center">
              Welcome back, {savedUser.displayName.split(' ')[0]}!
            </Text>
          ) : (
            <>
              <Text className="mt-4 text-2xl font-bold text-theme-primary text-center">
                Welcome to Ledger
              </Text>
              <Text className="mt-1 text-xs text-theme-muted text-center max-w-[260px]">
                Private, local-first personal finance app.
              </Text>
            </>
          )}
        </View>

        {/* Main Form Container */}
        <View className="rounded-3xl border border-theme-border/60 bg-theme-card p-5 space-y-4 shadow-sm">
          {(isSwitchedMode || !savedUser) && (
            <View className="space-y-1.5">
              <Text className="text-xs font-medium text-theme-secondary">
                Email or Mobile Number <Text className="text-rose-500">*</Text>
              </Text>
              <TextInput
                value={identifier}
                onChangeText={setIdentifier}
                placeholder="Email or 10-digit Mobile"
                placeholderTextColor="#64748b"
                autoCapitalize="none"
                className="h-12 w-full rounded-xl border border-theme-border/60 bg-theme-input px-4 text-sm font-medium text-theme-primary"
              />
            </View>
          )}

          {/* 6-Digit MPIN Input */}
          <View className="space-y-1.5">
            <View className="flex flex-row items-center justify-between">
              <Text className="text-xs font-medium text-theme-secondary">
                MPIN <Text className="text-rose-500">*</Text>
              </Text>
              <Pressable onPress={() => setShowMpin(!showMpin)}>
                <Text className="text-xs font-medium text-violet-600 dark:text-violet-400">
                  {showMpin ? 'Hide' : 'Show'}
                </Text>
              </Pressable>
            </View>

            <MpinInput
              length={6}
              value={mpin}
              onChange={setMpin}
              hasError={hasSubmitted && mpin.length !== 6}
              isSuccess={mpin.length === 6}
              showValue={showMpin}
            />
          </View>

          {/* Submit Log In CTA */}
          <Pressable
            onPress={handleSubmit}
            className="h-12 w-full items-center justify-center rounded-xl bg-gradient-to-r from-violet-600 to-violet-500 shadow-md active:opacity-90 mt-2"
          >
            <Text className="text-sm font-semibold text-white">Log In</Text>
          </Pressable>

          {/* Forgot MPIN? (Centered below Log In) */}
          <View className="items-center pt-1">
            <Pressable onPress={() => router.push('/(auth)/forgot-password')}>
              <Text className="text-xs font-medium text-violet-600 dark:text-violet-400">
                Forgot MPIN?
              </Text>
            </Pressable>
          </View>

          {/* Biometric Quick Unlock */}
          <Pressable
            onPress={handleBiometricAuth}
            className="h-12 w-full flex flex-row items-center justify-center space-x-2 rounded-xl border border-theme-border/60 bg-theme-card-subtle active:bg-theme-card-hover mt-3"
          >
            <Text className="text-xs font-medium text-theme-primary">
              Unlock with Biometrics / Face ID
            </Text>
          </Pressable>
        </View>

        {/* Navigation to Signup */}
        <View className="items-center my-4">
          <Pressable onPress={() => router.push('/(auth)/signup')}>
            <Text className="text-xs text-theme-muted">
              Don't have an account yet?{' '}
              <Text className="font-semibold text-violet-600 dark:text-violet-400">
                Create Account
              </Text>
            </Text>
          </Pressable>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
