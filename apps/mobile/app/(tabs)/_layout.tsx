import React, { useState } from 'react';
import { View, Pressable, StyleSheet, Platform } from 'react-native';
import { Tabs, useSegments } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as Haptics from 'expo-haptics';
import { House, Activity, Plus, ChartColumn, User } from '@/components/icons';
import { AddTransactionDrawer } from '@/components/activity/AddTransactionDrawer';
import { FinanceService } from '@/services/FinanceService';
import { TransactionType } from '@/domain/models/types';
import { useTheme } from '../../context/ThemeContext';
import { COPY } from '@/constants/copy';

export default function TabsLayout() {
  const insets = useSafeAreaInsets();
  const bottomInset = Math.max(insets.bottom, 10);
  const segments = useSegments();
  const [isAddDrawerOpen, setIsAddDrawerOpen] = useState(false);
  const [drawerType, setDrawerType] = useState<TransactionType>('EXPENSE');

  // Automatically hide tab bar when navigated into nested profile sub-screens
  // e.g. ['(tabs)', 'profile', 'backup'], ['(tabs)', 'profile', 'security'], etc.
  const segArray = segments as unknown as string[];
  const isProfileSubScreen =
    Array.isArray(segArray) &&
    segArray.length > 2 &&
    segArray[1] === 'profile';

  const { colors, isDark } = useTheme();

  const handleOpenAdd = () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => { });
    setDrawerType('EXPENSE');
    setIsAddDrawerOpen(true);
  };

  const defaultTabBarStyle = {
    backgroundColor: colors.tabBarBg,
    borderTopColor: colors.tabBarBorder,
    borderTopWidth: 1,
    height: 58 + bottomInset,
    paddingBottom: bottomInset,
    paddingTop: 6,
    display: isProfileSubScreen ? ('none' as const) : ('flex' as const),
  };

  return (
    <>
      <Tabs
        screenOptions={{
          headerShown: false,
          tabBarActiveTintColor: colors.tabBarActive,
          tabBarInactiveTintColor: colors.tabBarInactive,
          tabBarStyle: defaultTabBarStyle,
          tabBarLabelStyle: {
            fontFamily: 'Inter-SemiBold',
            fontSize: 10,
            fontWeight: '600',
            marginBottom: 2,
          },
          // @ts-ignore - sceneStyle supported in modern Expo Router Tabs
          sceneStyle: {
            backgroundColor: colors.bgApp,
          },
        }}
      >
        <Tabs.Screen
          name="index"
          options={{
            title: COPY.common.tabs.home,
            tabBarIcon: ({ color, size, focused }) => (
              <House size={size || 22} color={color} strokeWidth={focused ? 2.4 : 1.8} />
            ),
          }}
          listeners={{
            tabPress: () => {
              Haptics.selectionAsync().catch(() => { });
            },
          }}
        />

        <Tabs.Screen
          name="activity"
          options={{
            title: COPY.common.tabs.activity,
            tabBarIcon: ({ color, size, focused }) => (
              <Activity size={size || 22} color={color} strokeWidth={focused ? 2.4 : 1.8} />
            ),
          }}
          listeners={{
            tabPress: () => {
              Haptics.selectionAsync().catch(() => { });
            },
          }}
        />

        {/* Center Action Button - Centered cleanly within tab bar height to guarantee zero clipping on Android */}
        <Tabs.Screen
          name="add_modal_trigger"
          options={{
            title: '',
            tabBarButton: (props) => {
              return (
                <Pressable
                  onPress={(e) => {
                    e?.preventDefault?.();
                    (e as any)?.stopPropagation?.();
                    handleOpenAdd();
                  }}
                  accessibilityRole="button"
                  accessibilityLabel={COPY.common.tabs.addTransactionA11y}
                  style={[props.style, styles.centerButtonPressable]}
                  hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
                >
                  <View style={styles.centerButtonCircle}>
                    <Plus size={24} color="#ffffff" strokeWidth={2.8} />
                  </View>
                </Pressable>
              );
            },
          }}
          listeners={{
            tabPress: (e) => {
              e.preventDefault();
              handleOpenAdd();
            },
          }}
        />

        <Tabs.Screen
          name="analytics"
          options={{
            title: COPY.common.tabs.analytics,
            tabBarIcon: ({ color, size, focused }) => (
              <ChartColumn size={size || 22} color={color} strokeWidth={focused ? 2.4 : 1.8} />
            ),
          }}
          listeners={{
            tabPress: () => {
              Haptics.selectionAsync().catch(() => { });
            },
          }}
        />

        {/* Profile Tab */}
        <Tabs.Screen
          name="profile"
          options={{
            title: COPY.common.tabs.profile,
            tabBarIcon: ({ color, size, focused }) => (
              <User size={size || 22} color={color} strokeWidth={focused ? 2.4 : 1.8} />
            ),
          }}
          listeners={{
            tabPress: () => {
              Haptics.selectionAsync().catch(() => { });
            },
          }}
        />
      </Tabs>

      <AddTransactionDrawer
        isOpen={isAddDrawerOpen}
        onClose={() => setIsAddDrawerOpen(false)}
        defaultType={drawerType}
        onAdd={async (newTx) => {
          try {
            const repo = FinanceService.getRepo();
            await repo.addTransaction(newTx as any);
          } catch {
            // fallback
          }
          setIsAddDrawerOpen(false);
        }}
        onTransactionCreated={() => {
          setIsAddDrawerOpen(false);
        }}
      />
    </>
  );
}

const styles = StyleSheet.create({
  centerButtonPressable: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    height: 52,
  },
  centerButtonCircle: {
    width: 46,
    height: 46,
    borderRadius: 23,
    backgroundColor: '#7c3aed', // Solid Violet-600
    borderWidth: 1.5,
    borderColor: '#8b5cf6', // Violet-500 highlight
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
});
