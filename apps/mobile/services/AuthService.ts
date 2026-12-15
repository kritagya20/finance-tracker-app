import {
  apiClient,
  AUTH_ACCESS_TOKEN_KEY,
  AUTH_REFRESH_TOKEN_KEY,
} from '@/lib/apiClient';
import { getSecureItem } from '@/lib/secureStorage';
import { NotificationService } from './NotificationService';
import { NotificationSchedulerService } from './NotificationSchedulerService';
import { SmsBackgroundBridge } from './SmsBackgroundBridge';

async function purgeClientSecurityState(): Promise<void> {
  NotificationService.clearCache();
  await Promise.all([
    NotificationSchedulerService.cancelAllScheduledReminders().catch(() => {}),
    SmsBackgroundBridge.disableBackgroundCapture().catch(() => {}),
  ]);
  await apiClient.clearSession();
}

export interface AuthUserSummary {
  id: string;
  name: string;
  email: string;
  mobile: string;
  is_active?: boolean;
  is_verified?: boolean;
}

export interface AuthSessionResponse {
  user: AuthUserSummary;
  tokens: {
    access_token: string;
    refresh_token: string;
    expires_in?: number;
  };
}

export function normalizePhoneForApi(raw: string): string {
  const digits = raw.replace(/\D/g, '');
  if (raw.trim().startsWith('+')) {
    return `+${digits}`;
  }
  if (digits.length === 10) {
    return `+91${digits}`;
  }
  if (digits.length > 10 && digits.startsWith('91')) {
    return `+${digits}`;
  }
  return `+${digits}`;
}

export const AuthService = {
  async sendSignupOtp(email: string): Promise<{ identifier: string }> {
    return apiClient.request<{ identifier: string }>('/api/v1/auth/send-otp', {
      method: 'POST',
      skipAuth: true,
      skipRefresh: true,
      body: { email: email.trim().toLowerCase(), purpose: 'SIGNUP' },
    });
  },

  async verifyOtp(identifier: string, otp: string, purpose: 'SIGNUP' | 'RESET_MPIN' = 'SIGNUP') {
    const cleanId = identifier.includes('@')
      ? identifier.trim().toLowerCase()
      : normalizePhoneForApi(identifier);
    return apiClient.request<{ verified: boolean }>('/api/v1/auth/verify-otp', {
      method: 'POST',
      skipAuth: true,
      skipRefresh: true,
      body: { identifier: cleanId, otp: otp.trim(), purpose },
    });
  },

  async signup(params: {
    name: string;
    email: string;
    mobile: string;
    mpin: string;
    idempotencyKey?: string;
  }): Promise<AuthSessionResponse> {
    const res = await apiClient.request<AuthSessionResponse>('/api/v1/auth/signup', {
      method: 'POST',
      skipAuth: true,
      skipRefresh: true,
      idempotencyKey: params.idempotencyKey,
      body: {
        name: params.name.trim(),
        email: params.email.trim().toLowerCase(),
        mobile: normalizePhoneForApi(params.mobile),
        mpin: params.mpin.trim(),
      },
    });
    await apiClient.clearSession();
    await apiClient.storeSessionTokens({
      access_token: res.tokens.access_token,
      refresh_token: res.tokens.refresh_token,
    });
    return res;
  },

  async login(identifier: string, mpin: string): Promise<AuthSessionResponse> {
    const trimmed = identifier.trim();
    const isEmail = trimmed.includes('@');
    const res = await apiClient.request<AuthSessionResponse>('/api/v1/auth/login', {
      method: 'POST',
      skipAuth: true,
      skipRefresh: true,
      body: {
        email: isEmail ? trimmed.toLowerCase() : '',
        mobile: isEmail ? '' : normalizePhoneForApi(trimmed),
        mpin: mpin.trim(),
      },
    });
    await apiClient.clearSession();
    await apiClient.storeSessionTokens({
      access_token: res.tokens.access_token,
      refresh_token: res.tokens.refresh_token,
    });
    return res;
  },

  async requestResetOtp(identifier: string): Promise<{ identifier: string }> {
    const trimmed = identifier.trim();
    return apiClient.request<{ identifier: string }>('/api/v1/auth/forgot-mpin', {
      method: 'POST',
      skipAuth: true,
      skipRefresh: true,
      body: {
        identifier: trimmed.includes('@')
          ? trimmed.toLowerCase()
          : normalizePhoneForApi(trimmed),
      },
    });
  },

  async resetMpin(identifier: string, otp: string, newMpin: string): Promise<void> {
    const trimmed = identifier.trim();
    await apiClient.request('/api/v1/auth/reset-mpin', {
      method: 'POST',
      skipAuth: true,
      skipRefresh: true,
      body: {
        identifier: trimmed.includes('@')
          ? trimmed.toLowerCase()
          : normalizePhoneForApi(trimmed),
        otp: otp.trim(),
        new_mpin: newMpin.trim(),
      },
    });
  },

  async changeMpin(currentMpin: string, newMpin: string): Promise<void> {
    await apiClient.request('/api/v1/auth/change-mpin', {
      method: 'POST',
      body: {
        current_mpin: currentMpin.trim(),
        new_mpin: newMpin.trim(),
      },
    });
    await apiClient.clearSession();
  },

  async logout(): Promise<void> {
    try {
      await apiClient.request('/api/v1/sms/ingest-key', {
        method: 'DELETE',
        skipRefresh: true,
      }).catch(() => {});
      await apiClient.request('/api/v1/auth/logout', {
        method: 'POST',
        skipRefresh: true,
      });
    } catch {
      // Clear local session regardless of server reachability during signout
    } finally {
      await purgeClientSecurityState();
    }
  },

  async deleteAccount(mpin: string): Promise<void> {
    await apiClient.request('/api/v1/auth/me', {
      method: 'DELETE',
      body: { mpin: mpin.trim() },
    });
    await purgeClientSecurityState();
  },

  async getMe(): Promise<AuthUserSummary> {
    return apiClient.request<AuthUserSummary>('/api/v1/auth/me');
  },

  async restoreSession(): Promise<boolean> {
    const [access, refresh] = await Promise.all([
      getSecureItem(AUTH_ACCESS_TOKEN_KEY),
      getSecureItem(AUTH_REFRESH_TOKEN_KEY),
    ]);
    if (!access && !refresh) {
      return false;
    }
    try {
      await apiClient.request('/api/v1/auth/me');
      return true;
    } catch {
      return false;
    }
  },
};
