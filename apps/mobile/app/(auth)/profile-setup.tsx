import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  TextInput,
  Pressable,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
} from 'react-native';
import { useRouter } from 'expo-router';
import * as SecureStore from 'expo-secure-store';
import * as Haptics from 'expo-haptics';
import { ArrowLeft, Check } from '../../components/icons';
import { useTheme } from '../../context/ThemeContext';

export default function ProfileSetupScreen() {
  const router = useRouter();
  const { colors, isDark } = useTheme();

  const [monthlyIncome, setMonthlyIncome] = useState('85000');
  const [primaryGoal, setPrimaryGoal] = useState('EMERGENCY_FUND');
  const [employmentType, setEmploymentType] = useState('SALARIED');

  useEffect(() => {
    async function loadData() {
      try {
        const storedIncome = await SecureStore.getItemAsync('user_monthly_income');
        if (storedIncome) setMonthlyIncome(storedIncome);
        const storedGoal = await SecureStore.getItemAsync('user_primary_goal');
        if (storedGoal) setPrimaryGoal(storedGoal);
        const storedEmployment = await SecureStore.getItemAsync('user_employment_type');
        if (storedEmployment) setEmploymentType(storedEmployment);
      } catch {
        // fallback
      }
    }
    loadData();
  }, []);

  const handleComplete = async () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
    try {
      await SecureStore.setItemAsync('onboarding_completed', 'true');
      await SecureStore.setItemAsync('is_authenticated', 'true');
      await SecureStore.setItemAsync('user_monthly_income', monthlyIncome.trim() || '85000');
      await SecureStore.setItemAsync('user_primary_goal', primaryGoal);
      await SecureStore.setItemAsync('user_employment_type', employmentType);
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
            accessibilityRole="button"
            accessibilityLabel={canGoBack ? 'Save Changes' : 'Complete & Launch App'}
            style={{
              height: 48,
              width: '100%',
              alignItems: 'center',
              justifyContent: 'center',
              borderRadius: 12,
              backgroundColor: colors.primary,
              ...Platform.select({
                ios: {
                  shadowColor: colors.primary,
                  shadowOffset: { width: 0, height: 4 },
                  shadowOpacity: 0.3,
                  shadowRadius: 6,
                },
                android: {
                  elevation: 4,
                },
                web: {
                  boxShadow: '0 4px 12px rgba(124, 58, 237, 0.3)',
                },
              }),
            }}
          >
            <Text
              style={{
                fontSize: 14,
                fontWeight: '600',
                fontFamily: 'Inter-SemiBold',
                color: '#ffffff',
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
