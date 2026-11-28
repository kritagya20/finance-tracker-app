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
import * as SecureStore from 'expo-secure-store';
import { ArrowLeft, Check, Search, X } from '../../../components/icons';
import { useTheme } from '../../../context/ThemeContext';
import {
  setActiveCurrencyCode,
  setActiveNumberingSystem,
  getActiveCurrencyCode,
  getActiveNumberingSystem,
} from '@/domain/engine/moneyUtils';

const CURRENCIES = [
  { code: 'INR', symbol: '₹', name: 'Indian Rupee' },
  { code: 'USD', symbol: '$', name: 'US Dollar' },
  { code: 'EUR', symbol: '€', name: 'Euro' },
  { code: 'GBP', symbol: '£', name: 'British Pound' },
  { code: 'AED', symbol: 'AED', name: 'UAE Dirham' },
  { code: 'SGD', symbol: 'S$', name: 'Singapore Dollar' },
  { code: 'CAD', symbol: 'C$', name: 'Canadian Dollar' },
  { code: 'AUD', symbol: 'A$', name: 'Australian Dollar' },
  { code: 'JPY', symbol: '¥', name: 'Japanese Yen' },
];

type NumberingSystem = 'indian' | 'international';

const STORAGE_KEY_CURRENCY = 'app_currency_code';
const STORAGE_KEY_NUMBERING = 'app_numbering_system';

export default function CurrencyScreen() {
  const router = useRouter();
  const { colors } = useTheme();

  const [selectedCurrency, setSelectedCurrency] = useState('INR');
  const [numberingSystem, setNumberingSystem] = useState<NumberingSystem>('indian');
  const [searchQuery, setSearchQuery] = useState('');
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  // Load saved preferences on mount
  useEffect(() => {
    let isMounted = true;
    (async () => {
      try {
        let savedCurr: string | null = null;
        let savedNum: string | null = null;

        if (Platform.OS === 'web') {
          savedCurr = typeof localStorage !== 'undefined' ? localStorage.getItem(STORAGE_KEY_CURRENCY) : null;
          savedNum = typeof localStorage !== 'undefined' ? localStorage.getItem(STORAGE_KEY_NUMBERING) : null;
        } else {
          savedCurr = await SecureStore.getItemAsync(STORAGE_KEY_CURRENCY);
          savedNum = await SecureStore.getItemAsync(STORAGE_KEY_NUMBERING);
        }

        if (isMounted) {
          if (savedCurr) {
            setSelectedCurrency(savedCurr);
            setActiveCurrencyCode(savedCurr);
          } else {
            setSelectedCurrency(getActiveCurrencyCode());
          }

          if (savedNum === 'indian' || savedNum === 'international') {
            setNumberingSystem(savedNum as NumberingSystem);
            setActiveNumberingSystem(savedNum);
          } else {
            const active = getActiveNumberingSystem();
            if (active === 'indian' || active === 'international') {
              setNumberingSystem(active as NumberingSystem);
            }
          }
        }
      } catch {
        // Fallback to active in-memory defaults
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
    if (!searchQuery.trim()) return CURRENCIES;
    const q = searchQuery.toLowerCase().trim();
    return CURRENCIES.filter(
      (c) => c.code.toLowerCase().includes(q) || c.name.toLowerCase().includes(q)
    );
  }, [searchQuery]);

  const handleSelectCurrency = async (code: string) => {
    Haptics.selectionAsync().catch(() => {});
    setSelectedCurrency(code);
    setActiveCurrencyCode(code);

    try {
      if (Platform.OS === 'web') {
        if (typeof localStorage !== 'undefined') localStorage.setItem(STORAGE_KEY_CURRENCY, code);
      } else {
        await SecureStore.setItemAsync(STORAGE_KEY_CURRENCY, code);
      }
    } catch {
      // Storage fallback
    }

    const item = CURRENCIES.find((c) => c.code === code);
    showToast(`Currency updated to ${item?.name || code} (${item?.symbol})`);
  };

  const handleSelectNumbering = async (sys: NumberingSystem) => {
    Haptics.selectionAsync().catch(() => {});
    setNumberingSystem(sys);
    setActiveNumberingSystem(sys);

    try {
      if (Platform.OS === 'web') {
        if (typeof localStorage !== 'undefined') localStorage.setItem(STORAGE_KEY_NUMBERING, sys);
      } else {
        await SecureStore.setItemAsync(STORAGE_KEY_NUMBERING, sys);
      }
    } catch {
      // Storage fallback
    }

    showToast(`Numbering set to ${sys === 'indian' ? 'Indian (Lakhs & Crores)' : 'International (Millions & Billions)'}`);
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
              {/* Indian System */}
              <Pressable
                onPress={() => handleSelectNumbering('indian')}
                accessibilityRole="button"
                accessibilityLabel="Indian System (Lakhs & Crores)"
                style={[
                  styles.optionRow,
                  { borderBottomColor: colors.borderDivider, borderBottomWidth: 1 },
                  numberingSystem === 'indian' && { backgroundColor: colors.primaryBg },
                ]}
              >
                <View style={styles.optionTextCol}>
                  <Text style={[styles.optionTitle, { color: colors.textPrimary }]}>
                    Indian System (Lakhs & Crores)
                  </Text>
                  <Text style={[styles.optionExample, { color: colors.textSecondary }]}>
                    Example: ₹ 1,42,850.00
                  </Text>
                </View>
                {numberingSystem === 'indian' && (
                  <View style={[styles.checkBadge, { backgroundColor: colors.primaryBg, borderColor: colors.primaryBorder }]}>
                    <Check size={14} color={colors.primaryLight} strokeWidth={2.4} />
                  </View>
                )}
              </Pressable>

              {/* International System */}
              <Pressable
                onPress={() => handleSelectNumbering('international')}
                accessibilityRole="button"
                accessibilityLabel="International System (Millions & Billions)"
                style={[
                  styles.optionRow,
                  numberingSystem === 'international' && { backgroundColor: colors.primaryBg },
                ]}
              >
                <View style={styles.optionTextCol}>
                  <Text style={[styles.optionTitle, { color: colors.textPrimary }]}>
                    International System (Millions & Billions)
                  </Text>
                  <Text style={[styles.optionExample, { color: colors.textSecondary }]}>
                    Example: ₹ 142,850.00
                  </Text>
                </View>
                {numberingSystem === 'international' && (
                  <View style={[styles.checkBadge, { backgroundColor: colors.primaryBg, borderColor: colors.primaryBorder }]}>
                    <Check size={14} color={colors.primaryLight} strokeWidth={2.4} />
                  </View>
                )}
              </Pressable>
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
                          ISO Code: {c.code}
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
