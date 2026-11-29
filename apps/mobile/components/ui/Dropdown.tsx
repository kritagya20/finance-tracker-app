import React, { useState } from 'react';
import {
  View,
  Text,
  Pressable,
  TouchableOpacity,
  Modal,
  ScrollView,
  StyleSheet,
  Platform,
} from 'react-native';
import * as Haptics from 'expo-haptics';
import { ChevronDown, Check, X } from '../icons';
import { useTheme } from '../../context/ThemeContext';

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
  isOpen: controlledIsOpen,
  onOpenChange,
  ariaLabel,
}) => {
  const [internalIsOpen, setInternalIsOpen] = useState(false);
  const isDropdownOpen = controlledIsOpen !== undefined ? controlledIsOpen : internalIsOpen;
  const { colors, isDark } = useTheme();

  const setIsOpen = (open: boolean) => {
    setInternalIsOpen(open);
    onOpenChange?.(open);
  };

  const handleOpen = () => {
    Haptics.selectionAsync().catch(() => { });
    setIsOpen(true);
  };

  const selectedOption = options.find((o) => o.value === selectedValue);
  const displayLabel = selectedOption ? selectedOption.label : label;

  return (
    <>
      <TouchableOpacity
        onPress={handleOpen}
        accessibilityRole="button"
        accessibilityLabel={ariaLabel || label}
        activeOpacity={0.85}
        style={[
          styles.trigger,
          isActive
            ? styles.triggerActive
            : [styles.triggerInactive, { backgroundColor: colors.bgCard, borderColor: colors.border }],
        ]}
        hitSlop={6}
      >
        {icon && <View style={styles.iconWrapper}>{icon}</View>}
        <Text
          style={[
            styles.triggerText,
            isActive
              ? styles.triggerTextActive
              : [styles.triggerTextInactive, { color: colors.textPrimary }],
          ]}
          numberOfLines={1}
        >
          {displayLabel}
        </Text>
        <View style={styles.chevronWrapper}>
          <ChevronDown
            size={12}
            color={isActive ? '#ffffff' : colors.textSecondary}
            strokeWidth={2.4}
          />
        </View>
      </TouchableOpacity>

      <Modal
        visible={isDropdownOpen}
        transparent
        animationType="slide"
        onRequestClose={() => setIsOpen(false)}
      >
        <View style={[styles.backdrop, { backgroundColor: colors.modalBackdrop }]}>
          <Pressable
            style={StyleSheet.absoluteFill}
            onPress={() => setIsOpen(false)}
            accessibilityRole="button"
            accessibilityLabel="Dismiss options"
          />

          <View style={[styles.sheetContainer, { backgroundColor: colors.bgCard, borderColor: colors.border }]}>
            {/* Pull Handle */}
            <View style={[styles.handle, { backgroundColor: colors.borderSubtle || colors.border }]} />

            {/* Header */}
            <View style={[styles.sheetHeader, { borderBottomColor: colors.borderDivider || colors.border }]}>
              <Text style={[styles.sheetTitle, { color: colors.textPrimary }]}>{label}</Text>
            </View>

            {/* Options List */}
            <ScrollView
              showsVerticalScrollIndicator={true}
              style={styles.scrollArea}
              contentContainerStyle={styles.scrollContent}
              bounces={false}
            >
              {options.map((opt) => {
                const isSelected = selectedValue === opt.value;
                return (
                  <Pressable
                    key={opt.value}
                    onPress={() => {
                      Haptics.selectionAsync().catch(() => { });
                      onSelect(opt.value);
                      setIsOpen(false);
                    }}
                    style={[
                      styles.optionItem,
                      { backgroundColor: colors.bgApp, borderColor: colors.border },
                      isSelected && {
                        backgroundColor: colors.primaryBg,
                        borderColor: colors.primaryBorder,
                      },
                    ]}
                  >
                    <View style={styles.optionLeft}>
                      {opt.icon && <View style={styles.optionIcon}>{opt.icon}</View>}
                      <Text
                        style={[
                          styles.optionLabel,
                          {
                            color: isSelected
                              ? (isDark ? '#ffffff' : colors.primary)
                              : colors.textPrimary,
                            fontFamily: isSelected ? 'Inter-Bold' : 'Inter-Medium',
                          },
                        ]}
                        numberOfLines={1}
                      >
                        {opt.label}
                      </Text>
                    </View>

                    {/* Radio Indicator */}
                    <View
                      style={[
                        styles.radioIndicator,
                        { borderColor: isSelected ? colors.primary : (isDark ? '#475569' : colors.border) },
                      ]}
                    >
                      {isSelected && (
                        <View style={[styles.radioDot, { backgroundColor: colors.primary }]} />
                      )}
                    </View>
                  </Pressable>
                );
              })}
            </ScrollView>
          </View>
        </View>
      </Modal>
    </>
  );
};

