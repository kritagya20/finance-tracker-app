import React, { useState } from 'react';
import { View, Text, Modal, Pressable, TextInput, ScrollView, StyleSheet, Platform } from 'react-native';
import { CreditCard, Building2, Wallet, TrendingUp } from '../icons';
import { Account, AccountType } from '@/domain/models/types';
import { getActiveCurrencyCode, parseKeypadToPaise } from '@/domain/engine/moneyUtils';
import { useTheme } from '../../context/ThemeContext';
import { useReferenceData } from '../../context/ReferenceDataContext';
import { commonDrawerStyles } from '../ui/DrawerShell';
import { COPY } from '@/constants/copy';

interface AddAccountDrawerProps {
  visible: boolean;
  onClose: () => void;
  onAddAccount: (account: Partial<Account>) => void;
}

export const AddAccountDrawer: React.FC<AddAccountDrawerProps> = ({
  visible,
  onClose,
  onAddAccount,
}) => {
  const { colors } = useTheme();
  const { getOptions } = useReferenceData();
  const accountTypes = getOptions('account_type').filter((o) =>
    ['SAVINGS', 'CREDIT_CARD', 'CASH'].includes(o.value)
  );

  const [name, setName] = useState('');
  const [type, setType] = useState<AccountType>('SAVINGS');
  const [balanceInput, setBalanceInput] = useState('');
  const [institution, setInstitution] = useState('');
  const [mask, setMask] = useState('');
  const [error, setError] = useState('');

  const handleSubmit = () => {
    if (!name.trim()) {
      setError(COPY.profile.addAccountDrawer.validationName);
      return;
    }

    const hasInitialBalance = balanceInput.trim() !== '' && !isNaN(parseFloat(balanceInput));
    const currentBalance = hasInitialBalance ? parseKeypadToPaise(balanceInput) : 0;

    onAddAccount({
      name: name.trim(),
      type,
      currency: getActiveCurrencyCode(),
      currentBalance,
      initialBalance: hasInitialBalance ? currentBalance : undefined,
      isBalanceCalibrated: hasInitialBalance,
      lastReconciledAt: hasInitialBalance ? Date.now() : undefined,
      institutionName: institution.trim() || undefined,
      maskNumber: mask.trim() || undefined,
      isActive: true,
    });

    setName('');
    setBalanceInput('');
    setInstitution('');
    setMask('');
    setError('');
    onClose();
  };

  return (
    <Modal visible={visible} animationType="slide" transparent onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} />
        <View style={[styles.sheetContainer, { backgroundColor: colors.bgCard, borderColor: colors.border }]}>
          {/* Pull Handle */}
          <View style={{ backgroundColor: colors.borderSubtle }} className="w-9 h-1 rounded-full mx-auto my-2.5" />

          {/* Header */}
          <View style={{ borderBottomColor: colors.borderDivider }} className="px-5 py-3.5 border-b">
            <Text style={{ color: colors.textPrimary }} className="text-lg font-bold font-sans">
              {COPY.profile.addAccountDrawer.title}
            </Text>
            <Text style={{ color: colors.textSecondary }} className="text-xs font-sans mt-0.5">
              {COPY.profile.addAccountDrawer.subtitle}
            </Text>
          </View>

          <ScrollView className="flex-1 p-5 gap-y-4">
            {/* Account Type Selector */}
            <View className="gap-y-1.5">
              <Text style={{ color: colors.textSecondary }} className="text-xs font-medium font-sans">
                {COPY.profile.addAccountDrawer.typeLabel} <Text className="text-rose-500">*</Text>
              </Text>
              <View className="flex-row gap-x-2">
                {accountTypes.map((t) => {
                  const accType = t.value as AccountType;
                  const isSelected = type === accType;
                  return (
                    <Pressable
                      key={t.value}
                      onPress={() => setType(accType)}
                      style={[
                        {
                          backgroundColor: isSelected ? 'rgba(124, 58, 237, 0.2)' : colors.bgApp,
                          borderColor: isSelected ? colors.primary : colors.border,
                        },
                      ]}
                      className="flex-1 py-3 px-2 rounded-2xl border items-center justify-center gap-y-1 active:scale-95"
                    >
                      <Text
                        style={{ color: isSelected ? colors.primaryLight : colors.textSecondary }}
                        className="text-xs font-semibold font-sans"
                      >
                        {t.label}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            </View>

            {/* Account Name */}
            <View className="gap-y-1.5">
              <Text style={{ color: colors.textSecondary }} className="text-xs font-medium font-sans">
                {COPY.profile.addAccountDrawer.nameLabel} <Text className="text-rose-500">*</Text>
              </Text>
              <TextInput
                value={name}
                onChangeText={setName}
                placeholder={COPY.profile.addAccountDrawer.namePlaceholder}
                placeholderTextColor={colors.textMuted}
                autoComplete="off"
                style={[{ backgroundColor: colors.bgApp, borderColor: colors.border, color: colors.textPrimary }, Platform.select({ web: { outlineStyle: 'none' } as any })]}
                className="h-12 w-full rounded-2xl border px-4 text-sm font-medium outline-none input-bg-app"
              />
              {error ? <Text className="text-rose-500 text-xs mt-1">{error}</Text> : null}
            </View>

            {/* Initial Balance */}
            <View className="gap-y-1.5">
              <View className="flex-row items-center justify-between">
                <Text style={{ color: colors.textSecondary }} className="text-xs font-medium font-sans">
                  {COPY.profile.addAccountDrawer.balanceLabel}
                </Text>
                <Text style={{ color: colors.textMuted }} className="text-[10px] font-sans">
                  {COPY.profile.addAccountDrawer.optionalTag}
                </Text>
              </View>
              <TextInput
                value={balanceInput}
                onChangeText={setBalanceInput}
                keyboardType="numeric"
                autoComplete="off"
                placeholder={COPY.profile.addAccountDrawer.balancePlaceholder}
                placeholderTextColor={colors.textMuted}
                style={[{ backgroundColor: colors.bgApp, borderColor: colors.border, color: colors.textPrimary }, Platform.select({ web: { outlineStyle: 'none' } as any })]}
                className="h-12 w-full rounded-2xl border px-4 text-sm font-mono font-medium outline-none input-bg-app"
              />
              <Text style={{ color: colors.textMuted }} className="text-[11px] font-sans">
                {COPY.profile.addAccountDrawer.balanceHint}
              </Text>
            </View>

            {/* Bank Institution */}
            <View className="gap-y-1.5">
              <Text style={{ color: colors.textSecondary }} className="text-xs font-medium font-sans">
                {COPY.profile.addAccountDrawer.institutionLabel}
              </Text>
              <TextInput
                value={institution}
                onChangeText={setInstitution}
                placeholder={COPY.profile.addAccountDrawer.institutionPlaceholder}
                placeholderTextColor={colors.textMuted}
                autoComplete="off"
                style={[{ backgroundColor: colors.bgApp, borderColor: colors.border, color: colors.textPrimary }, Platform.select({ web: { outlineStyle: 'none' } as any })]}
                className="h-12 w-full rounded-2xl border px-4 text-sm font-medium outline-none input-bg-app"
              />
            </View>

            {/* Mask Number */}
            <View className="gap-y-1.5">
              <Text style={{ color: colors.textSecondary }} className="text-xs font-medium font-sans">
                {COPY.profile.addAccountDrawer.maskLabel}
              </Text>
              <TextInput
                value={mask}
                onChangeText={setMask}
                maxLength={4}
                keyboardType="numeric"
                autoComplete="off"
                placeholder={COPY.profile.addAccountDrawer.maskPlaceholder}
                placeholderTextColor={colors.textMuted}
                style={[{ backgroundColor: colors.bgApp, borderColor: colors.border, color: colors.textPrimary }, Platform.select({ web: { outlineStyle: 'none' } as any })]}
                className="h-12 w-full rounded-2xl border px-4 text-sm font-mono font-medium outline-none input-bg-app"
              />
            </View>

            {/* Submit CTA */}
            <Pressable
              onPress={handleSubmit}
              accessibilityRole="button"
              accessibilityLabel={COPY.profile.addAccountDrawer.createCta}
              style={{ backgroundColor: colors.primary }}
              className="h-12 w-full items-center justify-center rounded-2xl shadow-md active:scale-[0.97] mt-4"
            >
              <Text className="text-sm font-bold text-white font-sans">
                {COPY.profile.addAccountDrawer.createCta}
              </Text>
            </Pressable>
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  backdrop: commonDrawerStyles.backdrop,
  sheetContainer: {
    ...commonDrawerStyles.sheetContainer,
    height: '80%',
    flexDirection: 'column',
  },
});
