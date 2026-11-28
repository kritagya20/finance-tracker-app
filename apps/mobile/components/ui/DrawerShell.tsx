import React from 'react';
import { Modal, View, Pressable, KeyboardAvoidingView, Platform, ScrollView, StyleSheet } from 'react-native';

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
        style={styles.keyboardContainer}
      >
        {/* Backdrop Scrim */}
        <Pressable
          onPress={onClose}
          style={StyleSheet.absoluteFill}
          className="bg-black/75"
        />

        {/* Bottom Sheet Container */}
        <View style={styles.sheetContainer}>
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

const styles = StyleSheet.create({
  keyboardContainer: {
    flex: 1,
    justifyContent: 'flex-end',
    alignItems: 'center',
    width: '100%',
  },
  sheetContainer: {
    width: '100%',
    maxWidth: 500,
    alignSelf: 'center',
    backgroundColor: '#0f172a', // Slate-900
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    borderTopWidth: 1,
    borderLeftWidth: 1,
    borderRightWidth: 1,
    borderColor: '#1e293b', // Slate-800
    maxHeight: '90%',
    overflow: 'hidden',
    zIndex: 50,
    ...Platform.select({
      ios: {
        shadowColor: '#000000',
        shadowOffset: { width: 0, height: -10 },
        shadowOpacity: 0.5,
        shadowRadius: 20,
      },
      android: {
        elevation: 24,
      },
      web: {
        boxShadow: '0 -10px 20px rgba(0, 0, 0, 0.5)',
      },
    }),
  },
});
