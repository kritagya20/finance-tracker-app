import React, { useEffect, useRef, useState } from 'react';
import {
  Pressable,
  Animated,
  StyleSheet,
  Platform,
  ViewStyle,
  GestureResponderEvent,
} from 'react-native';
import * as Haptics from 'expo-haptics';
import { COPY } from '@/constants/copy';

export type ToggleSize = 'sm' | 'md' | 'lg';

export interface ToggleSwitchProps {
  /** Current state of the toggle (checked / active) */
  value: boolean;
  /** Callback fired when the toggle state changes */
  onValueChange: (value: boolean) => void;
  /** Disables interaction and reduces opacity */
  disabled?: boolean;
  /** Size preset: 'sm' (38×22), 'md' (46×26), 'lg' (52×30). Defaults to 'md' */
  size?: ToggleSize;
  /** Active / On track background color (defaults to fintech violet #7c3aed) */
  activeTrackColor?: string;
  /** Inactive / Off track background color (defaults to slate-800 #1e293b) */
  inactiveTrackColor?: string;
  /** Active / On track border color (defaults to violet-500 #8b5cf6) */
  activeBorderColor?: string;
  /** Inactive / Off track border color (defaults to slate-700 #334155) */
  inactiveBorderColor?: string;
  /** Thumb color in active state (defaults to pure white #ffffff) */
  activeThumbColor?: string;
  /** Thumb color in inactive state (defaults to crisp off-white #e2e8f0) */
  inactiveThumbColor?: string;
  /** Accessibility label for screen readers */
  accessibilityLabel?: string;
  /** Optional container style override */
  style?: ViewStyle;
}

interface SizeConfig {
  trackWidth: number;
  trackHeight: number;
  thumbSize: number;
  inset: number;
  translateX: number;
  pressExpansion: number;
}

const SIZE_CONFIGS: Record<ToggleSize, SizeConfig> = {
  sm: {
    trackWidth: 38,
    trackHeight: 22,
    thumbSize: 18,
    inset: 2,
    translateX: 16, // 38 - 2*2 - 18 = 16
    pressExpansion: 3,
  },
  md: {
    trackWidth: 46,
    trackHeight: 26,
    thumbSize: 21,
    inset: 2.5,
    translateX: 20, // 46 - 2*2.5 - 21 = 20
    pressExpansion: 4,
  },
  lg: {
    trackWidth: 54,
    trackHeight: 30,
    thumbSize: 24,
    inset: 3,
    translateX: 24, // 54 - 2*3 - 24 = 24
    pressExpansion: 5,
  },
};

/**
 * Modern Elite Mobile Toggle Switch
 * 
 * Inspired by Linear, Stripe, and iOS 18 HIG:
 * - Fluid spring-driven physics with zero lag
 * - Elastic micro-compression: Thumb subtly expands on press and snaps smoothly
 * - Inset containment: Thumb is always 100% contained within the capsule track,
 *   completely eliminating Android's native overflowing teal knob artifact
 * - Tactile haptic response on every toggle
 * - Generous 48×48pt WCAG-compliant touch slop
 */
