import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { Animated, Easing, Platform, Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useSegments } from 'expo-router';
import * as Haptics from 'expo-haptics';
import { AlertCircle, AlertTriangle, CheckCircle2, Info, X } from '@/components/icons';
import { COPY } from '@/constants/copy';
import { useTheme } from './ThemeContext';
import {
  DEFAULT_TOAST_DURATIONS,
  DEFAULT_TOAST_TITLES,
  isAbortError,
  normalizeApiToast,
  normalizeToastMessage,
  ToastPayload,
  ToastVariant,
} from './toastUtils';

export type { ToastPayload, ToastVariant };
export { normalizeApiToast, normalizeToastMessage };

interface ActiveToast extends ToastPayload {
  id: number;
}

interface ToastContextValue {
  show: (payload: ToastPayload) => void;
  success: (message: string, title?: string) => void;
  error: (message: string, title?: string) => void;
  warning: (message: string, title?: string) => void;
  info: (message: string, title?: string) => void;
  fromError: (err: unknown, fallbackMessage?: string) => void;
  dismiss: () => void;
}

interface ToastRenderState {
  activeToast: ActiveToast | null;
  translateY: Animated.Value;
  scale: Animated.Value;
  opacity: Animated.Value;
}

const ToastContext = createContext<ToastContextValue | undefined>(undefined);
const ToastRenderContext = createContext<ToastRenderState | null>(null);

const NOOP_TOAST: ToastContextValue = {
  show: () => {},
  success: () => {},
  error: () => {},
  warning: () => {},
  info: () => {},
  fromError: () => {},
  dismiss: () => {},
};

const USE_NATIVE_DRIVER = Platform.OS !== 'web';

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [activeToast, setActiveToast] = useState<ActiveToast | null>(null);

  const counterRef = useRef(0);
  const activeIdRef = useRef<number | null>(null);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const animRef = useRef<Animated.CompositeAnimation | null>(null);

  const translateY = useRef(new Animated.Value(16)).current;
  const scale = useRef(new Animated.Value(0.96)).current;
  const opacity = useRef(new Animated.Value(0)).current;

  const clearTimer = useCallback(() => {
    if (timerRef.current) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  const stopAnimation = useCallback(() => {
    if (animRef.current) {
      animRef.current.stop();
      animRef.current = null;
    }
  }, []);

  const dismiss = useCallback(() => {
    clearTimer();
    const dismissingId = activeIdRef.current;
    if (dismissingId === null) return;

    stopAnimation();
    const exitAnim = Animated.parallel([
      Animated.timing(translateY, {
        toValue: 12,
        duration: 150,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: USE_NATIVE_DRIVER,
      }),
      Animated.timing(scale, {
        toValue: 0.96,
        duration: 150,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: USE_NATIVE_DRIVER,
      }),
      Animated.timing(opacity, {
        toValue: 0,
        duration: 140,
        easing: Easing.out(Easing.quad),
        useNativeDriver: USE_NATIVE_DRIVER,
      }),
    ]);

    animRef.current = exitAnim;
    exitAnim.start(({ finished }) => {
      if (finished && activeIdRef.current === dismissingId) {
        activeIdRef.current = null;
        setActiveToast((curr) => (curr?.id === dismissingId ? null : curr));
      }
    });
  }, [clearTimer, opacity, scale, stopAnimation, translateY]);

  const show = useCallback(
    (payload: ToastPayload) => {
      clearTimer();
      stopAnimation();

      counterRef.current += 1;
      const id = counterRef.current;
      activeIdRef.current = id;
      const durationMs = payload.durationMs ?? DEFAULT_TOAST_DURATIONS[payload.variant];

      if (payload.variant === 'error') {
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error).catch(() => {});
      } else if (payload.variant === 'warning') {
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning).catch(() => {});
      } else if (payload.variant === 'success') {
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
      }

      const normalized: ActiveToast = {
        id,
        variant: payload.variant,
        title: (payload.title || DEFAULT_TOAST_TITLES[payload.variant]).trim(),
        message: normalizeToastMessage(payload.message),
        durationMs,
      };

      setActiveToast(normalized);
      translateY.setValue(16);
      scale.setValue(0.96);
      opacity.setValue(0);

      const enterAnim = Animated.parallel([
        Animated.spring(translateY, {
          toValue: 0,
          tension: 260,
          friction: 22,
          useNativeDriver: USE_NATIVE_DRIVER,
        }),
        Animated.spring(scale, {
          toValue: 1,
          tension: 260,
          friction: 22,
          useNativeDriver: USE_NATIVE_DRIVER,
        }),
        Animated.timing(opacity, {
          toValue: 1,
          duration: 150,
          easing: Easing.out(Easing.quad),
          useNativeDriver: USE_NATIVE_DRIVER,
        }),
      ]);

      animRef.current = enterAnim;
      enterAnim.start();

      timerRef.current = setTimeout(() => {
        dismiss();
      }, durationMs);
    },
    [clearTimer, dismiss, opacity, scale, stopAnimation, translateY]
  );

  useEffect(() => {
    return () => {
      clearTimer();
      stopAnimation();
    };
  }, [clearTimer, stopAnimation]);

  const success = useCallback(
    (message: string, title = DEFAULT_TOAST_TITLES.success) =>
      show({ variant: 'success', title, message }),
    [show]
  );

  const error = useCallback(
    (message: string, title = DEFAULT_TOAST_TITLES.error) =>
      show({ variant: 'error', title, message }),
    [show]
  );

  const warning = useCallback(
    (message: string, title = DEFAULT_TOAST_TITLES.warning) =>
      show({ variant: 'warning', title, message }),
    [show]
  );

  const info = useCallback(
    (message: string, title = DEFAULT_TOAST_TITLES.info) =>
      show({ variant: 'info', title, message }),
    [show]
  );

  const fromError = useCallback(
    (err: unknown, fallbackMessage?: string) => {
      if (isAbortError(err)) return;
      show(normalizeApiToast(err, fallbackMessage));
    },
    [show]
  );

  const value = useMemo<ToastContextValue>(
    () => ({ show, success, error, warning, info, fromError, dismiss }),
    [show, success, error, warning, info, fromError, dismiss]
  );

  const renderState = useMemo<ToastRenderState>(
    () => ({ activeToast, translateY, scale, opacity }),
    [activeToast, opacity, scale, translateY]
  );

  return (
    <ToastContext.Provider value={value}>
      <ToastRenderContext.Provider value={renderState}>
        {children}
      </ToastRenderContext.Provider>
    </ToastContext.Provider>
  );
}

