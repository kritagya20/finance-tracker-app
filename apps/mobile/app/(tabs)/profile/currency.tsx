import React, { useState, useMemo, useEffect } from 'react';
import {
  View,
  Text,
  SafeAreaView,
  ScrollView,
  Pressable,
  TextInput,
  Platform,
  StyleSheet,
} from 'react-native';
import { useRouter } from 'expo-router';
import * as Haptics from 'expo-haptics';
import { Check, Search, X } from '../../../components/icons';
import { useTheme } from '../../../context/ThemeContext';
import { useReferenceData } from '../../../context/ReferenceDataContext';
import { FinanceService } from '@/services/FinanceService';
import {
  setActiveCurrencyCode,
  setActiveNumberingSystem,
  getActiveCurrencyCode,
  getActiveNumberingSystem,
} from '@/domain/engine/moneyUtils';

type NumberingSystem = 'indian' | 'international';

export default function CurrencyScreen() {
  const router = useRouter();
  const { colors } = useTheme();
  const { currencies, getOptions } = useReferenceData();
  const numberingOptions = getOptions('numbering_system');

  const [selectedCurrency, setSelectedCurrency] = useState(() => getActiveCurrencyCode());
  const [numberingSystem, setNumberingSystem] = useState<NumberingSystem>(
    () => (getActiveNumberingSystem() as NumberingSystem) || 'indian'
  );
  const [searchQuery, setSearchQuery] = useState('');
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  useEffect(() => {
    let isMounted = true;
    (async () => {
      try {
        const profile = await FinanceService.getRepo().getProfile();
        if (!isMounted || !profile) return;
        const curr = profile.currency || getActiveCurrencyCode();
        setSelectedCurrency(curr);
        setActiveCurrencyCode(curr, profile.currencySymbol);

        const num = profile.numberingSystem;
        if (num === 'indian' || num === 'international') {
          setNumberingSystem(num);
          setActiveNumberingSystem(num);
        }
      } catch {
        // Unauthenticated or unreachable
      }
    })();

    return () => {
      isMounted = false;
    };
  }, []);

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 2500);
  };

  const filteredCurrencies = useMemo(() => {
    if (!searchQuery.trim()) return currencies;
    const q = searchQuery.toLowerCase().trim();
    return currencies.filter(
      (c) => c.code.toLowerCase().includes(q) || c.name.toLowerCase().includes(q)
    );
  }, [currencies, searchQuery]);

  const handleSelectCurrency = async (code: string) => {
    Haptics.selectionAsync().catch(() => {});
    const target = currencies.find((c) => c.code === code);
    if (target && !target.is_enabled) {
      showToast(`${target.name} (${target.code}): ${target.status_tag || 'Coming in v2.0'}`);
      return;
    }
    const sym = target?.symbol || '₹';
    setSelectedCurrency(code);
    setActiveCurrencyCode(code, sym);

    try {
      await FinanceService.getRepo().updateProfile({
        currency: code,
        currencySymbol: sym,
      });
      showToast(`Currency saved (${code} ${sym})`);
    } catch {
      showToast('Failed to save currency preference to server');
    }
  };

  const handleSelectNumbering = async (sys: NumberingSystem) => {
    Haptics.selectionAsync().catch(() => {});
    setNumberingSystem(sys);
    setActiveNumberingSystem(sys);

    try {
      await FinanceService.getRepo().updateProfile({
        numberingSystem: sys,
      });
      showToast(`Numbering set to ${sys === 'indian' ? 'Indian (Lakhs & Crores)' : 'International (Millions & Billions)'}`);
    } catch {
      showToast('Failed to save numbering format to server');
    }
  };

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.bgApp }}>
      <View style={styles.responsiveShell}>
        {/* Header Bar - Clean single-line header */}
        <View style={[styles.headerBar, { borderBottomColor: colors.borderDivider, backgroundColor: colors.bgApp }]}>
          <Text style={[styles.headerTitle, { color: colors.textPrimary }]}>
            Currency & Numbering
          </Text>
        </View>

        <ScrollView
          showsVerticalScrollIndicator={false}
          contentContainerStyle={styles.scrollContent}
          style={styles.scrollView}
        >
          {/* Section 1: Numbering & Grouping Format */}
          <View style={styles.sectionContainer}>
            <Text style={[styles.sectionTitle, { color: colors.textSecondary }]}>
              Numbering & Grouping Format
            </Text>

            <View style={[styles.cardGroup, { backgroundColor: colors.bgCard, borderColor: colors.border }]}>
              {numberingOptions.map((opt, idx) => {
                const isSelected = numberingSystem === opt.value;
                const isLast = idx === numberingOptions.length - 1;
                return (
                  <Pressable
                    key={opt.value}
                    onPress={() => handleSelectNumbering(opt.value as NumberingSystem)}
                    accessibilityRole="button"
                    accessibilityLabel={opt.label}
                    style={[
                      styles.optionRow,
                      !isLast && { borderBottomColor: colors.borderDivider, borderBottomWidth: 1 },
                      isSelected && { backgroundColor: colors.primaryBg },
                    ]}
                  >
                    <View style={styles.optionTextCol}>
                      <Text style={[styles.optionTitle, { color: colors.textPrimary }]}>
                        {opt.label}
                      </Text>
                      <Text style={[styles.optionExample, { color: colors.textSecondary }]}>
                        {opt.description}
                      </Text>
                    </View>
                    {isSelected && (
                      <View style={[styles.checkBadge, { backgroundColor: colors.primaryBg, borderColor: colors.primaryBorder }]}>
                        <Check size={14} color={colors.primaryLight} strokeWidth={2.4} />
                      </View>
                    )}
                  </Pressable>
                );
              })}
            </View>
          </View>

          {/* Section 2: Display Currency */}
          <View style={styles.sectionContainer}>
            <Text style={[styles.sectionTitle, { color: colors.textSecondary }]}>
              Display Currency
            </Text>

            {/* Controlled Search Bar */}
            <View style={[styles.searchBar, { backgroundColor: colors.bgCard, borderColor: colors.border }]}>
              <Search size={16} color={colors.textSecondary} style={styles.searchIcon} />
              <TextInput
                value={searchQuery}
                onChangeText={setSearchQuery}
                placeholder="Search currencies by name or ISO code..."
                placeholderTextColor={colors.textMuted}
                style={[styles.searchInput, { color: colors.textPrimary }]}
                clearButtonMode="while-editing"
              />
              {searchQuery.trim().length > 0 && (
                <Pressable
                  onPress={() => setSearchQuery('')}
                  style={[styles.clearBtn, { backgroundColor: colors.bgCardSubtle }]}
                  hitSlop={6}
                  accessibilityLabel="Clear search"
                >
                  <X size={13} color={colors.textSecondary} />
                </Pressable>
              )}
            </View>

            {/* Currencies Grouped Card List */}
            <View style={[styles.cardGroup, { backgroundColor: colors.bgCard, borderColor: colors.border }]}>
              {filteredCurrencies.map((c, idx) => {
                const isSelected = selectedCurrency === c.code;
                const isSupported = c.is_enabled;
                const isLast = idx === filteredCurrencies.length - 1;

                return (
                  <Pressable
                    key={c.code}
                    onPress={() => handleSelectCurrency(c.code)}
                    accessibilityRole="button"
                    accessibilityLabel={`${c.name} (${c.code})`}
                    style={[
                      styles.currencyRow,
                      !isLast && { borderBottomColor: colors.borderDivider, borderBottomWidth: 1 },
                      isSelected && { backgroundColor: colors.primaryBg },
                      !isSupported && { opacity: 0.55 },
                    ]}
                  >
                    <View style={styles.currencyLeft}>
                      <View
                        style={[
                          styles.symbolBadge,
                          {
                            backgroundColor: isSelected ? colors.primaryBg : colors.bgCardSubtle,
                            borderColor: isSelected ? colors.primaryBorder : colors.borderSubtle,
                          },
                        ]}
                      >
                        <Text
                          style={[
                            styles.symbolText,
                            { color: isSelected ? colors.primaryLight : colors.textPrimary },
                          ]}
                        >
                          {c.symbol}
                        </Text>
                      </View>
                      <View style={styles.currencyMeta}>
                        <Text style={[styles.currencyName, { color: colors.textPrimary }]}>
                          {c.name}
                        </Text>
                        <Text style={[styles.currencyCode, { color: colors.textSecondary }]}>
                          {c.code}{c.status_tag && !isSupported ? ` • ${c.status_tag}` : ''}
                        </Text>
                      </View>
                    </View>

                    {isSelected && (
                      <View style={[styles.checkBadge, { backgroundColor: colors.primaryBg, borderColor: colors.primaryBorder }]}>
                        <Check size={14} color={colors.primaryLight} strokeWidth={2.4} />
                      </View>
                    )}
                  </Pressable>
                );
              })}
            </View>
          </View>
        </ScrollView>
      </View>

      {/* Floating Toast Notification */}
      {toastMessage && (
        <View style={[styles.toastContainer, { backgroundColor: colors.bgElevated, borderColor: colors.primaryBorder }]}>
          <Text style={[styles.toastText, { color: colors.textPrimary }]}>
            {toastMessage}
          </Text>
        </View>
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  responsiveShell: {
    flex: 1,
    width: '100%',
    maxWidth: 500,
    alignSelf: 'center',
  },
  headerBar: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 14,
    borderBottomWidth: 1,
    gap: 12,
  },
  backButton: {
    width: 38,
    height: 38,
    borderRadius: 19,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    ...Platform.select({
      ios: {
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 1 },
        shadowOpacity: 0.12,
        shadowRadius: 2,
      },
      android: {
        elevation: 1,
      },
      web: {
        boxShadow: '0 1px 2px rgba(0, 0, 0, 0.1)',
      },
    }),
  },
  headerTitle: {
    fontSize: 18,
    fontFamily: 'Inter-Bold',
    fontWeight: '700',
    letterSpacing: -0.3,
  },
  scrollView: {
    flex: 1,
  },
  scrollContent: {
    padding: 16,
    paddingBottom: 40,
    gap: 20,
  },
  sectionContainer: {
    gap: 10,
  },
  sectionTitle: {
    fontSize: 11,
    fontFamily: 'Inter-Bold',
    fontWeight: '700',
    textTransform: 'uppercase',
    letterSpacing: 0.8,
    paddingHorizontal: 4,
  },
  cardGroup: {
    borderRadius: 24,
    borderWidth: 1,
    overflow: 'hidden',
    ...Platform.select({
      ios: {
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.08,
        shadowRadius: 4,
      },
      android: {
        elevation: 1,
      },
      web: {
        boxShadow: '0 2px 4px rgba(0, 0, 0, 0.06)',
      },
    }),
  },
  optionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: 16,
  },
  optionTextCol: {
    flex: 1,
    marginRight: 12,
  },
  optionTitle: {
    fontSize: 14,
    fontFamily: 'Inter-SemiBold',
    fontWeight: '600',
  },
  optionExample: {
    fontSize: 12,
    fontFamily: 'JetBrainsMono-Regular',
    marginTop: 3,
  },
  checkBadge: {
    width: 26,
    height: 26,
    borderRadius: 13,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  searchBar: {
    flexDirection: 'row',
    alignItems: 'center',
    height: 44,
    borderRadius: 9999,
    borderWidth: 1,
    paddingHorizontal: 14,
    ...Platform.select({
      ios: {
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 1 },
        shadowOpacity: 0.08,
        shadowRadius: 3,
      },
      android: {
        elevation: 1,
      },
      web: {
        boxShadow: '0 1px 3px rgba(0, 0, 0, 0.08)',
      },
    }),
  },
  searchIcon: {
    marginRight: 8,
  },
  searchInput: {
    flex: 1,
    fontSize: 13,
    fontFamily: 'Inter-Regular',
    paddingVertical: 0,
    ...Platform.select({
      web: {
        outlineStyle: 'none',
      },
    }),
  },
  clearBtn: {
    width: 22,
    height: 22,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
    marginLeft: 6,
  },
  currencyRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 14,
  },
  currencyLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
    marginRight: 12,
    gap: 12,
  },
  symbolBadge: {
    width: 40,
    height: 40,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  symbolText: {
    fontSize: 15,
    fontFamily: 'JetBrainsMono-Bold',
    fontWeight: '700',
  },
  currencyMeta: {
    flex: 1,
  },
  currencyName: {
    fontSize: 14,
    fontFamily: 'Inter-SemiBold',
    fontWeight: '600',
  },
  currencyCode: {
    fontSize: 12,
    fontFamily: 'JetBrainsMono-Regular',
    marginTop: 2,
  },
  toastContainer: {
    position: 'absolute',
    bottom: 24,
    left: 20,
    right: 20,
    alignSelf: 'center',
    maxWidth: 400,
    borderRadius: 18,
    borderWidth: 1,
    paddingHorizontal: 16,
    paddingVertical: 12,
    alignItems: 'center',
    ...Platform.select({
      ios: {
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 4 },
        shadowOpacity: 0.25,
        shadowRadius: 10,
      },
      android: {
        elevation: 8,
      },
      web: {
        boxShadow: '0 4px 12px rgba(0, 0, 0, 0.2)',
      },
    }),
  },
  toastText: {
    fontSize: 12,
    fontFamily: 'Inter-Medium',
    fontWeight: '500',
    textAlign: 'center',
  },
});
