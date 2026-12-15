import React from 'react';
import { View, Text, TouchableOpacity, StyleSheet, Platform } from 'react-native';
import * as Haptics from 'expo-haptics';
import { useTheme } from '../../context/ThemeContext';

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
  accentColor?: string;
  containerBorderColor?: string;
}

export const SegmentedTabs: React.FC<SegmentedTabsProps> = ({
  tabs,
  activeTab,
  onTabChange,
  size = 'md',
  showIcons = false,
  accentColor = '#7c3aed',
  containerBorderColor,
}) => {
  const { colors } = useTheme();
  const isSm = size === 'sm';

  return (
    <View
      style={[
        styles.container,
        isSm ? styles.containerSm : styles.containerMd,
        { backgroundColor: colors.bgCardSubtle, borderColor: containerBorderColor || colors.border },
      ]}
      accessibilityRole="tablist"
    >
      {tabs.map((tab) => {
        const isActive = activeTab === tab.key;
        const Icon = tab.icon;

        return (
          <TouchableOpacity
            key={tab.key}
            onPress={() => {
              Haptics.selectionAsync().catch(() => {});
              onTabChange(tab.key);
            }}
            accessibilityRole="tab"
            accessibilityLabel={tab.label}
            accessibilityState={{ selected: isActive }}
            activeOpacity={0.85}
            style={[
              styles.tabButton,
              isSm ? styles.tabButtonSm : styles.tabButtonMd,
              isActive
                ? [
                    styles.tabButtonActive,
                    { backgroundColor: accentColor },
                    Platform.select({
                      ios: { shadowColor: accentColor },
                      web: { boxShadow: `0 2px 8px ${accentColor}59` } as any,
                    }),
                  ]
                : styles.tabButtonInactive,
            ]}
          >
            {showIcons && Icon && (
              <View style={styles.iconWrapper}>
                <Icon
                  size={isSm ? 12 : 13}
                  color={isActive ? '#ffffff' : colors.textSecondary}
                />
              </View>
            )}

            <Text
              style={[
                styles.tabText,
                isSm ? styles.tabTextSm : styles.tabTextMd,
                isActive ? styles.tabTextActive : [styles.tabTextInactive, { color: colors.textSecondary }],
              ]}
              numberOfLines={1}
            >
              {tab.label}
            </Text>

            {tab.badge !== undefined && (
              <View style={[styles.badge, isActive ? styles.badgeActive : { backgroundColor: colors.bgCard }]}>
                <Text
                  style={[
                    styles.badgeText,
                    isActive ? styles.badgeTextActive : [styles.badgeTextInactive, { color: colors.textPrimary }],
                  ]}
                >
                  {tab.badge}
                </Text>
              </View>
            )}
          </TouchableOpacity>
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
    backgroundColor: 'transparent',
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
