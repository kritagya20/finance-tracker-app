import React, { useRef } from 'react';
import { View, Text, TextInput, Pressable, Platform, StyleSheet } from 'react-native';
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
  cellWidth?: number;
  cellHeight?: number;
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
  cellWidth: customWidth,
  cellHeight: customHeight,
}) => {
  const [internalVal, setInternalVal] = React.useState('');
  const inputRef = useRef<TextInput>(null);

  const currentVal = value !== undefined ? value : internalVal;
  const digits = currentVal.split('');
  const cells = Array.from({ length }, (_, i) => digits[i] || '');

  const handleChangeText = (text: string) => {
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

  const cellWidth = customWidth || (length === 4 ? 58 : 44);
  const cellHeight = customHeight || (length === 4 ? 62 : 54);

  return (
    <Pressable
      onPress={() => inputRef.current?.focus()}
      style={styles.container}
    >
      {/* Hidden Native TextInput */}
      <TextInput
        ref={inputRef}
        value={currentVal}
        onChangeText={handleChangeText}
        onBlur={onBlur}
        keyboardType="number-pad"
        maxLength={length}
        autoFocus={autoFocus}
        caretHidden
        style={styles.hiddenInput}
      />

      {/* Visual Dot/Digit Cells Container */}
      <View style={styles.cellsRow}>
        {cells.map((cell, idx) => {
          const isFilled = cell.length > 0;
          const isCurrent = idx === currentVal.length;

          let borderColor = 'rgba(51, 65, 85, 0.8)'; // Slate-700
          let backgroundColor = 'rgba(2, 6, 23, 0.75)'; // Slate-950

          if (hasError) {
            borderColor = '#f43f5e';
            backgroundColor = 'rgba(244, 63, 94, 0.1)';
          } else if (isSuccess) {
            borderColor = '#10b981';
            backgroundColor = 'rgba(16, 185, 129, 0.1)';
          } else if (isCurrent) {
            borderColor = '#8b5cf6';
            backgroundColor = 'rgba(139, 92, 246, 0.15)';
          } else if (isFilled) {
            borderColor = 'rgba(139, 92, 246, 0.6)';
            backgroundColor = 'rgba(15, 23, 42, 0.9)';
          }

          return (
            <View
              key={idx}
              style={[
                styles.cell,
                {
                  width: cellWidth,
                  height: cellHeight,
                  minWidth: cellWidth,
                  minHeight: cellHeight,
                  maxWidth: cellWidth,
                  maxHeight: cellHeight,
                  borderColor,
                  backgroundColor,
                },
              ]}
            >
              {isFilled ? (
                showValue ? (
                  <Text style={styles.digitText}>
                    {cell}
                  </Text>
                ) : (
                  <View style={styles.filledDot} />
                )
              ) : isCurrent ? (
                <View style={styles.cursorBar} />
              ) : (
                <View style={styles.emptyDot} />
              )}
            </View>
          );
        })}
      </View>
    </Pressable>
  );
};

const styles = StyleSheet.create({
  container: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 10,
    width: '100%',
  },
  hiddenInput: {
    position: 'absolute',
    opacity: 0,
    width: 1,
    height: 1,
  },
  cellsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    width: '100%',
    minHeight: 56,
  },
  cell: {
    borderRadius: 14,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
    flexShrink: 0,
    flexGrow: 0,
  },
  digitText: {
    fontFamily: 'JetBrainsMono',
    fontSize: 22,
    fontWeight: '700',
    color: '#f8fafc',
    textAlign: 'center',
    lineHeight: 28,
  },
  filledDot: {
    width: 12,
    height: 12,
    borderRadius: 6,
    backgroundColor: '#8b5cf6',
  },
  cursorBar: {
    width: 2,
    height: 20,
    borderRadius: 1,
    backgroundColor: '#8b5cf6',
  },
  emptyDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: 'rgba(100, 116, 139, 0.45)',
  },
});
