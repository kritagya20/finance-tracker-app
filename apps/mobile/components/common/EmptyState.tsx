import React from 'react';
import { View, Text, Pressable } from 'react-native';
import { IconComponent } from '../icons';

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
  return (
    <View className="items-center justify-center py-12 px-6 rounded-3xl border border-slate-800 bg-slate-900/60 my-4">
      {badge ? (
        <Text className="text-[10px] font-bold font-mono uppercase tracking-wider text-violet-400 bg-violet-500/10 px-2.5 py-1 rounded-full mb-3">
          {badge}
        </Text>
      ) : null}

      {Icon ? (
        <View className="size-16 rounded-2xl bg-slate-800/80 items-center justify-center mb-4 border border-slate-700/50">
          <Icon size={32} color="#8b5cf6" />
        </View>
      ) : null}

      <Text className="text-white text-base font-bold font-sans text-center mb-1">
        {title}
      </Text>

      <Text className="text-slate-400 text-xs font-sans text-center leading-relaxed max-w-xs mb-6">
        {description}
      </Text>

      <View className="flex-row items-center gap-x-3">
        {actionLabel && onAction ? (
          <Pressable
            onPress={onAction}
            accessibilityRole="button"
            accessibilityLabel={actionLabel}
            className="h-11 px-5 rounded-xl bg-violet-600 active:bg-violet-700 items-center justify-center active:scale-95 shadow-lg shadow-violet-600/30"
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
            className="h-11 px-4 rounded-xl bg-slate-800 border border-slate-700 items-center justify-center active:scale-95"
          >
            <Text className="text-slate-300 text-xs font-medium font-sans">
              {secondaryActionLabel}
            </Text>
          </Pressable>
        ) : null}
      </View>
    </View>
  );
};
