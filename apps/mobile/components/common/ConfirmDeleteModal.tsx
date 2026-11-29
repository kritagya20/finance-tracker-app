import React from 'react';
import { Modal, View, Text, Pressable } from 'react-native';
import { AlertCircle } from '../icons';
import { useTheme } from '../../context/ThemeContext';

interface ConfirmDeleteModalProps {
  visible: boolean;
  title: string;
  description: string;
  confirmLabel?: string;
  onConfirm: () => void;
  onCancel: () => void;
}

export const ConfirmDeleteModal: React.FC<ConfirmDeleteModalProps> = ({
  visible,
  title,
  description,
  confirmLabel = 'Delete Permanently',
  onConfirm,
  onCancel,
}) => {
  const { colors } = useTheme();

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={onCancel}
    >
      <View className="flex-1 bg-black/75 items-center justify-center p-4">
        <View
          style={{ backgroundColor: colors.bgCard, borderColor: colors.border }}
          className="w-full max-w-sm border rounded-3xl p-6 shadow-2xl"
        >
          <View className="flex-row items-center gap-x-3.5 mb-3">
            <View className="size-11 rounded-2xl bg-rose-500/15 items-center justify-center border border-rose-500/30 flex-shrink-0">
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
              style={{ backgroundColor: colors.bgCardSubtle, borderColor: colors.borderSubtle }}
              className="flex-1 h-12 rounded-xl border items-center justify-center active:scale-95"
            >
              <Text
                style={{ color: colors.textSecondary }}
                className="text-sm font-medium font-sans"
              >
                Cancel
              </Text>
            </Pressable>

            <Pressable
              onPress={onConfirm}
              className="flex-1 h-12 rounded-xl bg-rose-500/20 border border-rose-500/40 items-center justify-center active:scale-95"
            >
              <Text className="text-rose-400 text-sm font-bold font-sans">
                {confirmLabel}
              </Text>
            </Pressable>
          </View>
        </View>
      </View>
    </Modal>
  );
};
