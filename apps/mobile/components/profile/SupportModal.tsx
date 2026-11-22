import React from 'react';
import { Modal, View, Text, Pressable, Linking } from 'react-native';
import { Shield, X } from '../icons';

interface SupportModalProps {
  visible: boolean;
  onClose: () => void;
}

export const SupportModal: React.FC<SupportModalProps> = ({ visible, onClose }) => {
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <View className="flex-1 bg-black/75 items-center justify-center p-4">
        <View className="w-full max-w-sm bg-slate-900 border border-slate-800 rounded-3xl p-6 shadow-2xl">
          <View className="flex-row items-center justify-between pb-3 border-b border-slate-800 mb-4">
            <View className="flex-row items-center space-x-2">
              <Shield size={22} color="#34d399" />
              <Text className="text-white text-lg font-bold font-sans">
                Help & Support
              </Text>
            </View>
            <Pressable onPress={onClose} className="size-8 rounded-full bg-slate-800 items-center justify-center">
              <X size={16} color="#94a3b8" />
            </Pressable>
          </View>

          <Text className="text-slate-400 text-xs font-sans leading-relaxed mb-6">
            For assistance with transaction logging, encryption vaults, or account management, reach out to support.
          </Text>

          <Pressable
            onPress={() => {
              Linking.openURL('mailto:support@financetracker.app');
            }}
            className="w-full h-12 rounded-xl bg-gradient-to-r from-violet-600 to-violet-500 items-center justify-center active:scale-97 mb-3"
          >
            <Text className="text-white text-sm font-bold font-sans">
              Email Customer Support
            </Text>
          </Pressable>

          <Pressable
            onPress={onClose}
            className="w-full h-12 rounded-xl bg-slate-800 border border-slate-700 items-center justify-center active:scale-95"
          >
            <Text className="text-slate-300 text-sm font-medium font-sans">
              Cancel
            </Text>
          </Pressable>
        </View>
      </View>
    </Modal>
  );
};
