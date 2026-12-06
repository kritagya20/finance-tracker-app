import React, { createContext, useContext, useState, useEffect, useCallback, useMemo } from 'react';
import { Appearance, ColorSchemeName, Platform } from 'react-native';
import { useColorScheme as useNativeWindColorScheme } from 'nativewind';
import { ThemeColors, darkTheme, lightTheme } from '../constants/theme';
import { apiClient, AUTH_ACCESS_TOKEN_KEY } from '@/lib/apiClient';
import { getSecureItem } from '@/lib/secureStorage';

export type ThemePreference = 'system' | 'dark' | 'light';
export type EffectiveTheme = 'dark' | 'light';

interface ThemeContextType {
  themePreference: ThemePreference;
  effectiveTheme: EffectiveTheme;
  isDark: boolean;
  colors: ThemeColors;
  setThemePreference: (pref: ThemePreference) => Promise<void>;
  toggleTheme: () => Promise<void>;
  syncFromBackend: () => Promise<void>;
  applyServerTheme: (pref?: ThemePreference) => void;
}

const ThemeContext = createContext<ThemeContextType | undefined>(undefined);

function resolveEffectiveTheme(pref: ThemePreference, systemScheme: ColorSchemeName): EffectiveTheme {
  if (pref === 'system') {
    return systemScheme === 'light' ? 'light' : 'dark';
  }
  return pref;
}

export const ThemeProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [themePreference, setThemePreferenceState] = useState<ThemePreference>('dark');
  const [systemScheme, setSystemScheme] = useState<ColorSchemeName>(() => Appearance.getColorScheme() || 'dark');

  const nativeWind = useNativeWindColorScheme();

  const applyServerTheme = useCallback((pref?: ThemePreference) => {
    if (pref === 'system' || pref === 'dark' || pref === 'light') {
      setThemePreferenceState(pref);
    }
  }, []);

  const syncFromBackend = useCallback(async () => {
    try {
      const token = await getSecureItem(AUTH_ACCESS_TOKEN_KEY);
      if (!token) return;
      const profile = await apiClient.request<{ theme_preference?: string }>('/api/v1/profile');
      const pref = profile?.theme_preference;
      if (pref === 'system' || pref === 'dark' || pref === 'light') {
        setThemePreferenceState(pref);
      }
    } catch {
      // Unauthenticated or unreachable; keep current state
    }
  }, []);

  useEffect(() => {
    syncFromBackend();

    const subscription = Appearance.addChangeListener(({ colorScheme }) => {
      setSystemScheme(colorScheme || 'dark');
    });

    return () => {
      subscription.remove();
    };
  }, [syncFromBackend]);

  const effectiveTheme: EffectiveTheme = useMemo(
    () => resolveEffectiveTheme(themePreference, systemScheme),
    [themePreference, systemScheme]
  );

  const isDark = effectiveTheme === 'dark';

  useEffect(() => {
    try {
      nativeWind.setColorScheme(effectiveTheme);
    } catch {
      // NativeWind colorScheme fallback
    }

    if (Platform.OS === 'web' && typeof document !== 'undefined') {
      const root = document.documentElement;
      root.style.colorScheme = effectiveTheme;
      if (effectiveTheme === 'dark') {
        root.classList.add('dark');
        root.classList.remove('light');
        root.setAttribute('data-theme', 'dark');
        root.style.backgroundColor = darkTheme.bgApp;
        if (document.body) document.body.style.backgroundColor = darkTheme.bgApp;
      } else {
        root.classList.add('light');
        root.classList.remove('dark');
        root.setAttribute('data-theme', 'light');
        root.style.backgroundColor = lightTheme.bgApp;
        if (document.body) document.body.style.backgroundColor = lightTheme.bgApp;
      }
    }
  }, [effectiveTheme, nativeWind]);

  const setThemePreference = useCallback(async (pref: ThemePreference) => {
    setThemePreferenceState(pref);
    try {
      const token = await getSecureItem(AUTH_ACCESS_TOKEN_KEY);
      if (token) {
        await apiClient.request('/api/v1/profile', {
          method: 'PUT',
          body: { theme_preference: pref },
        });
      }
    } catch (e) {
      console.warn('Failed to persist theme preference to backend:', e);
    }
  }, []);

  const toggleTheme = useCallback(async () => {
    const nextTheme: ThemePreference = isDark ? 'light' : 'dark';
    await setThemePreference(nextTheme);
  }, [isDark, setThemePreference]);

  const colors: ThemeColors = useMemo(
    () => (isDark ? darkTheme : lightTheme),
    [isDark]
  );

  const value = useMemo(
    () => ({
      themePreference,
      effectiveTheme,
      isDark,
      colors,
      setThemePreference,
      toggleTheme,
      syncFromBackend,
      applyServerTheme,
    }),
    [themePreference, effectiveTheme, isDark, colors, setThemePreference, toggleTheme, syncFromBackend, applyServerTheme]
  );

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
};

export function useTheme(): ThemeContextType {
  const context = useContext(ThemeContext);
  if (!context) {
    throw new Error('useTheme must be used within a ThemeProvider');
  }
  return context;
}
