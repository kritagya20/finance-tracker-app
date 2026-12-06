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
  const [pinInput, setPinInput] = useState('');
  const [oldMpin, setOldMpin] = useState('');
  const [newMpin, setNewMpin] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleReset = () => {
    setStage('CHALLENGE');
    setPinInput('');
    setOldMpin('');
    setNewMpin('');
    setError(null);
    setIsSubmitting(false);
  };

  const handleBackStep = () => {
    setError(null);
    setPinInput('');
    if (stage === 'CONFIRM_MPIN') {
      setStage('NEW_MPIN');
    } else if (stage === 'NEW_MPIN') {
      setStage('CHALLENGE');
    }
  };

  const handlePinComplete = async (pin: string) => {
    setError(null);

    if (stage === 'CHALLENGE') {
      setOldMpin(pin);
      setPinInput('');
      setStage('NEW_MPIN');
      return;
    }

    if (stage === 'NEW_MPIN') {
      setNewMpin(pin);
      setPinInput('');
      setStage('CONFIRM_MPIN');
      return;
    }

    if (stage === 'CONFIRM_MPIN') {
      if (pin !== newMpin) {
        setError('New MPIN confirmation does not match. Please try again.');
        setPinInput('');
        setNewMpin('');
        setStage('NEW_MPIN');
        return;
      }
      if (isSubmitting) return;

      setIsSubmitting(true);
      try {
        await AuthService.changeMpin(oldMpin, pin);
        setStage('SUCCESS');
        onSuccess(pin);
      } catch (err: any) {
        setError(
          err instanceof ApiError
            ? err.message
            : 'Unable to update MPIN. Check your current MPIN and retry.'
        );
        setPinInput('');
        setOldMpin('');
        setNewMpin('');
        setStage('CHALLENGE');
      } finally {
        setIsSubmitting(false);
      }
    }
  };

  const stepSubtitle =
    stage === 'CHALLENGE'
      ? 'Step 1 of 3 • Verify current MPIN'
      : stage === 'NEW_MPIN'
      ? 'Step 2 of 3 • Enter new 6-digit MPIN'
      : stage === 'CONFIRM_MPIN'
      ? 'Step 3 of 3 • Confirm new MPIN'
      : 'MPIN updated';

  return (
    <DrawerShell
      visible={visible}
      onClose={() => {
        handleReset();
        onClose();
      }}
      onRequestClose={() => {
        if (stage === 'CONFIRM_MPIN' || stage === 'NEW_MPIN') {
          handleBackStep();
        } else {
          handleReset();
          onClose();
        }
      }}
      header={
        <DrawerHeader
          title="Change 6-Digit MPIN"
          subtitle={stepSubtitle}
          onClose={() => {
            handleReset();
            onClose();
          }}
          showBack={stage === 'NEW_MPIN' || stage === 'CONFIRM_MPIN'}
          onBack={handleBackStep}
        />
      }
    >
      <View className="py-2">
        {stage !== 'SUCCESS' ? (
          <View className="items-center py-3">
            <View
              style={{
                backgroundColor:
                  stage === 'NEW_MPIN'
                    ? colors.incomeBg
                    : stage === 'CONFIRM_MPIN'
                    ? 'rgba(56, 189, 248, 0.12)'
                    : colors.primaryBg,
                borderColor:
                  stage === 'NEW_MPIN'
                    ? colors.incomeBorder
                    : stage === 'CONFIRM_MPIN'
                    ? 'rgba(56, 189, 248, 0.3)'
                    : colors.primaryBorder,
              }}
              className="size-14 rounded-2xl border items-center justify-center mb-3"
            >
              {stage === 'CHALLENGE' ? (
                <Shield size={26} color={colors.primaryLight} />
              ) : (
                <Lock size={26} color={stage === 'NEW_MPIN' ? colors.income : '#38bdf8'} />
              )}
            </View>

            <Text style={{ color: colors.textPrimary }} className="text-base font-bold font-sans mb-1">
              {stage === 'CHALLENGE'
                ? 'Enter Current MPIN'
                : stage === 'NEW_MPIN'
                ? 'Choose New 6-Digit MPIN'
                : 'Confirm New MPIN'}
            </Text>
            <Text style={{ color: colors.textSecondary }} className="text-xs font-sans text-center mb-5">
              {stage === 'CHALLENGE'
                ? 'Enter your current 6-digit MPIN to authorize changes.'
                : stage === 'NEW_MPIN'
                ? 'Pick a new 6-digit passcode to secure your account.'
                : 'Re-enter your new 6-digit MPIN to confirm.'}
            </Text>

            {error ? (
              <Text style={{ color: colors.expense }} className="text-xs font-sans text-center mb-3">
                {error}
              </Text>
            ) : null}

            {isSubmitting ? (
              <View className="py-4">
                <ActivityIndicator size="small" color={colors.primary} />
              </View>
            ) : (
              <MpinInput
                key={stage}
                length={6}
                value={pinInput}
                hasError={Boolean(error)}
                onChange={(val) => {
                  setPinInput(val);
                  if (error) setError(null);
                  if (val.length === 6) {
                    handlePinComplete(val);
                  }
                }}
              />
            )}
          </View>
        ) : (
          <View className="items-center py-6">
            <View
              style={{ backgroundColor: colors.incomeBg, borderColor: colors.incomeBorder }}
              className="size-14 rounded-full border items-center justify-center mb-3"
            >
              <CheckCircle2 size={30} color={colors.income} />
            </View>
            <Text style={{ color: colors.textPrimary }} className="text-lg font-bold font-sans mb-1">
              MPIN Updated
            </Text>
            <Text style={{ color: colors.textSecondary }} className="text-xs font-sans text-center mb-6">
              Your 6-digit security passcode has been updated.
            </Text>
            <Pressable
              onPress={() => {
                handleReset();
                onClose();
              }}
              accessibilityRole="button"
              accessibilityLabel="Done"
              style={{ backgroundColor: colors.primary }}
              className="w-full h-12 rounded-2xl items-center justify-center active:scale-[0.98]"
            >
              <Text className="text-white text-sm font-bold font-sans">Done</Text>
            </Pressable>
          </View>
        )}
      </View>
    </DrawerShell>
  );
};
