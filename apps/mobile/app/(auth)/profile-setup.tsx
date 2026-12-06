import React, { useState, useEffect, useRef } from 'react';
import {
  View,
  Text,
  TextInput,
  Pressable,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  Alert,
} from 'react-native';
import { useRouter } from 'expo-router';
import * as Haptics from 'expo-haptics';
import { ArrowLeft } from '../../components/icons';
import { useTheme } from '../../context/ThemeContext';
import { useReferenceData } from '../../context/ReferenceDataContext';
import { FinanceService } from '../../services/FinanceService';
import { ApiError } from '../../lib/apiClient';
import { formatCurrency, getActiveCurrencySymbol } from '../../domain/engine/moneyUtils';
import { COPY, resolveCopyErrorMessage } from '@/constants/copy';

type AllocationField = 'needs' | 'wants' | 'savings';

export default function ProfileSetupScreen() {
  const router = useRouter();
  const { colors, isDark } = useTheme();
  const { getOptions } = useReferenceData();
  const allocationPresets = getOptions('allocation_preset');
  const goalOptions = getOptions('financial_goal');
  const employmentOptions = getOptions('employment_type');

  const [monthlyIncome, setMonthlyIncome] = useState('');
  const [needsPct, setNeedsPct] = useState('50');
  const [wantsPct, setWantsPct] = useState('30');
  const [savingsPct, setSavingsPct] = useState('20');
  const [primaryGoal, setPrimaryGoal] = useState('EMERGENCY_FUND');
  const [employmentType, setEmploymentType] = useState('SALARIED');
  const [currencyCode, setCurrencyCode] = useState('INR');
  const [currencySymbol, setCurrencySymbol] = useState(() => getActiveCurrencySymbol());

  const touchHistoryRef = useRef<AllocationField[]>([]);
  const currentValuesRef = useRef<{ needs: string; wants: string; savings: string }>({
    needs: '50',
    wants: '30',
    savings: '20',
  });

  const totalPct = (Number(needsPct) || 0) + (Number(wantsPct) || 0) + (Number(savingsPct) || 0);
  const isValid = totalPct === 100 && !!monthlyIncome.trim() && Number(monthlyIncome) > 0;

  useEffect(() => {
    let active = true;
    async function loadData() {
      try {
        const remote = await FinanceService.getRepo().getProfile();
        if (!active || !remote) return;
        if (remote.monthlyIncome > 0) {
          setMonthlyIncome(String(Math.round(remote.monthlyIncome / 100)));
        }
        const needs = String(remote.targetNeedsPercent ?? 50);
        const wants = String(remote.targetWantsPercent ?? 30);
        const sav = String(remote.savingsTargetPercent ?? 20);
        setNeedsPct(needs);
        setWantsPct(wants);
        setSavingsPct(sav);
        currentValuesRef.current = { needs, wants, savings: sav };
        if (remote.primaryGoal) setPrimaryGoal(remote.primaryGoal);
        if (remote.employmentType) setEmploymentType(remote.employmentType);
        if (remote.currency) setCurrencyCode(remote.currency);
        if (remote.currencySymbol) setCurrencySymbol(remote.currencySymbol);
      } catch {
        // Unauthenticated or initial blank setup
      }
    }
    loadData();
    return () => { active = false; };
  }, []);

  const handleAllocationChange = (field: AllocationField, rawText: string) => {
    let clean = rawText.replace(/[^0-9]/g, '');
    if (clean.length > 1) {
      clean = clean.replace(/^0+/, '') || '0';
    }

    let val = clean === '' ? 0 : parseInt(clean, 10);
    if (val > 100) {
      val = 100;
      clean = '100';
    }

    const prevOrder = touchHistoryRef.current.filter((f) => f !== field);
    const newHistory = [field, ...prevOrder];
    touchHistoryRef.current = newHistory;

    const rem = 100 - val;

    if (newHistory.length === 1) {
      // 1 field touched: other two auto divided into 50-50 (diff of 1 if odd)
      const half1 = Math.ceil(rem / 2);
      const half2 = Math.floor(rem / 2);

      let newNeeds = currentValuesRef.current.needs;
      let newWants = currentValuesRef.current.wants;
      let newSavings = currentValuesRef.current.savings;

      if (field === 'needs') {
        newNeeds = clean;
        newWants = String(half1);
        newSavings = String(half2);
      } else if (field === 'wants') {
        newWants = clean;
        newNeeds = String(half1);
        newSavings = String(half2);
      } else {
        newSavings = clean;
        newNeeds = String(half1);
        newWants = String(half2);
      }

      currentValuesRef.current = { needs: newNeeds, wants: newWants, savings: newSavings };
      setNeedsPct(newNeeds);
      setWantsPct(newWants);
      setSavingsPct(newSavings);
    } else {
      // 2 or more fields touched: third takes remaining; auto-adjust prev if sum > 100
      const prevField = newHistory[1];
      const allFields: AllocationField[] = ['needs', 'wants', 'savings'];
      const thirdField = allFields.find((f) => f !== field && f !== prevField)!;

      const prevVal = Number(currentValuesRef.current[prevField]) || 0;

      let newPrevVal = prevVal;
      let newThirdVal = 100 - (val + prevVal);

      if (newThirdVal < 0) {
        newThirdVal = 0;
        newPrevVal = Math.max(0, 100 - val);
      }

      const newNeeds = field === 'needs' ? clean : prevField === 'needs' ? String(newPrevVal) : String(newThirdVal);
      const newWants = field === 'wants' ? clean : prevField === 'wants' ? String(newPrevVal) : String(newThirdVal);
      const newSavings = field === 'savings' ? clean : prevField === 'savings' ? String(newPrevVal) : String(newThirdVal);

      currentValuesRef.current = { needs: newNeeds, wants: newWants, savings: newSavings };
      setNeedsPct(newNeeds);
      setWantsPct(newWants);
      setSavingsPct(newSavings);
    }
  };

  const handleBlur = (field: AllocationField) => {
    if (field === 'needs' && needsPct === '') {
      setNeedsPct('0');
      currentValuesRef.current.needs = '0';
    } else if (field === 'wants' && wantsPct === '') {
      setWantsPct('0');
      currentValuesRef.current.wants = '0';
    } else if (field === 'savings' && savingsPct === '') {
      setSavingsPct('0');
      currentValuesRef.current.savings = '0';
    }
  };

  const handlePreset = (needs: string, wants: string, savings: string) => {
    Haptics.selectionAsync().catch(() => { });
    touchHistoryRef.current = [];
    currentValuesRef.current = { needs, wants, savings };
    setNeedsPct(needs);
    setWantsPct(wants);
    setSavingsPct(savings);
  };

  const handleComplete = async () => {
    if (totalPct !== 100) {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error).catch(() => { });
      const diff = totalPct - 100;
      Alert.alert(
        COPY.auth.profileSetup.alerts.invalidAllocationTitle,
        COPY.auth.profileSetup.alerts.invalidAllocationBody(totalPct, diff)
      );
      return;
    }

    if (!monthlyIncome.trim() || Number(monthlyIncome) <= 0) {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error).catch(() => { });
      Alert.alert(
        COPY.auth.profileSetup.alerts.invalidIncomeTitle,
        COPY.auth.profileSetup.alerts.invalidIncomeBody
      );
      return;
    }

    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => { });
    const incomeRupees = Math.max(0, Number(monthlyIncome.trim() || '0'));
    try {
      await FinanceService.getRepo().updateProfile({
        currency: currencyCode,
        currencySymbol,
        monthlyIncome: Math.round(incomeRupees * 100),
        primaryGoal: primaryGoal as any,
        employmentType: employmentType as any,
        targetNeedsPercent: Number(needsPct) || 50,
        targetWantsPercent: Number(wantsPct) || 30,
        savingsTargetPercent: Number(savingsPct) || 20,
        budgetStartDay: 1,
        onboardingCompleted: true,
      });
    } catch (err: any) {
      const msg =
        err instanceof ApiError
          ? resolveCopyErrorMessage(err)
          : COPY.auth.profileSetup.alerts.saveFailedFallback;
      Alert.alert(COPY.auth.profileSetup.alerts.saveFailedTitle, msg);
      return;
    }

    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace('/(tabs)');
    }
  };

  const canGoBack = router.canGoBack();

  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      style={{ flex: 1, backgroundColor: colors.bgApp }}
    >
      <ScrollView
        contentContainerStyle={{
          flexGrow: 1,
          justifyContent: 'space-between',
          padding: 24,
          maxWidth: 500,
          alignSelf: 'center',
          width: '100%',
        }}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        <View style={{ paddingTop: Platform.OS === 'ios' ? 16 : 24 }}>
          {canGoBack && (
            <Pressable
              onPress={() => {
                Haptics.selectionAsync().catch(() => { });
                router.back();
              }}
              accessibilityRole="button"
              accessibilityLabel={COPY.common.actions.back}
              style={{
                width: 38,
                height: 38,
                borderRadius: 12,
                backgroundColor: colors.bgCard,
                borderWidth: 1,
                borderColor: colors.border,
                alignItems: 'center',
                justifyContent: 'center',
                marginBottom: 16,
              }}
            >
              <ArrowLeft size={18} color={colors.textPrimary} />
            </Pressable>
          )}

          <Text
            style={{
              color: colors.textPrimary,
              fontSize: 24,
              fontWeight: '700',
              fontFamily: 'Inter-Bold',
            }}
          >
            {COPY.auth.profileSetup.title}
          </Text>
          <Text
            style={{
              color: colors.textSecondary,
              fontSize: 13,
              fontFamily: 'Inter-Regular',
              marginTop: 4,
            }}
          >
            {COPY.auth.profileSetup.subtitle}
          </Text>
        </View>

        <View style={{ marginVertical: 'auto', gap: 20 }}>
          {/* Monthly Income */}
          <View>
            <Text
              style={{
                color: colors.textSecondary,
                fontSize: 13,
                fontWeight: '600',
                fontFamily: 'Inter-SemiBold',
                marginBottom: 6,
              }}
            >
              {COPY.auth.profileSetup.monthlyIncomeLabel(currencySymbol)} <Text style={{ color: colors.expense }}>*</Text>
            </Text>
            <TextInput
              value={monthlyIncome}
              onChangeText={setMonthlyIncome}
              keyboardType="number-pad"
              autoComplete="off"
              placeholder={COPY.auth.profileSetup.monthlyIncomePlaceholder}
              placeholderTextColor={colors.textMuted}
              style={[
                {
                  height: 48,
                  width: '100%',
                  borderRadius: 12,
                  borderWidth: 1,
                  borderColor: colors.border,
                  backgroundColor: colors.bgCard,
                  paddingHorizontal: 16,
                  fontSize: 15,
                  fontFamily: 'JetBrainsMono-Bold',
                  fontWeight: '700',
                  color: colors.textPrimary,
                },
                Platform.select({ web: { outlineStyle: 'none' } as any }),
              ]}
              className="outline-none"
            />
          </View>

          {/* Allocation Limits (Need, Want, Savings) */}
          <View>
            <Text
              style={{
                color: colors.textSecondary,
                fontSize: 13,
                fontWeight: '600',
                fontFamily: 'Inter-SemiBold',
                marginBottom: 10,
              }}
            >
              {COPY.auth.profileSetup.allocationTitle} <Text style={{ color: colors.expense }}>*</Text>
            </Text>

            {/* Quick Presets from backend reference catalog */}
            {allocationPresets.length > 0 && (
              <View style={{ flexDirection: 'row', gap: 6, marginBottom: 12 }}>
                {allocationPresets.map((preset) => {
                  const needs = String(preset.metadata?.needs ?? '50');
                  const wants = String(preset.metadata?.wants ?? '30');
                  const savings = String(preset.metadata?.savings ?? '20');
                  const isSelected = needsPct === needs && wantsPct === wants && savingsPct === savings;
                  return (
                    <Pressable
                      key={preset.value}
                      onPress={() => handlePreset(needs, wants, savings)}
                      style={{
                        flex: 1,
                        paddingVertical: 8,
                        alignItems: 'center',
                        borderRadius: 10,
                        borderWidth: 1,
                        borderColor: isSelected ? colors.primary : colors.border,
                        backgroundColor: isSelected ? colors.primaryBg : colors.bgCard,
                      }}
                    >
                      <Text
                        style={{
                          fontSize: 11,
                          fontFamily: 'JetBrainsMono-Bold',
                          fontWeight: '700',
                          color: isSelected ? (isDark ? '#c4b5fd' : colors.primary) : colors.textSecondary,
                        }}
                      >
                        {preset.label}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            )}

            {/* Live Visual Proportional Split Bar */}
            <View
              style={{
                height: 10,
                borderRadius: 5,
                borderWidth: 1,
                borderColor: colors.border,
                backgroundColor: colors.bgCardSubtle,
                flexDirection: 'row',
                overflow: 'hidden',
                marginBottom: 12,
              }}
            >
              {Number(needsPct) > 0 && (
                <View style={{ width: `${Math.min(100, Math.max(0, Number(needsPct)))}%`, backgroundColor: '#0ea5e9' }} />
              )}
              {Number(wantsPct) > 0 && (
                <View style={{ width: `${Math.min(100, Math.max(0, Number(wantsPct)))}%`, backgroundColor: '#8b5cf6' }} />
              )}
              {Number(savingsPct) > 0 && (
                <View style={{ width: `${Math.min(100, Math.max(0, Number(savingsPct)))}%`, backgroundColor: '#10b981' }} />
              )}
            </View>

            {/* 3 Input Cards: Needs, Wants, Savings */}
            <View style={{ flexDirection: 'row', gap: 8 }}>
              {/* Needs Column */}
              <View
                style={{
                  flex: 1,
                  padding: 10,
                  borderRadius: 12,
                  borderWidth: 1,
                  borderColor: colors.border,
                  backgroundColor: colors.bgCard,
                  alignItems: 'center',
                }}
              >
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5, marginBottom: 4 }}>
                  <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: '#0ea5e9' }} />
                  <Text style={{ fontSize: 11, fontFamily: 'Inter-SemiBold', fontWeight: '600', color: colors.textSecondary }}>
                    {COPY.auth.profileSetup.needsLabel}
                  </Text>
                </View>
                <View style={{ flexDirection: 'row', alignItems: 'center', marginVertical: 4 }}>
                  <TextInput
                    value={needsPct}
                    onChangeText={(txt) => handleAllocationChange('needs', txt)}
                    onBlur={() => handleBlur('needs')}
                    keyboardType="number-pad"
                    autoComplete="off"
                    maxLength={3}
                    style={{
                      fontSize: 16,
                      fontFamily: 'JetBrainsMono-Bold',
                      fontWeight: '700',
                      color: colors.textPrimary,
                      textAlign: 'center',
                      minWidth: 32,
                      padding: 0,
                    }}
                  />
                  <Text style={{ fontSize: 12, fontFamily: 'JetBrainsMono-Regular', color: colors.textMuted }}>%</Text>
                </View>
                <Text style={{ fontSize: 10, fontFamily: 'JetBrainsMono-Regular', color: colors.textMuted }} numberOfLines={1}>
                  {formatCurrency(Math.round((Number(monthlyIncome) || 0) * (Number(needsPct) || 0)), currencyCode)}
                </Text>
              </View>

              {/* Wants Column */}
              <View
                style={{
                  flex: 1,
                  padding: 10,
                  borderRadius: 12,
                  borderWidth: 1,
                  borderColor: colors.border,
                  backgroundColor: colors.bgCard,
                  alignItems: 'center',
                }}
              >
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5, marginBottom: 4 }}>
                  <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: '#8b5cf6' }} />
                  <Text style={{ fontSize: 11, fontFamily: 'Inter-SemiBold', fontWeight: '600', color: colors.textSecondary }}>
                    {COPY.auth.profileSetup.wantsLabel}
                  </Text>
                </View>
                <View style={{ flexDirection: 'row', alignItems: 'center', marginVertical: 4 }}>
                  <TextInput
                    value={wantsPct}
                    onChangeText={(txt) => handleAllocationChange('wants', txt)}
                    onBlur={() => handleBlur('wants')}
                    keyboardType="number-pad"
                    autoComplete="off"
                    maxLength={3}
                    style={{
                      fontSize: 16,
                      fontFamily: 'JetBrainsMono-Bold',
                      fontWeight: '700',
                      color: colors.textPrimary,
                      textAlign: 'center',
                      minWidth: 32,
                      padding: 0,
                    }}
                  />
                  <Text style={{ fontSize: 12, fontFamily: 'JetBrainsMono-Regular', color: colors.textMuted }}>%</Text>
                </View>
                <Text style={{ fontSize: 10, fontFamily: 'JetBrainsMono-Regular', color: colors.textMuted }} numberOfLines={1}>
                  {formatCurrency(Math.round((Number(monthlyIncome) || 0) * (Number(wantsPct) || 0)), currencyCode)}
                </Text>
              </View>

              {/* Savings Column */}
              <View
                style={{
                  flex: 1,
                  padding: 10,
                  borderRadius: 12,
                  borderWidth: 1,
                  borderColor: colors.border,
                  backgroundColor: colors.bgCard,
                  alignItems: 'center',
                }}
              >
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5, marginBottom: 4 }}>
                  <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: '#10b981' }} />
                  <Text style={{ fontSize: 11, fontFamily: 'Inter-SemiBold', fontWeight: '600', color: colors.textSecondary }}>
                    {COPY.auth.profileSetup.savingsLabel}
                  </Text>
                </View>
                <View style={{ flexDirection: 'row', alignItems: 'center', marginVertical: 4 }}>
                  <TextInput
                    value={savingsPct}
                    onChangeText={(txt) => handleAllocationChange('savings', txt)}
                    onBlur={() => handleBlur('savings')}
                    keyboardType="number-pad"
                    autoComplete="off"
                    maxLength={3}
                    style={{
                      fontSize: 16,
                      fontFamily: 'JetBrainsMono-Bold',
                      fontWeight: '700',
                      color: colors.textPrimary,
                      textAlign: 'center',
                      minWidth: 32,
                      padding: 0,
                    }}
                  />
                  <Text style={{ fontSize: 12, fontFamily: 'JetBrainsMono-Regular', color: colors.textMuted }}>%</Text>
                </View>
                <Text style={{ fontSize: 10, fontFamily: 'JetBrainsMono-Regular', color: colors.textMuted }} numberOfLines={1}>
                  {formatCurrency(Math.round((Number(monthlyIncome) || 0) * (Number(savingsPct) || 0)), currencyCode)}
                </Text>
              </View>
            </View>
          </View>

          {goalOptions.length > 0 && (
            <View>
              <Text style={{ color: colors.textSecondary, fontSize: 13, fontWeight: '600', fontFamily: 'Inter-SemiBold', marginBottom: 8 }}>
                {COPY.auth.profileSetup.primaryGoalLabel}
              </Text>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                {goalOptions.map((g) => {
                  const selected = primaryGoal === g.value;
                  return (
                    <Pressable
                      key={g.value}
                      onPress={() => setPrimaryGoal(g.value)}
                      style={{
                        paddingHorizontal: 12,
                        paddingVertical: 8,
                        borderRadius: 10,
                        borderWidth: 1,
                        borderColor: selected ? colors.primary : colors.border,
                        backgroundColor: selected ? colors.primaryBg : colors.bgCard,
                      }}
                    >
                      <Text style={{ fontSize: 12, fontFamily: 'Inter-SemiBold', color: selected ? colors.primaryLight : colors.textSecondary }}>
                        {g.label}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            </View>
          )}

          {employmentOptions.length > 0 && (
            <View>
              <Text style={{ color: colors.textSecondary, fontSize: 13, fontWeight: '600', fontFamily: 'Inter-SemiBold', marginBottom: 8 }}>
                {COPY.auth.profileSetup.employmentTypeLabel}
              </Text>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                {employmentOptions.map((e) => {
                  const selected = employmentType === e.value;
                  return (
                    <Pressable
                      key={e.value}
                      onPress={() => setEmploymentType(e.value)}
                      style={{
                        paddingHorizontal: 12,
                        paddingVertical: 8,
                        borderRadius: 10,
                        borderWidth: 1,
                        borderColor: selected ? colors.primary : colors.border,
                        backgroundColor: selected ? colors.primaryBg : colors.bgCard,
                      }}
                    >
                      <Text style={{ fontSize: 12, fontFamily: 'Inter-SemiBold', color: selected ? colors.primaryLight : colors.textSecondary }}>
                        {e.label}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            </View>
          )}
        </View>

        {/* Complete Setup CTA */}
        <View style={{ marginVertical: 16 }}>
          <Pressable
            onPress={handleComplete}
            disabled={!isValid}
            accessibilityRole="button"
            accessibilityLabel={canGoBack ? COPY.common.actions.saveChanges : COPY.auth.profileSetup.completeLaunchCta}
            style={{
              height: 48,
              width: '100%',
              alignItems: 'center',
              justifyContent: 'center',
              borderRadius: 12,
              backgroundColor: isValid ? colors.primary : (isDark ? '#334155' : '#cbd5e1'),
              opacity: isValid ? 1 : 0.6,
              ...Platform.select<any>({
                ios: isValid
                  ? {
                    shadowColor: colors.primary,
                    shadowOffset: { width: 0, height: 4 },
                    shadowOpacity: 0.3,
                    shadowRadius: 6,
                  }
                  : {},
                android: isValid
                  ? {
                    elevation: 4,
                  }
                  : {},
                web: isValid
                  ? {
                    boxShadow: '0 4px 12px rgba(124, 58, 237, 0.3)',
                  }
                  : {},
              }),
            }}
          >
            <Text
              style={{
                fontSize: 14,
                fontWeight: '600',
                fontFamily: 'Inter-SemiBold',
                color: isValid ? '#ffffff' : (isDark ? '#94a3b8' : '#64748b'),
              }}
            >
              {canGoBack ? COPY.common.actions.saveChanges : COPY.auth.profileSetup.completeLaunchCta}
            </Text>
          </Pressable>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
