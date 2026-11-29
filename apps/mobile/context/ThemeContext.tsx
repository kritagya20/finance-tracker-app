import React, { createContext, useContext, useState, useEffect, useCallback, useMemo } from 'react';
import { Appearance, ColorSchemeName, Platform } from 'react-native';
import * as SecureStore from 'expo-secure-store';
import { useColorScheme as useNativeWindColorScheme } from 'nativewind';
import { ThemeColors, darkTheme, lightTheme } from '../constants/theme';

export type ThemePreference = 'system' | 'dark' | 'light';
export type EffectiveTheme = 'dark' | 'light';

interface ThemeContextType {
  themePreference: ThemePreference;
  effectiveTheme: EffectiveTheme;
  isDark: boolean;
  colors: ThemeColors;
  setThemePreference: (pref: ThemePreference) => Promise<void>;
  toggleTheme: () => Promise<void>;
}

const ThemeContext = createContext<ThemeContextType | undefined>(undefined);

const THEME_STORAGE_KEY = 'app_theme_preference';

function resolveEffectiveTheme(pref: ThemePreference, systemScheme: ColorSchemeName): EffectiveTheme {
  if (pref === 'system') {
    return systemScheme === 'light' ? 'light' : 'dark';
  }
  return pref;
}

export const ThemeProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [themePreference, setThemePreferenceState] = useState<ThemePreference>(() => {
    if (Platform.OS === 'web' && typeof localStorage !== 'undefined') {
      try {
        const stored = localStorage.getItem(THEME_STORAGE_KEY);
        if (stored === 'system' || stored === 'dark' || stored === 'light') {
          return stored as ThemePreference;
        }
      } catch {}
    }
    return 'system';
  });
  const [systemScheme, setSystemScheme] = useState<ColorSchemeName>(() => Appearance.getColorScheme() || 'dark');
  const [isLoaded, setIsLoaded] = useState(false);

  const nativeWind = useNativeWindColorScheme();

  // Load persisted theme on mount
  useEffect(() => {
    let isMounted = true;
    (async () => {
      try {
        let stored: string | null = null;
        if (Platform.OS === 'web') {
          stored = typeof localStorage !== 'undefined' ? localStorage.getItem(THEME_STORAGE_KEY) : null;
        } else {
          stored = await SecureStore.getItemAsync(THEME_STORAGE_KEY);
        }

        if (isMounted && stored && (stored === 'system' || stored === 'dark' || stored === 'light')) {
          setThemePreferenceState(stored as ThemePreference);
        }
      } catch {
        // Fallback to default
      } finally {
        if (isMounted) setIsLoaded(true);
      }
    })();

    // Listen to system OS appearance changes
    const subscription = Appearance.addChangeListener(({ colorScheme }) => {
      setSystemScheme(colorScheme || 'dark');
    });

    return () => {
      isMounted = false;
      subscription.remove();
    };
  }, []);

  const effectiveTheme: EffectiveTheme = useMemo(
    () => resolveEffectiveTheme(themePreference, systemScheme),
    [themePreference, systemScheme]
  );

  const isDark = effectiveTheme === 'dark';

  // Sync effectiveTheme to NativeWind and Web document
  useEffect(() => {
    try {
      nativeWind.setColorScheme(effectiveTheme);
    } catch {
      // NativeWind colorScheme fallback
    }

    if (Platform.OS === 'web' && typeof document !== 'undefined') {
      const root = document.documentElement;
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
      if (Platform.OS === 'web') {
        if (typeof localStorage !== 'undefined') {
          localStorage.setItem(THEME_STORAGE_KEY, pref);
        }
      } else {
        await SecureStore.setItemAsync(THEME_STORAGE_KEY, pref);
      }
    } catch (e) {
      console.warn('Failed to save theme preference:', e);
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
    }),
    [themePreference, effectiveTheme, isDark, colors, setThemePreference, toggleTheme]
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
