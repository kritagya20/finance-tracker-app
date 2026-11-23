import React, { useState, useRef } from 'react';
import {
  View,
  Text,
  Pressable,
  Modal,
  ScrollView,
  StyleSheet,
  Dimensions,
  Platform,
} from 'react-native';
import * as Haptics from 'expo-haptics';
import { ChevronDown, Check } from '../icons';

export interface DropdownOption {
  label: string;
  value: string;
  icon?: React.ReactNode;
}

export interface DropdownProps {
  label: string;
  options: DropdownOption[];
  selectedValue?: string;
  onSelect: (value: string) => void;
  icon?: React.ReactNode;
  isActive?: boolean;
  align?: 'left' | 'right' | 'auto';
  isOpen?: boolean;
  onOpenChange?: (open: boolean) => void;
  ariaLabel?: string;
}

export const Dropdown: React.FC<DropdownProps> = ({
  label,
  options,
  selectedValue,
  onSelect,
  icon,
  isActive = false,
  align = 'right',
  isOpen: controlledIsOpen,
  onOpenChange,
  ariaLabel,
}) => {
  const [internalIsOpen, setInternalIsOpen] = useState(false);
  const isDropdownOpen = controlledIsOpen !== undefined ? controlledIsOpen : internalIsOpen;

  const setIsOpen = (open: boolean) => {
    setInternalIsOpen(open);
    onOpenChange?.(open);
  };
  const triggerRef = useRef<View>(null);
  const [coords, setCoords] = useState<{ top: number; left?: number; right?: number } | null>(null);

  const handleOpen = () => {
    Haptics.selectionAsync().catch(() => {});
    if (triggerRef.current) {
      if (Platform.OS === 'web' && (triggerRef.current as any).getBoundingClientRect) {
        const rect = (triggerRef.current as any).getBoundingClientRect();
        const screenWidth = Dimensions.get('window').width;
        const top = rect.bottom + 6;
        if (align === 'right' || (align === 'auto' && rect.left + 190 > screenWidth)) {
          const right = Math.max(12, screenWidth - rect.right);
          setCoords({ top, right });
        } else {
          const left = Math.max(12, rect.left);
          setCoords({ top, left });
        }
        setIsOpen(true);
        return;
      }

      triggerRef.current.measureInWindow((x, y, width, height) => {
        const screenWidth = Dimensions.get('window').width;
        const top = (y || 60) + (height || 36) + 6;
        if (align === 'right' || (align === 'auto' && x + 190 > screenWidth)) {
          const right = Math.max(12, screenWidth - (x + width));
          setCoords({ top, right });
        } else {
          const left = Math.max(12, x);
          setCoords({ top, left });
        }
        setIsOpen(true);
      });
    } else {
      setIsOpen(true);
    }
  };

  return (
    <>
      <View ref={triggerRef} collapsable={false}>
        <Pressable
          onPress={handleOpen}
          accessibilityRole="button"
          accessibilityLabel={ariaLabel || label}
          style={[
            styles.trigger,
            isActive && styles.triggerActive,
          ]}
          hitSlop={6}
        >
          {icon}
          <Text
            style={[
              styles.triggerText,
              isActive && styles.triggerTextActive,
            ]}
          >
            {label}
          </Text>
          <ChevronDown
            size={13}
            color={isActive ? '#a78bfa' : '#94a3b8'}
          />
        </Pressable>
      </View>

      <Modal
        visible={isDropdownOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setIsOpen(false)}
      >
        <Pressable
          style={StyleSheet.absoluteFill}
          onPress={() => setIsOpen(false)}
        >
          <View style={styles.backdrop} />
        </Pressable>

        <View
          style={[
            styles.menu,
            coords
              ? {
                  top: coords.top,
                  ...(coords.right !== undefined ? { right: coords.right } : {}),
                  ...(coords.left !== undefined ? { left: coords.left } : {}),
                }
              : { top: 64, right: 16 },
          ]}
        >
          <ScrollView
            showsVerticalScrollIndicator={false}
            style={styles.scrollView}
            contentContainerStyle={styles.scrollContent}
          >
            {options.map((opt) => {
              const isSelected = selectedValue === opt.value;
              return (
                <Pressable
                  key={opt.value}
                  onPress={() => {
                    Haptics.selectionAsync().catch(() => {});
                    onSelect(opt.value);
                    setIsOpen(false);
                  }}
                  style={[
                    styles.optionItem,
                    isSelected && styles.optionSelected,
                  ]}
                >
                  <View style={styles.optionLeft}>
                    {opt.icon}
                    <Text
                      style={[
                        styles.optionLabel,
                        isSelected && styles.optionLabelSelected,
                      ]}
                      numberOfLines={1}
                    >
                      {opt.label}
                    </Text>
                  </View>
                  {isSelected && <Check size={15} color="#8b5cf6" />}
                </Pressable>
              );
            })}
          </ScrollView>
        </View>
      </Modal>
    </>
  );
};

const styles = StyleSheet.create({
  trigger: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 20,
    backgroundColor: '#0f172a', // Slate-900
    borderWidth: 1,
    borderColor: '#1e293b', // Slate-800
  },
  triggerActive: {
    backgroundColor: 'rgba(139, 92, 246, 0.15)',
    borderColor: 'rgba(139, 92, 246, 0.4)',
  },
  triggerText: {
    fontSize: 12,
    fontWeight: '600',
    fontFamily: 'JetBrainsMono',
    color: '#94a3b8',
  },
  triggerTextActive: {
    color: '#c4b5fd',
  },
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.25)',
  },
  menu: {
    position: 'absolute',
    minWidth: 200,
    maxWidth: 240,
    borderRadius: 18,
    backgroundColor: '#0f172a', // Slate-900 elevated
    borderWidth: 1,
    borderColor: '#334155', // Slate-700
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 12 },
    shadowOpacity: 0.6,
    shadowRadius: 24,
    elevation: 30,
    overflow: 'hidden',
  },
  scrollView: {
    maxHeight: 280,
  },
  scrollContent: {
    padding: 6,
  },
  optionItem: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: 12,
    marginVertical: 1.5,
  },
  optionSelected: {
    backgroundColor: 'rgba(139, 92, 246, 0.18)',
  },
  optionLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flex: 1,
  },
  optionLabel: {
    fontSize: 13,
    fontWeight: '500',
    fontFamily: 'Inter',
    color: '#94a3b8',
  },
  optionLabelSelected: {
    color: '#f8fafc',
    fontWeight: '600',
  },
});
