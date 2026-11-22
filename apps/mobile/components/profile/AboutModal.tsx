import React from 'react';
import { Modal, View, Text, Pressable } from 'react-native';
import { Shield, X } from '../icons';

interface AboutModalProps {
  visible: boolean;
  onClose: () => void;
}

export const AboutModal: React.FC<AboutModalProps> = ({ visible, onClose }) => {
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <View className="flex-1 bg-black/75 items-center justify-center p-4">
        <View className="w-full max-w-sm bg-slate-900 border border-slate-800 rounded-3xl p-6 shadow-2xl">
          <View className="flex-row items-center justify-between pb-3 border-b border-slate-800 mb-4">
            <View className="flex-row items-center space-x-2">
              <Shield size={22} color="#8b5cf6" />
              <Text className="text-white text-lg font-bold font-sans">
                About Finance Tracker
              </Text>
            </View>
            <Pressable onPress={onClose} className="size-8 rounded-full bg-slate-800 items-center justify-center">
              <X size={16} color="#94a3b8" />
            </Pressable>
          </View>

          <Text className="text-slate-300 font-mono text-xs mb-2">
            Version 1.0.0 (Build 52)
          </Text>

          <Text className="text-slate-400 text-xs font-sans leading-relaxed mb-6">
            Finance Tracker App is a local-first, zero-knowledge encrypted personal finance manager built on Expo SDK 52 and React Native.
          </Text>

          <Pressable
            onPress={onClose}
            className="w-full h-12 rounded-xl bg-slate-800 border border-slate-700 items-center justify-center active:scale-95"
          >
            <Text className="text-slate-200 text-sm font-bold font-sans">
              Close
            </Text>
          </Pressable>
        </View>
      </View>
    </Modal>
  );
};
