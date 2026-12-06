import { useEffect } from 'react';
import { Platform, View, ActivityIndicator, StyleSheet } from 'react-native';
import { Stack, useRouter } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useFonts, Inter_400Regular, Inter_500Medium, Inter_600SemiBold, Inter_700Bold } from '@expo-google-fonts/inter';
import { JetBrainsMono_400Regular, JetBrainsMono_500Medium, JetBrainsMono_700Bold } from '@expo-google-fonts/jetbrains-mono';
import * as SplashScreen from 'expo-splash-screen';
import * as Notifications from 'expo-notifications';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { ThemeProvider, useTheme } from '../context/ThemeContext';
import { PrivacyProvider } from '../context/PrivacyContext';
import { ToastProvider, ToastViewport } from '../context/ToastContext';
import { ReferenceDataProvider } from '../context/ReferenceDataContext';
import { PermissionService } from '../services/PermissionService';
import { apiClient } from '../lib/apiClient';
import '../global.css';

const ALLOWED_NOTIFICATION_ROUTES = new Set([
  '/(tabs)/activity',
  '/(tabs)/profile/recurring',
  '/notifications',
]);

if (Platform.OS === 'web' && typeof document !== 'undefined') {
  const styleId = 'disable-focus-outlines';
  if (!document.getElementById(styleId)) {
    const style = document.createElement('style');
    style.id = styleId;
    style.textContent = `
      input, textarea, select, button, [contenteditable="true"], [role="textbox"], [data-focusable="true"] {
        outline: none !important;
        outline-style: none !important;
        outline-width: 0px !important;
        box-shadow: none !important;
        -webkit-tap-highlight-color: transparent !important;
      }
      input:focus, textarea:focus, select:focus, button:focus, [contenteditable="true"]:focus, [role="textbox"]:focus, [data-focusable="true"]:focus, *:focus, *:focus-visible {
        outline: none !important;
        outline-style: none !important;
        outline-width: 0px !important;
        box-shadow: none !important;
      }
    `;
    document.head.appendChild(style);
  }
}

if (Platform.OS !== 'web') {
  SplashScreen.preventAutoHideAsync().catch(() => {});
  Notifications.setNotificationHandler({
    handleNotification: async () => ({
      shouldShowAlert: true,
      shouldPlaySound: true,
      shouldSetBadge: false,
    }),
  });
}

function RootLayoutNav() {
  const { colors, isDark } = useTheme();
  const router = useRouter();

  useEffect(() => {
    apiClient.setOnSessionExpired(() => {
      router.replace('/(auth)');
    });
    return () => apiClient.setOnSessionExpired(undefined);
  }, [router]);

  useEffect(() => {
    if (Platform.OS === 'web') return;
    PermissionService.ensureAndroidNotificationChannels().catch(() => {});

    const navigateFromNotification = (response: Notifications.NotificationResponse | null | undefined) => {
      const route = response?.notification?.request?.content?.data?.route;
      if (typeof route === 'string' && ALLOWED_NOTIFICATION_ROUTES.has(route)) {
        router.push(route as any);
      }
    };

    Notifications.getLastNotificationResponseAsync()
      .then((last) => navigateFromNotification(last))
      .catch(() => {});

    const sub = Notifications.addNotificationResponseReceivedListener((response) => {
      navigateFromNotification(response);
    });
    return () => {
      sub.remove();
    };
  }, [router]);

  return (
    <View style={[styles.rootBackground, { backgroundColor: colors.bgApp }]}>
      <StatusBar style={isDark ? 'light' : 'dark'} />
      <View
        style={[
          styles.responsiveShell,
          {
            backgroundColor: colors.bgApp,
            borderColor: isDark ? 'rgba(30, 41, 59, 0.7)' : colors.border,
            ...(Platform.OS === 'web'
              ? ({
                  boxShadow: isDark
                    ? '0 0 60px rgba(0, 0, 0, 0.85)'
                    : '0 0 35px rgba(0, 0, 0, 0.08)',
                } as any)
              : {}),
          },
        ]}
      >
        <Stack
          screenOptions={{
            headerShown: false,
            contentStyle: { backgroundColor: colors.bgApp },
          }}
        >
          <Stack.Screen name="index" />
          <Stack.Screen name="(auth)" />
          <Stack.Screen name="(tabs)" />
          <Stack.Screen name="ingest" />
          <Stack.Screen name="notifications" options={{ presentation: 'card', animation: 'slide_from_right' }} />
        </Stack>
        <ToastViewport />
      </View>
    </View>
  );
}

export default function RootLayout() {
  const [fontsLoaded, fontError] = useFonts({
    Inter: Inter_400Regular,
    'Inter-Regular': Inter_400Regular,
    Inter_400Regular,
    'Inter-Medium': Inter_500Medium,
    Inter_500Medium,
    'Inter-SemiBold': Inter_600SemiBold,
    Inter_600SemiBold,
    'Inter-Bold': Inter_700Bold,
    Inter_700Bold,
    JetBrainsMono: JetBrainsMono_400Regular,
    'JetBrainsMono-Regular': JetBrainsMono_400Regular,
    JetBrainsMono_400Regular,
    'JetBrainsMono-Medium': JetBrainsMono_500Medium,
    JetBrainsMono_500Medium,
    'JetBrainsMono-Bold': JetBrainsMono_700Bold,
    JetBrainsMono_700Bold,
  });

  useEffect(() => {
    if (fontsLoaded || fontError) {
      if (Platform.OS !== 'web') {
        SplashScreen.hideAsync().catch(() => {});
      }
    }
  }, [fontsLoaded, fontError]);

  if (!fontsLoaded && !fontError) {
    return (
      <View style={{ flex: 1, backgroundColor: '#020617', alignItems: 'center', justifyContent: 'center' }}>
        <ActivityIndicator size="large" color="#8b5cf6" />
      </View>
    );
  }

  return (
    <SafeAreaProvider>
      <ReferenceDataProvider>
        <ThemeProvider>
          <PrivacyProvider>
            <ToastProvider>
              <RootLayoutNav />
            </ToastProvider>
          </PrivacyProvider>
        </ThemeProvider>
      </ReferenceDataProvider>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  rootBackground: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    width: '100%',
    height: '100%',
  },
  responsiveShell: {
    flex: 1,
    width: '100%',
    maxWidth: 500, // Seamlessly fits large phones (iPhone 16 Pro Max 440px, Galaxy Ultra 480px) while preventing wide desktop distortion
    alignSelf: 'center',
    ...(Platform.OS === 'web'
      ? {
          borderLeftWidth: 1,
          borderRightWidth: 1,
          overflow: 'hidden',
        }
      : {}),
  },
});
