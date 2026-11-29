import React from 'react';
import { View, Text } from 'react-native';

interface CardHeaderProps {
  title: string;
  subtitle?: string;
  action?: React.ReactNode;
}

export const CardHeader: React.FC<CardHeaderProps> = ({ title, subtitle, action }) => {
  return (
    <View className="flex-row items-center justify-between mb-3">
      <View className="flex-1 pr-2 min-w-0">
        <Text className="text-white text-base font-bold font-sans tracking-tight truncate">
          {title}
        </Text>
        {subtitle ? (
          <Text className="text-slate-400 text-xs font-sans mt-0.5">
            {subtitle}
          </Text>
        ) : null}
      </View>
      {action ? <View className="shrink-0">{action}</View> : null}
    </View>
  );
};