const styles = StyleSheet.create({
  trigger: {
    flexDirection: 'row',
    alignItems: 'center',
    flexShrink: 0,
    flexWrap: 'nowrap',
    height: 36,
    paddingHorizontal: 13,
    borderRadius: 9999,
  },
  triggerInactive: {
    backgroundColor: 'transparent',
    borderWidth: 1,
    borderColor: '#334155',
  },
  triggerActive: {
    backgroundColor: '#7c3aed', // Solid Violet-600
    borderWidth: 1,
    borderColor: '#8b5cf6', // Violet-500
  },
  triggerPressed: {
    opacity: 0.85,
    transform: [{ scale: 0.96 }],
  },
  iconWrapper: {
    marginRight: 6,
    flexShrink: 0,
  },
  chevronWrapper: {
    marginLeft: 5,
    flexShrink: 0,
  },
  triggerText: {
    fontSize: 12,
    flexShrink: 0,
  },
  triggerTextInactive: {
    fontFamily: 'Inter-SemiBold',
    fontWeight: '600',
    color: '#cbd5e1',
  },
  triggerTextActive: {
    fontFamily: 'Inter-Bold',
    fontWeight: '700',
    color: '#ffffff',
  },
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
    maxHeight: '80%',
    backgroundColor: 'transparent',
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    borderTopWidth: 1,
    borderLeftWidth: 1,
    borderRightWidth: 1,
    borderColor: '#1e293b',
    paddingHorizontal: 20,
    paddingTop: 12,
    paddingBottom: Platform.OS === 'ios' ? 28 : 20,
    flexDirection: 'column',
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
  handle: {
    width: 36,
    height: 4,
    borderRadius: 2,
    backgroundColor: '#334155',
    alignSelf: 'center',
    marginBottom: 12,
  },
  sheetHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingBottom: 12,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(30, 41, 59, 0.8)',
  },
  sheetTitle: {
    color: '#ffffff',
    fontSize: 18,
    fontFamily: 'Inter-Bold',
    letterSpacing: -0.3,
  },
  closeBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: '#1e293b',
    alignItems: 'center',
    justifyContent: 'center',
  },
  scrollArea: {
    flexShrink: 1,
    marginVertical: 10,
  },
  scrollContent: {
    paddingVertical: 4,
    gap: 6,
  },
  optionItem: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderRadius: 16,
    backgroundColor: 'transparent',
    borderWidth: 1,
    borderColor: 'transparent',
  },
  optionSelected: {
    backgroundColor: 'rgba(124, 58, 237, 0.15)',
    borderColor: 'rgba(124, 58, 237, 0.35)',
  },
  optionLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    flex: 1,
  },
  optionIcon: {
    width: 20,
    height: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
  optionLabel: {
    fontSize: 14,
    fontFamily: 'Inter-Medium',
    color: '#94a3b8',
  },
  optionLabelSelected: {
    fontFamily: 'Inter-Bold',
  },
  radioIndicator: {
    width: 20,
    height: 20,
    borderRadius: 10,
    borderWidth: 2,
    borderColor: '#475569',
    alignItems: 'center',
    justifyContent: 'center',
  },
  radioIndicatorSelected: {
    borderColor: '#a78bfa',
  },
  radioDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: '#a78bfa',
  },
});
