import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import {
  RefBankParser,
  RefCurrency,
  RefDropdownOption,
  ReferenceBootstrap,
  RefSupportContent,
} from '@/domain/models/types';
import { AppMetaContent, ReferenceService } from '@/services/ReferenceService';
import { hydrateCurrencyCatalog } from '@/domain/engine/moneyUtils';
import { hydrateSmsParserCatalog } from '@/domain/parsers/smsParser';
import { hydrateCsvBankSignatures } from '@/domain/parsers/csvStatementParser';
import { COPY } from '@/constants/copy';

interface ReferenceDataContextType {
  isLoading: boolean;
  error: string | null;
  bootstrap: ReferenceBootstrap;
  currencies: RefCurrency[];
  bankParsers: RefBankParser[];
  supportContent: RefSupportContent[];
  getOptions: (groupKey: string) => RefDropdownOption[];
  getFaqs: () => RefSupportContent[];
  getFeatureHighlights: () => RefSupportContent[];
  getAppMeta: () => AppMetaContent;
  refresh: () => Promise<void>;
}

const ReferenceDataContext = createContext<ReferenceDataContextType | undefined>(undefined);

const EMPTY_BOOTSTRAP: ReferenceBootstrap = {
  currencies: [],
  dropdown_options: {},
  bank_parsers: [],
  support_content: [],
};

function applyHydration(data: ReferenceBootstrap) {
  hydrateCurrencyCatalog(data.currencies);
  hydrateSmsParserCatalog(data.bank_parsers, data.support_content);
  hydrateCsvBankSignatures(data.bank_parsers);
}

export const ReferenceDataProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [bootstrap, setBootstrap] = useState<ReferenceBootstrap>(EMPTY_BOOTSTRAP);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async (forceRefresh = false) => {
    setIsLoading(true);
    setError(null);
    try {
      const data = await ReferenceService.fetchBootstrap(forceRefresh);
      applyHydration(data);
      setBootstrap(data);
    } catch (err: any) {
      setError(err?.message || COPY.errors.toast.referenceCatalogLoadFailed);
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    load(false);
  }, [load]);

  const getOptions = useCallback(
    (groupKey: string): RefDropdownOption[] => {
      return bootstrap.dropdown_options[groupKey] || [];
    },
    [bootstrap.dropdown_options]
  );

  const getFaqs = useCallback(
    () => bootstrap.support_content.filter((c) => c.content_type === 'FAQ'),
    [bootstrap.support_content]
  );

  const getFeatureHighlights = useCallback(
    () => bootstrap.support_content.filter((c) => c.content_type === 'FEATURE_HIGHLIGHT'),
    [bootstrap.support_content]
  );

  const getAppMeta = useCallback((): AppMetaContent => {
    const metaRow = bootstrap.support_content.find((c) => c.content_type === 'APP_META');
    const md = metaRow?.metadata || {};
    return {
      title: metaRow?.title || '',
      description: metaRow?.body || '',
      version: md.version || '',
      release: md.release || '',
      badge: md.badge || '',
      developerInitials: md.developerInitials || '',
      developerName: md.developerName || '',
      developerRole: md.developerRole || '',
      developerSubtitle: md.developerSubtitle || '',
      portfolioUrl: md.portfolioUrl || '',
      githubUrl: md.githubUrl || '',
      linkedinUrl: md.linkedinUrl || '',
      supportEmail: md.supportEmail || '',
    };
  }, [bootstrap.support_content]);

  const value = useMemo<ReferenceDataContextType>(
    () => ({
      isLoading,
      error,
      bootstrap,
      currencies: bootstrap.currencies,
      bankParsers: bootstrap.bank_parsers,
      supportContent: bootstrap.support_content,
      getOptions,
      getFaqs,
      getFeatureHighlights,
      getAppMeta,
      refresh: () => load(true),
    }),
    [isLoading, error, bootstrap, getOptions, getFaqs, getFeatureHighlights, getAppMeta, load]
  );

  return <ReferenceDataContext.Provider value={value}>{children}</ReferenceDataContext.Provider>;
};

export function useReferenceData(): ReferenceDataContextType {
  const ctx = useContext(ReferenceDataContext);
  if (!ctx) {
    return {
      isLoading: false,
      error: null,
      bootstrap: EMPTY_BOOTSTRAP,
      currencies: [],
      bankParsers: [],
      supportContent: [],
      getOptions: (groupKey: string) => ReferenceService.getDropdownOptions(groupKey),
      getFaqs: () => ReferenceService.getSupportContent('FAQ'),
      getFeatureHighlights: () => ReferenceService.getSupportContent('FEATURE_HIGHLIGHT'),
      getAppMeta: () => {
        const metaRow = ReferenceService.getSupportContent('APP_META')[0];
        const md = metaRow?.metadata || {};
        return {
          title: metaRow?.title || '',
          description: metaRow?.body || '',
          version: md.version || '',
          release: md.release || '',
          badge: md.badge || '',
          developerInitials: md.developerInitials || '',
          developerName: md.developerName || '',
          developerRole: md.developerRole || '',
          developerSubtitle: md.developerSubtitle || '',
          portfolioUrl: md.portfolioUrl || '',
          githubUrl: md.githubUrl || '',
          linkedinUrl: md.linkedinUrl || '',
          supportEmail: md.supportEmail || '',
        };
      },
      refresh: async () => {
        const data = await ReferenceService.fetchBootstrap(true);
        applyHydration(data);
      },
    };
  }
  return ctx;
}
