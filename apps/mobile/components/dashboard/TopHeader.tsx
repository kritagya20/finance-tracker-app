import React from 'react';
import { View, Text, Pressable, StyleSheet } from 'react-native';
import { useRouter } from 'expo-router';
import { Bell, ShieldCheck } from '../icons';

interface TopHeaderProps {
  userName?: string;
  unreadCount?: number;
}

export const TopHeader: React.FC<TopHeaderProps> = ({
  userName = 'Alex',
  unreadCount = 2,
}) => {
  const router = useRouter();

  const getGreeting = () => {
    const hour = new Date().getHours();
    if (hour < 12) return 'Good morning';
    if (hour < 17) return 'Good afternoon';
    return 'Good evening';
  };

  const initial = userName ? userName.charAt(0).toUpperCase() : 'A';

  return (
    <View style={styles.container}>
      {/* Left: Avatar + Greeting */}
      <View style={styles.leftSection}>
        <Pressable
          onPress={() => router.push('/(tabs)/profile' as any)}
          className="size-10 rounded-full bg-violet-600/20 border border-violet-500/30 items-center justify-center active:scale-95"
          hitSlop={6}
        >
          <Text className="text-violet-400 font-mono font-bold text-base">
            {initial}
          </Text>
        </Pressable>
        <View>
          <Text className="text-slate-400 text-xs font-sans">
            {getGreeting()}
          </Text>
          <Text className="text-slate-100 text-base font-bold font-sans">
            {userName}
          </Text>
        </View>
      </View>

      {/* Right: Actions (Vault + Notification) */}
      <View style={styles.rightSection}>
        <Pressable
          onPress={() => router.push('/(tabs)/profile/backup' as any)}
          className="size-10 rounded-full bg-slate-900 border border-slate-800 items-center justify-center active:scale-95"
          hitSlop={6}
        >
          <ShieldCheck size={18} color="#94a3b8" />
        </Pressable>

        <Pressable
          onPress={() => router.push('/(tabs)/profile/security' as any)}
          className="size-10 rounded-full bg-slate-900 border border-slate-800 items-center justify-center relative active:scale-95"
          hitSlop={6}
        >
          <Bell size={18} color="#94a3b8" />
          {unreadCount > 0 && (
            <View className="absolute top-2 right-2 size-2 rounded-full bg-violet-500 ring-2 ring-slate-950" />
          )}
        </Pressable>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingTop: 12,
    paddingBottom: 14,
    backgroundColor: '#020617',
  },
  leftSection: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  rightSection: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
});
