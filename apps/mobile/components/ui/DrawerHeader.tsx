import React from 'react';
import { View, Text, Pressable } from 'react-native';
import { ArrowLeft, X } from '../icons';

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
  onClose,
  showBack,
  onBack,
  action,
}) => {
  return (
    <View className="px-5 py-3 border-b border-slate-800 flex-row items-center justify-between bg-slate-900">
      <View className="flex-row items-center flex-1 pr-2 min-w-0">
        {showBack && onBack ? (
          <Pressable
            onPress={onBack}
            className="size-10 rounded-full items-center justify-center mr-2 active:bg-slate-800"
            accessibilityLabel="Back"
          >
            <ArrowLeft size={20} color="#f8fafc" />
          </Pressable>
        ) : null}

        <View className="flex-1 min-w-0">
          <Text className="text-white text-base font-bold font-sans tracking-tight truncate">
            {title}
          </Text>
          {subtitle ? (
            <Text className="text-slate-400 text-xs font-sans mt-0.5">
              {subtitle}
            </Text>
          ) : null}
        </View>
      </View>

      <View className="flex-row items-center space-x-2">
        {action}
        {!showBack ? (
          <Pressable
            onPress={onClose}
            className="size-10 rounded-full items-center justify-center bg-slate-800 active:scale-95"
            accessibilityLabel="Close"
          >
            <X size={18} color="#94a3b8" />
          </Pressable>
        ) : null}
      </View>
    </View>
  );
};
