import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { Animated, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AlertCircle, AlertTriangle, CheckCircle2, Info, X } from '@/components/icons';
import { useTheme } from './ThemeContext';
import {
  DEFAULT_TOAST_DURATIONS,
  DEFAULT_TOAST_TITLES,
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

const ToastContext = createContext<ToastContextValue | undefined>(undefined);

const NOOP_TOAST: ToastContextValue = {
  show: () => {},
  success: () => {},
  error: () => {},
  warning: () => {},
  info: () => {},
  fromError: () => {},
  dismiss: () => {},
};

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const { colors, isDark } = useTheme();
  const insets = useSafeAreaInsets();
  const [activeToast, setActiveToast] = useState<ActiveToast | null>(null);

  const counterRef = useRef(0);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const translateY = useRef(new Animated.Value(-24)).current;
  const opacity = useRef(new Animated.Value(0)).current;

  const clearTimer = useCallback(() => {
    if (timerRef.current) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  const dismiss = useCallback(() => {
    clearTimer();
    Animated.parallel([
      Animated.timing(translateY, {
        toValue: -20,
        duration: 180,
        useNativeDriver: Platform.OS !== 'web',
      }),
      Animated.timing(opacity, {
        toValue: 0,
        duration: 160,
        useNativeDriver: Platform.OS !== 'web',
      }),
    ]).start(({ finished }) => {
      if (finished) {
        setActiveToast(null);
      }
    });
  }, [clearTimer, opacity, translateY]);

  const show = useCallback(
    (payload: ToastPayload) => {
      clearTimer();
      counterRef.current += 1;
      const id = counterRef.current;
      const durationMs = payload.durationMs ?? DEFAULT_TOAST_DURATIONS[payload.variant];

      const normalized: ActiveToast = {
        id,
        variant: payload.variant,
        title: (payload.title || DEFAULT_TOAST_TITLES[payload.variant]).trim(),
        message: normalizeToastMessage(payload.message),
        durationMs,
      };

      setActiveToast(normalized);
      translateY.setValue(-20);
      opacity.setValue(0);

      Animated.parallel([
        Animated.timing(translateY, {
          toValue: 0,
          duration: 220,
          useNativeDriver: Platform.OS !== 'web',
        }),
        Animated.timing(opacity, {
          toValue: 1,
          duration: 200,
          useNativeDriver: Platform.OS !== 'web',
        }),
      ]).start();

      timerRef.current = setTimeout(() => {
        dismiss();
      }, durationMs);
    },
    [clearTimer, dismiss, opacity, translateY]
  );

  useEffect(() => {
    return () => clearTimer();
  }, [clearTimer]);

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
      show(normalizeApiToast(err, fallbackMessage));
    },
    [show]
  );

  const value = useMemo<ToastContextValue>(
    () => ({ show, success, error, warning, info, fromError, dismiss }),
    [show, success, error, warning, info, fromError, dismiss]
  );

  const variantPalette = useMemo(() => {
    if (!activeToast) return null;
    switch (activeToast.variant) {
      case 'success':
        return {
          accent: colors.income,
          tintBg: colors.incomeBg,
          border: colors.incomeBorder,
          Icon: CheckCircle2,
        };
      case 'error':
        return {
          accent: colors.expense,
          tintBg: colors.expenseBg,
          border: colors.expenseBorder,
          Icon: AlertCircle,
        };
      case 'warning':
        return {
          accent: '#f59e0b',
          tintBg: isDark ? 'rgba(245, 158, 11, 0.16)' : 'rgba(245, 158, 11, 0.12)',
          border: isDark ? 'rgba(245, 158, 11, 0.4)' : 'rgba(217, 119, 6, 0.35)',
          Icon: AlertTriangle,
        };
      case 'info':
      default:
        return {
          accent: colors.primaryLight,
          tintBg: colors.primaryBg,
          border: colors.primaryBorder,
          Icon: Info,
        };
    }
  }, [activeToast, colors, isDark]);

  const topOffset = Math.max(insets.top, 8) + 8;

  return (
    <ToastContext.Provider value={value}>
      {children}
      {activeToast && variantPalette && (
        <View
          pointerEvents="box-none"
          style={[styles.overlay, { top: topOffset }]}
        >
          <Animated.View
            style={[
              styles.card,
              {
                backgroundColor: colors.bgElevated,
                borderColor: variantPalette.border,
                transform: [{ translateY }],
                opacity,
                shadowColor: '#000',
              },
            ]}
          >
            <View
              style={[
                styles.accentBar,
                { backgroundColor: variantPalette.accent },
              ]}
            />
            <View
              style={[
                styles.iconBadge,
                { backgroundColor: variantPalette.tintBg },
              ]}
            >
              <variantPalette.Icon size={17} color={variantPalette.accent} />
            </View>
            <View style={styles.textWrap}>
              <Text
                numberOfLines={1}
                style={[styles.title, { color: colors.textPrimary }]}
              >
                {activeToast.title}
              </Text>
              <Text
                numberOfLines={3}
                style={[styles.message, { color: colors.textSecondary }]}
              >
                {activeToast.message}
              </Text>
            </View>
            <Pressable
              onPress={dismiss}
              hitSlop={10}
              accessibilityRole="button"
              accessibilityLabel="Dismiss notification"
              style={styles.closeBtn}
            >
              <X size={15} color={colors.textMuted} />
            </Pressable>
          </Animated.View>
        </View>
      )}
    </ToastContext.Provider>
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
    elevation: 20,
    alignItems: 'center',
    paddingHorizontal: 14,
  },
  card: {
    width: '100%',
    maxWidth: 468,
    borderRadius: 14,
    borderWidth: 1,
    paddingVertical: 11,
    paddingRight: 10,
    paddingLeft: 14,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    overflow: 'hidden',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.22,
    shadowRadius: 16,
  },
  accentBar: {
    position: 'absolute',
    left: 0,
    top: 0,
    bottom: 0,
    width: 3.5,
  },
  iconBadge: {
    width: 30,
    height: 30,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
  },
  textWrap: {
    flex: 1,
    gap: 2,
  },
  title: {
    fontSize: 13,
    fontWeight: '600',
    letterSpacing: 0.1,
  },
  message: {
    fontSize: 12,
    lineHeight: 16,
  },
  closeBtn: {
    width: 26,
    height: 26,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
