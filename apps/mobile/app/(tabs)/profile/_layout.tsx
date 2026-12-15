import React from 'react';
import { Stack } from 'expo-router';
import { useTheme } from '../../../context/ThemeContext';

export default function ProfileLayout() {
  const { colors } = useTheme();

  return (
    <Stack
      screenOptions={{
        headerShown: false,
        contentStyle: { backgroundColor: colors.bgApp },
        animation: 'slide_from_right',
      }}
    >
      <Stack.Screen name="index" />
      <Stack.Screen name="accounts" />
      <Stack.Screen name="backup" />
      <Stack.Screen name="categories" />
      <Stack.Screen name="currency" />
      <Stack.Screen name="import" />
      <Stack.Screen name="recurring" />
      <Stack.Screen name="reports" />
      <Stack.Screen name="security" />
    </Stack>
  );
}
