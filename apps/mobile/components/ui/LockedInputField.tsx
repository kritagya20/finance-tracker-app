import React from 'react';
import {
  View,
  Text,
  TextInput,
  StyleSheet,
  Platform,
  StyleProp,
  ViewStyle,
  TextStyle,
} from 'react-native';
import { Lock } from '../icons';
import { useTheme } from '../../context/ThemeContext';
import { COPY } from '@/constants/copy';

export interface LockedInputFieldProps {
  label?: string;
  value: string;
  leftIcon?: React.ReactNode;
  rightIcon?: React.ReactNode;
  editable?: boolean;
  onChangeText?: (text: string) => void;
  placeholder?: string;
  placeholderTextColor?: string;
  isMono?: boolean;
  required?: boolean;
  error?: string;
  style?: StyleProp<ViewStyle>;
  containerStyle?: StyleProp<ViewStyle>;
  inputStyle?: StyleProp<TextStyle>;
  accessibilityLabel?: string;
  testID?: string;
}

export const LockedInputField: React.FC<LockedInputFieldProps> = ({
  label,
  value,
  leftIcon,
  rightIcon,
  editable = false,
  onChangeText,
  placeholder,
  placeholderTextColor,
  isMono = false,
  required = false,
  error,
  style,
  containerStyle,
  inputStyle,
  accessibilityLabel,
  testID,
}) => {
  const { colors } = useTheme();

  const isLocked = !editable;
  const resolvedRightIcon = rightIcon !== undefined
    ? rightIcon
    : (isLocked ? <Lock size={16} color={colors.textMuted} /> : null);

  return (
    <View style={[styles.wrapper, style]}>
      {label ? (
        <Text
          style={[styles.label, { color: colors.textSecondary }]}
        >
          {label}
          {required ? (
            <Text style={{ color: colors.expense || '#f43f5e', marginLeft: 2 }}> *</Text>
          ) : null}
        </Text>
      ) : null}

      <View
        style={[
          styles.container,
          {
            backgroundColor: colors.bgApp,
            borderColor: error ? (colors.expense || '#f43f5e') : colors.border,
            opacity: isLocked ? 0.75 : 1,
          },
          containerStyle,
        ]}
      >
        {leftIcon ? <View style={styles.leftIconWrapper}>{leftIcon}</View> : null}

        <TextInput
          value={value}
          editable={editable}
          onChangeText={onChangeText}
          placeholder={placeholder}
          placeholderTextColor={placeholderTextColor || colors.textMuted}
          autoComplete="off"
          style={[
            styles.textInput,
            {
              color: isLocked ? colors.textSecondary : colors.textPrimary,
              fontFamily: isMono ? 'JetBrainsMono-Medium' : 'Inter-Regular',
            },
            Platform.select({ web: { outlineStyle: 'none' } as any }),
            inputStyle,
          ]}
          className="outline-none input-bg-app"
          accessibilityLabel={accessibilityLabel || label || (isLocked ? COPY.common.inputs.lockedDefaultA11y : COPY.common.inputs.inputDefaultA11y)}
          testID={testID}
        />

        {resolvedRightIcon ? (
          <View style={styles.rightIconWrapper}>
            {resolvedRightIcon}
          </View>
        ) : null}
      </View>

      {error ? (
        <Text style={[styles.errorText, { color: colors.expense || '#f43f5e' }]}>
          {error}
        </Text>
      ) : null}
    </View>
  );
};

const styles = StyleSheet.create({
  wrapper: {
    marginBottom: 16,
  },
  label: {
    fontSize: 12,
    fontWeight: '600',
    fontFamily: 'Inter-SemiBold',
    marginBottom: 6,
  },
  container: {
    flexDirection: 'row',
    alignItems: 'center',
    height: 48,
    borderRadius: 14,
    borderWidth: 1,
    paddingHorizontal: 14,
  },
  leftIconWrapper: {
    marginRight: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  textInput: {
    flex: 1,
    height: '100%',
    paddingVertical: 0,
    fontSize: 14,
    fontFamily: 'Inter-Regular',
  },
  rightIconWrapper: {
    marginLeft: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  errorText: {
    fontSize: 11,
    fontFamily: 'Inter-Medium',
    marginTop: 4,
  },
});
