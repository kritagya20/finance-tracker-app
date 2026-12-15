import React from 'react';
import {
  Modal,
  View,
  Pressable,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  DimensionValue,
} from 'react-native';
import { useTheme } from '../../context/ThemeContext';

interface DrawerShellProps {
  visible: boolean;
  onClose: () => void;
  onRequestClose?: () => void;
  children: React.ReactNode;
  header?: React.ReactNode;
  footer?: React.ReactNode;
  height?: DimensionValue;
}

export const DrawerShell: React.FC<DrawerShellProps> = ({
  visible,
  onClose,
  onRequestClose,
  children,
  header,
  footer,
  height,
}) => {
  const { colors } = useTheme();

  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      onRequestClose={onRequestClose || onClose}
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
        <View
          style={[
            styles.sheetContainer,
            { backgroundColor: colors.bgCard, borderColor: colors.border },
            height ? { height } : null,
          ]}
        >
          {/* Pull Handle */}
          <View style={{ backgroundColor: colors.bgCard }} className="py-2.5 items-center">
            <View style={{ backgroundColor: colors.borderSubtle }} className="w-9 h-1 rounded-full" />
          </View>

          {header}

          <ScrollView
            style={height ? { flex: 1 } : undefined}
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
            contentContainerStyle={{ padding: 20, paddingBottom: 32 }}
          >
            {children}
          </ScrollView>

          {footer ? (
            <View style={{ borderTopColor: colors.borderDivider, backgroundColor: colors.bgCard }} className="p-4 border-t">
              {footer}
            </View>
          ) : null}
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
};

export const commonDrawerStyles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.75)',
    justifyContent: 'flex-end',
    alignItems: 'center',
    width: '100%',
  },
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
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    borderTopWidth: 1,
    borderLeftWidth: 1,
    borderRightWidth: 1,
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
  handleContainer: {
    paddingVertical: 10,
    alignItems: 'center',
    width: '100%',
  },
  handle: {
    width: 36,
    height: 4,
    borderRadius: 2,
  },
});

const styles = commonDrawerStyles;
