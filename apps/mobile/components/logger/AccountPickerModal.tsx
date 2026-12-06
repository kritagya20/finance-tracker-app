import React from 'react';
import { Modal, View, Text, Pressable, ScrollView, StyleSheet, Platform } from 'react-native';
import { CreditCard, Check, X } from '../icons';
import { Account } from '@/domain/models/types';
import { COPY } from '@/constants/copy';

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
      <View style={styles.backdrop}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} />

        <View style={styles.sheetContainer}>
          <View className="pb-3 border-b border-slate-800 mb-4">
            <View className="flex-row items-center gap-x-2">
              <CreditCard size={20} color="#38bdf8" />
              <Text className="text-white text-lg font-bold font-sans">
                {COPY.activity.logger.accountPicker.title}
              </Text>
            </View>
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
                  <View className="flex-row items-center gap-x-3">
                    <View className="size-10 rounded-xl bg-slate-800 items-center justify-center border border-slate-700">
                      <CreditCard size={20} color="#38bdf8" />
                    </View>
                    <View>
                      <Text className="text-white text-sm font-bold font-sans">
                        {acc.name}
                      </Text>
                      <Text className="text-slate-400 text-xs font-mono mt-0.5">
                        {acc.isBalanceCalibrated === false
                          ? COPY.activity.logger.accountPicker.trackingOutflows
                          : COPY.activity.logger.accountPicker.balancePrefix(
                              `₹${((acc.currentBalance || 0) / 100).toLocaleString('en-IN')}`
                            )}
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

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.75)',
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
    borderColor: '#1e293b',
    padding: 20,
    maxHeight: '80%',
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
