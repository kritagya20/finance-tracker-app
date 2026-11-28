import { useEffect } from 'react';
import { Platform, View, ActivityIndicator, StyleSheet } from 'react-native';
import { Stack } from 'expo-router';
import { useFonts, Inter_400Regular, Inter_500Medium, Inter_600SemiBold, Inter_700Bold } from '@expo-google-fonts/inter';
import { JetBrainsMono_400Regular, JetBrainsMono_500Medium, JetBrainsMono_700Bold } from '@expo-google-fonts/jetbrains-mono';
import * as SplashScreen from 'expo-splash-screen';
import '../global.css';

if (Platform.OS !== 'web') {
  SplashScreen.preventAutoHideAsync().catch(() => {});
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
    <View style={styles.rootBackground}>
      <View style={styles.responsiveShell}>
        <Stack
          screenOptions={{
            headerShown: false,
            contentStyle: { backgroundColor: '#020617' },
          }}
        >
          <Stack.Screen name="index" />
          <Stack.Screen name="(auth)" />
          <Stack.Screen name="(tabs)" />
        </Stack>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  rootBackground: {
    flex: 1,
    backgroundColor: '#020617', // Slate-950 canvas
    alignItems: 'center',
    justifyContent: 'center',
    width: '100%',
    height: '100%',
  },
  responsiveShell: {
    flex: 1,
    width: '100%',
    maxWidth: 500, // Seamlessly fits large phones (iPhone 16 Pro Max 440px, Galaxy Ultra 480px) while preventing wide desktop distortion
    backgroundColor: '#020617',
    alignSelf: 'center',
    ...(Platform.OS === 'web'
      ? {
          borderLeftWidth: 1,
          borderRightWidth: 1,
          borderColor: 'rgba(30, 41, 59, 0.7)', // Slate-800 mobile frame on web
          // @ts-ignore
          boxShadow: '0 0 60px rgba(0, 0, 0, 0.85)',
          overflow: 'hidden',
        }
      : {}),
  },
});
