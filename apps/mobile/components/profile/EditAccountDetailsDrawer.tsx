import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  Modal,
  Pressable,
  TextInput,
  ScrollView,
  StyleSheet,
  ActivityIndicator,
  Platform,
} from 'react-native';
import * as Haptics from 'expo-haptics';
import { X, User, Mail, Phone, Lock, AlertCircle } from '../icons';
import { UserProfile } from '@/domain/models/types';

interface EditAccountDetailsDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  profile: UserProfile | null;
  onSave: (updates: Partial<UserProfile>) => Promise<void> | void;
}

export const EditAccountDetailsDrawer: React.FC<EditAccountDetailsDrawerProps> = ({
  isOpen,
  onClose,
  profile,
  onSave,
}) => {
  const [name, setName] = useState(profile?.name || 'Alex');
  const [email, setEmail] = useState(profile?.email || 'alex@example.com');
  const phone = profile?.mobile || profile?.phone || '+91 98765 43210';

  const [nameTouched, setNameTouched] = useState(false);
  const [emailTouched, setEmailTouched] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [generalError, setGeneralError] = useState<string | null>(null);

  useEffect(() => {
    if (isOpen && profile) {
      setName(profile.name || 'Alex');
      setEmail(profile.email || 'alex@example.com');
      setNameTouched(false);
      setEmailTouched(false);
      setGeneralError(null);
      setIsSubmitting(false);
    }
  }, [isOpen, profile]);

  const isNameValid = name.trim().length >= 2;
  const isEmailValid = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());

  const showNameError = nameTouched && !isNameValid;
  const showEmailError = emailTouched && !isEmailValid;

  const handleSubmit = async () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
    setNameTouched(true);
    setEmailTouched(true);

    if (!isNameValid) {
      setGeneralError('Please enter a valid full name (at least 2 characters).');
      return;
    }

    if (!isEmailValid) {
      setGeneralError('Please enter a valid email address.');
      return;
    }

    setGeneralError(null);
    setIsSubmitting(true);

    try {
      await onSave({
        name: name.trim(),
        email: email.trim(),
      });
      onClose();
    } catch {
      setGeneralError('Failed to update account details. Please try again.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Modal
      visible={isOpen}
      transparent
      animationType="slide"
      onRequestClose={onClose}
    >
      <View style={styles.backdrop}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} />

        <View style={styles.sheetContainer}>
          {/* Pull Handle */}
          <View className="w-9 h-1 bg-slate-700/60 rounded-full mx-auto mb-4" />

          {/* Header Bar */}
          <View className="flex-row items-center justify-between pb-4 border-b border-slate-800">
            <View>
              <Text className="text-white text-lg font-bold font-sans">
                Edit Account Details
              </Text>
              <Text className="text-slate-400 text-xs font-sans mt-0.5">
                Update display name and email address
              </Text>
            </View>
            <Pressable
              onPress={onClose}
              className="size-9 rounded-full bg-slate-800 items-center justify-center active:scale-95"
              hitSlop={8}
              accessibilityRole="button"
              accessibilityLabel="Close"
            >
              <X size={18} color="#94a3b8" />
            </Pressable>
          </View>

          <ScrollView showsVerticalScrollIndicator={false} className="my-4">
            {generalError && (
              <View className="flex-row items-center p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 mb-4">
                <AlertCircle size={16} color="#fb7185" className="mr-2" />
                <Text className="text-rose-400 text-xs font-sans flex-1">
                  {generalError}
                </Text>
              </View>
            )}

            {/* Full Name */}
            <View className="mb-4">
              <Text className="text-slate-300 text-xs font-semibold font-sans mb-1.5">
                Full Name <Text className="text-rose-500 ml-0.5">*</Text>
              </Text>
              <View className="flex-row items-center px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-800">
                <User size={16} color="#64748b" />
                <TextInput
                  value={name}
                  onChangeText={(t) => {
                    setName(t);
                    if (generalError) setGeneralError(null);
                  }}
                  onBlur={() => setNameTouched(true)}
                  placeholder="Your full name"
                  placeholderTextColor="#64748b"
                  className="flex-1 ml-2.5 text-slate-100 font-sans text-sm"
                />
              </View>
              {showNameError && (
                <Text className="text-rose-400 text-[11px] font-sans mt-1">
                  Name must be at least 2 characters.
                </Text>
              )}
            </View>

            {/* Email Address */}
            <View className="mb-4">
              <Text className="text-slate-300 text-xs font-semibold font-sans mb-1.5">
                Email Address <Text className="text-rose-500 ml-0.5">*</Text>
              </Text>
              <View className="flex-row items-center px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-800">
                <Mail size={16} color="#64748b" />
                <TextInput
                  value={email}
                  onChangeText={(t) => {
                    setEmail(t);
                    if (generalError) setGeneralError(null);
                  }}
                  onBlur={() => setEmailTouched(true)}
                  placeholder="your.email@example.com"
                  placeholderTextColor="#64748b"
                  keyboardType="email-address"
                  autoCapitalize="none"
                  className="flex-1 ml-2.5 text-slate-100 font-sans text-sm"
                />
              </View>
              {showEmailError && (
                <Text className="text-rose-400 text-[11px] font-sans mt-1">
                  Please enter a valid email address.
                </Text>
              )}
            </View>

            {/* Registered Phone (Read-Only) */}
            <View className="mb-4">
              <View className="flex-row items-center justify-between mb-1.5">
                <Text className="text-slate-300 text-xs font-semibold font-sans">
                  Registered Mobile
                </Text>
                <View className="flex-row items-center gap-x-1">
                  <Lock size={11} color="#64748b" />
                  <Text className="text-slate-500 text-[10px] font-sans">
                    Read-only
                  </Text>
                </View>
              </View>
              <View className="flex-row items-center px-3.5 py-2.5 rounded-xl bg-slate-950/60 border border-slate-800/60 opacity-80">
                <Phone size={16} color="#475569" />
                <Text className="flex-1 ml-2.5 text-slate-400 font-mono text-sm">
                  {phone}
                </Text>
              </View>
            </View>
          </ScrollView>

          {/* Primary Action Button */}
          <Pressable
            onPress={handleSubmit}
            disabled={isSubmitting}
            accessibilityRole="button"
            accessibilityLabel="Save Changes"
            className="h-12 rounded-xl bg-violet-600 active:bg-violet-700 items-center justify-center active:scale-[0.97] mt-2 shadow-lg shadow-violet-600/30"
          >
            {isSubmitting ? (
              <ActivityIndicator color="#ffffff" size="small" />
            ) : (
              <Text className="text-white font-bold font-sans text-base">
                Save Changes
              </Text>
            )}
          </Pressable>
        </View>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.75)',
    justifyContent: 'flex-end',
    alignItems: 'center',
    width: '100%',
  },
  sheetContainer: {
    width: '100%',
    maxWidth: 500,
    alignSelf: 'center',
    backgroundColor: '#0f172a', // Slate-900
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    borderTopWidth: 1,
    borderLeftWidth: 1,
    borderRightWidth: 1,
    borderColor: '#1e293b', // Slate-800
    padding: 20,
    maxHeight: '90%',
    ...Platform.select({
      ios: {
        shadowColor: '#000000',
        shadowOffset: { width: 0, height: -10 },
        shadowOpacity: 0.5,
        shadowRadius: 20,
      },
      android: {
        elevation: 24,
      },
      web: {
        boxShadow: '0 -10px 20px rgba(0, 0, 0, 0.5)',
      },
    }),
  },
});
