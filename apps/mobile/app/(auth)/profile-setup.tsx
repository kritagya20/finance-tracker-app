import React, { useState } from 'react';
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

export default function ProfileSetupScreen() {
  const router = useRouter();
  const [monthlyIncome, setMonthlyIncome] = useState('85000');
  const [primaryGoal, setPrimaryGoal] = useState('EMERGENCY_FUND');
  const [employmentType, setEmploymentType] = useState('SALARIED');

  const handleComplete = async () => {
    try {
      await SecureStore.setItemAsync('onboarding_completed', 'true');
      await SecureStore.setItemAsync('is_authenticated', 'true');
    } catch {
      // fallback
    }

    router.replace('/(tabs)');
  };

  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      className="flex-1 bg-theme-app"
    >
      <ScrollView
        contentContainerStyle={{ flexGrow: 1, justifyContent: 'space-between', padding: 24 }}
        keyboardShouldPersistTaps="handled"
      >
        <View className="pt-8">
          <Text className="text-2xl font-bold text-theme-primary">
            Financial Baseline Setup
          </Text>
          <Text className="text-xs text-theme-muted mt-1">
            Helps calculate your monthly budget thresholds and savings rate.
          </Text>
        </View>

        <View className="my-auto space-y-5">
          {/* Monthly Income */}
          <View className="space-y-1.5">
            <Text className="text-xs font-medium text-theme-secondary">
              Monthly Net Income (₹) <Text className="text-rose-500">*</Text>
            </Text>
            <TextInput
              value={monthlyIncome}
              onChangeText={setMonthlyIncome}
              keyboardType="number-pad"
              className="h-12 w-full rounded-xl border border-theme-border/60 bg-theme-input px-4 text-sm font-mono font-semibold text-theme-primary"
            />
          </View>

          {/* Primary Goal */}
          <View className="space-y-2">
            <Text className="text-xs font-medium text-theme-secondary">
              Primary Financial Goal <Text className="text-rose-500">*</Text>
            </Text>
            <View className="space-y-2">
              {[
                { id: 'EMERGENCY_FUND', label: 'Build Emergency Reserve' },
                { id: 'SAVINGS_INVESTING', label: 'Grow Investments & Wealth' },
                { id: 'EXPENSE_CONTROL', label: 'Control Outflows & Overspending' },
                { id: 'DEBT_FREE', label: 'Clear Existing Debt & Loans' },
              ].map((g) => (
                <Pressable
                  key={g.id}
                  onPress={() => setPrimaryGoal(g.id)}
                  className={`p-3.5 rounded-xl border ${
                    primaryGoal === g.id
                      ? 'border-violet-500 bg-violet-500/10'
                      : 'border-theme-border/60 bg-theme-card'
                  }`}
                >
                  <Text
                    className={`text-xs font-semibold ${
                      primaryGoal === g.id ? 'text-violet-600 dark:text-violet-400' : 'text-theme-primary'
                    }`}
                  >
                    {g.label}
                  </Text>
                </Pressable>
              ))}
            </View>
          </View>

          {/* Employment Type */}
          <View className="space-y-2">
            <Text className="text-xs font-medium text-theme-secondary">
              Employment Type <Text className="text-rose-500">*</Text>
            </Text>
            <View className="flex flex-row space-x-2">
              {[
                { id: 'SALARIED', label: 'Salaried' },
                { id: 'FREELANCE', label: 'Freelance' },
                { id: 'BUSINESS', label: 'Business' },
              ].map((e) => (
                <Pressable
                  key={e.id}
                  onPress={() => setEmploymentType(e.id)}
                  className={`flex-1 py-2.5 items-center justify-center rounded-xl border ${
                    employmentType === e.id
                      ? 'border-violet-500 bg-violet-500/10'
                      : 'border-theme-border/60 bg-theme-card'
                  }`}
                >
                  <Text
                    className={`text-xs font-semibold ${
                      employmentType === e.id ? 'text-violet-600 dark:text-violet-400' : 'text-theme-primary'
                    }`}
                  >
                    {e.label}
                  </Text>
                </Pressable>
              ))}
            </View>
          </View>
        </View>

        {/* Complete Setup CTA */}
        <View className="my-4">
          <Pressable
            onPress={handleComplete}
            className="h-12 w-full items-center justify-center rounded-xl bg-gradient-to-r from-violet-600 to-violet-500 shadow-md"
          >
            <Text className="text-sm font-semibold text-white">Complete & Launch App</Text>
          </Pressable>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
