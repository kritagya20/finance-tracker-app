import React from 'react';
import { View, Text, Pressable } from 'react-native';
import { ArrowLeft } from '../icons';
import { useTheme } from '../../context/ThemeContext';
import { COPY } from '@/constants/copy';

interface DrawerHeaderProps {
  title: string;
  subtitle?: string;
  onClose: () => void;
  showBack?: boolean;
  onBack?: () => void;
  action?: React.ReactNode;
}

export const DrawerHeader: React.FC<DrawerHeaderProps> = ({
  title,
  subtitle,
  showBack,
  onBack,
  action,
}) => {
  const { colors } = useTheme();

  return (
    <View
      style={{ borderBottomColor: colors.borderDivider, backgroundColor: colors.bgCard }}
      className="px-5 py-3.5 border-b flex-row items-center justify-between gap-x-2"
    >
      <View className="flex-row items-center flex-1 min-w-0 gap-x-2">
        {showBack && onBack ? (
          <Pressable
            onPress={onBack}
            style={{ backgroundColor: colors.bgCardSubtle, borderColor: colors.border }}
            className="size-8 rounded-full border items-center justify-center active:opacity-75"
            accessibilityRole="button"
            accessibilityLabel={COPY.common.actions.back}
          >
            <ArrowLeft size={16} color={colors.textPrimary} />
          </Pressable>
        ) : null}

        <View className="flex-1 min-w-0">
          <Text style={{ color: colors.textPrimary }} className="text-base font-bold font-sans tracking-tight truncate">
            {title}
          </Text>
          {subtitle ? (
            <Text style={{ color: colors.textSecondary }} className="text-xs font-sans mt-0.5" numberOfLines={1}>
              {subtitle}
            </Text>
          ) : null}
        </View>
      </View>

      <View className="flex-row items-center gap-x-2">
        {action}
      </View>
    </View>
  );
};
