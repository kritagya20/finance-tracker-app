import { useEffect, useState } from 'react';
import { Redirect } from 'expo-router';
import * as SecureStore from 'expo-secure-store';
import { View, ActivityIndicator } from 'react-native';
import { useTheme } from '../context/ThemeContext';

export default function Index() {
  const { colors } = useTheme();
  const [target, setTarget] = useState<string | null>(null);

  useEffect(() => {
    async function checkAuth() {
      try {
        const isAuth = await SecureStore.getItemAsync('is_authenticated');
        if (isAuth === 'true') {
          setTarget('/(tabs)');
          return;
        }
      } catch {
        // fallback
      }
      // Route to tabs so user immediately reviews Home screen
      setTarget('/(tabs)');
    }
    checkAuth();
  }, []);

  if (!target) {
    return (
      <View style={{ flex: 1, backgroundColor: colors.bgApp, alignItems: 'center', justifyContent: 'center' }}>
        <ActivityIndicator size="large" color="#8b5cf6" />
      </View>
    );
  }

  return <Redirect href={target as any} />;
}
