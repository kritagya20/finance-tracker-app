import React from 'react';
import { View, Text, Pressable } from 'react-native';
import * as Haptics from 'expo-haptics';

export interface MpinInputProps {
  length?: number; // 4 for OTP, 6 for MPIN
  value: string;
  onChange: (val: string) => void;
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
  hasError = false,
  isSuccess = false,
  showValue = false,
}) => {
  const digits = value.split('');
  const cells = Array.from({ length }, (_, i) => digits[i] || '');

  const handleKeyPress = (num: string) => {
    if (value.length < length) {
      Haptics.selectionAsync();
      onChange(value + num);
    }
  };

  const handleDelete = () => {
    if (value.length > 0) {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
      onChange(value.slice(0, -1));
    }
  };

  return (
    <View className="flex flex-col items-center space-y-4">
      {/* Visual Dot/Digit Cells */}
      <View className="flex flex-row items-center justify-center space-x-2.5 my-2">
        {cells.map((cell, idx) => {
          const isFilled = cell.length > 0;
          const isCurrent = idx === value.length;

          let borderStyle = 'border-theme-border/60 bg-theme-input';
          if (hasError) {
            borderStyle = 'border-rose-500 bg-rose-500/10';
          } else if (isSuccess) {
            borderStyle = 'border-emerald-500 bg-emerald-500/10';
          } else if (isCurrent) {
            borderStyle = 'border-violet-500 bg-violet-500/10';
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

      {/* Tactile Keypad */}
      <View className="w-full max-w-[280px] space-y-2 mt-2">
        <View className="flex flex-row justify-between">
          {['1', '2', '3'].map((num) => (
            <Pressable
              key={num}
              onPress={() => handleKeyPress(num)}
              className="w-20 h-14 items-center justify-center rounded-2xl bg-theme-card border border-theme-border/50 active:bg-theme-card-hover"
            >
              <Text className="font-mono text-xl font-semibold text-theme-primary">
                {num}
              </Text>
            </Pressable>
          ))}
        </View>
        <View className="flex flex-row justify-between">
          {['4', '5', '6'].map((num) => (
            <Pressable
              key={num}
              onPress={() => handleKeyPress(num)}
              className="w-20 h-14 items-center justify-center rounded-2xl bg-theme-card border border-theme-border/50 active:bg-theme-card-hover"
            >
              <Text className="font-mono text-xl font-semibold text-theme-primary">
                {num}
              </Text>
            </Pressable>
          ))}
        </View>
        <View className="flex flex-row justify-between">
          {['7', '8', '9'].map((num) => (
            <Pressable
              key={num}
              onPress={() => handleKeyPress(num)}
              className="w-20 h-14 items-center justify-center rounded-2xl bg-theme-card border border-theme-border/50 active:bg-theme-card-hover"
            >
              <Text className="font-mono text-xl font-semibold text-theme-primary">
                {num}
              </Text>
            </Pressable>
          ))}
        </View>
        <View className="flex flex-row justify-between">
          <View className="w-20 h-14" />
          <Pressable
            onPress={() => handleKeyPress('0')}
            className="w-20 h-14 items-center justify-center rounded-2xl bg-theme-card border border-theme-border/50 active:bg-theme-card-hover"
          >
            <Text className="font-mono text-xl font-semibold text-theme-primary">
              0
            </Text>
          </Pressable>
          <Pressable
            onPress={handleDelete}
            className="w-20 h-14 items-center justify-center rounded-2xl bg-theme-card-subtle border border-theme-border/50 active:bg-theme-card-hover"
          >
            <Text className="text-xs font-semibold text-theme-secondary">
              Delete
            </Text>
          </Pressable>
        </View>
      </View>
    </View>
  );
};
