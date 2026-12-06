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
import { COPY } from '@/constants/copy';

export interface DropdownOption {
  label: string;
  value: string;
  icon?: React.ReactNode;
  subtitle?: string;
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
  variant?: 'capsule' | 'form';
  inline?: boolean;
}

export const Dropdown: React.FC<DropdownProps> = ({
  label,
  options,
  selectedValue,
  onSelect,
  icon,
  isActive = false,
  align = 'auto',
  isOpen: controlledIsOpen,
  onOpenChange,
  ariaLabel,
  variant = 'capsule',
  inline = false,
}) => {
  const [internalIsOpen, setInternalIsOpen] = useState(false);
  const isDropdownOpen = controlledIsOpen !== undefined ? controlledIsOpen : internalIsOpen;
  const { colors, isDark } = useTheme();

  const setIsOpen = (open: boolean) => {
    setInternalIsOpen(open);
    onOpenChange?.(open);
  };

  const handleToggle = () => {
    Haptics.selectionAsync().catch(() => { });
    setIsOpen(!isDropdownOpen);
  };

  const selectedOption = options.find((o) => o.value === selectedValue);
  const displayLabel = selectedOption ? selectedOption.label : label;
  const activeIcon = selectedOption?.icon || icon;

  const isForm = variant === 'form';

  return (
    <View style={isForm ? { width: '100%' } : undefined}>
      <TouchableOpacity
        onPress={handleToggle}
        accessibilityRole="button"
        accessibilityLabel={ariaLabel || label}
        activeOpacity={0.85}
        style={[
          isForm ? styles.formTrigger : styles.trigger,
          isForm
            ? [
                {
                  backgroundColor: colors.bgApp,
                  borderColor: isDropdownOpen ? colors.primary : colors.border,
                },
              ]
            : isActive
            ? styles.triggerActive
            : [styles.triggerInactive, { backgroundColor: colors.bgCard, borderColor: colors.border }],
        ]}
        hitSlop={6}
      >
        <View style={{ flexDirection: 'row', alignItems: 'center', flex: 1, marginRight: 8 }}>
          {activeIcon && <View style={styles.iconWrapper}>{activeIcon}</View>}
          <View style={{ flex: 1 }}>
            <Text
              style={[
                isForm ? styles.formTriggerText : styles.triggerText,
                isForm
                  ? { color: selectedOption ? colors.textPrimary : colors.textMuted }
                  : isActive
                  ? styles.triggerTextActive
                  : [styles.triggerTextInactive, { color: colors.textPrimary }],
              ]}
              numberOfLines={1}
            >
              {displayLabel}
            </Text>
            {isForm && selectedOption?.subtitle && (
              <Text style={{ color: colors.textSecondary, fontSize: 11, fontFamily: 'Inter-Regular', marginTop: 1 }} numberOfLines={1}>
                {selectedOption.subtitle}
              </Text>
            )}
          </View>
        </View>

        <View style={[styles.chevronWrapper, isDropdownOpen && { transform: [{ rotate: '180deg' }] }]}>
          <ChevronDown
            size={isForm ? 14 : 12}
            color={isActive ? '#ffffff' : colors.textSecondary}
            strokeWidth={2.4}
          />
        </View>
      </TouchableOpacity>

      {/* Inline Dropdown Options (Inside Drawers/Modals) */}
      {inline && isDropdownOpen && (
        <View
          style={[
            styles.inlineMenu,
            {
              backgroundColor: colors.bgCard,
              borderColor: colors.border,
            },
          ]}
        >
          <ScrollView
            showsVerticalScrollIndicator={true}
            style={styles.inlineScrollArea}
            contentContainerStyle={styles.scrollContent}
            nestedScrollEnabled={true}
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
                    <View style={{ flex: 1 }}>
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
                      {opt.subtitle && (
                        <Text
                          style={{
                            color: colors.textSecondary,
                            fontSize: 11,
                            fontFamily: 'Inter-Regular',
                            marginTop: 1,
                          }}
                          numberOfLines={1}
                        >
                          {opt.subtitle}
                        </Text>
                      )}
                    </View>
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
      )}

      {/* Full Sheet Modal Dropdown (Top-level Screens) */}
      {!inline && (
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
              accessibilityLabel={COPY.common.ui.dismissOptionsA11y}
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
                        <View style={{ flex: 1 }}>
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
                          {opt.subtitle && (
                            <Text
                              style={{
                                color: colors.textSecondary,
                                fontSize: 11,
                                fontFamily: 'Inter-Regular',
                                marginTop: 1,
                              }}
                              numberOfLines={1}
                            >
                              {opt.subtitle}
                            </Text>
                          )}
                        </View>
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
      )}
    </View>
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
  formTrigger: {
    width: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 14,
    borderWidth: 1,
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
  iconWrapper: {
    marginRight: 8,
    flexShrink: 0,
  },
  chevronWrapper: {
    marginLeft: 6,
    flexShrink: 0,
  },
  triggerText: {
    fontSize: 12,
    flexShrink: 0,
  },
  formTriggerText: {
    fontSize: 13,
    fontFamily: 'Inter-SemiBold',
    fontWeight: '600',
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
  inlineMenu: {
    width: '100%',
    borderRadius: 14,
    borderWidth: 1,
    marginTop: 6,
    overflow: 'hidden',
    ...Platform.select({
      ios: {
        shadowColor: '#000000',
        shadowOffset: { width: 0, height: 4 },
        shadowOpacity: 0.25,
        shadowRadius: 8,
      },
      android: {
        elevation: 6,
      },
      web: {
        boxShadow: '0 4px 12px rgba(0, 0, 0, 0.25)',
      },
    }),
  },
  inlineScrollArea: {
    maxHeight: 180,
    padding: 6,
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
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: 12,
    backgroundColor: 'transparent',
    borderWidth: 1,
    borderColor: 'transparent',
  },
  optionLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    flex: 1,
  },
  optionIcon: {
    width: 22,
    height: 22,
    alignItems: 'center',
    justifyContent: 'center',
  },
  optionLabel: {
    fontSize: 13,
    fontFamily: 'Inter-Medium',
    color: '#94a3b8',
  },
  radioIndicator: {
    width: 18,
    height: 18,
    borderRadius: 9,
    borderWidth: 2,
    borderColor: '#475569',
    alignItems: 'center',
    justifyContent: 'center',
  },
  radioDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: '#a78bfa',
  },
});