/**
 * Renders the active bottom toast inside the app shell (aligned to the 500px mobile frame on web
 * and automatically offset above the bottom tab bar only on screens where the tab bar is visible).
 */
export function ToastViewport() {
  const { isDark } = useTheme();
  const insets = useSafeAreaInsets();
  const { width: windowWidth } = useWindowDimensions();
  const segments = useSegments() as unknown as string[];
  const toast = useContext(ToastContext) ?? NOOP_TOAST;
  const renderState = useContext(ToastRenderContext);

  const activeToast = renderState?.activeToast ?? null;
  const maxToastWidth = Math.min(420, Math.max(240, windowWidth - 32));

  const isProfileSubScreen =
    Array.isArray(segments) &&
    segments.length > 2 &&
    segments[1] === 'profile';
  const hasTabBar = Array.isArray(segments) && segments[0] === '(tabs)' && !isProfileSubScreen;

  // Match TabsLayout tabBarHeight = 58 + Math.max(insets.bottom, 10)
  const bottomOffset = hasTabBar
    ? 58 + Math.max(insets.bottom, 10) + 14
    : Math.max(insets.bottom, 16) + 12;

  const variantPalette = useMemo(() => {
    if (!activeToast) return null;
    switch (activeToast.variant) {
      case 'success':
        return {
          accent: isDark ? '#34d399' : '#059669',
          badgeBg: isDark ? 'rgba(52, 211, 153, 0.16)' : 'rgba(5, 150, 105, 0.12)',
          borderColor: isDark ? 'rgba(52, 211, 153, 0.45)' : '#34d399',
          Icon: CheckCircle2,
        };
      case 'error':
        return {
          accent: isDark ? '#fb7185' : '#e11d48',
          badgeBg: isDark ? 'rgba(251, 113, 133, 0.16)' : 'rgba(225, 29, 72, 0.11)',
          borderColor: isDark ? 'rgba(251, 113, 133, 0.45)' : '#fb7185',
          Icon: AlertCircle,
        };
      case 'warning':
        return {
          accent: isDark ? '#fbbf24' : '#d97706',
          badgeBg: isDark ? 'rgba(251, 191, 36, 0.16)' : 'rgba(217, 119, 6, 0.12)',
          borderColor: isDark ? 'rgba(251, 191, 36, 0.45)' : '#fbbf24',
          Icon: AlertTriangle,
        };
      case 'info':
      default:
        return {
          accent: isDark ? '#a78bfa' : '#7c3aed',
          badgeBg: isDark ? 'rgba(167, 139, 250, 0.16)' : 'rgba(124, 58, 237, 0.11)',
          borderColor: isDark ? 'rgba(167, 139, 250, 0.45)' : '#a78bfa',
          Icon: Info,
        };
    }
  }, [activeToast, isDark]);

  if (!activeToast || !variantPalette || !renderState) {
    return null;
  }

  const surfaceBg = isDark ? '#162033' : '#ffffff';
  const textColor = isDark ? '#f8fafc' : '#0f172a';
  const closeColor = isDark ? '#94a3b8' : '#64748b';
  const closeBg = isDark ? 'rgba(148, 163, 184, 0.12)' : 'rgba(15, 23, 42, 0.05)';

  return (
    <View
      pointerEvents="box-none"
      style={[styles.overlay, { bottom: bottomOffset }]}
    >
      <Animated.View
        style={[
          styles.animWrap,
          {
            transform: [
              { translateY: renderState.translateY },
              { scale: renderState.scale },
            ],
            opacity: renderState.opacity,
          },
        ]}
      >
        <View
          style={[
            styles.toastCard,
            {
              maxWidth: maxToastWidth,
              backgroundColor: surfaceBg,
              borderColor: variantPalette.borderColor,
              ...(Platform.OS === 'web'
                ? ({
                    boxShadow: isDark
                      ? '0 16px 36px -6px rgba(0, 0, 0, 0.72), 0 4px 12px -2px rgba(0, 0, 0, 0.45)'
                      : '0 14px 32px -6px rgba(15, 23, 42, 0.16), 0 4px 12px -2px rgba(15, 23, 42, 0.08)',
                  } as any)
                : {
                    shadowColor: isDark ? '#000000' : '#0f172a',
                    shadowOffset: { width: 0, height: isDark ? 10 : 8 },
                    shadowOpacity: isDark ? 0.45 : 0.14,
                    shadowRadius: 18,
                    elevation: 14,
                  }),
            },
          ]}
        >
          <Pressable
            onPress={toast.dismiss}
            accessibilityRole="alert"
            accessibilityLabel={activeToast.message}
            style={({ pressed }) => [
              styles.toastPressable,
              Platform.OS === 'web'
                ? ({
                    cursor: 'pointer',
                    userSelect: 'none',
                    WebkitUserSelect: 'none',
                  } as any)
                : null,
              pressed ? styles.toastPressed : null,
            ]}
          >
            <View
              style={[
                styles.iconBadge,
                { backgroundColor: variantPalette.badgeBg },
              ]}
            >
              <variantPalette.Icon
                size={15}
                color={variantPalette.accent}
                strokeWidth={2.2}
              />
            </View>

            <Text
              selectable={false}
              numberOfLines={2}
              style={[
                styles.message,
                { color: textColor },
                Platform.OS === 'web'
                  ? ({ userSelect: 'none', WebkitUserSelect: 'none' } as any)
                  : null,
              ]}
            >
              {activeToast.message}
            </Text>

            <Pressable
              onPress={(e) => {
                e?.stopPropagation?.();
                toast.dismiss();
              }}
              hitSlop={8}
              accessibilityRole="button"
              accessibilityLabel={COPY.common.ui.dismissNotificationA11y}
              style={[styles.closeBtn, { backgroundColor: closeBg }]}
            >
              <X size={13} color={closeColor} strokeWidth={2.2} />
            </Pressable>
          </Pressable>
        </View>
      </Animated.View>
    </View>
  );
}

export function useToast(): ToastContextValue {
  const ctx = useContext(ToastContext);
  return ctx ?? NOOP_TOAST;
}

const styles = StyleSheet.create({
  overlay: {
    position: 'absolute',
    left: 0,
    right: 0,
    zIndex: 9999,
    elevation: 24,
    paddingHorizontal: 16,
    alignItems: 'center',
  },
  animWrap: {
    width: '100%',
    alignItems: 'center',
  },
  toastCard: {
    alignSelf: 'center',
    borderRadius: 16,
    borderWidth: 1.5,
    borderStyle: 'solid',
  },
  toastPressable: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    minHeight: 46,
    paddingVertical: 9,
    paddingHorizontal: 10,
    borderRadius: 14,
  },
  toastPressed: {
    opacity: 0.82,
  },
  iconBadge: {
    width: 28,
    height: 28,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  message: {
    fontSize: 13,
    lineHeight: 18,
    fontFamily: 'Inter-Medium',
    fontWeight: '500',
    flexShrink: 1,
    paddingRight: 2,
  },
  closeBtn: {
    width: 24,
    height: 24,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
});
