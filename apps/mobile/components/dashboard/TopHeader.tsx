import React from 'react';
import { View, Text, Pressable, StyleSheet, Platform } from 'react-native';
import { useRouter } from 'expo-router';
import * as Haptics from 'expo-haptics';
import { Eye, EyeOff, Bell } from '../icons';
import { useTheme } from '../../context/ThemeContext';
import { COPY } from '@/constants/copy';

interface TopHeaderProps {
  userName?: string;
  hideBalances: boolean;
  onToggleHideBalances: () => void;
  onProfileClick?: () => void;
  onNotificationsClick?: () => void;
  unreadCount?: number;
}

export const TopHeader: React.FC<TopHeaderProps> = ({
  userName = '',
  hideBalances,
  onToggleHideBalances,
  onProfileClick,
  onNotificationsClick,
  unreadCount = 0,
}) => {
  const router = useRouter();
  const { colors } = useTheme();

  const formattedUserName = userName.trim()
    ? userName.trim().replace(/\b\w/g, (char) => char.toUpperCase())
    : '';

  const displayFirstName = formattedUserName.split(/\s+/)[0] || '';
  const initial = displayFirstName ? displayFirstName.charAt(0).toUpperCase() : '';

  const handleProfilePress = () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => { });
    if (onProfileClick) {
      onProfileClick();
    } else {
      router.push('/(tabs)/profile');
    }
  };

  const handleNotificationsPress = () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => { });
    if (onNotificationsClick) {
      onNotificationsClick();
    } else {
      router.push('/notifications');
    }
  };

  const handleToggleHide = () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => { });
    onToggleHideBalances();
  };

  return (
    <View style={[styles.header, { backgroundColor: colors.bgApp }]}>
      {/* Left: Avatar + "Namaste," + Name */}
      <Pressable
        onPress={handleProfilePress}
        style={styles.profileBtn}
        className="active:opacity-80"
        hitSlop={6}
      >
        <View style={styles.avatar}>
          <Text style={styles.avatarText}>{initial}</Text>
        </View>
        <View style={styles.greetingCol}>
          <Text style={[styles.greetingText, { color: colors.textSecondary }]}>{COPY.dashboard.topHeader.greeting}</Text>
          <Text
            style={[styles.userNameText, { color: colors.textPrimary }]}
            numberOfLines={1}
            adjustsFontSizeToFit
            minimumFontScale={0.8}
          >
            {displayFirstName}
          </Text>
        </View>
      </Pressable>

      {/* Right: Eye Toggle + Notifications */}
      <View style={styles.actionsRow}>
        <Pressable
          onPress={handleToggleHide}
          accessibilityRole="button"
          accessibilityLabel={hideBalances ? COPY.dashboard.topHeader.showBalancesA11y : COPY.dashboard.topHeader.hideBalancesA11y}
          style={[styles.iconBtn, { backgroundColor: colors.bgCard, borderColor: colors.border }]}
          className="active:scale-95"
          hitSlop={8}
        >
          {hideBalances ? (
            <EyeOff size={19} color={colors.textSecondary} />
          ) : (
            <Eye size={19} color={colors.textSecondary} />
          )}
        </Pressable>

        <Pressable
          onPress={handleNotificationsPress}
          style={[styles.iconBtn, { backgroundColor: colors.bgCard, borderColor: colors.border }]}
          className="active:scale-95"
          hitSlop={8}
          accessibilityLabel={COPY.dashboard.topHeader.notificationsA11y}
        >
          <Bell size={19} color={colors.textSecondary} />
          {unreadCount > 0 && (
            <View style={[styles.badge, { borderColor: colors.bgApp }]}>
              <Text style={styles.badgeText}>
                {unreadCount > 9 ? '9+' : unreadCount}
              </Text>
            </View>
          )}
        </Pressable>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  header: {
    minHeight: 64,
    paddingVertical: 6,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
  },
  profileBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    flex: 1,
    marginRight: 12,
  },
  avatar: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: '#7c3aed',
    alignItems: 'center',
    justifyContent: 'center',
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
        boxShadow: '0 2px 4px rgba(124, 58, 237, 0.35)',
      },
    }),
  },
  avatarText: {
    color: '#ffffff',
    fontSize: 18,
    fontWeight: '700',
    fontFamily: 'JetBrainsMono-Bold',
  },
  greetingCol: {
    flex: 1,
    justifyContent: 'center',
  },
  greetingText: {
    fontSize: 13,
    fontWeight: '500',
    color: '#94a3b8',
    lineHeight: 16,
  },
  userNameText: {
    fontSize: 28,
    fontWeight: '700',
    color: '#f8fafc',
    letterSpacing: -0.5,
    lineHeight: 33,
  },
  actionsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  iconBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: '#0f172a',
    borderWidth: 1,
    borderColor: '#1e293b',
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
    ...Platform.select({
      ios: {
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 1 },
        shadowOpacity: 0.15,
        shadowRadius: 2,
      },
      android: {
        elevation: 1,
      },
      web: {
        boxShadow: '0 1px 2px rgba(0, 0, 0, 0.15)',
      },
    }),
  },
  badge: {
    position: 'absolute',
    top: -2,
    right: -2,
    minWidth: 16,
    height: 16,
    borderRadius: 8,
    backgroundColor: '#f43f5e',
    paddingHorizontal: 3,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1.5,
    borderColor: '#020617',
  },
  badgeText: {
    color: '#ffffff',
    fontSize: 9,
    fontWeight: '800',
    fontFamily: 'JetBrainsMono-Bold',
  },
});
