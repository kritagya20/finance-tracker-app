import React from 'react';
import { View, ViewProps } from 'react-native';

interface CardShellProps extends ViewProps {
  children: React.ReactNode;
  className?: string;
}

export const CardShell: React.FC<CardShellProps> = ({ children, className = '', style, ...props }) => {
  return (
    <View
      className={`rounded-3xl border border-slate-800 bg-slate-900 p-4 shadow-lg ${className}`}
      style={style}
      {...props}
    >
      {children}
    </View>
  );
};
