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
import { ShieldCheck, ArrowRight, Fingerprint, RotateCcw, Eye, EyeOff, Mail, Phone } from '../../components/icons';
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
  const activeDisplayName = (!isSwitchedMode && savedUser) 
    ? savedUser.displayName 
    : (identifier.includes('@') ? identifier.split('@')[0] : 'User');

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
      }
    } catch {
      // Intentionally do nothing on biometric cancellation/failure
    }
  };

  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      className="flex-1 bg-slate-950"
    >
      <ScrollView
        contentContainerStyle={{ flexGrow: 1, justifyContent: 'space-between', padding: 24 }}
        keyboardShouldPersistTaps="handled"
      >
        {/* Top Header Row with Pinned Switch Account Trigger */}
        <View className="flex flex-row justify-between items-center pt-6">
          <View />
          {!isSwitchedMode && savedUser && (
            <Pressable
              onPress={() => {
                setIsSwitchedMode(true);
                setMpin('');
              }}
              className="flex flex-row items-center gap-x-1.5 px-3 py-1.5 rounded-full border border-slate-800 bg-slate-900/60 active:bg-slate-800"
            >
              <RotateCcw size={12} color="#94a3b8" />
              <Text className="text-xs font-medium text-slate-400">Switch account</Text>
            </Pressable>
          )}
        </View>

        {/* Brand Header */}
        <View className="items-center my-6">
          <View className="relative flex size-16 items-center justify-center rounded-3xl bg-violet-600 shadow-xl shadow-violet-950/60 border border-violet-400/20">
            <ShieldCheck size={36} color="#ffffff" />
            <View className="absolute -top-1 -right-1 size-3.5 rounded-full bg-emerald-500 border-2 border-slate-950" />
          </View>

          {!isSwitchedMode && savedUser ? (
            <Text className="mt-4 text-2xl font-bold text-white text-center font-sans tracking-tight">
              Welcome back, {savedUser.displayName.split(' ')[0]}!
            </Text>
          ) : (
            <>
              <Text className="mt-4 text-2xl font-bold text-white text-center font-sans tracking-tight">
                Welcome to Ledger
              </Text>
              <Text className="mt-1 text-xs text-slate-400 text-center max-w-[260px] font-sans">
                Private, local-first personal finance app.
              </Text>
            </>
          )}
        </View>

        {/* Main Login Card */}
        <View className="rounded-3xl border border-slate-800 bg-slate-900 p-5 gap-y-4 shadow-xl">
          {(isSwitchedMode || !savedUser) && (
            <View className="gap-y-1.5">
              <Text className="text-xs font-medium text-slate-300 font-sans">
                Email or Mobile Number <Text className="text-rose-500">*</Text>
              </Text>
              <View className="relative justify-center">
                <TextInput
                  value={identifier}
                  onChangeText={setIdentifier}
                  onBlur={() => setHasSubmitted(true)}
                  placeholder="Email or 10-digit Mobile"
                  placeholderTextColor="#64748b"
                  autoCapitalize="none"
                  className="h-12 w-full rounded-2xl border border-slate-800 bg-slate-950 px-4 text-sm font-medium text-white"
                />
              </View>
            </View>
          )}

          {/* 6-Digit MPIN Input with Native Keyboard Trigger */}
          <View className="gap-y-1.5 pt-1">
            <View className="flex flex-row items-center justify-between">
              <Text className="text-xs font-medium text-slate-300 font-sans">
                MPIN <Text className="text-rose-500">*</Text>
              </Text>
              <Pressable
                onPress={() => setShowMpin(!showMpin)}
                className="flex flex-row items-center gap-x-1"
              >
                {showMpin ? <EyeOff size={14} color="#a7f3d0" /> : <Eye size={14} color="#a7f3d0" />}
                <Text className="text-xs font-medium text-violet-400">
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
              autoFocus={true}
            />
          </View>

          {/* Submit Log In CTA */}
          <Pressable
            onPress={handleSubmit}
            accessibilityRole="button"
            accessibilityLabel="Log In"
            className="h-12 w-full flex-row items-center justify-center gap-x-2 rounded-2xl bg-violet-600 active:bg-violet-700 shadow-lg shadow-violet-900/30 active:scale-[0.97] mt-2"
          >
            <Text className="text-sm font-bold text-white font-sans">Log In</Text>
            <ArrowRight size={16} color="#ffffff" />
          </Pressable>

          {/* Forgot MPIN? */}
          <View className="items-center pt-1">
            <Pressable onPress={() => router.push('/(auth)/forgot-password')}>
              <Text className="text-xs font-medium text-violet-400">
                Forgot MPIN?
              </Text>
            </Pressable>
          </View>

          {/* Divider */}
          <View className="flex-row items-center gap-x-3 py-1">
            <View className="h-px flex-1 bg-slate-800" />
            <Text className="text-[11px] font-medium uppercase tracking-wider text-slate-500 font-sans">
              or instant access
            </Text>
            <View className="h-px flex-1 bg-slate-800" />
          </View>

          {/* Biometric Quick Unlock */}
          <Pressable
            onPress={handleBiometricAuth}
            className="h-12 w-full flex flex-row items-center justify-center gap-x-2 rounded-2xl border border-slate-800 bg-slate-950 active:bg-slate-800/80"
          >
            <Fingerprint size={18} color="#34d399" />
            <Text className="text-xs font-semibold text-slate-200 font-sans">
              Biometric Passkey / Face ID
            </Text>
          </Pressable>
        </View>

        {/* Navigation to Signup */}
        <View className="items-center my-4">
          <Pressable onPress={() => router.push('/(auth)/signup')}>
            <Text className="text-xs text-slate-400 font-sans">
              Don't have an account yet?{' '}
              <Text className="font-semibold text-violet-400 font-sans">
                Create Account
              </Text>
            </Text>
          </Pressable>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
