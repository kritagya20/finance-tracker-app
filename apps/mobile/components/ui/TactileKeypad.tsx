import React from 'react';
import { View, Text, Pressable } from 'react-native';
import * as Haptics from 'expo-haptics';
import { Delete } from '@/components/icons';

interface TactileKeypadProps {
  onDigitPress: (digit: string) => void;
  onBackspace: () => void;
  onClear?: () => void;
  allowDecimal?: boolean;
}

export const TactileKeypad: React.FC<TactileKeypadProps> = ({
  onDigitPress,
  onBackspace,
  onClear,
  allowDecimal = true,
}) => {
  const handlePress = (val: string) => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    onDigitPress(val);
  };

  const handleBack = () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
    onBackspace();
  };

  const handleLongBack = () => {
    if (onClear) {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning).catch(() => {});
      onClear();
    }
  };

  const rows = [
    ['1', '2', '3'],
    ['4', '5', '6'],
    ['7', '8', '9'],
    [allowDecimal ? '.' : '', '0', 'backspace'],
  ];

  return (
    <View className="w-full py-2">
      {rows.map((row, rIdx) => (
        <View key={rIdx} className="flex-row items-center justify-around my-1.5">
          {row.map((item, cIdx) => {
            if (item === '') {
              return <View key={cIdx} className="w-20 h-14" />;
            }

            if (item === 'backspace') {
              return (
                <Pressable
                  key={cIdx}
                  onPress={handleBack}
                  onLongPress={handleLongBack}
                  className="w-20 h-14 rounded-2xl items-center justify-center bg-slate-800/40 border border-slate-700/40 active:bg-slate-700/60 active:scale-95 transition-all"
                  hitSlop={10}
                >
                  <Delete size={22} color="#f43f5e" />
                </Pressable>
              );
            }

            return (
              <Pressable
                key={cIdx}
                onPress={() => handlePress(item)}
                className="w-20 h-14 rounded-2xl items-center justify-center bg-slate-800/50 border border-slate-700/40 active:bg-violet-600/30 active:border-violet-500/50 active:scale-95 transition-all"
                hitSlop={8}
              >
                <Text className="text-white text-2xl font-bold font-mono tracking-tight">
                  {item}
                </Text>
              </Pressable>
            );
          })}
        </View>
      ))}
    </View>
  );
};
