import { apiClient } from '@/lib/apiClient';
import {
  RefBankParser,
  RefCurrency,
  RefDropdownOption,
  ReferenceBootstrap,
  RefSupportContent,
} from '@/domain/models/types';

export interface AppMetaContent {
  title: string;
  description: string;
  version: string;
  release: string;
  badge: string;
  developerInitials: string;
  developerName: string;
  developerRole: string;
  developerSubtitle: string;
  portfolioUrl: string;
  githubUrl: string;
  linkedinUrl: string;
  supportEmail: string;
}

const EMPTY_BOOTSTRAP: ReferenceBootstrap = {
  currencies: [],
  dropdown_options: {},
  bank_parsers: [],
  support_content: [],
};

class ReferenceServiceManager {
  private cached: ReferenceBootstrap | null = null;
  private inflight: Promise<ReferenceBootstrap> | null = null;

  public async fetchBootstrap(forceRefresh = false): Promise<ReferenceBootstrap> {
    if (!forceRefresh && this.cached) {
      return this.cached;
    }
    if (!forceRefresh && this.inflight) {
      return this.inflight;
    }

    this.inflight = apiClient
      .request<ReferenceBootstrap>('/api/v1/reference/bootstrap', {
        skipAuth: true,
        skipRefresh: true,
      })
      .then((res) => {
        const normalized: ReferenceBootstrap = {
          currencies: Array.isArray(res?.currencies) ? res.currencies : [],
          dropdown_options:
            res?.dropdown_options && typeof res.dropdown_options === 'object'
              ? res.dropdown_options
              : {},
          bank_parsers: Array.isArray(res?.bank_parsers) ? res.bank_parsers : [],
          support_content: Array.isArray(res?.support_content) ? res.support_content : [],
        };
        this.cached = normalized;
        return normalized;
      })
      .finally(() => {
        this.inflight = null;
      });

    return this.inflight;
  }

  public getCached(): ReferenceBootstrap {
    return this.cached || EMPTY_BOOTSTRAP;
  }

  public getDropdownOptions(groupKey: string): RefDropdownOption[] {
    return this.getCached().dropdown_options[groupKey] || [];
  }

  public getCurrencies(): RefCurrency[] {
    return this.getCached().currencies;
  }

  public getBankParsers(): RefBankParser[] {
    return this.getCached().bank_parsers;
  }

  public getSupportContent(contentType?: string): RefSupportContent[] {
    const items = this.getCached().support_content;
    return contentType ? items.filter((item) => item.content_type === contentType) : items;
  }
}

export const ReferenceService = new ReferenceServiceManager();
