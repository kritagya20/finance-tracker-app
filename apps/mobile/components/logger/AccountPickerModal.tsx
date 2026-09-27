import React from 'react';
import { Modal, View, Text, Pressable, ScrollView } from 'react-native';
import { CreditCard, Check, X } from '../icons';
import { Account } from '@finance-tracker/shared/domain/models/types';

interface AccountPickerModalProps {
  visible: boolean;
  onClose: () => void;
  accounts: Account[];
  selectedAccountId: string;
  onSelectAccount: (acc: Account) => void;
}

export const AccountPickerModal: React.FC<AccountPickerModalProps> = ({
  visible,
  onClose,
  accounts,
  selectedAccountId,
  onSelectAccount,
}) => {
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <View className="flex-1 bg-black/70 justify-end">
        <View className="bg-slate-900 rounded-t-3xl border-t border-slate-800 p-5 max-h-[80%]">
          <View className="flex-row items-center justify-between pb-3 border-b border-slate-800 mb-4">
            <View className="flex-row items-center space-x-2">
              <CreditCard size={20} color="#38bdf8" />
              <Text className="text-white text-lg font-bold font-sans">
                Select Payment Account
              </Text>
            </View>
            <Pressable onPress={onClose} className="size-9 rounded-full bg-slate-800 items-center justify-center">
              <X size={18} color="#94a3b8" />
            </Pressable>
          </View>

          <ScrollView showsVerticalScrollIndicator={false}>
            {accounts.map((acc) => {
              const isSelected = acc.id === selectedAccountId || acc.name === selectedAccountId;
              return (
                <Pressable
                  key={acc.id}
                  onPress={() => {
                    onSelectAccount(acc);
                    onClose();
                  }}
                  className={`flex-row items-center justify-between p-4 rounded-2xl border mb-3 active:scale-98 ${
                    isSelected
                      ? 'bg-sky-500/15 border-sky-500/40'
                      : 'bg-slate-950/60 border-slate-800'
                  }`}
                >
                  <View className="flex-row items-center space-x-3">
                    <View className="size-10 rounded-xl bg-slate-800 items-center justify-center border border-slate-700">
                      <CreditCard size={20} color="#38bdf8" />
                    </View>
                    <View>
                      <Text className="text-white text-sm font-bold font-sans">
                        {acc.name}
                      </Text>
                      <Text className="text-slate-400 text-xs font-mono mt-0.5">
                        Balance: ₹{((acc.currentBalance || 0) / 100).toLocaleString('en-IN')}
                      </Text>
                    </View>
                  </View>

                  {isSelected ? <Check size={20} color="#38bdf8" /> : null}
                </Pressable>
              );
            })}
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
};
