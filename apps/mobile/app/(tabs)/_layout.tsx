import React, { useState } from 'react';
import { View, Pressable, StyleSheet } from 'react-native';
import { Tabs } from 'expo-router';
import * as Haptics from 'expo-haptics';
import { House, Activity, Plus, ChartColumn, User } from '@/components/icons';
import { AddTransactionDrawer } from '@/components/activity/AddTransactionDrawer';
import { TransactionType } from '@/domain/models/types';

export default function TabsLayout() {
  const [isAddDrawerOpen, setIsAddDrawerOpen] = useState(false);
  const [drawerType, setDrawerType] = useState<TransactionType>('EXPENSE');

  const handleOpenAdd = () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
    setDrawerType('EXPENSE');
    setIsAddDrawerOpen(true);
  };

  return (
    <>
      <Tabs
        screenOptions={{
          headerShown: false,
          tabBarActiveTintColor: '#8b5cf6', // Violet-500
          tabBarInactiveTintColor: '#64748b', // Slate-500
          tabBarStyle: {
            backgroundColor: '#020617', // Slate-950
            borderTopColor: '#1e293b', // Slate-800
            height: 68,
            paddingBottom: 8,
            paddingTop: 6,
          },
          tabBarLabelStyle: {
            fontFamily: 'Inter',
            fontSize: 10,
            fontWeight: '600',
            marginBottom: 4,
          },
          // @ts-ignore - sceneStyle supported in modern Expo Router Tabs
          sceneStyle: {
            backgroundColor: '#020617',
          },
        }}
      >
        <Tabs.Screen
          name="index"
          options={{
            title: 'Home',
            tabBarIcon: ({ color, size }) => <House size={size || 22} color={color} />,
          }}
          listeners={{
            tabPress: () => {
              Haptics.selectionAsync().catch(() => {});
            },
          }}
        />

        <Tabs.Screen
          name="activity"
          options={{
            title: 'Activity',
            tabBarIcon: ({ color, size }) => <Activity size={size || 22} color={color} />,
          }}
          listeners={{
            tabPress: () => {
              Haptics.selectionAsync().catch(() => {});
            },
          }}
        />

        {/* Center Raised Action Button */}
        <Tabs.Screen
          name="add_modal_trigger"
          options={{
            title: '',
            tabBarButton: () => (
              <View style={styles.floatingButtonContainer}>
                <Pressable
                  onPress={handleOpenAdd}
                  accessibilityRole="button"
                  accessibilityLabel="Add transaction"
                  style={styles.floatingButton}
                  className="active:scale-95 transition-all"
                  hitSlop={8}
                >
                  <Plus size={28} color="#ffffff" strokeWidth={2.5} />
                </Pressable>
              </View>
            ),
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
            title: 'Analytics',
            tabBarIcon: ({ color, size }) => <ChartColumn size={size || 22} color={color} />,
          }}
          listeners={{
            tabPress: () => {
              Haptics.selectionAsync().catch(() => {});
            },
          }}
        />

        {/* Profile Tab pointing strictly to profile Stack Navigator */}
        <Tabs.Screen
          name="profile"
          options={{
            title: 'Profile',
            tabBarIcon: ({ color, size }) => <User size={size || 22} color={color} />,
          }}
          listeners={{
            tabPress: () => {
              Haptics.selectionAsync().catch(() => {});
            },
          }}
        />
      </Tabs>

      <AddTransactionDrawer
        isOpen={isAddDrawerOpen}
        onClose={() => setIsAddDrawerOpen(false)}
        defaultType={drawerType}
        onTransactionCreated={() => {
          setIsAddDrawerOpen(false);
        }}
      />
    </>
  );
}

const styles = StyleSheet.create({
  floatingButtonContainer: {
    position: 'relative',
    top: -18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  floatingButton: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: '#7c3aed', // Violet-600
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 4,
    borderColor: '#020617', // Slate-950 ring
    shadowColor: '#7c3aed',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.5,
    shadowRadius: 12,
    elevation: 8,
  },
});
