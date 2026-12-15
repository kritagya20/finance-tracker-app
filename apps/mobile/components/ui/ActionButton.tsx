import React, { useState } from 'react';
import {
  ActivityIndicator,
  Platform,
  Pressable,
  StyleProp,
  StyleSheet,
  Text,
  TextStyle,
  ViewStyle,
} from 'react-native';
import { useTheme } from '@/context/ThemeContext';

export type ActionButtonVariant = 'primary' | 'danger' | 'secondary';

export interface ActionButtonProps {
  label: string;
  loadingLabel?: string;
  isLoading?: boolean;
  disabled?: boolean;
  variant?: ActionButtonVariant;
  onPress: () => void;
  accessibilityLabel?: string;
  leftIcon?: React.ReactNode;
  style?: StyleProp<ViewStyle>;
  textStyle?: StyleProp<TextStyle>;
}

/**
 * Centralized CTA button with built-in loading spinner, automatic disabled locking while in flight,
 * consistent theme styling, and web text-selection protection.
 * Uses pure StyleSheet styles (no NativeWind className on Pressable) so style props never collide.
 */
export const ActionButton: React.FC<ActionButtonProps> = ({
  label,
  loadingLabel,
  isLoading = false,
  disabled = false,
  variant = 'primary',
  onPress,
  accessibilityLabel,
  leftIcon,
  style,
  textStyle,
}) => {
  const { colors } = useTheme();
  const [isPressed, setIsPressed] = useState(false);
  const isDisabled = disabled || isLoading;

  const palette =
    variant === 'danger'
      ? {
          bg: '#e11d48',
          borderColor: 'transparent',
          textColor: '#ffffff',
        }
      : variant === 'secondary'
      ? {
          bg: colors.bgCardSubtle,
          borderColor: colors.borderSubtle,
          textColor: colors.textPrimary,
        }
      : {
          bg: colors.primary,
          borderColor: 'transparent',
          textColor: '#ffffff',
        };

  return (
    <Pressable
      onPress={onPress}
      onPressIn={() => {
        if (!isDisabled) setIsPressed(true);
      }}
      onPressOut={() => setIsPressed(false)}
      disabled={isDisabled}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel || label}
      accessibilityState={{ disabled: isDisabled, busy: isLoading }}
      style={[
        styles.button,
        {
          backgroundColor: palette.bg,
          borderColor: palette.borderColor,
          borderWidth: variant === 'secondary' ? 1 : 0,
          opacity: isLoading ? 0.72 : disabled ? 0.45 : isPressed ? 0.9 : 1,
        },
        Platform.OS === 'web'
          ? ({
              cursor: isDisabled ? 'not-allowed' : 'pointer',
              userSelect: 'none',
              WebkitUserSelect: 'none',
            } as any)
          : null,
        style,
      ]}
    >
      {isLoading ? (
        <ActivityIndicator size="small" color={palette.textColor} />
      ) : (
        leftIcon
      )}
      <Text
        selectable={false}
        style={[
          styles.label,
          { color: palette.textColor },
          Platform.OS === 'web'
            ? ({ userSelect: 'none', WebkitUserSelect: 'none' } as any)
            : null,
          textStyle,
        ]}
      >
        {isLoading ? loadingLabel || label : label}
      </Text>
    </Pressable>
  );
};

const styles = StyleSheet.create({
  button: {
    height: 48,
    borderRadius: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingHorizontal: 16,
  },
  label: {
    fontSize: 15,
    fontFamily: 'Inter-Bold',
    fontWeight: '700',
  },
});
