import React from 'react';
import { Text as RNText, TextProps as RNTextProps, StyleSheet, TextStyle } from 'react-native';

/**
 * Centrally Defined Fintech Typography Formula
 *
 * Senior UX Principle:
 * Font FAMILY is 100% objective and governed by a mathematical data-type formula:
 * - QUANTITATIVE / NUMERIC / TEMPORAL / CRYPTOGRAPHIC -> JetBrains Mono (Tabular numerals)
 * - QUALITATIVE / SEMANTIC / UI CHROME / NAVIGATION     -> Inter (Screen-optimized sans)
 *
 * Font BOLDNESS (Weight) is hierarchical:
 * - regular (400), medium (500), semibold (600), bold (700)
 */

export type TypographyDomain = 'quantitative' | 'qualitative';
export type TypographyWeight = 'regular' | 'medium' | 'semibold' | 'bold';

export type TypographyVariant =
  // Quantitative (JetBrains Mono)
  | 'amount-hero'      // 30-36px JetBrainsMono-Bold
  | 'amount-primary'   // 18-24px JetBrainsMono-Bold
  | 'amount-table'     // 14-16px JetBrainsMono-Bold
  | 'amount-caption'   // 12-13px JetBrainsMono-SemiBold / Medium
  | 'timestamp'        // 11-12px JetBrainsMono-Medium
  | 'percentage'       // 12-14px JetBrainsMono-Bold
  | 'code'             // 11-13px JetBrainsMono-Medium
  | 'mpin'             // 24-32px JetBrainsMono-Bold
  // Qualitative (Inter)
  | 'display'          // 24-28px Inter-Bold
  | 'heading'          // 18-22px Inter-Bold
  | 'title'            // 15-16px Inter-SemiBold
  | 'button'           // 13-14px Inter-SemiBold
  | 'chip'             // 12px Inter-SemiBold
  | 'label'            // 12-13px Inter-Medium
  | 'body'             // 13-14px Inter-Regular
  | 'caption';         // 10-11px Inter-Regular / Medium

/**
 * Centrally Defined Font Decision Formula
 * Returns the exact loaded asset string for React Native / Hermes / Fabric
 */
export function getFontFamily(
  domain: TypographyDomain,
  weight: TypographyWeight = 'regular'
): string {
  if (domain === 'quantitative') {
    switch (weight) {
      case 'medium':
        return 'JetBrainsMono-Medium';
      case 'semibold':
      case 'bold':
        return 'JetBrainsMono-Bold';
      case 'regular':
      default:
        return 'JetBrainsMono-Regular';
    }
  }

  // qualitative (Inter)
  switch (weight) {
    case 'medium':
      return 'Inter-Medium';
    case 'semibold':
      return 'Inter-SemiBold';
    case 'bold':
      return 'Inter-Bold';
    case 'regular':
    default:
      return 'Inter-Regular';
  }
}

export interface AppTextProps extends RNTextProps {
  variant?: TypographyVariant;
  domain?: TypographyDomain;
  weight?: TypographyWeight;
  color?: string;
  size?: number;
}

const VARIANT_STYLES: Record<TypographyVariant, TextStyle> = {
  'amount-hero': {
    fontFamily: 'JetBrainsMono-Bold',
    fontSize: 32,
    fontWeight: '700',
    letterSpacing: -0.5,
  },
  'amount-primary': {
    fontFamily: 'JetBrainsMono-Bold',
    fontSize: 22,
    fontWeight: '700',
    letterSpacing: -0.3,
  },
  'amount-table': {
    fontFamily: 'JetBrainsMono-Bold',
    fontSize: 16,
    fontWeight: '700',
    letterSpacing: -0.2,
  },
  'amount-caption': {
    fontFamily: 'JetBrainsMono-Medium',
    fontSize: 13,
    fontWeight: '500',
  },
  timestamp: {
    fontFamily: 'JetBrainsMono-Medium',
    fontSize: 12,
    fontWeight: '500',
    letterSpacing: 0,
  },
  percentage: {
    fontFamily: 'JetBrainsMono-Bold',
    fontSize: 13,
    fontWeight: '700',
  },
  code: {
    fontFamily: 'JetBrainsMono-Medium',
    fontSize: 12,
    fontWeight: '500',
  },
  mpin: {
    fontFamily: 'JetBrainsMono-Bold',
    fontSize: 28,
    fontWeight: '700',
    letterSpacing: 8,
  },
  display: {
    fontFamily: 'Inter-Bold',
    fontSize: 26,
    fontWeight: '700',
    letterSpacing: -0.5,
  },
  heading: {
    fontFamily: 'Inter-Bold',
    fontSize: 20,
    fontWeight: '700',
    letterSpacing: -0.3,
  },
  title: {
    fontFamily: 'Inter-SemiBold',
    fontSize: 15,
    fontWeight: '600',
    letterSpacing: -0.2,
  },
  button: {
    fontFamily: 'Inter-SemiBold',
    fontSize: 14,
    fontWeight: '600',
  },
  chip: {
    fontFamily: 'Inter-SemiBold',
    fontSize: 12,
    fontWeight: '600',
  },
  label: {
    fontFamily: 'Inter-Medium',
    fontSize: 13,
    fontWeight: '500',
  },
  body: {
    fontFamily: 'Inter-Regular',
    fontSize: 14,
    fontWeight: '400',
    lineHeight: 20,
  },
  caption: {
    fontFamily: 'Inter-Regular',
    fontSize: 11,
    fontWeight: '400',
    lineHeight: 15,
  },
};

/**
 * Standardized High-Precision Typography Component
 * Enforces the central typography formula across the mobile project.
 */
export const AppText: React.FC<AppTextProps> = ({
  variant = 'body',
  domain,
  weight,
  color,
  size,
  style,
  children,
  ...rest
}) => {
  const baseStyle = VARIANT_STYLES[variant] || VARIANT_STYLES.body;

  const overrides: TextStyle = {};
  if (domain && weight) {
    overrides.fontFamily = getFontFamily(domain, weight);
  } else if (weight) {
    // Keep family from variant, switch weight
    const isQuantitative = baseStyle.fontFamily?.startsWith('JetBrainsMono');
    overrides.fontFamily = getFontFamily(isQuantitative ? 'quantitative' : 'qualitative', weight);
  }

  if (color) overrides.color = color;
  if (size) overrides.fontSize = size;

  return (
    <RNText style={[styles.defaultText, baseStyle, overrides, style]} {...rest}>
      {children}
    </RNText>
  );
};

const styles = StyleSheet.create({
  defaultText: {
    color: '#f8fafc', // Default Slate-50 high-contrast white
  },
});

export default AppText;
