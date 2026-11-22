import React, { useCallback, useMemo, useRef } from 'react';
import { View, StyleSheet, Text, Pressable } from 'react-native';
import BottomSheet, {
  BottomSheetBackdrop,
  BottomSheetView,
  BottomSheetBackdropProps,
} from '@gorhom/bottom-sheet';
import * as Haptics from 'expo-haptics';
import { X } from '@/components/icons';

interface NativeSheetShellProps {
  isOpen: boolean;
  onClose: () => void;
  title?: string;
  subtitle?: string;
  snapPoints?: (string | number)[];
  children: React.ReactNode;
}

export const NativeSheetShell: React.FC<NativeSheetShellProps> = ({
  isOpen,
  onClose,
  title,
  subtitle,
  snapPoints = ['65%', '92%'],
  children,
}) => {
  const bottomSheetRef = useRef<BottomSheet>(null);
  const memoizedSnapPoints = useMemo(() => snapPoints, [snapPoints]);

  const handleSheetChanges = useCallback(
    (index: number) => {
      if (index === -1) {
        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
        onClose();
      } else {
        Haptics.selectionAsync().catch(() => {});
      }
    },
    [onClose]
  );

  const renderBackdrop = useCallback(
    (props: BottomSheetBackdropProps) => (
      <BottomSheetBackdrop
        {...props}
        appearsOnIndex={0}
        disappearsOnIndex={-1}
        pressBehavior="close"
        opacity={0.65}
      />
    ),
    []
  );

  if (!isOpen) return null;

  return (
    <BottomSheet
      ref={bottomSheetRef}
      index={0}
      snapPoints={memoizedSnapPoints}
      onChange={handleSheetChanges}
      enablePanDownToClose
      backdropComponent={renderBackdrop}
      backgroundStyle={styles.sheetBackground}
      handleIndicatorStyle={styles.handleIndicator}
    >
      <BottomSheetView style={styles.contentContainer}>
        {/* Optional Header Bar */}
        {title && (
          <View className="flex-row items-center justify-between px-5 pb-3 border-b border-slate-800">
            <View className="flex-1 pr-3">
              <Text className="text-white text-base font-semibold font-sans">
                {title}
              </Text>
              {subtitle && (
                <Text className="text-slate-400 text-xs font-sans mt-0.5">
                  {subtitle}
                </Text>
              )}
            </View>
            <Pressable
              onPress={() => {
                Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
                bottomSheetRef.current?.close();
              }}
              className="size-8 rounded-full bg-slate-800 items-center justify-center active:scale-90"
              hitSlop={8}
            >
              <X size={16} color="#94a3b8" />
            </Pressable>
          </View>
        )}

        {/* Sheet Body */}
        <View className="flex-1 px-5 pt-3">
          {children}
        </View>
      </BottomSheetView>
    </BottomSheet>
  );
};

const styles = StyleSheet.create({
  sheetBackground: {
    backgroundColor: '#0f172a', // Slate-900 elevated surface
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.1)',
  },
  handleIndicator: {
    backgroundColor: '#475569', // Slate-600 pill
    width: 40,
    height: 4,
    borderRadius: 2,
    marginTop: 8,
  },
  contentContainer: {
    flex: 1,
  },
});
