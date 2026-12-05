import { useEffect, useState } from 'react';
import { Redirect } from 'expo-router';
import { View, ActivityIndicator } from 'react-native';
import { useTheme } from '../context/ThemeContext';
import { AuthService } from '../services/AuthService';

export default function Index() {
  const { colors } = useTheme();
  const [target, setTarget] = useState<string | null>(null);

  useEffect(() => {
    let mounted = true;
    async function checkAuth() {
      try {
        const authenticated = await AuthService.restoreSession();
        if (mounted) {
          setTarget(authenticated ? '/(tabs)' : '/(auth)');
        }
      } catch {
        if (mounted) {
          setTarget('/(auth)');
        }
      }
    }
    checkAuth();
    return () => {
      mounted = false;
    };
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
