import React from 'react';
import { View, Text, Pressable } from 'react-native';
import { IconComponent } from '../icons';
import { useTheme } from '../../context/ThemeContext';

interface EmptyStateProps {
  icon?: IconComponent;
  title: string;
  description: string;
  badge?: string;
  actionLabel?: string;
  onAction?: () => void;
  secondaryActionLabel?: string;
  onSecondaryAction?: () => void;
}

export const EmptyState: React.FC<EmptyStateProps> = ({
  icon: Icon,
  title,
  description,
  badge,
  actionLabel,
  onAction,
  secondaryActionLabel,
  onSecondaryAction,
}) => {
  const { colors, isDark } = useTheme();

  return (
    <View
      style={{
        backgroundColor: colors.bgCard,
        borderColor: colors.border,
      }}
      className="items-center justify-center py-12 px-6 rounded-3xl border my-4 shadow-sm"
    >
      {badge ? (
        <Text
          style={{
            color: colors.primaryLight,
            backgroundColor: colors.primaryBg,
          }}
          className="text-[10px] font-bold font-mono uppercase tracking-wider px-2.5 py-1 rounded-full mb-3"
        >
          {badge}
        </Text>
      ) : null}

      {Icon ? (
        <View
          style={{
            backgroundColor: isDark ? 'rgba(30, 41, 59, 0.8)' : colors.primaryBg,
            borderColor: isDark ? 'rgba(51, 65, 85, 0.5)' : colors.primaryBorder,
          }}
          className="size-16 rounded-2xl items-center justify-center mb-4 border"
        >
          <Icon size={32} color={colors.primary} />
        </View>
      ) : null}

      <Text
        style={{ color: colors.textPrimary }}
        className="text-base font-bold font-sans text-center mb-1"
      >
        {title}
      </Text>

      <Text
        style={{ color: colors.textSecondary }}
        className="text-xs font-sans text-center leading-relaxed max-w-xs mb-6"
      >
        {description}
      </Text>

      <View className="flex-row items-center gap-x-3">
        {actionLabel && onAction ? (
          <Pressable
            onPress={onAction}
            accessibilityRole="button"
            accessibilityLabel={actionLabel}
            style={{ backgroundColor: colors.primary }}
            className="h-11 px-5 rounded-xl items-center justify-center active:scale-95 shadow-md"
          >
            <Text className="text-white text-xs font-semibold font-sans">
              {actionLabel}
            </Text>
          </Pressable>
        ) : null}

        {secondaryActionLabel && onSecondaryAction ? (
          <Pressable
            onPress={onSecondaryAction}
            accessibilityRole="button"
            accessibilityLabel={secondaryActionLabel}
            style={{
              backgroundColor: colors.bgCardSubtle,
              borderColor: colors.border,
            }}
            className="h-11 px-4 rounded-xl border items-center justify-center active:scale-95"
          >
            <Text style={{ color: colors.textSecondary }} className="text-xs font-medium font-sans">
              {secondaryActionLabel}
            </Text>
          </Pressable>
        ) : null}
      </View>
    </View>
  );
};
