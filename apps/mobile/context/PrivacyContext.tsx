import React, { createContext, useContext, useState, useEffect, useCallback, useMemo } from 'react';
import { getSecureItem, setSecureItem } from '@/lib/secureStorage';

interface PrivacyContextType {
  isPrivacyMode: boolean;
  hideBalances: boolean; // Alias for seamless compatibility
  togglePrivacyMode: () => Promise<void>;
  setPrivacyMode: (value: boolean) => Promise<void>;
}

const PrivacyContext = createContext<PrivacyContextType | undefined>(undefined);

const PRIVACY_STORAGE_KEY = '@hide_balances';

export const PrivacyProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [isPrivacyMode, setIsPrivacyMode] = useState<boolean>(false);

  useEffect(() => {
    let isMounted = true;
    (async () => {
      try {
        const stored = await getSecureItem(PRIVACY_STORAGE_KEY);
        if (isMounted && stored !== null) {
          setIsPrivacyMode(stored === 'true');
        }
      } catch {
        // Fallback default
      }
    })();

    return () => {
      isMounted = false;
    };
  }, []);

  const setPrivacyMode = useCallback(async (value: boolean) => {
    setIsPrivacyMode(value);
    try {
      await setSecureItem(PRIVACY_STORAGE_KEY, String(value));
    } catch (e) {
      console.warn('Failed to persist privacy mode preference:', e);
    }
  }, []);

  const togglePrivacyMode = useCallback(async () => {
    await setPrivacyMode(!isPrivacyMode);
  }, [isPrivacyMode, setPrivacyMode]);

  const value = useMemo(
    () => ({
      isPrivacyMode,
      hideBalances: isPrivacyMode,
      togglePrivacyMode,
      setPrivacyMode,
    }),
    [isPrivacyMode, togglePrivacyMode, setPrivacyMode]
  );

  return <PrivacyContext.Provider value={value}>{children}</PrivacyContext.Provider>;
};

export function usePrivacy(): PrivacyContextType {
  const context = useContext(PrivacyContext);
  if (!context) {
    throw new Error('usePrivacy must be used within a PrivacyProvider');
  }
  return context;
}