export const ToggleSwitch: React.FC<ToggleSwitchProps> = ({
  value,
  onValueChange,
  disabled = false,
  size = 'md',
  activeTrackColor = '#7c3aed', // Violet-600
  inactiveTrackColor = '#1e293b', // Slate-800
  activeBorderColor = '#8b5cf6', // Violet-500
  inactiveBorderColor = '#334155', // Slate-700
  activeThumbColor = '#ffffff',
  inactiveThumbColor = '#f1f5f9', // Slate-100
  accessibilityLabel,
  style,
}) => {
  const cfg = SIZE_CONFIGS[size] || SIZE_CONFIGS.md;
  const [isPressed, setIsPressed] = useState(false);

  // Animated values
  const switchAnim = useRef(new Animated.Value(value ? 1 : 0)).current;
  const pressAnim = useRef(new Animated.Value(0)).current;

  // Sync animation when external value prop changes
  useEffect(() => {
    Animated.spring(switchAnim, {
      toValue: value ? 1 : 0,
      tension: 75,
      friction: 9,
      useNativeDriver: false,
    }).start();
  }, [value, switchAnim]);

  const handlePressIn = () => {
    if (disabled) return;
    setIsPressed(true);
    Animated.spring(pressAnim, {
      toValue: 1,
      tension: 110,
      friction: 8,
      useNativeDriver: false,
    }).start();
  };

  const handlePressOut = () => {
    setIsPressed(false);
    Animated.spring(pressAnim, {
      toValue: 0,
      tension: 110,
      friction: 8,
      useNativeDriver: false,
    }).start();
  };

  const handleToggle = (e: GestureResponderEvent) => {
    if (disabled) return;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    onValueChange(!value);
  };

  // Interpolated Track Colors
  const animatedTrackBg = switchAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [inactiveTrackColor, activeTrackColor],
  });

  const animatedBorderColor = switchAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [inactiveBorderColor, activeBorderColor],
  });

  // Interpolated Thumb Color
  const animatedThumbBg = switchAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [inactiveThumbColor, activeThumbColor],
  });

  // Interpolated Thumb Translation:
  // Base translation goes from 0 to cfg.translateX.
  // When pressed in active state, shifts back slightly by pressExpansion to preserve right inset.
  const baseTranslateX = switchAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [0, cfg.translateX],
  });

  const pressShift = pressAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [0, value ? -cfg.pressExpansion : 0],
  });

  const animatedTranslateX = Animated.add(baseTranslateX, pressShift);

  // Elastic Thumb Width Expansion (Linear & iOS 18 feel)
  const animatedThumbWidth = pressAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [cfg.thumbSize, cfg.thumbSize + cfg.pressExpansion],
  });

  return (
    <Pressable
      onPress={handleToggle}
      onPressIn={handlePressIn}
      onPressOut={handlePressOut}
      disabled={disabled}
      accessibilityRole="switch"
      accessibilityState={{ checked: value, disabled }}
      accessibilityLabel={accessibilityLabel || COPY.common.ui.toggleDefaultA11y}
      hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
      style={[
        styles.touchTarget,
        disabled && styles.disabled,
        style,
      ]}
    >
      <Animated.View
        style={[
          styles.track,
          {
            width: cfg.trackWidth,
            height: cfg.trackHeight,
            borderRadius: cfg.trackHeight / 2,
            backgroundColor: animatedTrackBg,
            borderColor: animatedBorderColor,
            padding: cfg.inset,
          },
        ]}
      >
        <Animated.View
          style={[
            styles.thumb,
            {
              width: animatedThumbWidth,
              height: cfg.thumbSize,
              borderRadius: cfg.thumbSize / 2,
              backgroundColor: animatedThumbBg,
              transform: [{ translateX: animatedTranslateX }],
            },
          ]}
        />
      </Animated.View>
    </Pressable>
  );
};

// Also export as default for flexible imports
export default ToggleSwitch;

const styles = StyleSheet.create({
  touchTarget: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  disabled: {
    opacity: 0.45,
  },
  track: {
    borderWidth: 1.2,
    justifyContent: 'center',
    ...Platform.select({
      ios: {
        shadowColor: '#000000',
        shadowOffset: { width: 0, height: 1 },
        shadowOpacity: 0.15,
        shadowRadius: 2,
      },
      android: {
        elevation: 1,
      },
      web: {
        boxShadow: 'inset 0 1px 2px rgba(0, 0, 0, 0.25)',
      },
    }),
  },
  thumb: {
    ...Platform.select({
      ios: {
        shadowColor: '#000000',
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.28,
        shadowRadius: 3,
      },
      android: {
        elevation: 3,
      },
      web: {
        boxShadow: '0 2px 4px rgba(0, 0, 0, 0.35)',
      },
    }),
  },
});
