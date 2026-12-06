import React, { useState } from 'react';
import { View, Text, Modal, Pressable, TextInput, ScrollView, StyleSheet, Platform } from 'react-native';
import * as Haptics from 'expo-haptics';
import { Tag, Check } from '../icons';
import { Category, CategoryType } from '@/domain/models/types';
import { useTheme } from '../../context/ThemeContext';
import { useReferenceData } from '../../context/ReferenceDataContext';
import { ActionButton } from '../ui/ActionButton';
import { useGuardedMutation } from '@/hooks/useGuardedMutation';
import { COPY } from '@/constants/copy';

interface AddCategoryDrawerProps {
  visible: boolean;
  onClose: () => void;
  onAddCategory: (
    category: Partial<Category>,
    options?: { idempotencyKey?: string }
  ) => Promise<void> | void;
}

export const AddCategoryDrawer: React.FC<AddCategoryDrawerProps> = ({
  visible,
  onClose,
  onAddCategory,
}) => {
  const { colors } = useTheme();
  const { getOptions } = useReferenceData();
  const colorPalette = getOptions('category_color_palette').map((o) => o.value);
  const classifications = getOptions('category_classification');

  const [name, setName] = useState('');
  const [isIncome, setIsIncome] = useState(false);
  const [categoryType, setCategoryType] = useState<CategoryType>('NEED');
  const [selectedColor, setSelectedColor] = useState('');
  const [error, setError] = useState('');

  const activeColor = selectedColor || colorPalette[0] || colors.primary;

  const payloadSignature = `${name.trim()}:${isIncome}:${categoryType}:${activeColor}`;

  const { execute: runSubmit, isSubmitting } = useGuardedMutation(
    async ({ idempotencyKey }) => {
      if (!name.trim()) {
        setError(COPY.profile.addCategoryDrawer.validationName);
        return;
      }

      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});

      await onAddCategory(
        {
          name: name.trim(),
          iconName: 'Tag',
          colorHex: activeColor,
          bgClass: 'bg-violet-500/10',
          textClass: 'text-violet-400',
          isIncome,
          categoryType: isIncome ? null : categoryType,
          isDefault: false,
        },
        { idempotencyKey }
      );

      setName('');
      setIsIncome(false);
      setCategoryType('NEED');
      setSelectedColor(colorPalette[0] || '');
      setError('');
      onClose();
    },
    { idempotent: true, payloadSignature }
  );

  const handleSubmit = () => {
    void runSubmit();
  };

  return (
    <Modal
      visible={visible}
      animationType="slide"
      transparent
      onRequestClose={() => {
        if (!isSubmitting) onClose();
      }}
    >
      <View style={[styles.backdrop, { backgroundColor: colors.modalBackdrop }]}>
        <Pressable
          style={StyleSheet.absoluteFill}
          onPress={() => {
            if (!isSubmitting) onClose();
          }}
        />
        <View style={[styles.sheetContainer, { backgroundColor: colors.bgCard, borderColor: colors.border }]}>
          {/* Pull Handle */}
          <View style={[styles.pullHandle, { backgroundColor: colors.borderSubtle || '#334155' }]} />

          {/* Header */}
          <View style={[styles.headerContainer, { borderBottomColor: colors.borderDivider || colors.border }]}>
            <Text style={[styles.headerTitle, { color: colors.textPrimary }]}>
              {COPY.profile.addCategoryDrawer.title}
            </Text>
            <Text style={[styles.headerSubtitle, { color: colors.textSecondary }]}>
              {COPY.profile.addCategoryDrawer.subtitle}
            </Text>
          </View>

          <ScrollView
            style={{ flex: 1 }}
            contentContainerStyle={styles.scrollContent}
            showsVerticalScrollIndicator={false}
            keyboardShouldPersistTaps="handled"
          >
            {/* Type Segment: Expense vs Income */}
            <View style={[styles.segmentContainer, { backgroundColor: colors.bgApp, borderColor: colors.border }]}>
              <Pressable
                onPress={() => {
                  Haptics.selectionAsync().catch(() => {});
                  setIsIncome(false);
                }}
                style={[
                  styles.segmentButton,
                  !isIncome && styles.segmentButtonExpenseActive,
                ]}
              >
                <Text
                  style={[
                    styles.segmentText,
                    !isIncome ? [styles.segmentTextExpenseActive, { color: colors.expense }] : { color: colors.textSecondary },
                  ]}
                >
                  {COPY.profile.addCategoryDrawer.expense}
                </Text>
              </Pressable>

              <Pressable
                onPress={() => {
                  Haptics.selectionAsync().catch(() => {});
                  setIsIncome(true);
                }}
                style={[
                  styles.segmentButton,
                  isIncome && styles.segmentButtonIncomeActive,
                ]}
              >
                <Text
                  style={[
                    styles.segmentText,
                    isIncome ? [styles.segmentTextIncomeActive, { color: colors.income }] : { color: colors.textSecondary },
                  ]}
                >
                  {COPY.profile.addCategoryDrawer.income}
                </Text>
              </Pressable>
            </View>

            {/* Category Name Input with Live Tag Color Icon */}
            <View style={styles.fieldGroup}>
              <Text style={[styles.inputLabel, { color: colors.textSecondary }]}>
                {COPY.profile.addCategoryDrawer.nameLabel} <Text style={{ color: '#f43f5e' }}>*</Text>
              </Text>

              <View
                style={[
                  styles.inputWrapper,
                  {
                    backgroundColor: colors.bgApp,
                    borderColor: error ? '#f43f5e' : colors.border,
                  },
                ]}
              >
                {/* Live Tag Icon Preview displaying selected color */}
                <View
                  style={[
                    styles.tagBadge,
                    {
                      backgroundColor: `${activeColor}1A`,
                      borderColor: `${activeColor}40`,
                    },
                  ]}
                >
                  <Tag size={18} color={activeColor} />
                </View>

                <TextInput
                  value={name}
                  onChangeText={(text) => {
                    setName(text);
                    if (text.trim()) setError('');
                  }}
                  placeholder={COPY.profile.addCategoryDrawer.namePlaceholder}
                  placeholderTextColor={colors.textMuted || '#64748b'}
                  autoComplete="off"
                  style={[styles.textInput, { color: colors.textPrimary }]}
                  className="outline-none input-bg-app"
                />
              </View>
              {error ? <Text style={styles.errorText}>{error}</Text> : null}
            </View>

            {/* Category Type (Need, Want, Saving) - Only for Expenses */}
            {!isIncome && (
              <View style={styles.fieldGroup}>
                <Text style={[styles.inputLabel, { color: colors.textSecondary }]}>
                  {COPY.profile.addCategoryDrawer.typeLabel}
                </Text>

                <View style={[styles.typeSegmentContainer, { backgroundColor: colors.bgApp, borderColor: colors.border }]}>
                  {classifications.map((cls) => {
                    const t = cls.value as CategoryType;
                    const isSelected = categoryType === t;
                    let activeBg = 'rgba(14, 165, 233, 0.15)';
                    let activeBorder = 'rgba(14, 165, 233, 0.4)';
                    let activeText = '#38bdf8';

                    if (t === 'WANT') {
                      activeBg = 'rgba(139, 92, 246, 0.15)';
                      activeBorder = 'rgba(139, 92, 246, 0.4)';
                      activeText = '#a78bfa';
                    } else if (t === 'SAVING') {
                      activeBg = 'rgba(16, 185, 129, 0.15)';
                      activeBorder = 'rgba(16, 185, 129, 0.4)';
                      activeText = '#34d399';
                    }

                    return (
                      <Pressable
                        key={cls.value}
                        onPress={() => {
                          Haptics.selectionAsync().catch(() => {});
                          setCategoryType(t);
                        }}
                        style={[
                          styles.typeSegmentBtn,
                          isSelected && {
                            backgroundColor: activeBg,
                            borderColor: activeBorder,
                            borderWidth: 1,
                          },
                        ]}
                      >
                        <Text
                          style={[
                            styles.typeSegmentText,
                            {
                              color: isSelected ? activeText : colors.textSecondary,
                              fontFamily: isSelected ? 'Inter-Bold' : 'Inter-Medium',
                            },
                          ]}
                        >
                          {cls.label}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>
              </View>
            )}

            {/* Color Palette Selector */}
            <View style={styles.colorSection}>
              <Text style={[styles.inputLabel, { color: colors.textSecondary }]}>
                {COPY.profile.addCategoryDrawer.colorLabel}
              </Text>

              <View style={styles.paletteGrid}>
                {colorPalette.map((color) => {
                  const isSelected = activeColor === color;
                  return (
                    <Pressable
                      key={color}
                      onPress={() => {
                        Haptics.selectionAsync().catch(() => {});
                        setSelectedColor(color);
                      }}
                      style={[
                        styles.colorCircle,
                        { backgroundColor: color },
                        isSelected && styles.colorCircleSelected,
                      ]}
                      accessibilityRole="button"
                      accessibilityLabel={COPY.profile.addCategoryDrawer.selectColorA11y(color)}
                    >
                      {isSelected && <Check size={14} color="#ffffff" strokeWidth={3} />}
                    </Pressable>
                  );
                })}
              </View>
            </View>
          </ScrollView>

          {/* Pinned Bottom Footer CTA */}
          <View
            style={[
              styles.footerContainer,
              {
                borderTopColor: colors.borderDivider || colors.border,
                backgroundColor: colors.bgCard,
              },
            ]}
          >
            <ActionButton
              onPress={handleSubmit}
              isLoading={isSubmitting}
              label={COPY.profile.addCategoryDrawer.createCta}
              accessibilityLabel={COPY.profile.addCategoryDrawer.createCta}
              style={{ borderRadius: 14 }}
            />
          </View>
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
    height: '75%',
    width: '100%',
    maxWidth: 500,
    alignSelf: 'center',
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    borderTopWidth: 1,
    borderLeftWidth: 1,
    borderRightWidth: 1,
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
    flexDirection: 'column',
  },
  pullHandle: {
    width: 36,
    height: 4,
    borderRadius: 2,
    alignSelf: 'center',
    marginTop: 10,
    marginBottom: 6,
  },
  headerContainer: {
    paddingHorizontal: 20,
    paddingVertical: 14,
    borderBottomWidth: 1,
  },
  headerTitle: {
    fontSize: 18,
    fontFamily: 'Inter-Bold',
    fontWeight: '700',
  },
  headerSubtitle: {
    fontSize: 12,
    fontFamily: 'Inter-Regular',
    marginTop: 2,
  },
  scrollContent: {
    padding: 20,
    gap: 20,
    paddingBottom: 24,
  },
  fieldGroup: {
    gap: 8,
  },
  colorSection: {
    gap: 12,
  },
  paletteGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
  },
  footerContainer: {
    paddingHorizontal: 20,
    paddingTop: 14,
    paddingBottom: Platform.OS === 'ios' ? 28 : 20,
    borderTopWidth: 1,
  },
  segmentContainer: {
    flexDirection: 'row',
    padding: 4,
    borderRadius: 16,
    borderWidth: 1,
  },
  segmentButton: {
    flex: 1,
    paddingVertical: 10,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  segmentButtonExpenseActive: {
    backgroundColor: 'rgba(244, 63, 94, 0.15)',
    borderWidth: 1,
    borderColor: 'rgba(244, 63, 94, 0.35)',
  },
  segmentButtonIncomeActive: {
    backgroundColor: 'rgba(52, 211, 153, 0.15)',
    borderWidth: 1,
    borderColor: 'rgba(52, 211, 153, 0.35)',
  },
  segmentText: {
    fontSize: 12,
    fontFamily: 'Inter-SemiBold',
    fontWeight: '600',
  },
  segmentTextExpenseActive: {
    color: '#fb7185',
    fontWeight: '700',
  },
  segmentTextIncomeActive: {
    color: '#34d399',
    fontWeight: '700',
  },
  inputLabel: {
    fontSize: 12,
    fontFamily: 'Inter-Medium',
    fontWeight: '500',
  },
  inputWrapper: {
    flexDirection: 'row',
    alignItems: 'center',
    height: 48,
    borderRadius: 14,
    borderWidth: 1,
    paddingHorizontal: 8,
    gap: 8,
  },
  tagBadge: {
    width: 32,
    height: 32,
    borderRadius: 10,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  textInput: {
    flex: 1,
    height: '100%',
    fontSize: 14,
    fontFamily: 'Inter-Medium',
    fontWeight: '500',
    ...Platform.select({
      web: {
        outlineStyle: 'none',
      },
    }),
  },
  errorText: {
    color: '#f43f5e',
    fontSize: 11,
    fontFamily: 'Inter-Medium',
    marginTop: 2,
  },
  colorCircle: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: 'center',
    justifyContent: 'center',
  },
  colorCircleSelected: {
    borderWidth: 2.5,
    borderColor: '#ffffff',
    transform: [{ scale: 1.1 }],
    ...Platform.select({
      ios: {
        shadowColor: '#000000',
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.35,
        shadowRadius: 3,
      },
      android: {
        elevation: 4,
      },
      web: {
        boxShadow: '0 2px 6px rgba(0, 0, 0, 0.35)',
      },
    }),
  },
  submitButton: {
    height: 48,
    width: '100%',
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 16,
    ...Platform.select({
      ios: {
        shadowColor: '#7c3aed',
        shadowOffset: { width: 0, height: 4 },
        shadowOpacity: 0.3,
        shadowRadius: 6,
      },
      android: {
        elevation: 4,
      },
      web: {
        boxShadow: '0 4px 12px rgba(124, 58, 237, 0.3)',
      },
    }),
  },
  submitButtonText: {
    fontSize: 14,
    fontFamily: 'Inter-Bold',
    fontWeight: '700',
    color: '#ffffff',
  },
  typeSegmentContainer: {
    flexDirection: 'row',
    borderRadius: 14,
    borderWidth: 1,
    padding: 3,
    gap: 4,
  },
  typeSegmentBtn: {
    flex: 1,
    paddingVertical: 10,
    paddingHorizontal: 4,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  typeSegmentText: {
    fontSize: 11,
    letterSpacing: -0.2,
  },
});
