import React, { useState } from 'react';
import { View, Text, SafeAreaView, ScrollView, Pressable } from 'react-native';
import { useRouter } from 'expo-router';
import {
  Tag,
  CreditCard,
  Globe,
  Database,
  ShieldCheck,
  ChevronRight,
  LogOut,
  Sparkles,
  Shield,
  FileText,
  AlertCircle,
} from '../../../components/icons';
import { ChangeMpinDrawer } from '../../../components/profile/ChangeMpinDrawer';
import { ReportBugDrawer } from '../../../components/profile/ReportBugDrawer';
import { AboutModal } from '../../../components/profile/AboutModal';
import { SupportModal } from '../../../components/profile/SupportModal';
import * as SecureStore from 'expo-secure-store';

export default function ProfileMainScreen() {
  const router = useRouter();

  // Highlight Carousel state
  const [activeSlide, setActiveSlide] = useState(0);

  // Modal / Drawer states
  const [isMpinDrawerOpen, setIsMpinDrawerOpen] = useState(false);
  const [isBugDrawerOpen, setIsBugDrawerOpen] = useState(false);
  const [isAboutOpen, setIsAboutOpen] = useState(false);
  const [isSupportOpen, setIsSupportOpen] = useState(false);

  const carouselItems = [
    { title: 'Zero-Knowledge Encrypted', desc: 'All financial data is stored locally in AES-256 encrypted SQLite' },
    { title: 'Smart Budget Alerts', desc: 'Real-time haptic notifications when spending exceeds 80%' },
    { title: 'Local-First Privacy', desc: 'Zero data sold or uploaded to third-party ad networks' },
  ];

  const handleLogout = async () => {
    try {
      await SecureStore.deleteItemAsync('is_authenticated');
    } catch {
      // fallback
    }
    router.replace('/(auth)');
  };

  return (
    <SafeAreaView className="flex-1 bg-slate-950">
      <View style={{ flex: 1, width: '100%', maxWidth: 500, alignSelf: 'center' }}>
        {/* Header */}
      <View className="p-4 border-b border-slate-800">
        <Text className="text-white text-xl font-bold font-sans">
          Profile & Settings
        </Text>
        <Text className="text-slate-400 text-xs font-sans mt-0.5">
          Manage accounts, categories, vault, and security
        </Text>
      </View>

      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ padding: 16, paddingBottom: 40 }}
        className="flex-1 space-y-4"
      >
        {/* User Profile Summary Card */}
        <View className="flex-row items-center space-x-3 p-4 rounded-3xl bg-slate-900 border border-slate-800 mb-2">
          <View className="size-14 rounded-full bg-violet-600/20 border border-violet-500/40 items-center justify-center">
            <Text className="text-violet-400 font-mono font-bold text-xl">A</Text>
          </View>
          <View className="flex-1">
            <Text className="text-white text-lg font-bold font-sans">Alex</Text>
            <Text className="text-slate-400 text-xs font-mono">alex@example.com</Text>
          </View>
        </View>

        {/* Highlight Carousel with centered pagination dots */}
        <View className="p-4 rounded-3xl bg-slate-900/80 border border-slate-800 my-1">
          <View className="flex-row items-center space-x-2 mb-1.5">
            <Sparkles size={16} color="#8b5cf6" />
            <Text className="text-violet-300 text-xs font-sans font-bold uppercase tracking-wider">
              {carouselItems[activeSlide].title}
            </Text>
          </View>
          <Text className="text-slate-400 text-xs font-sans mb-3">
            {carouselItems[activeSlide].desc}
          </Text>

          {/* Centered Pagination Dots Invariant */}
          <View className="flex-row justify-center space-x-1.5">
            {carouselItems.map((_, idx) => (
              <Pressable
                key={idx}
                onPress={() => setActiveSlide(idx)}
                className={`h-1.5 rounded-full ${
                  activeSlide === idx ? 'w-5 bg-violet-500' : 'w-1.5 bg-slate-700'
                }`}
              />
            ))}
          </View>
        </View>

        {/* Settings Navigation Options */}
        <View className="rounded-3xl bg-slate-900 border border-slate-800 divide-y divide-slate-800/80 overflow-hidden my-2">
          {/* Categories */}
          <Pressable
            onPress={() => router.push('/(tabs)/profile/categories')}
            className="flex-row items-center justify-between p-4 active:bg-slate-800/40"
          >
            <View className="flex-row items-center space-x-3">
              <View className="size-9 rounded-xl bg-violet-500/10 items-center justify-center">
                <Tag size={18} color="#a7f3d0" />
              </View>
              <Text className="text-slate-200 text-sm font-semibold font-sans">
                Categories & Budgets
              </Text>
            </View>
            <ChevronRight size={16} color="#64748b" />
          </Pressable>

          {/* Payment Accounts */}
          <Pressable
            onPress={() => router.push('/(tabs)/profile/accounts')}
            className="flex-row items-center justify-between p-4 active:bg-slate-800/40"
          >
            <View className="flex-row items-center space-x-3">
              <View className="size-9 rounded-xl bg-emerald-500/10 items-center justify-center">
                <CreditCard size={18} color="#34d399" />
              </View>
              <Text className="text-slate-200 text-sm font-semibold font-sans">
                Payment Accounts
              </Text>
            </View>
            <ChevronRight size={16} color="#64748b" />
          </Pressable>

          {/* Currency Preferences */}
          <Pressable
            onPress={() => router.push('/(tabs)/profile/currency')}
            className="flex-row items-center justify-between p-4 active:bg-slate-800/40"
          >
            <View className="flex-row items-center space-x-3">
              <View className="size-9 rounded-xl bg-sky-500/10 items-center justify-center">
                <Globe size={18} color="#38bdf8" />
              </View>
              <Text className="text-slate-200 text-sm font-semibold font-sans">
                Currency & Region
              </Text>
            </View>
            <ChevronRight size={16} color="#64748b" />
          </Pressable>

          {/* Backup Row Signal Invariant:
              The "Backup Data" row MUST strictly display only an indicator dot
              (Emerald Green for backed up, Warm Amber for pending). NO text tags or red badges. */}
          <Pressable
            onPress={() => router.push('/vault')}
            className="flex-row items-center justify-between p-4 active:bg-slate-800/40"
          >
            <View className="flex-row items-center space-x-3">
              <View className="size-9 rounded-xl bg-amber-500/10 items-center justify-center">
                <Database size={18} color="#fbbf24" />
              </View>
              <Text className="text-slate-200 text-sm font-semibold font-sans">
                Backup Data
              </Text>
            </View>
            <View className="flex-row items-center space-x-2">
              {/* Indicator Dot Only Invariant */}
              <View className="size-2.5 rounded-full bg-emerald-400 shadow-sm shadow-emerald-500" />
              <ChevronRight size={16} color="#64748b" />
            </View>
          </Pressable>

          {/* Security & Credentials */}
          <Pressable
            onPress={() => setIsMpinDrawerOpen(true)}
            className="flex-row items-center justify-between p-4 active:bg-slate-800/40"
          >
            <View className="flex-row items-center space-x-3">
              <View className="size-9 rounded-xl bg-rose-500/10 items-center justify-center">
                <ShieldCheck size={18} color="#fb7185" />
              </View>
              <Text className="text-slate-200 text-sm font-semibold font-sans">
                Security & MPIN
              </Text>
            </View>
            <ChevronRight size={16} color="#64748b" />
          </Pressable>

          {/* Report Bug */}
          <Pressable
            onPress={() => setIsBugDrawerOpen(true)}
            className="flex-row items-center justify-between p-4 active:bg-slate-800/40"
          >
            <View className="flex-row items-center space-x-3">
              <View className="size-9 rounded-xl bg-amber-500/10 items-center justify-center">
                <AlertCircle size={18} color="#fbbf24" />
              </View>
              <Text className="text-slate-200 text-sm font-semibold font-sans">
                Report an Issue
              </Text>
            </View>
            <ChevronRight size={16} color="#64748b" />
          </Pressable>

          {/* Help & Support */}
          <Pressable
            onPress={() => setIsSupportOpen(true)}
            className="flex-row items-center justify-between p-4 active:bg-slate-800/40"
          >
            <View className="flex-row items-center space-x-3">
              <View className="size-9 rounded-xl bg-emerald-500/10 items-center justify-center">
                <FileText size={18} color="#34d399" />
              </View>
              <Text className="text-slate-200 text-sm font-semibold font-sans">
                Help & Support
              </Text>
            </View>
            <ChevronRight size={16} color="#64748b" />
          </Pressable>

          {/* About */}
          <Pressable
            onPress={() => setIsAboutOpen(true)}
            className="flex-row items-center justify-between p-4 active:bg-slate-800/40"
          >
            <View className="flex-row items-center space-x-3">
              <View className="size-9 rounded-xl bg-purple-500/10 items-center justify-center">
                <Shield size={18} color="#c084fc" />
              </View>
              <Text className="text-slate-200 text-sm font-semibold font-sans">
                About Application
              </Text>
            </View>
            <ChevronRight size={16} color="#64748b" />
          </Pressable>
        </View>

        {/* Logout CTA */}
        <Pressable
          onPress={handleLogout}
          className="h-12 rounded-2xl bg-rose-500/10 border border-rose-500/30 flex-row items-center justify-center space-x-2 active:scale-[0.97] mt-2"
        >
          <LogOut size={18} color="#fb7185" />
          <Text className="text-rose-400 font-semibold font-sans text-sm">
            Sign Out
          </Text>
        </Pressable>
      </ScrollView>
      </View>

      {/* Drawers & Modals */}
      <ChangeMpinDrawer
        visible={isMpinDrawerOpen}
        onClose={() => setIsMpinDrawerOpen(false)}
        onSuccess={() => {
          // MPIN updated
        }}
      />

      <ReportBugDrawer
        visible={isBugDrawerOpen}
        onClose={() => setIsBugDrawerOpen(false)}
      />

      <AboutModal
        visible={isAboutOpen}
        onClose={() => setIsAboutOpen(false)}
      />

      <SupportModal
        visible={isSupportOpen}
        onClose={() => setIsSupportOpen(false)}
      />
    </SafeAreaView>
  );
}
