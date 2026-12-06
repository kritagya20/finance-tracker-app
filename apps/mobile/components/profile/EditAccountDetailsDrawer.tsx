import React, { useState, useEffect, useMemo } from 'react';
import {
  View,
  Text,
  Modal,
  Pressable,
  TextInput,
  ScrollView,
  StyleSheet,
  Platform,
} from 'react-native';
import * as Haptics from 'expo-haptics';
import { User, Mail, Phone, AlertCircle } from '../icons';
import { UserProfile } from '@/domain/models/types';
import { useTheme } from '../../context/ThemeContext';
import { useToast } from '../../context/ToastContext';
import { LockedInputField } from '../ui/LockedInputField';
import { ActionButton } from '../ui/ActionButton';
import { useFormDirtyState, useGuardedMutation } from '@/hooks/useGuardedMutation';
import { COPY } from '@/constants/copy';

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
  const { colors } = useTheme();
  const toast = useToast();
  const [name, setName] = useState(profile?.name || '');
  const email = profile?.email || '';
  const phone = profile?.mobile || profile?.phone || '';

  const [nameTouched, setNameTouched] = useState(false);
  const [generalError, setGeneralError] = useState<string | null>(null);

  useEffect(() => {
    if (isOpen && profile) {
      setName(profile.name || '');
      setNameTouched(false);
      setGeneralError(null);
    }
  }, [isOpen, profile]);

  const baselineSnapshot = useMemo(
    () => ({ name: profile?.name || '' }),
    [profile?.name]
  );
  const currentSnapshot = useMemo(() => ({ name }), [name]);
  const { isDirty } = useFormDirtyState(baselineSnapshot, currentSnapshot);

  const isNameValid = name.trim().length >= 2;
  const showNameError = nameTouched && !isNameValid;

  const { execute: runSave, isSubmitting } = useGuardedMutation(
    async () => {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
      setNameTouched(true);

      if (!isNameValid) {
        setGeneralError(COPY.profile.editAccountDetails.errors.invalidNameSubmit);
        return;
      }

      setGeneralError(null);
      try {
        await onSave({
          name: name.trim(),
        });
        onClose();
      } catch {
        setGeneralError(COPY.profile.editAccountDetails.errors.updateFailedFallback);
      }
    },
    {
      isDirty,
      onNoChanges: () => {
        toast.info('No changes to save');
        onClose();
      },
    }
  );

  return (
    <Modal
      visible={isOpen}
      transparent
      animationType="slide"
      onRequestClose={() => {
        if (!isSubmitting) onClose();
      }}
    >
      <View style={styles.backdrop}>
        <Pressable
          style={StyleSheet.absoluteFill}
          onPress={() => {
            if (!isSubmitting) onClose();
          }}
        />

        <View style={[styles.sheetContainer, { backgroundColor: colors.bgCard, borderColor: colors.border }]}>
          {/* Pull Handle */}
          <View style={{ backgroundColor: colors.borderSubtle }} className="w-9 h-1 rounded-full mx-auto mb-4" />

          {/* Header Bar */}
          <View style={{ borderBottomColor: colors.borderDivider }} className="pb-4 border-b">
            <Text style={{ color: colors.textPrimary }} className="text-lg font-bold font-sans">
              {COPY.profile.editAccountDetails.title}
            </Text>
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

            {/* Full Name (Editable) */}
            <View className="mb-4">
              <Text style={{ color: colors.textSecondary }} className="text-xs font-semibold font-sans mb-1.5">
                {COPY.profile.editAccountDetails.fullNameLabel} <Text className="text-rose-500 ml-0.5">*</Text>
              </Text>
              <View
                style={{ backgroundColor: colors.bgApp, borderColor: colors.border }}
                className="flex-row items-center px-3.5 py-2.5 rounded-xl border"
              >
                <User size={16} color={colors.textSecondary} />
                <TextInput
                  value={name}
                  onChangeText={(t) => {
                    setName(t);
                    if (generalError) setGeneralError(null);
                  }}
                  onBlur={() => setNameTouched(true)}
                  placeholder={COPY.profile.editAccountDetails.fullNamePlaceholder}
                  placeholderTextColor={colors.textMuted}
                  autoComplete="name"
                  style={[{ color: colors.textPrimary }, Platform.select({ web: { outlineStyle: 'none' } as any })]}
                  className="flex-1 ml-2.5 font-sans text-sm outline-none input-bg-app"
                />
              </View>
              {showNameError && (
                <Text className="text-rose-400 text-[11px] font-sans mt-1">
                  {COPY.profile.editAccountDetails.errors.invalidNameInline}
                </Text>
              )}
            </View>

            {/* Email Address (Non-Editable with Lock Icon Inside) */}
            <LockedInputField
              label={COPY.profile.editAccountDetails.emailLabel}
              value={email}
              leftIcon={<Mail size={16} color={colors.textSecondary} />}
            />

            {/* Registered Phone (Non-Editable with Lock Icon Inside) */}
            <LockedInputField
              label={COPY.profile.editAccountDetails.mobileLabel}
              value={phone}
              isMono={true}
              leftIcon={<Phone size={16} color={colors.textSecondary} />}
            />
          </ScrollView>

          {/* Primary Action Button */}
          <ActionButton
            onPress={() => runSave()}
            isLoading={isSubmitting}
            label={COPY.common.actions.saveChanges}
            accessibilityLabel={COPY.common.actions.saveChanges}
            className="mt-2 shadow-lg"
          />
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
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    borderTopWidth: 1,
    borderLeftWidth: 1,
    borderRightWidth: 1,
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
