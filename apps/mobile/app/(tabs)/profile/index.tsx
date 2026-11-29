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
import { useRouter, useFocusEffect } from 'expo-router';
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
import { useTheme } from '../../../context/ThemeContext';
import { usePrivacy } from '../../../context/PrivacyContext';
import { setSecureItem, deleteSecureItem } from '@/lib/secureStorage';
import { UserProfile } from '@/domain/models/types';
import {
  getActiveCurrencyCode,
  getActiveCurrencySymbol,
  getActiveNumberingSystem,
} from '@/domain/engine/moneyUtils';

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

  // Theme & Privacy from central contexts
  const { isDark: isDarkMode, toggleTheme, colors } = useTheme();
  const { hideBalances, setPrivacyMode } = usePrivacy();
  const [autoDetectSms, setAutoDetectSms] = useState(true);
  const [isVaultBackedUp, setIsVaultBackedUp] = useState(true);
  const [currencySubtitle, setCurrencySubtitle] = useState('INR (₹) • Lakhs & Crores');

  useFocusEffect(
    useCallback(() => {
      let isMounted = true;
      (async () => {
        try {
          let curr: string | null = null;
          let num: string | null = null;
          if (Platform.OS === 'web') {
            curr = (typeof localStorage !== 'undefined' ? localStorage.getItem('app_currency_code') : null) || getActiveCurrencyCode();
            num = (typeof localStorage !== 'undefined' ? localStorage.getItem('app_numbering_system') : null) || getActiveNumberingSystem();
          } else {
            curr = (await SecureStore.getItemAsync('app_currency_code')) || getActiveCurrencyCode();
            num = (await SecureStore.getItemAsync('app_numbering_system')) || getActiveNumberingSystem();
          }
          if (isMounted) {
            const sym = getActiveCurrencySymbol();
            const sysLabel = num === 'international' ? 'Millions & Billions' : 'Lakhs & Crores';
            setCurrencySubtitle(`${curr} (${sym}) • ${sysLabel}`);
          }
        } catch {
          // fallback
        }
      })();

      return () => {
        isMounted = false;
      };
    }, [])
  );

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

  // Top 3 highest-priority profile management highlights without duplicating lists below
  const slides: CarouselSlide[] = useMemo(() => [
    {
      id: 'baseline',
      icon: (
        <View className="size-9 items-center justify-center rounded-xl bg-sky-500/15 border border-sky-500/30">
          <SlidersHorizontal size={17} color="#38bdf8" />
        </View>
      ),
      title: 'Financial Baseline',
      subtitle: 'Income, Savings Target & Goals',
      action: () => router.push('/(auth)/profile-setup'),
    },
    {
      id: 'security',
      icon: (
        <View className="size-9 items-center justify-center rounded-xl bg-emerald-500/15 border border-emerald-500/30">
          <ShieldCheck size={17} color="#34d399" />
        </View>
      ),
      title: 'Security & MPIN',
      subtitle: 'Biometrics & 6-Digit Protection',
      action: () => router.push('/(tabs)/profile/security'),
    },
    {
      id: 'backup',
      icon: (
        <View className="size-9 items-center justify-center rounded-xl bg-indigo-500/15 border border-indigo-500/30">
          <Cloud size={17} color="#6366f1" />
        </View>
      ),
      title: 'Backup Data',
      subtitle: 'Zero-Knowledge Encrypted Backup',
      trailing: (
        <View
          className={`size-2.5 rounded-full ${isVaultBackedUp ? 'bg-emerald-400' : 'bg-amber-400'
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
                const savedTheme = typeof localStorage !== 'undefined' ? localStorage.getItem('app_theme_preference') : null;
                localStorage.clear();
                if (savedTheme) {
                  localStorage.setItem('app_theme_preference', savedTheme);
                }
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
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => { });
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
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.bgApp }}>
      <View style={{ flex: 1, width: '100%', maxWidth: 500, alignSelf: 'center' }}>
        {/* Header */}
        <View style={{ borderBottomColor: colors.border }} className="px-4 py-3 border-b flex-row items-center justify-between">
          <View>
            <Text style={{ color: colors.textPrimary }} className="text-xl font-bold font-sans">
              Profile & Settings
            </Text>
          </View>
        </View>

        <ScrollView
          showsVerticalScrollIndicator={false}
          contentContainerStyle={{ padding: 16, paddingBottom: 60 }}
          className="flex-1 gap-y-4"
        >
          {/* 1. User Hero Section */}
          <View style={{ backgroundColor: colors.bgCard, borderColor: colors.border }} className="flex-row items-center justify-between p-4 rounded-3xl border shadow-sm mb-2">
            <View className="flex-row items-center gap-x-3.5 flex-1 pr-2">
              {/* Circular Avatar */}
              <View className="size-14 rounded-full bg-violet-600/25 border-2 border-violet-500/40 items-center justify-center shadow-md">
                <Text className="text-violet-500 font-mono font-bold text-xl">
                  {userInitial}
                </Text>
              </View>

              <View className="flex-1">
                <Text style={{ color: colors.textPrimary }} className="text-base font-bold font-sans capitalize">
                  {profile.name}
                </Text>
                <Text style={{ color: colors.textSecondary }} className="text-xs font-sans mt-0.5">
                  Member since Sep 2026
                </Text>
              </View>
            </View>

            {/* Edit Button */}
            <Pressable
              onPress={() => {
                Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => { });
                setIsEditAccountOpen(true);
              }}
              accessibilityRole="button"
              accessibilityLabel="Edit Account Details"
              style={{ backgroundColor: colors.bgCardSubtle, borderColor: colors.borderSubtle }}
              className="size-10 rounded-full border items-center justify-center active:scale-95 shadow-sm"
              hitSlop={8}
            >
              <Pencil size={17} color={colors.textSecondary} />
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
                      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => { });
                      slide.action();
                    }}
                    accessibilityRole="button"
                    accessibilityLabel={`${slide.title}: ${slide.subtitle}`}
                    style={{ backgroundColor: colors.bgCard, borderColor: colors.border }}
                    className="flex-row items-center justify-between p-4 rounded-3xl border shadow-sm"
                  >
                    <View className="flex-row items-center gap-x-3 flex-1 mr-2">
                      {slide.icon}
                      <View className="flex-1">
                        <Text style={{ color: colors.textPrimary }} className="text-sm font-bold font-sans">
                          {slide.title}
                        </Text>
                        <Text style={{ color: colors.textSecondary }} className="text-xs font-sans mt-0.5">
                          {slide.subtitle}
                        </Text>
                      </View>
                    </View>

                    <View className="flex-row items-center gap-x-2">
                      {slide.trailing}
                      <ChevronRight size={16} color={colors.textMuted} />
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
                  className={`h-1.5 rounded-full ${activeSlide === idx ? 'w-5 bg-violet-500' : 'w-1.5'
                    }`}
                  style={activeSlide !== idx ? { backgroundColor: colors.borderSubtle } : undefined}
                />
              ))}
            </View>
          </View>

          {/* 3. Grouped Section: PREFERENCES & MANAGEMENT */}
          <View className="gap-y-1.5 mb-2">
            <Text style={{ color: colors.textSecondary }} className="text-[11px] font-bold font-sans uppercase tracking-wider px-1">
              Preferences & Management
            </Text>

            <View style={{ backgroundColor: colors.bgCard, borderColor: colors.border }} className="rounded-3xl border overflow-hidden shadow-sm">
              {/* Categories */}
              <Pressable
                onPress={() => router.push('/(tabs)/profile/categories')}
                accessibilityRole="button"
                accessibilityLabel="Categories"
                style={{ borderBottomColor: colors.borderDivider, borderBottomWidth: 1 }}
                className="flex-row items-center justify-between p-4"
              >
                <View className="flex-row items-center gap-x-3">
                  <View className="size-9 rounded-xl bg-orange-500/15 border border-orange-500/30 items-center justify-center">
                    <Tag size={18} color="#f97316" />
                  </View>
                  <View>
                    <Text style={{ color: colors.textPrimary }} className="text-sm font-semibold font-sans">
                      Categories
                    </Text>
                    <Text style={{ color: colors.textSecondary }} className="text-xs font-sans mt-0.5">
                      Manage & Add Categories
                    </Text>
                  </View>
                </View>
                <ChevronRight size={16} color={colors.textMuted} />
              </Pressable>

              {/* Payment Options */}
              <Pressable
                onPress={() => router.push('/(tabs)/profile/accounts')}
                accessibilityRole="button"
                accessibilityLabel="Payment Options"
                style={{ borderBottomColor: colors.borderDivider, borderBottomWidth: 1 }}
                className="flex-row items-center justify-between p-4"
              >
                <View className="flex-row items-center gap-x-3">
                  <View className="size-9 rounded-xl bg-purple-500/15 border border-purple-500/30 items-center justify-center">
                    <CreditCard size={18} color="#a855f7" />
                  </View>
                  <View>
                    <Text style={{ color: colors.textPrimary }} className="text-sm font-semibold font-sans">
                      Payment Options
                    </Text>
                    <Text style={{ color: colors.textSecondary }} className="text-xs font-sans mt-0.5">
                      Bank Accounts, Cards & Wallets
                    </Text>
                  </View>
                </View>
                <ChevronRight size={16} color={colors.textMuted} />
              </Pressable>

              {/* Financial Baseline */}
              <Pressable
                onPress={() => router.push('/(auth)/profile-setup')}
                accessibilityRole="button"
                accessibilityLabel="Financial Baseline"
                className="flex-row items-center justify-between p-4"
              >
                <View className="flex-row items-center gap-x-3">
                  <View className="size-9 rounded-xl bg-sky-500/15 border border-sky-500/30 items-center justify-center">
                    <SlidersHorizontal size={18} color="#38bdf8" />
                  </View>
                  <View>
                    <Text style={{ color: colors.textPrimary }} className="text-sm font-semibold font-sans">
                      Financial Baseline
                    </Text>
                    <Text style={{ color: colors.textSecondary }} className="text-xs font-sans mt-0.5">
                      Income, Savings Target & Primary Goal
                    </Text>
                  </View>
                </View>
                <ChevronRight size={16} color={colors.textMuted} />
              </Pressable>
            </View>
          </View>

          {/* 4. Grouped Section: GENERAL SETTINGS */}
          <View className="gap-y-1.5 mb-2">
            <Text style={{ color: colors.textSecondary }} className="text-[11px] font-bold font-sans uppercase tracking-wider px-1">
              General Settings
            </Text>

            <View style={{ backgroundColor: colors.bgCard, borderColor: colors.border }} className="rounded-3xl border overflow-hidden shadow-sm">
              {/* Theme Toggle */}
              <View style={{ borderBottomColor: colors.borderDivider, borderBottomWidth: 1 }} className="flex-row items-center justify-between p-4">
                <View className="flex-row items-center gap-x-3">
                  <View className="size-9 rounded-xl bg-violet-500/15 border border-violet-500/30 items-center justify-center">
                    {isDarkMode ? <Moon size={18} color="#a78bfa" /> : <Sun size={18} color="#f59e0b" />}
                  </View>
                  <View>
                    <Text style={{ color: colors.textPrimary }} className="text-sm font-semibold font-sans">
                      Theme
                    </Text>
                    <Text style={{ color: colors.textSecondary }} className="text-xs font-sans mt-0.5">
                      {isDarkMode ? 'Dark Mode' : 'Light Mode'}
                    </Text>
                  </View>
                </View>
                <ToggleSwitch
                  value={isDarkMode}
                  onValueChange={() => {
                    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => { });
                    toggleTheme();
                  }}
                  inactiveTrackColor={colors.borderSubtle}
                  inactiveBorderColor={colors.border}
                  accessibilityLabel="Toggle Dark Mode"
                />
              </View>

              {/* Privacy Mode */}
              <View style={{ borderBottomColor: colors.borderDivider, borderBottomWidth: 1 }} className="flex-row items-center justify-between p-4">
                <View className="flex-row items-center gap-x-3">
                  <View className="size-9 rounded-xl bg-indigo-500/15 border border-indigo-500/30 items-center justify-center">
                    {hideBalances ? <EyeOff size={18} color="#818cf8" /> : <Eye size={18} color="#818cf8" />}
                  </View>
                  <View>
                    <Text style={{ color: colors.textPrimary }} className="text-sm font-semibold font-sans">
                      Privacy Mode
                    </Text>
                    <Text style={{ color: colors.textSecondary }} className="text-xs font-sans mt-0.5">
                      Mask Sensitive Balance Figures
                    </Text>
                  </View>
                </View>
                <ToggleSwitch
                  value={hideBalances}
                  onValueChange={(val) => {
                    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => { });
                    setPrivacyMode(val);
                  }}
                  inactiveTrackColor={colors.borderSubtle}
                  inactiveBorderColor={colors.border}
                  accessibilityLabel="Toggle Privacy Mode"
                />
              </View>

              {/* SMS & Bank Detection */}
              <View style={{ borderBottomColor: colors.borderDivider, borderBottomWidth: 1 }} className="flex-row items-center justify-between p-4">
                <View className="flex-row items-center gap-x-3">
                  <View className="size-9 rounded-xl bg-teal-500/15 border border-teal-500/30 items-center justify-center">
                    <BellRing size={18} color="#2dd4bf" />
                  </View>
                  <View>
                    <Text style={{ color: colors.textPrimary }} className="text-sm font-semibold font-sans">
                      SMS & Bank Detection
                    </Text>
                    <Text style={{ color: colors.textSecondary }} className="text-xs font-sans mt-0.5">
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
                className="flex-row items-center justify-between p-4"
              >
                <View className="flex-row items-center gap-x-3">
                  <View className="size-9 rounded-xl bg-amber-500/15 border border-amber-500/30 items-center justify-center">
                    <Globe size={18} color="#fbbf24" />
                  </View>
                  <View>
                    <Text style={{ color: colors.textPrimary }} className="text-sm font-semibold font-sans">
                      Currency & Numbering
                    </Text>
                    <Text style={{ color: colors.textSecondary }} className="text-xs font-sans mt-0.5">
                      {currencySubtitle}
                    </Text>
                  </View>
                </View>
                <ChevronRight size={16} color={colors.textMuted} />
              </Pressable>
            </View>
          </View>

          {/* 5. Grouped Section: SECURITY & PRIVACY */}
          <View className="gap-y-1.5 mb-2">
            <Text style={{ color: colors.textSecondary }} className="text-[11px] font-bold font-sans uppercase tracking-wider px-1">
              Security & Privacy
            </Text>

            <View style={{ backgroundColor: colors.bgCard, borderColor: colors.border }} className="rounded-3xl border overflow-hidden shadow-sm">
              {/* Security & Data Storage */}
              <Pressable
                onPress={() => router.push('/(tabs)/profile/security')}
                accessibilityRole="button"
                accessibilityLabel="Security & Data Storage"
                style={{ borderBottomColor: colors.borderDivider, borderBottomWidth: 1 }}
                className="flex-row items-center justify-between p-4"
              >
                <View className="flex-row items-center gap-x-3">
                  <View className="size-9 rounded-xl bg-emerald-500/15 border border-emerald-500/30 items-center justify-center">
                    <ShieldCheck size={18} color="#34d399" />
                  </View>
                  <View>
                    <Text style={{ color: colors.textPrimary }} className="text-sm font-semibold font-sans">
                      Security & Data Storage
                    </Text>
                    <Text style={{ color: colors.textSecondary }} className="text-xs font-sans mt-0.5">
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
                  <ChevronRight size={16} color={colors.textMuted} />
                </View>
              </Pressable>

              {/* Change Security MPIN */}
              <Pressable
                onPress={() => setIsMpinDrawerOpen(true)}
                accessibilityRole="button"
                accessibilityLabel="Change Security MPIN"
                style={{ borderBottomColor: colors.borderDivider, borderBottomWidth: 1 }}
                className="flex-row items-center justify-between p-4"
              >
                <View className="flex-row items-center gap-x-3">
                  <View className="size-9 rounded-xl bg-violet-500/15 border border-violet-500/30 items-center justify-center">
                    <KeyRound size={18} color="#a78bfa" />
                  </View>
                  <View>
                    <Text style={{ color: colors.textPrimary }} className="text-sm font-semibold font-sans">
                      Change Security MPIN
                    </Text>
                    <Text style={{ color: colors.textSecondary }} className="text-xs font-sans mt-0.5">
                      Verify With Biometrics Or OTP To Update PIN
                    </Text>
                  </View>
                </View>
                <ChevronRight size={16} color={colors.textMuted} />
              </Pressable>

              {/* Backup Data */}
              <Pressable
                onPress={() => router.push('/(tabs)/profile/backup')}
                accessibilityRole="button"
                accessibilityLabel="Backup Data"
                style={{ borderBottomColor: colors.borderDivider, borderBottomWidth: 1 }}
                className="flex-row items-center justify-between p-4"
              >
                <View className="flex-row items-center gap-x-3">
                  <View className="size-9 rounded-xl bg-indigo-500/15 border border-indigo-500/30 items-center justify-center">
                    <Cloud size={18} color="#6366f1" />
                  </View>
                  <View>
                    <Text style={{ color: colors.textPrimary }} className="text-sm font-semibold font-sans">
                      Backup Data
                    </Text>
                    <Text style={{ color: colors.textSecondary }} className="text-xs font-sans mt-0.5">
                      Zero-Knowledge Encrypted Server Backup
                    </Text>
                  </View>
                </View>
                <View className="flex-row items-center gap-x-2">
                  <View
                    className={`size-2.5 rounded-full ${isVaultBackedUp ? 'bg-emerald-400' : 'bg-amber-400'
                      }`}
                  />
                  <ChevronRight size={16} color={colors.textMuted} />
                </View>
              </Pressable>

              {/* Support & Guidance */}
              <Pressable
                onPress={() => setIsSupportOpen(true)}
                accessibilityRole="button"
                accessibilityLabel="Support & Guidance"
                style={{ borderBottomColor: colors.borderDivider, borderBottomWidth: 1 }}
                className="flex-row items-center justify-between p-4"
              >
                <View className="flex-row items-center gap-x-3">
                  <View className="size-9 rounded-xl bg-teal-500/15 border border-teal-500/30 items-center justify-center">
                    <LifeBuoy size={18} color="#2dd4bf" />
                  </View>
                  <View>
                    <Text style={{ color: colors.textPrimary }} className="text-sm font-semibold font-sans">
                      Support & Guidance
                    </Text>
                    <Text style={{ color: colors.textSecondary }} className="text-xs font-sans mt-0.5">
                      FAQs, Privacy Architecture & Helpdesk
                    </Text>
                  </View>
                </View>
                <ChevronRight size={16} color={colors.textMuted} />
              </Pressable>

              {/* About */}
              <Pressable
                onPress={() => setIsAboutOpen(true)}
                accessibilityRole="button"
                accessibilityLabel="About Finance Tracker"
                className="flex-row items-center justify-between p-4"
              >
                <View className="flex-row items-center gap-x-3">
                  <View className="size-9 rounded-xl bg-violet-500/15 border border-violet-500/30 items-center justify-center">
                    <Info size={18} color="#a78bfa" />
                  </View>
                  <View>
                    <Text style={{ color: colors.textPrimary }} className="text-sm font-semibold font-sans">
                      About Finance Tracker
                    </Text>
                    <Text style={{ color: colors.textSecondary }} className="text-xs font-sans mt-0.5">
                      Version 1.0.0 • Local-First Zero-Knowledge
                    </Text>
                  </View>
                </View>
                <ChevronRight size={16} color={colors.textMuted} />
              </Pressable>
            </View>
          </View>

          {/* 6. Grouped Section: ACCOUNT */}
          <View className="gap-y-1.5 mb-2">
            <Text style={{ color: colors.textSecondary }} className="text-[11px] font-bold font-sans uppercase tracking-wider px-1">
              Account
            </Text>

            <View style={{ backgroundColor: colors.bgCard, borderColor: colors.border }} className="rounded-3xl border overflow-hidden shadow-sm">
              {/* Edit Account Details */}
              <Pressable
                onPress={() => setIsEditAccountOpen(true)}
                accessibilityRole="button"
                accessibilityLabel="Edit Account Details"
                style={{ borderBottomColor: colors.borderDivider, borderBottomWidth: 1 }}
                className="flex-row items-center justify-between p-4"
              >
                <View className="flex-row items-center gap-x-3">
                  <View className="size-9 rounded-xl bg-violet-500/15 border border-violet-500/30 items-center justify-center">
                    <UserCheck size={18} color="#a78bfa" />
                  </View>
                  <View>
                    <Text style={{ color: colors.textPrimary }} className="text-sm font-semibold font-sans">
                      Edit Account Details
                    </Text>
                    <Text style={{ color: colors.textSecondary }} className="text-xs font-sans mt-0.5">
                      Name, Email & Security Credentials
                    </Text>
                  </View>
                </View>
                <ChevronRight size={16} color={colors.textMuted} />
              </Pressable>

              {/* Reset Session Data */}
              <Pressable
                onPress={handleResetSession}
                accessibilityRole="button"
                accessibilityLabel="Reset Session Data"
                style={{ borderBottomColor: colors.borderDivider, borderBottomWidth: 1 }}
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
                className="flex-row items-center justify-between p-4"
              >
                <View className="flex-row items-center gap-x-3">
                  <View style={{ backgroundColor: colors.bgCardSubtle }} className="size-9 rounded-xl items-center justify-center">
                    <LogOut size={18} color={colors.textSecondary} />
                  </View>
                  <Text style={{ color: colors.textPrimary }} className="text-sm font-semibold font-sans">
                    Sign Out
                  </Text>
                </View>
                <ChevronRight size={16} color={colors.textMuted} />
              </Pressable>
            </View>
          </View>
        </ScrollView>
      </View>

      {/* Floating Toast Notification */}
      {toastMessage && (
        <View style={{ backgroundColor: colors.bgElevated, borderColor: colors.primaryBorder }} className="absolute bottom-6 left-6 right-6 self-center max-w-sm rounded-2xl border px-4 py-3 shadow-2xl items-center">
          <Text style={{ color: colors.textPrimary }} className="text-xs font-sans font-medium text-center">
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
        onSuccess={async (newPin) => {
          setIsMpinDrawerOpen(false);
          try {
            await setSecureItem('user_mpin', newPin);
            await deleteSecureItem('is_authenticated');
          } catch {
            // fallback
          }
          router.replace('/(auth)');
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
