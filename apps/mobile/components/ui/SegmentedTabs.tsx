import React from 'react';
import { View, Text, Pressable, StyleSheet, Platform } from 'react-native';
import * as Haptics from 'expo-haptics';

export interface TabItem {
  key: string;
  label: string;
  icon?: React.ComponentType<{ size?: number; color?: string }>;
  badge?: string | number;
}

export interface SegmentedTabsProps {
  tabs: TabItem[];
  activeTab: string;
  onTabChange: (key: string) => void;
  size?: 'sm' | 'md';
  showIcons?: boolean;
}

export const SegmentedTabs: React.FC<SegmentedTabsProps> = ({
  tabs,
  activeTab,
  onTabChange,
  size = 'md',
  showIcons = false,
}) => {
  const isSm = size === 'sm';

  return (
    <View
      style={[styles.container, isSm ? styles.containerSm : styles.containerMd]}
      accessibilityRole="tablist"
    >
      {tabs.map((tab) => {
        const isActive = activeTab === tab.key;
        const Icon = tab.icon;

        return (
          <Pressable
            key={tab.key}
            onPress={() => {
              Haptics.selectionAsync().catch(() => {});
              onTabChange(tab.key);
            }}
            accessibilityRole="tab"
            accessibilityLabel={tab.label}
            accessibilityState={{ selected: isActive }}
            style={({ pressed }) => [
              styles.tabButton,
              isSm ? styles.tabButtonSm : styles.tabButtonMd,
              isActive ? styles.tabButtonActive : styles.tabButtonInactive,
              pressed && styles.tabButtonPressed,
            ]}
          >
            {showIcons && Icon && (
              <View style={styles.iconWrapper}>
                <Icon
                  size={isSm ? 12 : 13}
                  color={isActive ? '#ffffff' : '#94a3b8'}
                />
              </View>
            )}

            <Text
              style={[
                styles.tabText,
                isSm ? styles.tabTextSm : styles.tabTextMd,
                isActive ? styles.tabTextActive : styles.tabTextInactive,
              ]}
              numberOfLines={1}
            >
              {tab.label}
            </Text>

            {tab.badge !== undefined && (
              <View style={[styles.badge, isActive && styles.badgeActive]}>
                <Text
                  style={[
                    styles.badgeText,
                    isActive ? styles.badgeTextActive : styles.badgeTextInactive,
                  ]}
                >
                  {tab.badge}
                </Text>
              </View>
            )}
          </Pressable>
        );
      })}
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    width: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#0f172a', // Solid Slate-900 continuous capsule
    borderRadius: 18,
    borderWidth: 1,
    borderColor: '#1e293b', // Slate-800
    padding: 3,
  },
  containerSm: {
    height: 40,
  },
  containerMd: {
    height: 46,
  },
  tabButton: {
    flex: 1,
    flexBasis: 0,
    flexGrow: 1,
    flexShrink: 0,
    minWidth: 0,
    height: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 14,
  },
  tabButtonSm: {
    paddingHorizontal: 4,
  },
  tabButtonMd: {
    paddingHorizontal: 6,
  },
  tabButtonInactive: {
    backgroundColor: 'transparent',
    borderWidth: 0,
  },
  tabButtonActive: {
    backgroundColor: '#7c3aed', // Solid Violet-600
    ...Platform.select({
      ios: {
        shadowColor: '#7c3aed',
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.35,
        shadowRadius: 4,
      },
      android: {
        elevation: 3,
      },
      web: {
        boxShadow: '0 2px 6px rgba(124, 58, 237, 0.35)',
      },
    }),
  },
  tabButtonPressed: {
    opacity: 0.85,
    transform: [{ scale: 0.97 }],
  },
  iconWrapper: {
    marginRight: 4,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  tabText: {
    letterSpacing: 0.1,
  },
  tabTextSm: {
    fontSize: 11,
  },
  tabTextMd: {
    fontSize: 12,
  },
  tabTextInactive: {
    color: '#94a3b8',
    fontFamily: 'Inter-SemiBold',
    fontWeight: '600',
  },
  tabTextActive: {
    color: '#ffffff',
    fontFamily: 'Inter-Bold',
    fontWeight: '700',
  },
  badge: {
    marginLeft: 5,
    paddingHorizontal: 5,
    paddingVertical: 1,
    borderRadius: 8,
    backgroundColor: '#1e293b',
  },
  badgeActive: {
    backgroundColor: 'rgba(255, 255, 255, 0.22)',
  },
  badgeText: {
    fontSize: 10,
    fontFamily: 'JetBrainsMono-Bold',
    fontWeight: '700',
  },
  badgeTextInactive: {
    color: '#cbd5e1',
  },
  badgeTextActive: {
    color: '#ffffff',
  },
});
