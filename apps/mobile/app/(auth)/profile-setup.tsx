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
      className="flex-1 bg-slate-950"
    >
      <ScrollView
        contentContainerStyle={{ flexGrow: 1, justifyContent: 'space-between', padding: 24, maxWidth: 500, alignSelf: 'center', width: '100%' }}
        keyboardShouldPersistTaps="handled"
      >
        <View style={{ paddingTop: 32 }}>
          <Text style={{ color: '#ffffff', fontSize: 24, fontWeight: '700', fontFamily: 'Inter-Bold' }}>
            Financial Baseline Setup
          </Text>
          <Text style={{ color: '#94a3b8', fontSize: 13, fontFamily: 'Inter-Regular', marginTop: 4 }}>
            Helps calculate your monthly budget thresholds and savings rate.
          </Text>
        </View>

        <View style={{ marginVertical: 'auto', gap: 20 }}>
          {/* Monthly Income */}
          <View>
            <Text style={{ color: '#cbd5e1', fontSize: 13, fontWeight: '600', fontFamily: 'Inter-SemiBold', marginBottom: 6 }}>
              Monthly Net Income (₹) <Text style={{ color: '#f43f5e' }}>*</Text>
            </Text>
            <TextInput
              value={monthlyIncome}
              onChangeText={setMonthlyIncome}
              keyboardType="number-pad"
              style={{
                height: 48,
                width: '100%',
                borderRadius: 12,
                borderWidth: 1,
                borderColor: '#1e293b',
                backgroundColor: '#0f172a',
                paddingHorizontal: 16,
                fontSize: 15,
                fontFamily: 'JetBrainsMono-Bold',
                fontWeight: '700',
                color: '#ffffff',
              }}
            />
          </View>

          {/* Primary Goal */}
          <View>
            <Text style={{ color: '#cbd5e1', fontSize: 13, fontWeight: '600', fontFamily: 'Inter-SemiBold', marginBottom: 8 }}>
              Primary Financial Goal <Text style={{ color: '#f43f5e' }}>*</Text>
            </Text>
            <View style={{ gap: 8 }}>
              {[
                { id: 'EMERGENCY_FUND', label: 'Build Emergency Reserve' },
                { id: 'SAVINGS_INVESTING', label: 'Grow Investments & Wealth' },
                { id: 'EXPENSE_CONTROL', label: 'Control Outflows & Overspending' },
                { id: 'DEBT_FREE', label: 'Clear Existing Debt & Loans' },
              ].map((g) => (
                <Pressable
                  key={g.id}
                  onPress={() => setPrimaryGoal(g.id)}
                  style={{
                    padding: 14,
                    borderRadius: 12,
                    borderWidth: 1,
                    borderColor: primaryGoal === g.id ? '#8b5cf6' : '#1e293b',
                    backgroundColor: primaryGoal === g.id ? 'rgba(124, 58, 237, 0.15)' : '#0f172a',
                  }}
                >
                  <Text
                    style={{
                      fontSize: 13,
                      fontWeight: '600',
                      fontFamily: 'Inter-SemiBold',
                      color: primaryGoal === g.id ? '#c4b5fd' : '#e2e8f0',
                    }}
                  >
                    {g.label}
                  </Text>
                </Pressable>
              ))}
            </View>
          </View>

          {/* Employment Type */}
          <View>
            <Text style={{ color: '#cbd5e1', fontSize: 13, fontWeight: '600', fontFamily: 'Inter-SemiBold', marginBottom: 8 }}>
              Employment Type <Text style={{ color: '#f43f5e' }}>*</Text>
            </Text>
            <View style={{ flexDirection: 'row', gap: 8 }}>
              {[
                { id: 'SALARIED', label: 'Salaried' },
                { id: 'FREELANCE', label: 'Freelance' },
                { id: 'BUSINESS', label: 'Business' },
              ].map((e) => (
                <Pressable
                  key={e.id}
                  onPress={() => setEmploymentType(e.id)}
                  style={{
                    flex: 1,
                    paddingVertical: 12,
                    alignItems: 'center',
                    justifyContent: 'center',
                    borderRadius: 12,
                    borderWidth: 1,
                    borderColor: employmentType === e.id ? '#8b5cf6' : '#1e293b',
                    backgroundColor: employmentType === e.id ? 'rgba(124, 58, 237, 0.15)' : '#0f172a',
                  }}
                >
                  <Text
                    style={{
                      fontSize: 13,
                      fontWeight: '600',
                      fontFamily: 'Inter-SemiBold',
                      color: employmentType === e.id ? '#c4b5fd' : '#e2e8f0',
                    }}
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
            accessibilityRole="button"
            accessibilityLabel="Complete and Launch App"
            className="h-12 w-full items-center justify-center rounded-xl bg-violet-600 active:bg-violet-700 shadow-md"
          >
            <Text className="text-sm font-semibold text-white font-sans">Complete & Launch App</Text>
          </Pressable>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
