import React from 'react';
import { View, Text } from 'react-native';
import { useTheme } from '../../context/ThemeContext';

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
  action,
}) => {
  const { colors } = useTheme();

  return (
    <View
      style={{ borderBottomColor: colors.borderDivider, backgroundColor: colors.bgCard }}
      className="px-5 py-3.5 border-b flex-row items-center justify-between"
    >
      <View className="flex-1 min-w-0">
        <Text style={{ color: colors.textPrimary }} className="text-base font-bold font-sans tracking-tight truncate">
          {title}
        </Text>
        {subtitle ? (
          <Text style={{ color: colors.textSecondary }} className="text-xs font-sans mt-0.5">
            {subtitle}
          </Text>
        ) : null}
      </View>

      <View className="flex-row items-center gap-x-2">
        {action}
      </View>
    </View>
  );
};
