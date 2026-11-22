import React from 'react';
import { Modal, View, Text, Pressable } from 'react-native';
import { AlertCircle } from '../icons';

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
  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={onCancel}
    >
      <View className="flex-1 bg-black/75 items-center justify-center p-4">
        <View className="w-full max-w-sm bg-slate-900 border border-slate-800 rounded-3xl p-6 shadow-2xl">
          <View className="size-12 rounded-2xl bg-rose-500/15 items-center justify-center mb-4 border border-rose-500/30">
            <AlertCircle size={26} color="#fb7185" />
          </View>

          <Text className="text-white text-lg font-bold font-sans mb-1">
            {title}
          </Text>

          <Text className="text-slate-400 text-xs font-sans leading-relaxed mb-6">
            {description}
          </Text>

          <View className="flex-row items-center space-x-3">
            <Pressable
              onPress={onCancel}
              className="flex-1 h-12 rounded-xl bg-slate-800 border border-slate-700 items-center justify-center active:scale-95"
            >
              <Text className="text-slate-300 text-sm font-medium font-sans">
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
