import React, { useState } from 'react';
import { View, Text, Pressable, Modal, ScrollView } from 'react-native';
import { Calendar, ChevronDown, Check, X } from '../icons';
import { DatePreset } from '@finance-tracker/shared/domain/models/types';

interface DateCapsulePopoverProps {
  timeframe: DatePreset;
  label: string;
  onApply: (preset: DatePreset) => void;
}

const PRESETS: { id: DatePreset; label: string }[] = [
  { id: 'THIS_WEEK', label: 'This Week' },
  { id: 'THIS_MONTH', label: 'This Month' },
  { id: 'LAST_MONTH', label: 'Last Month' },
  { id: 'LAST_30_DAYS', label: 'Last 30 Days' },
  { id: 'LAST_90_DAYS', label: 'Last 90 Days' },
  { id: 'THIS_YEAR', label: 'This Year' },
  { id: 'ALL', label: 'All Time' },
];

export const DateCapsulePopover: React.FC<DateCapsulePopoverProps> = ({
  timeframe,
  label = 'Sep 2026',
  onApply,
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const [pendingTimeframe, setPendingTimeframe] = useState<DatePreset>(timeframe);

  const handleOpen = () => {
    setPendingTimeframe(timeframe);
    setIsOpen(true);
  };

  const handleConfirm = () => {
    onApply(pendingTimeframe);
    setIsOpen(false);
  };

  return (
    <>
      {/* Date Capsule Header Trigger Button */}
      <Pressable
        onPress={handleOpen}
        className="flex-row items-center space-x-1.5 px-3 py-1.5 rounded-full bg-violet-500/10 border border-violet-500/30 active:scale-95 shrink-0"
      >
        <Calendar size={14} color="#8b5cf6" />
        <Text className="text-violet-300 font-mono text-xs font-semibold whitespace-nowrap">
          {label}
        </Text>
        <ChevronDown size={14} color="#8b5cf6" />
      </Pressable>

      {/* Date Capsule Selection Popover Modal */}
      <Modal
        visible={isOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setIsOpen(false)}
      >
        <View className="flex-1 bg-black/70 justify-center items-center p-4">
          <View className="w-full max-w-sm rounded-3xl bg-slate-900 border border-slate-800 p-5 shadow-2xl">
            {/* Modal Header */}
            <View className="flex-row items-center justify-between pb-3 border-b border-slate-800 mb-3">
              <Text className="text-white text-base font-bold font-sans">
                Select Timeframe
              </Text>
              <Pressable
                onPress={() => setIsOpen(false)}
                className="size-8 rounded-full bg-slate-800 items-center justify-center active:scale-95"
              >
                <X size={16} color="#94a3b8" />
              </Pressable>
            </View>

            {/* Presets List */}
            <ScrollView className="max-h-72 my-1">
              {PRESETS.map((p) => {
                const isSelected = pendingTimeframe === p.id;
                return (
                  <Pressable
                    key={p.id}
                    onPress={() => setPendingTimeframe(p.id)}
                    className={`flex-row items-center justify-between p-3 rounded-xl my-1 active:bg-slate-800/60 ${
                      isSelected ? 'bg-violet-600/20 border border-violet-500/40' : 'bg-slate-950/60'
                    }`}
                  >
                    <Text
                      className={`text-sm font-sans ${
                        isSelected ? 'text-violet-300 font-bold' : 'text-slate-300'
                      }`}
                    >
                      {p.label}
                    </Text>
                    {isSelected && <Check size={16} color="#8b5cf6" />}
                  </Pressable>
                );
              })}
            </ScrollView>

            {/* Invariant: User MUST tap 'Done' button to confirm and apply filter */}
            <View className="pt-3 border-t border-slate-800 mt-2">
              <Pressable
                onPress={handleConfirm}
                className="h-12 rounded-xl bg-gradient-to-r from-violet-600 to-violet-500 items-center justify-center active:scale-[0.97]"
              >
                <Text className="text-white font-bold font-sans text-sm">
                  Done
                </Text>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>
    </>
  );
};
