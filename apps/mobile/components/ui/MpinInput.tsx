import React, { useRef } from 'react';
import { View, Text, TextInput, Pressable, Platform } from 'react-native';
import * as Haptics from 'expo-haptics';

export interface MpinInputProps {
  length?: number; // 4 for OTP, 6 for MPIN
  value?: string;
  onChange?: (val: string) => void;
  onComplete?: (pin: string) => void;
  onBlur?: () => void;
  hasError?: boolean;
  isSuccess?: boolean;
  showValue?: boolean;
  autoFocus?: boolean;
}

export const MpinInput: React.FC<MpinInputProps> = ({
  length = 6,
  value,
  onChange,
  onComplete,
  onBlur,
  hasError = false,
  isSuccess = false,
  showValue = false,
  autoFocus = true,
}) => {
  const [internalVal, setInternalVal] = React.useState('');
  const inputRef = useRef<TextInput>(null);

  const currentVal = value !== undefined ? value : internalVal;
  const digits = currentVal.split('');
  const cells = Array.from({ length }, (_, i) => digits[i] || '');

  const handleChangeText = (text: string) => {
    // Only allow numbers
    const cleaned = text.replace(/[^0-9]/g, '');
    if (cleaned.length <= length) {
      if (Platform.OS !== 'web') {
        if (cleaned.length > currentVal.length) {
          Haptics.selectionAsync().catch(() => {});
        } else if (cleaned.length < currentVal.length) {
          Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
        }
      }
      if (value === undefined) {
        setInternalVal(cleaned);
      }
      if (onChange) {
        onChange(cleaned);
      }
      if (cleaned.length === length && onComplete) {
        onComplete(cleaned);
      }
    }
  };

  return (
    <Pressable
      onPress={() => inputRef.current?.focus()}
      className="flex flex-col items-center justify-center my-2"
    >
      {/* Hidden Native TextInput trigger for Mobile Keyboard */}
      <TextInput
        ref={inputRef}
        value={currentVal}
        onChangeText={handleChangeText}
        onBlur={onBlur}
        keyboardType="number-pad"
        maxLength={length}
        autoFocus={autoFocus}
        caretHidden
        className="absolute opacity-0 size-1 pointer-events-none"
      />

      {/* Visual Dot/Digit Cells Container */}
      <View className="flex flex-row items-center justify-center space-x-2.5">
        {cells.map((cell, idx) => {
          const isFilled = cell.length > 0;
          const isCurrent = idx === currentVal.length;

          let borderStyle = 'border-theme-border/60 bg-theme-input';
          if (hasError) {
            borderStyle = 'border-rose-500 bg-rose-500/10';
          } else if (isSuccess) {
            borderStyle = 'border-emerald-500 bg-emerald-500/10';
          } else if (isCurrent) {
            borderStyle = 'border-violet-500 bg-violet-500/10 ring-2 ring-violet-500/20';
          } else if (isFilled) {
            borderStyle = 'border-violet-500/50 bg-theme-card-subtle';
          }

          return (
            <View
              key={idx}
              className={`flex items-center justify-center rounded-2xl border ${borderStyle} ${
                length === 4 ? 'w-14 h-14' : 'w-11 h-13'
              }`}
            >
              {isFilled ? (
                showValue ? (
                  <Text className="font-mono text-xl font-bold text-theme-primary">
                    {cell}
                  </Text>
                ) : (
                  <View className="size-3.5 rounded-full bg-violet-500" />
                )
              ) : isCurrent ? (
                <View className="h-5 w-0.5 bg-violet-500 animate-pulse" />
              ) : (
                <View className="size-2 rounded-full bg-theme-muted/30" />
              )}
            </View>
          );
        })}
      </View>
    </Pressable>
  );
};
