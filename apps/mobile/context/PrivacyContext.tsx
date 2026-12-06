import React, { createContext, useContext, useState, useEffect, useCallback, useMemo } from 'react';
import { apiClient, AUTH_ACCESS_TOKEN_KEY } from '@/lib/apiClient';
import { getSecureItem } from '@/lib/secureStorage';

interface PrivacyContextType {
  isPrivacyMode: boolean;
  hideBalances: boolean;
  togglePrivacyMode: () => Promise<void>;
  setPrivacyMode: (value: boolean) => Promise<void>;
  syncFromBackend: () => Promise<void>;
  applyServerPrivacy: (value?: boolean) => void;
}

const PrivacyContext = createContext<PrivacyContextType | undefined>(undefined);

export const PrivacyProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [isPrivacyMode, setIsPrivacyMode] = useState<boolean>(false);

  const applyServerPrivacy = useCallback((value?: boolean) => {
    if (typeof value === 'boolean') {
      setIsPrivacyMode(value);
    }
  }, []);

  const syncFromBackend = useCallback(async () => {
    try {
      const token = await getSecureItem(AUTH_ACCESS_TOKEN_KEY);
      if (!token) return;
      const profile = await apiClient.request<{ privacy_hide_balances?: boolean }>('/api/v1/profile');
      if (typeof profile?.privacy_hide_balances === 'boolean') {
        setIsPrivacyMode(profile.privacy_hide_balances);
      }
    } catch {
      // Keep default when unauthenticated or unreachable
    }
  }, []);

  useEffect(() => {
    syncFromBackend();
  }, [syncFromBackend]);

  const setPrivacyMode = useCallback(async (value: boolean) => {
    setIsPrivacyMode(value);
    try {
      const token = await getSecureItem(AUTH_ACCESS_TOKEN_KEY);
      if (token) {
        await apiClient.request('/api/v1/profile', {
          method: 'PUT',
          body: { privacy_hide_balances: value },
        });
      }
    } catch (e) {
      console.warn('Failed to persist privacy mode preference to backend:', e);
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
      syncFromBackend,
      applyServerPrivacy,
    }),
    [isPrivacyMode, togglePrivacyMode, setPrivacyMode, syncFromBackend, applyServerPrivacy]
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
