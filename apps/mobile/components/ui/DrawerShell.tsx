import React from 'react';
import { Modal, View, Pressable, KeyboardAvoidingView, Platform, ScrollView } from 'react-native';

interface DrawerShellProps {
  visible: boolean;
  onClose: () => void;
  children: React.ReactNode;
  header?: React.ReactNode;
  footer?: React.ReactNode;
}

export const DrawerShell: React.FC<DrawerShellProps> = ({
  visible,
  onClose,
  children,
  header,
  footer,
}) => {
  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      onRequestClose={onClose}
    >
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        className="flex-1 justify-end"
      >
        {/* Backdrop Scrim */}
        <Pressable
          onPress={onClose}
          className="absolute inset-0 bg-black/70"
        />

        {/* Bottom Sheet Container */}
        <View className="bg-slate-900 rounded-t-3xl border-t border-slate-800 shadow-2xl max-h-[90%] overflow-hidden z-50">
          {/* Pull Handle */}
          <View className="py-2.5 items-center bg-slate-900">
            <View className="w-9 h-1 rounded-full bg-slate-700" />
          </View>

          {header}

          <ScrollView
            showsVerticalScrollIndicator={false}
            contentContainerStyle={{ padding: 20, paddingBottom: 32 }}
          >
            {children}
          </ScrollView>

          {footer ? <View className="p-4 border-t border-slate-800 bg-slate-900">{footer}</View> : null}
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
};
