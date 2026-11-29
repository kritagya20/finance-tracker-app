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
import { getSecureItem, setSecureItem } from '../../lib/secureStorage';
import * as Haptics from 'expo-haptics';
import { ArrowLeft, Check } from '../../components/icons';
import { useTheme } from '../../context/ThemeContext';

type AllocationField = 'needs' | 'wants' | 'savings';

export default function ProfileSetupScreen() {
  const router = useRouter();
  const { colors, isDark } = useTheme();

  const [monthlyIncome, setMonthlyIncome] = useState('85000');
  const [needsPct, setNeedsPct] = useState('50');
  const [wantsPct, setWantsPct] = useState('30');
  const [savingsPct, setSavingsPct] = useState('20');
  const [primaryGoal, setPrimaryGoal] = useState('EMERGENCY_FUND');
  const [employmentType, setEmploymentType] = useState('SALARIED');

  const touchHistoryRef = useRef<AllocationField[]>([]);
  const currentValuesRef = useRef<{ needs: string; wants: string; savings: string }>({
    needs: '50',
    wants: '30',
    savings: '20',
  });

  const totalPct = (Number(needsPct) || 0) + (Number(wantsPct) || 0) + (Number(savingsPct) || 0);
  const isValid = totalPct === 100 && !!monthlyIncome.trim() && Number(monthlyIncome) > 0;

  useEffect(() => {
    async function loadData() {
      try {
        const storedIncome = await getSecureItem('user_monthly_income');
        if (storedIncome) setMonthlyIncome(storedIncome);
        const storedNeeds = await getSecureItem('user_target_needs_pct');
        if (storedNeeds) {
          setNeedsPct(storedNeeds);
          currentValuesRef.current.needs = storedNeeds;
        }
        const storedWants = await getSecureItem('user_target_wants_pct');
        if (storedWants) {
          setWantsPct(storedWants);
          currentValuesRef.current.wants = storedWants;
        }
        const storedSavings = await getSecureItem('user_target_savings_pct');
        if (storedSavings) {
          setSavingsPct(storedSavings);
          currentValuesRef.current.savings = storedSavings;
        }
        const storedGoal = await getSecureItem('user_primary_goal');
        if (storedGoal) setPrimaryGoal(storedGoal);
        const storedEmployment = await getSecureItem('user_employment_type');
        if (storedEmployment) setEmploymentType(storedEmployment);
      } catch {
        // fallback
      }
    }
    loadData();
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
    Haptics.selectionAsync().catch(() => {});
    touchHistoryRef.current = [];
    currentValuesRef.current = { needs, wants, savings };
    setNeedsPct(needs);
    setWantsPct(wants);
    setSavingsPct(savings);
  };

  const handleComplete = async () => {
    if (totalPct !== 100) {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error).catch(() => {});
      const diff = totalPct - 100;
      const advice = diff > 0 ? `Please decrease your targets by ${diff}%.` : `Please increase your targets by ${Math.abs(diff)}%.`;
      Alert.alert(
        'Invalid Allocation Total',
        `Your Needs, Wants, and Savings targets must total exactly 100%. Currently they add up to ${totalPct}%.\n\n${advice}`
      );
      return;
    }

    if (!monthlyIncome.trim() || Number(monthlyIncome) <= 0) {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error).catch(() => {});
      Alert.alert('Invalid Monthly Income', 'Please enter a valid monthly income amount greater than 0.');
      return;
    }

    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
    try {
      await setSecureItem('onboarding_completed', 'true');
      await setSecureItem('is_authenticated', 'true');
      await setSecureItem('user_monthly_income', monthlyIncome.trim() || '85000');
      await setSecureItem('user_target_needs_pct', needsPct.trim() || '50');
      await setSecureItem('user_target_wants_pct', wantsPct.trim() || '30');
      await setSecureItem('user_target_savings_pct', savingsPct.trim() || '20');
      await setSecureItem('user_primary_goal', primaryGoal);
      await setSecureItem('user_employment_type', employmentType);
    } catch {
      // fallback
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
                Haptics.selectionAsync().catch(() => {});
                router.back();
              }}
              accessibilityRole="button"
              accessibilityLabel="Go back"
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
            Financial Baseline Setup
          </Text>
          <Text
            style={{
              color: colors.textSecondary,
              fontSize: 13,
              fontFamily: 'Inter-Regular',
              marginTop: 4,
            }}
          >
            Helps calculate your monthly budget thresholds and savings rate.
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
              Monthly Net Income (₹) <Text style={{ color: colors.expense }}>*</Text>
            </Text>
            <TextInput
              value={monthlyIncome}
              onChangeText={setMonthlyIncome}
              keyboardType="number-pad"
              placeholder="e.g. 85000"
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
              Target Allocation Limits <Text style={{ color: colors.expense }}>*</Text>
            </Text>

            {/* Quick Presets */}
            <View style={{ flexDirection: 'row', gap: 6, marginBottom: 12 }}>
              {[
                { label: '50 / 30 / 20', needs: '50', wants: '30', savings: '20' },
                { label: '60 / 20 / 20', needs: '60', wants: '20', savings: '20' },
                { label: '40 / 30 / 30', needs: '40', wants: '30', savings: '30' },
              ].map((p) => {
                const isSelected = needsPct === p.needs && wantsPct === p.wants && savingsPct === p.savings;
                return (
                  <Pressable
                    key={p.label}
                    onPress={() => handlePreset(p.needs, p.wants, p.savings)}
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
                      {p.label}
                    </Text>
                  </Pressable>
                );
              })}
            </View>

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
                    Needs
                  </Text>
                </View>
                <View style={{ flexDirection: 'row', alignItems: 'center', marginVertical: 4 }}>
                  <TextInput
                    value={needsPct}
                    onChangeText={(txt) => handleAllocationChange('needs', txt)}
                    onBlur={() => handleBlur('needs')}
                    keyboardType="number-pad"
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
                  ₹{Math.round((Number(monthlyIncome) || 0) * ((Number(needsPct) || 0) / 100)).toLocaleString('en-IN')}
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
                    Wants
                  </Text>
                </View>
                <View style={{ flexDirection: 'row', alignItems: 'center', marginVertical: 4 }}>
                  <TextInput
                    value={wantsPct}
                    onChangeText={(txt) => handleAllocationChange('wants', txt)}
                    onBlur={() => handleBlur('wants')}
                    keyboardType="number-pad"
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
                  ₹{Math.round((Number(monthlyIncome) || 0) * ((Number(wantsPct) || 0) / 100)).toLocaleString('en-IN')}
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
                    Savings
                  </Text>
                </View>
                <View style={{ flexDirection: 'row', alignItems: 'center', marginVertical: 4 }}>
                  <TextInput
                    value={savingsPct}
                    onChangeText={(txt) => handleAllocationChange('savings', txt)}
                    onBlur={() => handleBlur('savings')}
                    keyboardType="number-pad"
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
                  ₹{Math.round((Number(monthlyIncome) || 0) * ((Number(savingsPct) || 0) / 100)).toLocaleString('en-IN')}
                </Text>
              </View>
            </View>
          </View>

          {/* Primary Goal */}
          <View>
            <Text
              style={{
                color: colors.textSecondary,
                fontSize: 13,
                fontWeight: '600',
                fontFamily: 'Inter-SemiBold',
                marginBottom: 8,
              }}
            >
              Primary Financial Goal <Text style={{ color: colors.expense }}>*</Text>
            </Text>
            <View style={{ gap: 8 }}>
              {[
                { id: 'EMERGENCY_FUND', label: 'Build Emergency Reserve' },
                { id: 'SAVINGS_INVESTING', label: 'Grow Investments & Wealth' },
                { id: 'EXPENSE_CONTROL', label: 'Control Outflows & Overspending' },
                { id: 'DEBT_FREE', label: 'Clear Existing Debt & Loans' },
              ].map((g) => {
                const isSelected = primaryGoal === g.id;
                return (
                  <Pressable
                    key={g.id}
                    onPress={() => {
                      Haptics.selectionAsync().catch(() => {});
                      setPrimaryGoal(g.id);
                    }}
                    style={{
                      padding: 14,
                      borderRadius: 12,
                      borderWidth: 1,
                      borderColor: isSelected ? colors.primary : colors.border,
                      backgroundColor: isSelected ? colors.primaryBg : colors.bgCard,
                      flexDirection: 'row',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                    }}
                  >
                    <Text
                      style={{
                        fontSize: 13,
                        fontWeight: '600',
                        fontFamily: 'Inter-SemiBold',
                        color: isSelected
                          ? (isDark ? '#c4b5fd' : colors.primary)
                          : colors.textPrimary,
                      }}
                    >
                      {g.label}
                    </Text>
                    {isSelected && (
                      <Check
                        size={16}
                        color={isDark ? '#c4b5fd' : colors.primary}
                        strokeWidth={2.5}
                      />
                    )}
                  </Pressable>
                );
              })}
            </View>
          </View>

          {/* Employment Type */}
          <View>
            <Text
              style={{
                color: colors.textSecondary,
                fontSize: 13,
                fontWeight: '600',
                fontFamily: 'Inter-SemiBold',
                marginBottom: 8,
              }}
            >
              Employment Type <Text style={{ color: colors.expense }}>*</Text>
            </Text>
            <View style={{ flexDirection: 'row', gap: 8 }}>
              {[
                { id: 'SALARIED', label: 'Salaried' },
                { id: 'FREELANCE', label: 'Freelance' },
                { id: 'BUSINESS', label: 'Business' },
              ].map((e) => {
                const isSelected = employmentType === e.id;
                return (
                  <Pressable
                    key={e.id}
                    onPress={() => {
                      Haptics.selectionAsync().catch(() => {});
                      setEmploymentType(e.id);
                    }}
                    style={{
                      flex: 1,
                      paddingVertical: 12,
                      alignItems: 'center',
                      justifyContent: 'center',
                      borderRadius: 12,
                      borderWidth: 1,
                      borderColor: isSelected ? colors.primary : colors.border,
                      backgroundColor: isSelected ? colors.primaryBg : colors.bgCard,
                    }}
                  >
                    <Text
                      style={{
                        fontSize: 13,
                        fontWeight: '600',
                        fontFamily: 'Inter-SemiBold',
                        color: isSelected
                          ? (isDark ? '#c4b5fd' : colors.primary)
                          : colors.textPrimary,
                      }}
                    >
                      {e.label}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </View>
        </View>

        {/* Complete Setup CTA */}
        <View style={{ marginVertical: 16 }}>
          <Pressable
            onPress={handleComplete}
            disabled={!isValid}
            accessibilityRole="button"
            accessibilityLabel={canGoBack ? 'Save Changes' : 'Complete & Launch App'}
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
              {canGoBack ? 'Save Changes' : 'Complete & Launch App'}
            </Text>
          </Pressable>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
