import React, { useState } from 'react';
import { View, Text, Pressable, ActivityIndicator } from 'react-native';
import { Lock, Shield, CheckCircle2 } from '../icons';
import { MpinInput } from '../ui/MpinInput';
import { DrawerShell } from '../ui/DrawerShell';
import { DrawerHeader } from '../ui/DrawerHeader';
import { useTheme } from '../../context/ThemeContext';
import { AuthService } from '@/services/AuthService';
import { ApiError } from '@/lib/apiClient';

interface ChangeMpinDrawerProps {
  visible: boolean;
  onClose: () => void;
  onSuccess: (newMpin: string) => void;
}

type Stage = 'CHALLENGE' | 'NEW_MPIN' | 'CONFIRM_MPIN' | 'SUCCESS';

export const ChangeMpinDrawer: React.FC<ChangeMpinDrawerProps> = ({
  visible,
  onClose,
  onSuccess,
}) => {
  const { colors } = useTheme();
  const [stage, setStage] = useState<Stage>('CHALLENGE');
  const [oldMpin, setOldMpin] = useState('');
  const [newMpin, setNewMpin] = useState('');
  const [confirmMpin, setConfirmMpin] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleReset = () => {
    setStage('CHALLENGE');
    setOldMpin('');
    setNewMpin('');
    setConfirmMpin('');
    setError(null);
    setIsSubmitting(false);
  };

  const handleVerifyCurrent = (pin: string) => {
    setOldMpin(pin);
    setError(null);
    setStage('NEW_MPIN');
  };

  const handleSetNew = (pin: string) => {
    setNewMpin(pin);
    setError(null);
    setStage('CONFIRM_MPIN');
  };

  const handleConfirmNew = async (pin: string) => {
    setConfirmMpin(pin);
    if (pin !== newMpin) {
      setError('MPIN confirmation does not match. Try again.');
      return;
    }
    if (isSubmitting) return;

    setError(null);
    setIsSubmitting(true);
    try {
      await AuthService.changeMpin(oldMpin, pin);
      setStage('SUCCESS');
      onSuccess(pin);
    } catch (err: any) {
      setError(err instanceof ApiError ? err.message : 'Unable to change MPIN. Please retry.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <DrawerShell
      visible={visible}
      onClose={() => {
        handleReset();
        onClose();
      }}
      header={
        <DrawerHeader
          title="Security & MPIN Update"
          subtitle="Identity-isolated credential management"
          onClose={() => {
            handleReset();
            onClose();
          }}
          showBack={stage !== 'CHALLENGE'}
          onBack={() => {
            if (stage === 'NEW_MPIN') setStage('CHALLENGE');
            if (stage === 'CONFIRM_MPIN') setStage('NEW_MPIN');
          }}
        />
      }
    >
      <View className="py-2">
        {stage === 'CHALLENGE' && (
          <View className="items-center py-4">
            <View className="size-14 rounded-2xl bg-violet-500/15 items-center justify-center mb-3 border border-violet-500/30">
              <Shield size={28} color="#8b5cf6" />
            </View>
            <Text style={{ color: colors.textPrimary }} className="text-lg font-bold font-sans mb-1">
              Verify Current Identity
            </Text>
            <Text style={{ color: colors.textSecondary }} className="text-xs font-sans text-center mb-6">
              Enter your current 6-digit MPIN to authorize security modifications.
            </Text>
            <MpinInput
              length={6}
              onComplete={handleVerifyCurrent}
            />
          </View>
        )}

        {stage === 'NEW_MPIN' && (
          <View className="items-center py-4">
            <View className="size-14 rounded-2xl bg-emerald-500/15 items-center justify-center mb-3 border border-emerald-500/30">
              <Lock size={28} color="#34d399" />
            </View>
            <Text style={{ color: colors.textPrimary }} className="text-lg font-bold font-sans mb-1">
              Enter New 6-Digit MPIN
            </Text>
            <Text style={{ color: colors.textSecondary }} className="text-xs font-sans text-center mb-6">
              Choose a secure 6-digit passcode for local-first encryption.
            </Text>
            <MpinInput
              length={6}
              onComplete={handleSetNew}
            />
          </View>
        )}

        {stage === 'CONFIRM_MPIN' && (
          <View className="items-center py-4">
            <View className="size-14 rounded-2xl bg-sky-500/15 items-center justify-center mb-3 border border-sky-500/30">
              <Lock size={28} color="#38bdf8" />
            </View>
            <Text style={{ color: colors.textPrimary }} className="text-lg font-bold font-sans mb-1">
              Confirm New MPIN
            </Text>
            <Text style={{ color: colors.textSecondary }} className="text-xs font-sans text-center mb-4">
              Re-enter your new 6-digit MPIN to confirm.
            </Text>
            {error ? (
              <Text className="text-rose-400 text-xs font-sans mb-4">{error}</Text>
            ) : null}
            <MpinInput
              length={6}
              onComplete={handleConfirmNew}
            />
          </View>
        )}

        {stage === 'SUCCESS' && (
          <View className="items-center py-6">
            <View className="size-16 rounded-full bg-emerald-500/20 items-center justify-center mb-4 border border-emerald-500/40">
              <CheckCircle2 size={36} color="#34d399" />
            </View>
            <Text style={{ color: colors.textPrimary }} className="text-xl font-bold font-sans mb-2">
              MPIN Updated Successfully
            </Text>
            <Text style={{ color: colors.textSecondary }} className="text-xs font-sans text-center mb-6">
              Your security credentials have been updated and encrypted locally.
            </Text>
            <Pressable
              onPress={() => {
                handleReset();
                onClose();
              }}
              accessibilityRole="button"
              accessibilityLabel="Done"
              style={{ backgroundColor: colors.primary }}
              className="w-full h-12 rounded-xl items-center justify-center active:scale-97 shadow-lg"
            >
              <Text className="text-white text-sm font-bold font-sans">
                Done
              </Text>
            </Pressable>
          </View>
        )}
      </View>
    </DrawerShell>
  );
};
