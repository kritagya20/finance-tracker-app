import React from 'react';
import { ActivityIndicator, Modal, View, Text, Pressable, StyleSheet, Platform } from 'react-native';
import { AlertCircle } from '../icons';
import { useTheme } from '../../context/ThemeContext';
import { COPY } from '@/constants/copy';

export interface ConfirmDeleteCardProps {
  title: string;
  description: string;
  confirmLabel?: string;
  cancelLabel?: string;
  isLoading?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

export const ConfirmDeleteCard: React.FC<ConfirmDeleteCardProps> = ({
  title,
  description,
  confirmLabel = COPY.common.actions.deletePermanently,
  cancelLabel = COPY.common.actions.cancel,
  isLoading = false,
  onConfirm,
  onCancel,
}) => {
  const { colors, isDark } = useTheme();

  return (
    <View
      style={[
        styles.card,
        {
          backgroundColor: colors.bgCard,
          borderColor: colors.border,
        },
      ]}
    >
      <View className="flex-row items-center gap-x-3.5 mb-3">
        <View
          style={{
            backgroundColor: isDark ? 'rgba(244, 63, 94, 0.16)' : '#fff1f2',
            borderColor: isDark ? 'rgba(244, 63, 94, 0.35)' : '#fecdd3',
          }}
          className="size-11 rounded-2xl items-center justify-center border flex-shrink-0"
        >
          <AlertCircle size={22} color="#fb7185" />
        </View>
        <Text
          style={{ color: colors.textPrimary }}
          className="text-lg font-bold font-sans flex-1"
        >
          {title}
        </Text>
      </View>

      <Text
        style={{ color: colors.textSecondary }}
        className="text-xs font-sans leading-relaxed mb-6"
      >
        {description}
      </Text>

      <View className="flex-row items-center gap-x-3">
        <Pressable
          onPress={onCancel}
          disabled={isLoading}
          style={{ backgroundColor: colors.bgCardSubtle, borderColor: colors.borderSubtle }}
          className="flex-1 h-12 rounded-xl border items-center justify-center active:scale-95"
        >
          <Text
            style={{ color: colors.textSecondary }}
            className="text-sm font-medium font-sans"
          >
            {cancelLabel}
          </Text>
        </Pressable>

        <Pressable
          onPress={onConfirm}
          disabled={isLoading}
          style={{
            backgroundColor: '#e11d48',
            opacity: isLoading ? 0.65 : 1,
          }}
          className="flex-1 h-12 rounded-xl flex-row gap-x-2 items-center justify-center active:scale-95"
        >
          {isLoading ? <ActivityIndicator size="small" color="#ffffff" /> : null}
          <Text className="text-white text-sm font-bold font-sans">
            {isLoading ? COPY.common.actions.deleting : confirmLabel}
          </Text>
        </Pressable>
      </View>
    </View>
  );
};

interface ConfirmDeleteModalProps extends ConfirmDeleteCardProps {
  visible: boolean;
}

export const ConfirmDeleteModal: React.FC<ConfirmDeleteModalProps> = ({
  visible,
  isLoading = false,
  onCancel,
  ...cardProps
}) => {
  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      presentationStyle="overFullScreen"
      statusBarTranslucent
      onRequestClose={() => {
        if (!isLoading) onCancel();
      }}
    >
      <View style={styles.backdrop}>
        <Pressable
          style={StyleSheet.absoluteFill}
          onPress={() => {
            if (!isLoading) onCancel();
          }}
        />
        <ConfirmDeleteCard isLoading={isLoading} onCancel={onCancel} {...cardProps} />
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.78)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 16,
    zIndex: 9999,
    elevation: 24,
  },
  card: {
    width: '100%',
    maxWidth: 380,
    borderRadius: 24,
    borderWidth: 1,
    padding: 24,
    ...Platform.select({
      ios: {
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 14 },
        shadowOpacity: 0.45,
        shadowRadius: 28,
      },
      android: {
        elevation: 24,
      },
      web: {
        boxShadow: '0 24px 48px rgba(0, 0, 0, 0.45)',
      },
    }),
  },
});
