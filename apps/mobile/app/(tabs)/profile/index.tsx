import React, { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import {
  View,
  Text,
  ScrollView,
  Pressable,
  Dimensions,
  Alert,
  NativeSyntheticEvent,
  NativeScrollEvent,
  Platform,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import * as Haptics from 'expo-haptics';
import * as SecureStore from 'expo-secure-store';
import {
  Pencil,
  ChevronRight,
  Tag,
  CreditCard,
  SlidersHorizontal,
  ShieldCheck,
  LogOut,
  LifeBuoy,
  Info,
  Sun,
  Moon,
  Eye,
  EyeOff,
  BellRing,
  Globe,
  UserCheck,
  RotateCcw,
  KeyRound,
  Cloud,
} from '../../../components/icons';
import { ChangeMpinDrawer } from '../../../components/profile/ChangeMpinDrawer';
import { ReportBugDrawer } from '../../../components/profile/ReportBugDrawer';
import { AboutModal } from '../../../components/profile/AboutModal';
import { SupportModal } from '../../../components/profile/SupportModal';
import { EditAccountDetailsDrawer } from '../../../components/profile/EditAccountDetailsDrawer';
import { ToggleSwitch } from '../../../components/ui/ToggleSwitch';
import { UserProfile } from '@/domain/models/types';

interface CarouselSlide {
  id: string;
  icon: React.ReactNode;
  title: string;
  subtitle: string;
  trailing?: React.ReactNode;
  action: () => void;
}

export default function ProfileMainScreen() {
  const router = useRouter();
  const screenWidth = Dimensions.get('window').width;
  const containerWidth = Math.min(screenWidth, 500) - 32; // 16px padding on each side

  // User Profile State
  const [profile, setProfile] = useState<UserProfile>({
    id: 'user-default',
    name: 'Alex',
    email: 'alex@example.com',
    mobile: '+91 98765 43210',
    currency: 'INR',
    currencySymbol: '₹',
    monthlyIncome: 8500000,
    primaryGoal: 'SAVINGS_INVESTING',
    employmentType: 'SALARIED',
    savingsTargetPercent: 20,
    budgetStartDay: 1,
    onboardingCompleted: true,
    createdAt: new Date(Date.now() - 60 * 24 * 60 * 60 * 1000).toISOString(),
    updatedAt: new Date().toISOString(),
  });

  // Settings Toggles
  const [isDarkMode, setIsDarkMode] = useState(true);
  const [hideBalances, setHideBalances] = useState(false);
  const [autoDetectSms, setAutoDetectSms] = useState(true);
  const [isVaultBackedUp, setIsVaultBackedUp] = useState(true);

  // Carousel State & Continuous Auto-Scroll
  const carouselScrollRef = useRef<ScrollView>(null);
  const [activeSlide, setActiveSlide] = useState(0);
  const [isAutoScrollActive, setIsAutoScrollActive] = useState(true);
  const isProgrammaticScrollRef = useRef(false);
  const pauseTimerRef = useRef<NodeJS.Timeout | null>(null);

  // Modal / Drawer States
  const [isEditAccountOpen, setIsEditAccountOpen] = useState(false);
  const [isMpinDrawerOpen, setIsMpinDrawerOpen] = useState(false);
  const [isBugDrawerOpen, setIsBugDrawerOpen] = useState(false);
  const [isAboutOpen, setIsAboutOpen] = useState(false);
  const [isSupportOpen, setIsSupportOpen] = useState(false);

  // Toast State
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 3000);
  };

  // Top 3 highest-priority profile management tabs matching below list content
  const slides: CarouselSlide[] = useMemo(() => [
    {
      id: 'categories',
      icon: (
        <View className="size-9 items-center justify-center rounded-xl bg-orange-500/15 border border-orange-500/30">
          <Tag size={17} color="#f97316" />
        </View>
      ),
      title: 'Categories',
      subtitle: 'Manage & Add Categories',
      action: () => router.push('/(tabs)/profile/categories'),
    },
    {
      id: 'accounts',
      icon: (
        <View className="size-9 items-center justify-center rounded-xl bg-purple-500/15 border border-purple-500/30">
          <CreditCard size={17} color="#a855f7" />
        </View>
      ),
      title: 'Payment Options',
      subtitle: 'Bank Accounts, Cards & Wallets',
      action: () => router.push('/(tabs)/profile/accounts'),
    },
    {
      id: 'backup',
      icon: (
        <View className="size-9 items-center justify-center rounded-xl bg-indigo-500/15 border border-indigo-500/30">
          <Cloud size={17} color="#6366f1" />
        </View>
      ),
      title: 'Backup Data',
      subtitle: 'Zero-Knowledge Encrypted Server Backup',
      trailing: (
        <View
          className={`size-2.5 rounded-full ${
            isVaultBackedUp ? 'bg-emerald-400' : 'bg-amber-400'
          }`}
        />
      ),
      action: () => router.push('/(tabs)/profile/backup'),
    },
  ], [isVaultBackedUp, router]);

  // Pause auto-scroll temporarily on user interaction, then resume after 5 seconds
  const pauseAutoScrollTemporarily = useCallback(() => {
    setIsAutoScrollActive(false);
    if (pauseTimerRef.current) clearTimeout(pauseTimerRef.current);
    pauseTimerRef.current = setTimeout(() => {
      setIsAutoScrollActive(true);
    }, 5000);
  }, []);

  const scrollToSlide = useCallback(
    (idx: number) => {
      if (!carouselScrollRef.current) return;
      isProgrammaticScrollRef.current = true;
      carouselScrollRef.current.scrollTo({
        x: idx * containerWidth,
        animated: true,
      });
      setActiveSlide(idx);
      setTimeout(() => {
        isProgrammaticScrollRef.current = false;
      }, 500);
    },
    [containerWidth]
  );

  // Auto-scroll continuously every 4.5 seconds
  useEffect(() => {
    if (!isAutoScrollActive) return;

    const timer = setInterval(() => {
      setActiveSlide((prev) => {
        const next = (prev + 1) % slides.length;
        if (carouselScrollRef.current) {
          isProgrammaticScrollRef.current = true;
          carouselScrollRef.current.scrollTo({
            x: next * containerWidth,
            animated: true,
          });
          setTimeout(() => {
            isProgrammaticScrollRef.current = false;
          }, 500);
        }
        return next;
      });
    }, 4500);

    return () => clearInterval(timer);
  }, [isAutoScrollActive, containerWidth, slides.length]);

  const handleScroll = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    const x = e.nativeEvent.contentOffset.x;
    if (containerWidth > 0) {
      const newIndex = Math.round(x / containerWidth);
      if (newIndex >= 0 && newIndex < slides.length && newIndex !== activeSlide) {
        setActiveSlide(newIndex);
      }
    }
    if (!isProgrammaticScrollRef.current) {
      pauseAutoScrollTemporarily();
    }
  };

  const handleDotClick = (idx: number) => {
    pauseAutoScrollTemporarily();
    scrollToSlide(idx);
  };

  const handleResetSession = () => {
    Alert.alert(
      'Reset Demo Session Data',
      'Are you sure you want to reset demo session data? This clears all local cache and restarts demo state.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Reset Data',
          style: 'destructive',
          onPress: async () => {
            try {
              if (Platform.OS === 'web') {
                localStorage.clear();
              }
              await SecureStore.deleteItemAsync('is_authenticated');
            } catch {
              // fallback
            }
            showToast('Demo data reset successfully');
            router.replace('/(auth)');
          },
        },
      ]
    );
  };

  const handleLogout = async () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
    try {
      await SecureStore.deleteItemAsync('is_authenticated');
      if (Platform.OS === 'web') {
        localStorage.removeItem('is_authenticated');
      }
    } catch {
      // fallback
    }
    router.replace('/(auth)');
  };

  const userInitial = profile.name ? profile.name.charAt(0).toUpperCase() : 'A';

  return (
    <SafeAreaView className="flex-1 bg-slate-950">
      <View style={{ flex: 1, width: '100%', maxWidth: 500, alignSelf: 'center' }}>
        {/* Header */}
        <View className="px-4 py-3 border-b border-slate-800 flex-row items-center justify-between">
          <View>
            <Text className="text-white text-xl font-bold font-sans">
              Profile & Settings
            </Text>
            <Text className="text-slate-400 text-xs font-sans mt-0.5">
              Manage accounts, categories, vault, and security
            </Text>
          </View>
        </View>

        <ScrollView
          showsVerticalScrollIndicator={false}
          contentContainerStyle={{ padding: 16, paddingBottom: 60 }}
          className="flex-1 gap-y-4"
        >
          {/* 1. User Hero Section */}
          <View className="flex-row items-center justify-between p-4 rounded-3xl bg-slate-900 border border-slate-800 shadow-sm mb-2">
            <View className="flex-row items-center gap-x-3.5 flex-1 pr-2">
              {/* Circular Avatar */}
              <View className="size-14 rounded-full bg-violet-600/25 border-2 border-violet-500/40 items-center justify-center shadow-md">
                <Text className="text-violet-300 font-mono font-bold text-xl">
                  {userInitial}
                </Text>
              </View>

              <View className="flex-1">
                <Text className="text-white text-base font-bold font-sans capitalize">
                  {profile.name}
                </Text>
                <Text className="text-slate-400 text-xs font-sans mt-0.5">
                  Member since Sep 2026
                </Text>
              </View>
            </View>

            {/* Edit Button */}
            <Pressable
              onPress={() => {
                Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
                setIsEditAccountOpen(true);
              }}
              accessibilityRole="button"
              accessibilityLabel="Edit Account Details"
              className="size-10 rounded-full bg-slate-800 border border-slate-700 items-center justify-center active:scale-95 shadow-sm"
              hitSlop={8}
            >
              <Pencil size={17} color="#cbd5e1" />
            </Pressable>
          </View>

          {/* 2. Highlight Carousel with Continuous Auto-Scroll & Swipe Support */}
          <View className="mb-2">
            <ScrollView
              ref={carouselScrollRef}
              horizontal
              pagingEnabled
              snapToInterval={containerWidth}
              decelerationRate="fast"
              showsHorizontalScrollIndicator={false}
              onScroll={handleScroll}
              onScrollBeginDrag={pauseAutoScrollTemporarily}
              scrollEventThrottle={16}
              style={{ width: containerWidth }}
            >
              {slides.map((slide) => (
                <View
                  key={slide.id}
                  style={{ width: containerWidth }}
                  className="px-0.5"
                >
                  <Pressable
                    onPress={() => {
                      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
                      slide.action();
                    }}
                    accessibilityRole="button"
                    accessibilityLabel={`${slide.title}: ${slide.subtitle}`}
                    className="flex-row items-center justify-between p-4 rounded-3xl bg-slate-900/90 border border-slate-800 active:bg-slate-850 shadow-sm"
                  >
                    <View className="flex-row items-center gap-x-3 flex-1 mr-2">
                      {slide.icon}
                      <View className="flex-1">
                        <Text className="text-white text-sm font-bold font-sans">
                          {slide.title}
                        </Text>
                        <Text className="text-slate-400 text-xs font-sans mt-0.5">
                          {slide.subtitle}
                        </Text>
                      </View>
                    </View>

                    <View className="flex-row items-center gap-x-2">
                      {slide.trailing}
                      <ChevronRight size={16} color="#64748b" />
                    </View>
                  </Pressable>
                </View>
              ))}
            </ScrollView>

            {/* Pagination Dots */}
            <View className="flex-row justify-center items-center gap-x-1.5 pt-2.5">
              {slides.map((slide, idx) => (
                <Pressable
                  key={slide.id}
                  onPress={() => handleDotClick(idx)}
                  hitSlop={6}
                  accessibilityRole="button"
                  accessibilityLabel={`Go to slide ${idx + 1}: ${slide.title}`}
                  className={`h-1.5 rounded-full ${
                    activeSlide === idx ? 'w-5 bg-violet-500' : 'w-1.5 bg-slate-700'
                  }`}
                />
              ))}
            </View>
          </View>

          {/* 3. Grouped Section: PREFERENCES & MANAGEMENT */}
          <View className="gap-y-1.5 mb-2">
            <Text className="text-slate-400 text-[11px] font-bold font-sans uppercase tracking-wider px-1">
              Preferences & Management
            </Text>

            <View className="rounded-3xl bg-slate-900 border border-slate-800 divide-y divide-slate-800/80 overflow-hidden shadow-sm">
              {/* Categories */}
              <Pressable
                onPress={() => router.push('/(tabs)/profile/categories')}
                accessibilityRole="button"
                accessibilityLabel="Categories"
                className="flex-row items-center justify-between p-4 active:bg-slate-800/40"
              >
                <View className="flex-row items-center gap-x-3">
                  <View className="size-9 rounded-xl bg-orange-500/15 border border-orange-500/30 items-center justify-center">
                    <Tag size={18} color="#f97316" />
                  </View>
                  <View>
                    <Text className="text-slate-200 text-sm font-semibold font-sans">
                      Categories
                    </Text>
                    <Text className="text-slate-400 text-xs font-sans mt-0.5">
                      Manage & Add Categories
                    </Text>
                  </View>
                </View>
                <ChevronRight size={16} color="#64748b" />
              </Pressable>

              {/* Payment Options */}
              <Pressable
                onPress={() => router.push('/(tabs)/profile/accounts')}
                accessibilityRole="button"
                accessibilityLabel="Payment Options"
                className="flex-row items-center justify-between p-4 active:bg-slate-800/40"
              >
                <View className="flex-row items-center gap-x-3">
                  <View className="size-9 rounded-xl bg-purple-500/15 border border-purple-500/30 items-center justify-center">
                    <CreditCard size={18} color="#a855f7" />
                  </View>
                  <View>
                    <Text className="text-slate-200 text-sm font-semibold font-sans">
                      Payment Options
                    </Text>
                    <Text className="text-slate-400 text-xs font-sans mt-0.5">
                      Bank Accounts, Cards & Wallets
                    </Text>
                  </View>
                </View>
                <ChevronRight size={16} color="#64748b" />
              </Pressable>

              {/* Financial Baseline */}
              <Pressable
                onPress={() => router.push('/(auth)/profile-setup')}
                accessibilityRole="button"
                accessibilityLabel="Financial Baseline"
                className="flex-row items-center justify-between p-4 active:bg-slate-800/40"
              >
                <View className="flex-row items-center gap-x-3">
                  <View className="size-9 rounded-xl bg-sky-500/15 border border-sky-500/30 items-center justify-center">
                    <SlidersHorizontal size={18} color="#38bdf8" />
                  </View>
                  <View>
                    <Text className="text-slate-200 text-sm font-semibold font-sans">
                      Financial Baseline
                    </Text>
                    <Text className="text-slate-400 text-xs font-sans mt-0.5">
                      Income, Savings Target & Primary Goal
                    </Text>
                  </View>
                </View>
                <ChevronRight size={16} color="#64748b" />
              </Pressable>
            </View>
          </View>

          {/* 4. Grouped Section: GENERAL SETTINGS */}
          <View className="gap-y-1.5 mb-2">
            <Text className="text-slate-400 text-[11px] font-bold font-sans uppercase tracking-wider px-1">
              General Settings
            </Text>

            <View className="rounded-3xl bg-slate-900 border border-slate-800 divide-y divide-slate-800/80 overflow-hidden shadow-sm">
              {/* Theme Toggle */}
              <View className="flex-row items-center justify-between p-4">
                <View className="flex-row items-center gap-x-3">
                  <View className="size-9 rounded-xl bg-violet-500/15 border border-violet-500/30 items-center justify-center">
                    {isDarkMode ? <Moon size={18} color="#a78bfa" /> : <Sun size={18} color="#f59e0b" />}
                  </View>
                  <View>
                    <Text className="text-slate-200 text-sm font-semibold font-sans">
                      Theme
                    </Text>
                    <Text className="text-slate-400 text-xs font-sans mt-0.5">
                      {isDarkMode ? 'Dark Mode' : 'Light Mode'}
                    </Text>
                  </View>
                </View>
                <ToggleSwitch
                  value={isDarkMode}
                  onValueChange={(val) => setIsDarkMode(val)}
                  accessibilityLabel="Toggle Dark Mode"
                />
              </View>

              {/* Privacy Mode */}
              <View className="flex-row items-center justify-between p-4">
                <View className="flex-row items-center gap-x-3">
                  <View className="size-9 rounded-xl bg-indigo-500/15 border border-indigo-500/30 items-center justify-center">
                    {hideBalances ? <EyeOff size={18} color="#818cf8" /> : <Eye size={18} color="#818cf8" />}
                  </View>
                  <View>
                    <Text className="text-slate-200 text-sm font-semibold font-sans">
                      Privacy Mode
                    </Text>
                    <Text className="text-slate-400 text-xs font-sans mt-0.5">
                      Mask Sensitive Balance Figures
                    </Text>
                  </View>
                </View>
                <ToggleSwitch
                  value={hideBalances}
                  onValueChange={(val) => setHideBalances(val)}
                  accessibilityLabel="Toggle Privacy Mode"
                />
              </View>

              {/* SMS & Bank Detection */}
              <View className="flex-row items-center justify-between p-4">
                <View className="flex-row items-center gap-x-3">
                  <View className="size-9 rounded-xl bg-teal-500/15 border border-teal-500/30 items-center justify-center">
                    <BellRing size={18} color="#2dd4bf" />
                  </View>
                  <View>
                    <Text className="text-slate-200 text-sm font-semibold font-sans">
                      SMS & Bank Detection
                    </Text>
                    <Text className="text-slate-400 text-xs font-sans mt-0.5">
                      Parse Financial SMS & Statements Locally
                    </Text>
                  </View>
                </View>
                <ToggleSwitch
                  value={autoDetectSms}
                  onValueChange={(val) => setAutoDetectSms(val)}
                  accessibilityLabel="Toggle SMS and Bank Detection"
                />
              </View>

              {/* Currency & Numbering */}
              <Pressable
                onPress={() => router.push('/(tabs)/profile/currency')}
                accessibilityRole="button"
                accessibilityLabel="Currency & Numbering"
                className="flex-row items-center justify-between p-4 active:bg-slate-800/40"
              >
                <View className="flex-row items-center gap-x-3">
                  <View className="size-9 rounded-xl bg-amber-500/15 border border-amber-500/30 items-center justify-center">
                    <Globe size={18} color="#fbbf24" />
                  </View>
                  <View>
                    <Text className="text-slate-200 text-sm font-semibold font-sans">
                      Currency & Numbering
                    </Text>
                    <Text className="text-slate-400 text-xs font-sans mt-0.5">
                      INR (₹) • Lakhs & Crores
                    </Text>
                  </View>
                </View>
                <ChevronRight size={16} color="#64748b" />
              </Pressable>
            </View>
          </View>

          {/* 5. Grouped Section: SECURITY & PRIVACY */}
          <View className="gap-y-1.5 mb-2">
            <Text className="text-slate-400 text-[11px] font-bold font-sans uppercase tracking-wider px-1">
              Security & Privacy
            </Text>

            <View className="rounded-3xl bg-slate-900 border border-slate-800 divide-y divide-slate-800/80 overflow-hidden shadow-sm">
              {/* Security & Data Storage */}
              <Pressable
                onPress={() => router.push('/(tabs)/profile/security')}
                accessibilityRole="button"
                accessibilityLabel="Security & Data Storage"
                className="flex-row items-center justify-between p-4 active:bg-slate-800/40"
              >
                <View className="flex-row items-center gap-x-3">
                  <View className="size-9 rounded-xl bg-emerald-500/15 border border-emerald-500/30 items-center justify-center">
                    <ShieldCheck size={18} color="#34d399" />
                  </View>
                  <View>
                    <Text className="text-slate-200 text-sm font-semibold font-sans">
                      Security & Data Storage
                    </Text>
                    <Text className="text-slate-400 text-xs font-sans mt-0.5">
                      Local-First On-Device Encrypted Storage
                    </Text>
                  </View>
                </View>
                <View className="flex-row items-center gap-x-2">
                  <View className="rounded-full bg-emerald-500/15 border border-emerald-500/30 px-2 py-0.5">
                    <Text className="text-emerald-400 font-mono text-[10px] font-semibold">
                      Active
                    </Text>
                  </View>
                  <ChevronRight size={16} color="#64748b" />
                </View>
              </Pressable>

              {/* Change Security MPIN */}
              <Pressable
                onPress={() => setIsMpinDrawerOpen(true)}
                accessibilityRole="button"
                accessibilityLabel="Change Security MPIN"
                className="flex-row items-center justify-between p-4 active:bg-slate-800/40"
              >
                <View className="flex-row items-center gap-x-3">
                  <View className="size-9 rounded-xl bg-violet-500/15 border border-violet-500/30 items-center justify-center">
                    <KeyRound size={18} color="#a78bfa" />
                  </View>
                  <View>
                    <Text className="text-slate-200 text-sm font-semibold font-sans">
                      Change Security MPIN
                    </Text>
                    <Text className="text-slate-400 text-xs font-sans mt-0.5">
                      Verify With Biometrics Or OTP To Update PIN
                    </Text>
                  </View>
                </View>
                <ChevronRight size={16} color="#64748b" />
              </Pressable>

              {/* Backup Data */}
              <Pressable
                onPress={() => router.push('/(tabs)/profile/backup')}
                accessibilityRole="button"
                accessibilityLabel="Backup Data"
                className="flex-row items-center justify-between p-4 active:bg-slate-800/40"
              >
                <View className="flex-row items-center gap-x-3">
                  <View className="size-9 rounded-xl bg-indigo-500/15 border border-indigo-500/30 items-center justify-center">
                    <Cloud size={18} color="#6366f1" />
                  </View>
                  <View>
                    <Text className="text-slate-200 text-sm font-semibold font-sans">
                      Backup Data
                    </Text>
                    <Text className="text-slate-400 text-xs font-sans mt-0.5">
                      Zero-Knowledge Encrypted Server Backup
                    </Text>
                  </View>
                </View>
                <View className="flex-row items-center gap-x-2">
                  <View
                    className={`size-2.5 rounded-full ${
                      isVaultBackedUp ? 'bg-emerald-400' : 'bg-amber-400'
                    }`}
                  />
                  <ChevronRight size={16} color="#64748b" />
                </View>
              </Pressable>

              {/* Support & Guidance */}
              <Pressable
                onPress={() => setIsSupportOpen(true)}
                accessibilityRole="button"
                accessibilityLabel="Support & Guidance"
                className="flex-row items-center justify-between p-4 active:bg-slate-800/40"
              >
                <View className="flex-row items-center gap-x-3">
                  <View className="size-9 rounded-xl bg-teal-500/15 border border-teal-500/30 items-center justify-center">
                    <LifeBuoy size={18} color="#2dd4bf" />
                  </View>
                  <View>
                    <Text className="text-slate-200 text-sm font-semibold font-sans">
                      Support & Guidance
                    </Text>
                    <Text className="text-slate-400 text-xs font-sans mt-0.5">
                      FAQs, Privacy Architecture & Helpdesk
                    </Text>
                  </View>
                </View>
                <ChevronRight size={16} color="#64748b" />
              </Pressable>

              {/* About */}
              <Pressable
                onPress={() => setIsAboutOpen(true)}
                accessibilityRole="button"
                accessibilityLabel="About Finance Tracker"
                className="flex-row items-center justify-between p-4 active:bg-slate-800/40"
              >
                <View className="flex-row items-center gap-x-3">
                  <View className="size-9 rounded-xl bg-violet-500/15 border border-violet-500/30 items-center justify-center">
                    <Info size={18} color="#a78bfa" />
                  </View>
                  <View>
                    <Text className="text-slate-200 text-sm font-semibold font-sans">
                      About Finance Tracker
                    </Text>
                    <Text className="text-slate-400 text-xs font-sans mt-0.5">
                      Version 1.0.0 • Local-First Zero-Knowledge
                    </Text>
                  </View>
                </View>
                <ChevronRight size={16} color="#64748b" />
              </Pressable>
            </View>
          </View>

          {/* 6. Grouped Section: ACCOUNT */}
          <View className="gap-y-1.5 mb-2">
            <Text className="text-slate-400 text-[11px] font-bold font-sans uppercase tracking-wider px-1">
              Account
            </Text>

            <View className="rounded-3xl bg-slate-900 border border-slate-800 divide-y divide-slate-800/80 overflow-hidden shadow-sm">
              {/* Edit Account Details */}
              <Pressable
                onPress={() => setIsEditAccountOpen(true)}
                accessibilityRole="button"
                accessibilityLabel="Edit Account Details"
                className="flex-row items-center justify-between p-4 active:bg-slate-800/40"
              >
                <View className="flex-row items-center gap-x-3">
                  <View className="size-9 rounded-xl bg-violet-500/15 border border-violet-500/30 items-center justify-center">
                    <UserCheck size={18} color="#a78bfa" />
                  </View>
                  <View>
                    <Text className="text-slate-200 text-sm font-semibold font-sans">
                      Edit Account Details
                    </Text>
                    <Text className="text-slate-400 text-xs font-sans mt-0.5">
                      Name, Email & Security Credentials
                    </Text>
                  </View>
                </View>
                <ChevronRight size={16} color="#64748b" />
              </Pressable>

              {/* Reset Session Data */}
              <Pressable
                onPress={handleResetSession}
                accessibilityRole="button"
                accessibilityLabel="Reset Session Data"
                className="flex-row items-center justify-between p-4 active:bg-rose-500/10"
              >
                <View className="flex-row items-center gap-x-3">
                  <View className="size-9 rounded-xl bg-rose-500/15 border border-rose-500/30 items-center justify-center">
                    <RotateCcw size={18} color="#fb7185" />
                  </View>
                  <View>
                    <Text className="text-rose-400 text-sm font-semibold font-sans">
                      Reset Session Data
                    </Text>
                    <Text className="text-rose-400/70 text-xs font-sans mt-0.5">
                      Clears Local Storage And Reloads Demo State
                    </Text>
                  </View>
                </View>
                <ChevronRight size={16} color="#fb7185" />
              </Pressable>

              {/* Sign Out */}
              <Pressable
                onPress={handleLogout}
                accessibilityRole="button"
                accessibilityLabel="Sign Out"
                className="flex-row items-center justify-between p-4 active:bg-slate-800/40"
              >
                <View className="flex-row items-center gap-x-3">
                  <View className="size-9 rounded-xl bg-slate-800 items-center justify-center">
                    <LogOut size={18} color="#94a3b8" />
                  </View>
                  <Text className="text-slate-200 text-sm font-semibold font-sans">
                    Sign Out
                  </Text>
                </View>
                <ChevronRight size={16} color="#64748b" />
              </Pressable>
            </View>
          </View>
        </ScrollView>
      </View>

      {/* Floating Toast Notification */}
      {toastMessage && (
        <View className="absolute bottom-6 left-6 right-6 self-center max-w-sm rounded-2xl border border-violet-500/40 bg-slate-900/95 px-4 py-3 shadow-2xl items-center">
          <Text className="text-violet-200 text-xs font-sans font-medium text-center">
            {toastMessage}
          </Text>
        </View>
      )}

      {/* Drawers & Modals */}
      <EditAccountDetailsDrawer
        isOpen={isEditAccountOpen}
        onClose={() => setIsEditAccountOpen(false)}
        profile={profile}
        onSave={async (updates) => {
          setProfile((prev) => ({ ...prev, ...updates }));
          showToast('Account details updated successfully');
        }}
      />

      <ChangeMpinDrawer
        visible={isMpinDrawerOpen}
        onClose={() => setIsMpinDrawerOpen(false)}
        onSuccess={() => {
          showToast('Security MPIN updated successfully');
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
