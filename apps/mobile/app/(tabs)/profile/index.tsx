import React, { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import {
  View,
  Text,
  ScrollView,
  Pressable,
  Dimensions,
  NativeSyntheticEvent,
  NativeScrollEvent,
  Platform,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter, useFocusEffect } from 'expo-router';
import * as Haptics from 'expo-haptics';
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
  Download,
  Upload,
  KeyRound,
  Cloud,
  Repeat,
} from '../../../components/icons';
import { ChangeMpinDrawer } from '../../../components/profile/ChangeMpinDrawer';
import { ReportBugDrawer } from '../../../components/profile/ReportBugDrawer';
import { AboutModal } from '../../../components/profile/AboutModal';
import { SupportModal } from '../../../components/profile/SupportModal';
import { EditAccountDetailsDrawer } from '../../../components/profile/EditAccountDetailsDrawer';
import { SmsAutomationDrawer } from '../../../components/profile/SmsAutomationDrawer';
import { ToggleSwitch } from '../../../components/ui/ToggleSwitch';
import { useTheme } from '../../../context/ThemeContext';
import { usePrivacy } from '../../../context/PrivacyContext';
import { useReferenceData } from '../../../context/ReferenceDataContext';
import { useToast } from '../../../context/ToastContext';
import { FinanceService } from '@/services/FinanceService';
import { AuthService } from '@/services/AuthService';
import { UserProfile } from '@/domain/models/types';
import { formatDateDDMMYYYY } from '@/domain/engine/dateUtils';
import { COPY } from '@/constants/copy';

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
  const initialCarouselWidth = Math.min(screenWidth, 500) - 32; // 16px padding on each side
  const [carouselWidth, setCarouselWidth] = useState(initialCarouselWidth);

  const [profile, setProfile] = useState<UserProfile>({
    id: '',
    name: '',
    email: '',
    mobile: '',
    currency: 'INR',
    currencySymbol: '₹',
    monthlyIncome: 0,
    primaryGoal: 'SAVINGS_INVESTING',
    employmentType: 'SALARIED',
    savingsTargetPercent: 20,
    targetNeedsPercent: 50,
    targetWantsPercent: 30,
    budgetStartDay: 1,
    onboardingCompleted: false,
    autoDetectSms: true,
    autoBackupEnabled: false,
    createdAt: '',
    updatedAt: '',
  });

  const { isDark: isDarkMode, toggleTheme, colors, applyServerTheme } = useTheme();
  const { hideBalances, setPrivacyMode, applyServerPrivacy } = usePrivacy();
  const { getOptions, getAppMeta } = useReferenceData();
  const toast = useToast();
  const appMeta = getAppMeta();

  const repo = useMemo(() => FinanceService.getRepo(), []);

  useFocusEffect(
    useCallback(() => {
      let isMounted = true;
      (async () => {
        try {
          const remoteProfile = await repo.getProfile();
          if (isMounted && remoteProfile) {
            setProfile(remoteProfile);
            applyServerTheme(remoteProfile.themePreference);
            applyServerPrivacy(remoteProfile.privacyHideBalances);
          }
        } catch {
          // ignore offline error
        }
      })();

      return () => {
        isMounted = false;
      };
    }, [repo, applyServerTheme, applyServerPrivacy])
  );

  const autoDetectSms = profile.autoDetectSms !== false;
  const isVaultBackedUp = Boolean(profile.lastBackupAt);
  const currencySubtitle = COPY.profile.hub.currencySummary(
    profile.currency || 'INR',
    profile.currencySymbol || '₹',
    profile.numberingSystem === 'international'
      ? COPY.profile.hub.groupingWords.international
      : COPY.profile.hub.groupingWords.indian
  );

  // Carousel State & Auto-Scroll (stops permanently on any manual swipe or dot click)
  const carouselScrollRef = useRef<ScrollView>(null);
  const [activeSlide, setActiveSlide] = useState(0);
  const activeSlideRef = useRef(0);
  activeSlideRef.current = activeSlide;
  const [isAutoScrollActive, setIsAutoScrollActive] = useState(true);
  const isProgrammaticScrollRef = useRef(false);
  const suppressCardPressUntilRef = useRef(0);

  // Modal / Drawer States
  const [isEditAccountOpen, setIsEditAccountOpen] = useState(false);
  const [isMpinDrawerOpen, setIsMpinDrawerOpen] = useState(false);
  const [isSmsDrawerOpen, setIsSmsDrawerOpen] = useState(false);
  const [isBugDrawerOpen, setIsBugDrawerOpen] = useState(false);
  const [isAboutOpen, setIsAboutOpen] = useState(false);
  const [isSupportOpen, setIsSupportOpen] = useState(false);

  // Highlight slides fetched from backend ref_dropdown_options (profile_highlight_slide)
  const slides: CarouselSlide[] = useMemo(() => {
    const rawSlides = getOptions('profile_highlight_slide');
    const needs = String(profile.targetNeedsPercent ?? 50);
    const wants = String(profile.targetWantsPercent ?? 30);
    const savings = String(profile.savingsTargetPercent ?? 20);

    return rawSlides.map((s) => {
      const routePath = String(s.metadata?.route || '/(tabs)/profile');
      const subtitle = (s.description || '')
        .replace('{needs}', needs)
        .replace('{wants}', wants)
        .replace('{savings}', savings);

      const icon =
        s.value === 'baseline' ? (
          <View className="size-9 items-center justify-center rounded-xl bg-sky-500/15 border border-sky-500/30">
            <SlidersHorizontal size={17} color="#38bdf8" />
          </View>
        ) : s.value === 'security' ? (
          <View className="size-9 items-center justify-center rounded-xl bg-emerald-500/15 border border-emerald-500/30">
            <ShieldCheck size={17} color="#34d399" />
          </View>
        ) : (
          <View className="size-9 items-center justify-center rounded-xl bg-violet-500/15 border border-violet-500/30">
            <Cloud size={17} color="#a78bfa" />
          </View>
        );

      return {
        id: s.value,
        icon,
        title: s.label,
        subtitle,
        action: () => router.push(routePath as any),
      };
    });
  }, [getOptions, profile.targetNeedsPercent, profile.targetWantsPercent, profile.savingsTargetPercent, router]);

  const stopAutoScroll = useCallback(() => {
    setIsAutoScrollActive(false);
  }, []);

  const scrollToSlide = useCallback(
    (idx: number) => {
      const clamped = Math.max(0, Math.min(slides.length - 1, idx));
      if (carouselScrollRef.current && carouselWidth > 0) {
        isProgrammaticScrollRef.current = true;
        carouselScrollRef.current.scrollTo({
          x: clamped * carouselWidth,
          animated: true,
        });
        setTimeout(() => {
          isProgrammaticScrollRef.current = false;
        }, 450);
      }
      setActiveSlide(clamped);
    },
    [carouselWidth, slides.length]
  );

  // Auto-scroll until the user manually interacts with the carousel
  useEffect(() => {
    if (!isAutoScrollActive || carouselWidth <= 0) return;

    const timer = setInterval(() => {
      const next = (activeSlideRef.current + 1) % slides.length;
      if (carouselScrollRef.current) {
        isProgrammaticScrollRef.current = true;
        carouselScrollRef.current.scrollTo({
          x: next * carouselWidth,
          animated: true,
        });
        setTimeout(() => {
          isProgrammaticScrollRef.current = false;
        }, 450);
      }
      setActiveSlide(next);
    }, 4500);

    return () => clearInterval(timer);
  }, [isAutoScrollActive, carouselWidth, slides.length]);

  const handleScroll = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    const x = e.nativeEvent.contentOffset.x;
    if (carouselWidth > 0) {
      const newIndex = Math.round(x / carouselWidth);
      if (newIndex >= 0 && newIndex < slides.length && newIndex !== activeSlide) {
        setActiveSlide(newIndex);
      }
    }
    if (!isProgrammaticScrollRef.current) {
      stopAutoScroll();
    }
  };

  const handleDotClick = (idx: number) => {
    Haptics.selectionAsync().catch(() => { });
    stopAutoScroll();
    scrollToSlide(idx);
  };

  const handleWebMouseDown = useCallback(
    (e: any) => {
      if (Platform.OS !== 'web' || typeof window === 'undefined' || carouselWidth <= 0) return;
      stopAutoScroll();
      const startX = e.clientX;
      const startIndex = activeSlideRef.current;
      const startOffset = startIndex * carouselWidth;
      const maxOffset = (slides.length - 1) * carouselWidth;
      let didDrag = false;

      const onMouseMove = (moveEv: MouseEvent) => {
        const dx = moveEv.clientX - startX;
        if (Math.abs(dx) > 6) didDrag = true;
        if (didDrag) {
          isProgrammaticScrollRef.current = true;
          const nextOffset = Math.max(0, Math.min(maxOffset, startOffset - dx));
          carouselScrollRef.current?.scrollTo({ x: nextOffset, animated: false });
        }
      };

      const onMouseUp = (upEv: MouseEvent) => {
        window.removeEventListener('mousemove', onMouseMove);
        window.removeEventListener('mouseup', onMouseUp);
        isProgrammaticScrollRef.current = false;
        if (!didDrag) return;
        suppressCardPressUntilRef.current = Date.now() + 200;
        const dx = upEv.clientX - startX;
        if (dx < -35) {
          scrollToSlide(startIndex + 1);
        } else if (dx > 35) {
          scrollToSlide(startIndex - 1);
        } else {
          scrollToSlide(startIndex);
        }
      };

      window.addEventListener('mousemove', onMouseMove);
      window.addEventListener('mouseup', onMouseUp);
    },
    [carouselWidth, slides.length, scrollToSlide, stopAutoScroll]
  );

  const handleLogout = async () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => { });
    await AuthService.logout();
    router.replace('/(auth)');
  };

  const userInitial = profile.name ? profile.name.charAt(0).toUpperCase() : 'U';

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.bgApp }}>
      <View style={{ flex: 1, width: '100%', maxWidth: 500, alignSelf: 'center' }}>
        {/* Header */}
        <View style={{ borderBottomColor: colors.border }} className="px-4 py-3 border-b flex-row items-center justify-between">
          <View>
            <Text style={{ color: colors.textPrimary }} className="text-xl font-bold font-sans">
              {COPY.profile.hub.title}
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
                  {profile.createdAt
                    ? COPY.profile.hub.memberSince(formatDateDDMMYYYY(profile.createdAt))
                    : (profile.email || '')}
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
              accessibilityLabel={COPY.profile.hub.rows.editAccountDetails.title}
              style={{ backgroundColor: colors.bgCardSubtle, borderColor: colors.borderSubtle }}
              className="size-10 rounded-full border items-center justify-center active:scale-95 shadow-sm"
              hitSlop={8}
            >
              <Pencil size={17} color={colors.textSecondary} />
            </Pressable>
          </View>

          {/* 2. Highlight Carousel with Auto-Scroll (stops on manual swipe/dot tap) */}
          <View
            className="mb-2"
            onLayout={(e) => {
              const w = Math.round(e.nativeEvent.layout.width);
              if (w > 0 && w !== carouselWidth) setCarouselWidth(w);
            }}
            {...(Platform.OS === 'web'
              ? ({ onMouseDown: handleWebMouseDown, style: { userSelect: 'none' } } as any)
              : {})}
          >
            <ScrollView
              ref={carouselScrollRef}
              horizontal
              pagingEnabled
              snapToInterval={carouselWidth}
              decelerationRate="fast"
              showsHorizontalScrollIndicator={false}
              onScroll={handleScroll}
              onScrollBeginDrag={stopAutoScroll}
              onTouchStart={stopAutoScroll}
              scrollEventThrottle={16}
              style={{ width: carouselWidth }}
            >
              {slides.map((slide) => (
                <View
                  key={slide.id}
                  style={{ width: carouselWidth }}
                  className="px-0.5"
                >
                  <Pressable
                    onPress={() => {
                      if (Date.now() < suppressCardPressUntilRef.current) return;
                      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => { });
                      slide.action();
                    }}
                    accessibilityRole="button"
                    accessibilityLabel={COPY.profile.hub.carouselSlideA11y(slide.title, slide.subtitle)}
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

            {/* Clickable Pagination Dots */}
            <View className="flex-row justify-center items-center gap-x-1 pt-1.5">
              {slides.map((slide, idx) => {
                const isActive = activeSlide === idx;
                return (
                  <Pressable
                    key={slide.id}
                    onPress={() => handleDotClick(idx)}
                    hitSlop={8}
                    accessibilityRole="button"
                    accessibilityLabel={COPY.profile.hub.carouselDotA11y(idx, slide.title)}
                    style={[
                      { paddingHorizontal: 5, paddingVertical: 8, alignItems: 'center', justifyContent: 'center' },
                      Platform.OS === 'web' ? ({ cursor: 'pointer' } as any) : null,
                    ]}
                  >
                    <View
                      className={`h-2 rounded-full ${isActive ? 'w-6 bg-violet-500' : 'w-2'}`}
                      style={!isActive ? { backgroundColor: colors.borderSubtle } : undefined}
                    />
                  </Pressable>
                );
              })}
            </View>
          </View>

          {/* 3. Grouped Section: PREFERENCES & MANAGEMENT */}
          <View className="gap-y-1.5 mb-2">
            <Text style={{ color: colors.textSecondary }} className="text-[11px] font-bold font-sans uppercase tracking-wider px-1">
              {COPY.profile.hub.sections.preferences}
            </Text>

            <View style={{ backgroundColor: colors.bgCard, borderColor: colors.border }} className="rounded-3xl border overflow-hidden shadow-sm">
              {/* Categories */}
              <Pressable
                onPress={() => router.push('/(tabs)/profile/categories')}
                accessibilityRole="button"
                accessibilityLabel={COPY.profile.hub.rows.categories.title}
                style={{ borderBottomColor: colors.borderDivider, borderBottomWidth: 1 }}
                className="flex-row items-center justify-between p-4"
              >
                <View className="flex-row items-center gap-x-3">
                  <View className="size-9 rounded-xl bg-orange-500/15 border border-orange-500/30 items-center justify-center">
                    <Tag size={18} color="#f97316" />
                  </View>
                  <View>
                    <Text style={{ color: colors.textPrimary }} className="text-sm font-semibold font-sans">
                      {COPY.profile.hub.rows.categories.title}
                    </Text>
                    <Text style={{ color: colors.textSecondary }} className="text-xs font-sans mt-0.5">
                      {COPY.profile.hub.rows.categories.subtitle}
                    </Text>
                  </View>
                </View>
                <ChevronRight size={16} color={colors.textMuted} />
              </Pressable>

              {/* Recurring & Series */}
              <Pressable
                onPress={() => router.push('/(tabs)/profile/recurring')}
                accessibilityRole="button"
                accessibilityLabel={COPY.profile.hub.rows.recurring.a11y}
                style={{ borderBottomColor: colors.borderDivider, borderBottomWidth: 1 }}
                className="flex-row items-center justify-between p-4"
              >
                <View className="flex-row items-center gap-x-3">
                  <View className="size-9 rounded-xl bg-violet-500/15 border border-violet-500/30 items-center justify-center">
                    <Repeat size={18} color="#a78bfa" />
                  </View>
                  <View>
                    <Text style={{ color: colors.textPrimary }} className="text-sm font-semibold font-sans">
                      {COPY.profile.hub.rows.recurring.title}
                    </Text>
                    <Text style={{ color: colors.textSecondary }} className="text-xs font-sans mt-0.5">
                      {COPY.profile.hub.rows.recurring.subtitle}
                    </Text>
                  </View>
                </View>
                <ChevronRight size={16} color={colors.textMuted} />
              </Pressable>

              {/* Payment Options */}
              <Pressable
                onPress={() => router.push('/(tabs)/profile/accounts')}
                accessibilityRole="button"
                accessibilityLabel={COPY.profile.hub.rows.paymentOptions.title}
                style={{ borderBottomColor: colors.borderDivider, borderBottomWidth: 1 }}
                className="flex-row items-center justify-between p-4"
              >
                <View className="flex-row items-center gap-x-3">
                  <View className="size-9 rounded-xl bg-purple-500/15 border border-purple-500/30 items-center justify-center">
                    <CreditCard size={18} color="#a855f7" />
                  </View>
                  <View>
                    <Text style={{ color: colors.textPrimary }} className="text-sm font-semibold font-sans">
                      {COPY.profile.hub.rows.paymentOptions.title}
                    </Text>
                    <Text style={{ color: colors.textSecondary }} className="text-xs font-sans mt-0.5">
                      {COPY.profile.hub.rows.paymentOptions.subtitle}
                    </Text>
                  </View>
                </View>
                <ChevronRight size={16} color={colors.textMuted} />
              </Pressable>

              {/* Financial Baseline */}
              <Pressable
                onPress={() => router.push('/(auth)/profile-setup')}
                accessibilityRole="button"
                accessibilityLabel={COPY.profile.hub.rows.financialBaseline.title}
                className="flex-row items-center justify-between p-4"
              >
                <View className="flex-row items-center gap-x-3">
                  <View className="size-9 rounded-xl bg-sky-500/15 border border-sky-500/30 items-center justify-center">
                    <SlidersHorizontal size={18} color="#38bdf8" />
                  </View>
                  <View>
                    <Text style={{ color: colors.textPrimary }} className="text-sm font-semibold font-sans">
                      {COPY.profile.hub.rows.financialBaseline.title}
                    </Text>
                    <Text style={{ color: colors.textSecondary }} className="text-xs font-sans mt-0.5">
                      {COPY.profile.hub.rows.financialBaseline.subtitle}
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
              {COPY.profile.hub.sections.general}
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
                      {COPY.profile.hub.rows.theme.title}
                    </Text>
                    <Text style={{ color: colors.textSecondary }} className="text-xs font-sans mt-0.5">
                      {isDarkMode ? COPY.profile.hub.rows.theme.darkMode : COPY.profile.hub.rows.theme.lightMode}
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
                  accessibilityLabel={COPY.profile.hub.rows.theme.a11y}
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
                      {COPY.profile.hub.rows.privacyMode.title}
                    </Text>
                    <Text style={{ color: colors.textSecondary }} className="text-xs font-sans mt-0.5">
                      {COPY.profile.hub.rows.privacyMode.subtitle}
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
                  accessibilityLabel={COPY.profile.hub.rows.privacyMode.a11y}
                />
              </View>

              {/* SMS & Bank Detection */}
              <Pressable
                onPress={() => {
                  Haptics.selectionAsync().catch(() => {});
                  setIsSmsDrawerOpen(true);
                }}
                accessibilityRole="button"
                accessibilityLabel={COPY.profile.hub.rows.smsDetection.a11y}
                style={{ borderBottomColor: colors.borderDivider, borderBottomWidth: 1 }}
                className="flex-row items-center justify-between p-4"
              >
                <View className="flex-row items-center gap-x-3 flex-1 mr-2">
                  <View className="size-9 rounded-xl bg-teal-500/15 border border-teal-500/30 items-center justify-center">
                    <BellRing size={18} color="#2dd4bf" />
                  </View>
                  <View className="flex-1">
                    <Text style={{ color: colors.textPrimary }} className="text-sm font-semibold font-sans">
                      {COPY.profile.hub.rows.smsDetection.title}
                    </Text>
                    <Text style={{ color: colors.textSecondary }} className="text-xs font-sans mt-0.5">
                      {COPY.profile.hub.rows.smsDetection.subtitle}
                    </Text>
                  </View>
                </View>
                <View className="flex-row items-center gap-x-2">
                  <View
                    style={{
                      backgroundColor: autoDetectSms ? colors.incomeBg : colors.bgCardSubtle,
                      borderColor: autoDetectSms ? colors.incomeBorder : colors.border,
                    }}
                    className="px-2 py-0.5 rounded-full border"
                  >
                    <Text
                      style={{ color: autoDetectSms ? colors.income : colors.textMuted, fontFamily: 'Inter-SemiBold' }}
                      className="text-[10px]"
                    >
                      {autoDetectSms ? COPY.profile.hub.rows.smsDetection.statusActive : COPY.profile.hub.rows.smsDetection.statusOff}
                    </Text>
                  </View>
                  <ChevronRight size={16} color={colors.textMuted} />
                </View>
              </Pressable>

              {/* Currency & Numbering */}
              <Pressable
                onPress={() => router.push('/(tabs)/profile/currency')}
                accessibilityRole="button"
                accessibilityLabel={COPY.profile.hub.rows.currency.title}
                className="flex-row items-center justify-between p-4"
              >
                <View className="flex-row items-center gap-x-3">
                  <View className="size-9 rounded-xl bg-amber-500/15 border border-amber-500/30 items-center justify-center">
                    <Globe size={18} color="#fbbf24" />
                  </View>
                  <View>
                    <Text style={{ color: colors.textPrimary }} className="text-sm font-semibold font-sans">
                      {COPY.profile.hub.rows.currency.title}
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
              {COPY.profile.hub.sections.security}
            </Text>

            <View style={{ backgroundColor: colors.bgCard, borderColor: colors.border }} className="rounded-3xl border overflow-hidden shadow-sm">
              {/* Security & Data Storage */}
              <Pressable
                onPress={() => router.push('/(tabs)/profile/security')}
                accessibilityRole="button"
                accessibilityLabel={COPY.profile.hub.rows.securityStorage.title}
                style={{ borderBottomColor: colors.borderDivider, borderBottomWidth: 1 }}
                className="flex-row items-center justify-between p-4"
              >
                <View className="flex-row items-center gap-x-3">
                  <View className="size-9 rounded-xl bg-emerald-500/15 border border-emerald-500/30 items-center justify-center">
                    <ShieldCheck size={18} color="#34d399" />
                  </View>
                  <View>
                    <Text style={{ color: colors.textPrimary }} className="text-sm font-semibold font-sans">
                      {COPY.profile.hub.rows.securityStorage.title}
                    </Text>
                    <Text style={{ color: colors.textSecondary }} className="text-xs font-sans mt-0.5">
                      {COPY.profile.hub.rows.securityStorage.subtitle}
                    </Text>
                  </View>
                </View>
                <View className="flex-row items-center gap-x-2">
                  <View className="rounded-full bg-emerald-500/15 border border-emerald-500/30 px-2 py-0.5">
                    <Text className="text-emerald-400 font-mono text-[10px] font-semibold">
                      {COPY.profile.hub.rows.securityStorage.statusActive}
                    </Text>
                  </View>
                  <ChevronRight size={16} color={colors.textMuted} />
                </View>
              </Pressable>

              {/* Change Security MPIN */}
              <Pressable
                onPress={() => setIsMpinDrawerOpen(true)}
                accessibilityRole="button"
                accessibilityLabel={COPY.profile.hub.rows.changeMpin.title}
                style={{ borderBottomColor: colors.borderDivider, borderBottomWidth: 1 }}
                className="flex-row items-center justify-between p-4"
              >
                <View className="flex-row items-center gap-x-3">
                  <View className="size-9 rounded-xl bg-violet-500/15 border border-violet-500/30 items-center justify-center">
                    <KeyRound size={18} color="#a78bfa" />
                  </View>
                  <View>
                    <Text style={{ color: colors.textPrimary }} className="text-sm font-semibold font-sans">
                      {COPY.profile.hub.rows.changeMpin.title}
                    </Text>
                    <Text style={{ color: colors.textSecondary }} className="text-xs font-sans mt-0.5">
                      {COPY.profile.hub.rows.changeMpin.subtitle}
                    </Text>
                  </View>
                </View>
                <ChevronRight size={16} color={colors.textMuted} />
              </Pressable>

              {/* Backup Data */}
              <Pressable
                onPress={() => router.push('/(tabs)/profile/backup')}
                accessibilityRole="button"
                accessibilityLabel={COPY.profile.hub.rows.backup.title}
                style={{ borderBottomColor: colors.borderDivider, borderBottomWidth: 1 }}
                className="flex-row items-center justify-between p-4"
              >
                <View className="flex-row items-center gap-x-3">
                  <View className="size-9 rounded-xl bg-indigo-500/15 border border-indigo-500/30 items-center justify-center">
                    <Cloud size={18} color="#6366f1" />
                  </View>
                  <View>
                    <Text style={{ color: colors.textPrimary }} className="text-sm font-semibold font-sans">
                      {COPY.profile.hub.rows.backup.title}
                    </Text>
                    <Text style={{ color: colors.textSecondary }} className="text-xs font-sans mt-0.5">
                      {COPY.profile.hub.rows.backup.subtitle}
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
                accessibilityLabel={COPY.profile.hub.rows.support.title}
                style={{ borderBottomColor: colors.borderDivider, borderBottomWidth: 1 }}
                className="flex-row items-center justify-between p-4"
              >
                <View className="flex-row items-center gap-x-3">
                  <View className="size-9 rounded-xl bg-teal-500/15 border border-teal-500/30 items-center justify-center">
                    <LifeBuoy size={18} color="#2dd4bf" />
                  </View>
                  <View>
                    <Text style={{ color: colors.textPrimary }} className="text-sm font-semibold font-sans">
                      {COPY.profile.hub.rows.support.title}
                    </Text>
                    <Text style={{ color: colors.textSecondary }} className="text-xs font-sans mt-0.5">
                      {COPY.profile.hub.rows.support.subtitle}
                    </Text>
                  </View>
                </View>
                <ChevronRight size={16} color={colors.textMuted} />
              </Pressable>

              {/* About */}
              <Pressable
                onPress={() => setIsAboutOpen(true)}
                accessibilityRole="button"
                accessibilityLabel={COPY.profile.hub.rows.about.title}
                className="flex-row items-center justify-between p-4"
              >
                <View className="flex-row items-center gap-x-3">
                  <View className="size-9 rounded-xl bg-violet-500/15 border border-violet-500/30 items-center justify-center">
                    <Info size={18} color="#a78bfa" />
                  </View>
                  <View>
                    <Text style={{ color: colors.textPrimary }} className="text-sm font-semibold font-sans">
                      {COPY.profile.hub.rows.about.title}
                    </Text>
                    <Text style={{ color: colors.textSecondary }} className="text-xs font-sans mt-0.5">
                      {appMeta.version
                        ? COPY.profile.hub.rows.about.subtitleWithVersion(appMeta.version)
                        : COPY.profile.hub.rows.about.subtitleFallback}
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
              {COPY.profile.hub.sections.account}
            </Text>

            <View style={{ backgroundColor: colors.bgCard, borderColor: colors.border }} className="rounded-3xl border overflow-hidden shadow-sm">
              {/* Edit Account Details */}
              <Pressable
                onPress={() => setIsEditAccountOpen(true)}
                accessibilityRole="button"
                accessibilityLabel={COPY.profile.hub.rows.editAccountDetails.title}
                style={{ borderBottomColor: colors.borderDivider, borderBottomWidth: 1 }}
                className="flex-row items-center justify-between p-4"
              >
                <View className="flex-row items-center gap-x-3">
                  <View className="size-9 rounded-xl bg-violet-500/15 border border-violet-500/30 items-center justify-center">
                    <UserCheck size={18} color="#a78bfa" />
                  </View>
                  <View>
                    <Text style={{ color: colors.textPrimary }} className="text-sm font-semibold font-sans">
                      {COPY.profile.hub.rows.editAccountDetails.title}
                    </Text>
                    <Text style={{ color: colors.textSecondary }} className="text-xs font-sans mt-0.5">
                      {COPY.profile.hub.rows.editAccountDetails.subtitle}
                    </Text>
                  </View>
                </View>
                <ChevronRight size={16} color={colors.textMuted} />
              </Pressable>

              {/* Upload Statement */}
              <Pressable
                onPress={() => {
                  Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
                  router.push('/(tabs)/profile/import');
                }}
                accessibilityRole="button"
                accessibilityLabel={COPY.profile.hub.rows.uploadStatement.title}
                style={{ borderBottomColor: colors.borderDivider, borderBottomWidth: 1 }}
                className="flex-row items-center justify-between p-4"
              >
                <View className="flex-row items-center gap-x-3">
                  <View className="size-9 rounded-xl bg-sky-500/15 border border-sky-500/30 items-center justify-center">
                    <Upload size={18} color="#38bdf8" />
                  </View>
                  <View>
                    <Text style={{ color: colors.textPrimary }} className="text-sm font-semibold font-sans">
                      {COPY.profile.hub.rows.uploadStatement.title}
                    </Text>
                    <Text style={{ color: colors.textSecondary }} className="text-xs font-sans mt-0.5">
                      {COPY.profile.hub.rows.uploadStatement.subtitle}
                    </Text>
                  </View>
                </View>
                <ChevronRight size={16} color={colors.textMuted} />
              </Pressable>

              {/* Download Report */}
              <Pressable
                onPress={() => {
                  Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => { });
                  router.push('/(tabs)/profile/reports');
                }}
                accessibilityRole="button"
                accessibilityLabel={COPY.profile.hub.rows.downloadReport.title}
                style={{ borderBottomColor: colors.borderDivider, borderBottomWidth: 1 }}
                className="flex-row items-center justify-between p-4"
              >
                <View className="flex-row items-center gap-x-3">
                  <View className="size-9 rounded-xl bg-emerald-500/15 border border-emerald-500/30 items-center justify-center">
                    <Download size={18} color="#10b981" />
                  </View>
                  <View>
                    <Text style={{ color: colors.textPrimary }} className="text-sm font-semibold font-sans">
                      {COPY.profile.hub.rows.downloadReport.title}
                    </Text>
                    <Text style={{ color: colors.textSecondary }} className="text-xs font-sans mt-0.5">
                      {COPY.profile.hub.rows.downloadReport.subtitle}
                    </Text>
                  </View>
                </View>
                <ChevronRight size={16} color={colors.textMuted} />
              </Pressable>

              {/* Sign Out */}
              <Pressable
                onPress={handleLogout}
                accessibilityRole="button"
                accessibilityLabel={COPY.profile.hub.rows.signOut}
                className="flex-row items-center justify-between p-4"
              >
                <View className="flex-row items-center gap-x-3">
                  <View style={{ backgroundColor: colors.bgCardSubtle }} className="size-9 rounded-xl items-center justify-center">
                    <LogOut size={18} color={colors.textSecondary} />
                  </View>
                  <Text style={{ color: colors.textPrimary }} className="text-sm font-semibold font-sans">
                    {COPY.profile.hub.rows.signOut}
                  </Text>
                </View>
                <ChevronRight size={16} color={colors.textMuted} />
              </Pressable>
            </View>
          </View>
        </ScrollView>
      </View>

      {/* Drawers & Modals */}
      <EditAccountDetailsDrawer
        isOpen={isEditAccountOpen}
        onClose={() => setIsEditAccountOpen(false)}
        profile={profile}
        onSave={async (updates) => {
          try {
            const updated = await repo.updateProfile({ name: updates.name });
            setProfile((prev) => ({ ...prev, ...updated, name: updated.name || updates.name || prev.name }));
            toast.success(COPY.profile.hub.toasts.accountUpdated, COPY.profile.hub.toasts.accountScope);
          } catch (err) {
            toast.fromError(err, COPY.profile.hub.toasts.accountSaveFailed);
          }
        }}
      />

      <ChangeMpinDrawer
        visible={isMpinDrawerOpen}
        onClose={() => setIsMpinDrawerOpen(false)}
        onSuccess={async () => {
          setIsMpinDrawerOpen(false);
          router.replace('/(auth)');
        }}
      />

      <SmsAutomationDrawer
        visible={isSmsDrawerOpen}
        autoDetectSms={autoDetectSms}
        onClose={() => setIsSmsDrawerOpen(false)}
        onAutoDetectChanged={(nextVal) =>
          setProfile((prev) => ({ ...prev, autoDetectSms: nextVal }))
        }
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
