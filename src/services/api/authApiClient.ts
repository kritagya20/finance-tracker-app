/**
 * Auth API Client for Finance Tracker.
 * Communicates with the Golang backend adhering to Clean Architecture
 * and unified JSON response envelopes.
 */

const API_BASE_URL = (import.meta as any).env?.VITE_API_BASE_URL || 'http://localhost:8080';

export interface ApiResponse<T = any> {
  success: boolean;
  statusCode: number;
  message?: string;
  data?: T;
  error?: {
    code: string;
    message: string;
    details?: any;
  };
  meta?: any;
}

export interface UserProfile {
  id: string;
  name: string;
  email: string;
  mobile: string;
  is_active: boolean;
  is_verified: boolean;
  created_at: string;
}

export interface TokenPair {
  access_token: string;
  refresh_token: string;
  expires_at: string;
  token_type: string;
}

export interface AuthUser {
  id: string;
  name: string;
  email: string;
  mobile: string;
  is_active: boolean;
  is_verified: boolean;
  failed_login_attempts?: number;
  created_at: string;
  updated_at: string;
}

export interface AuthSessionResponse {
  user: AuthUser;
  tokens: TokenPair;
}

class AuthApiClient {
  private accessToken: string | null = null;
  private isRefreshing = false;
  private refreshSubscribers: ((token: string | null) => void)[] = [];

  constructor() {
    if (typeof window !== 'undefined') {
      try {
        this.accessToken = localStorage.getItem('auth_access_token');
      } catch {
        this.accessToken = null;
      }
    }
  }

  public getAccessToken(): string | null {
    if (!this.accessToken && typeof window !== 'undefined') {
      try {
        this.accessToken = localStorage.getItem('auth_access_token');
      } catch {
        // ignore
      }
    }
    return this.accessToken;
  }

  public setAccessToken(token: string | null): void {
    this.accessToken = token;
    if (typeof window !== 'undefined') {
      try {
        if (token) {
          localStorage.setItem('auth_access_token', token);
        } else {
          localStorage.removeItem('auth_access_token');
        }
      } catch {
        // ignore
      }
    }
  }

  private onRefreshed(token: string | null): void {
    this.refreshSubscribers.forEach((callback) => callback(token));
    this.refreshSubscribers = [];
  }

  private addRefreshSubscriber(callback: (token: string | null) => void): void {
    this.refreshSubscribers.push(callback);
  }

  /**
   * Generic fetch wrapper with automatic JWT header, JSON envelope unwrapping,
   * and automatic token rotation on 401.
   */
  public async request<T = any>(
    endpoint: string,
    options: RequestInit = {},
    isRetry = false
  ): Promise<ApiResponse<T>> {
    const url = endpoint.startsWith('http') ? endpoint : `${API_BASE_URL}${endpoint}`;

    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      Accept: 'application/json',
      ...(options.headers as Record<string, string>),
    };

    const token = this.getAccessToken();
    if (token) {
      headers['Authorization'] = `Bearer ${token}`;
    }

    try {
      const response = await fetch(url, {
        ...options,
        headers,
        credentials: 'include', // Includes HTTP-only refresh_token cookie
      });

      // Handle 401 Unauthorized for automatic token rotation
      if (response.status === 401 && !isRetry && !endpoint.includes('/auth/login') && !endpoint.includes('/auth/refresh')) {
        if (!this.isRefreshing) {
          this.isRefreshing = true;
          try {
            const refreshRes = await this.refreshToken();
            if (refreshRes.success && refreshRes.data?.access_token) {
              this.setAccessToken(refreshRes.data.access_token);
              this.onRefreshed(refreshRes.data.access_token);
              this.isRefreshing = false;
              return this.request<T>(endpoint, options, true);
            } else {
              this.setAccessToken(null);
              this.onRefreshed(null);
              this.isRefreshing = false;
            }
          } catch {
            this.setAccessToken(null);
            this.onRefreshed(null);
            this.isRefreshing = false;
          }
        } else {
          // Wait for existing refresh to complete
          return new Promise((resolve) => {
            this.addRefreshSubscriber(async (newToken) => {
              if (newToken) {
                resolve(await this.request<T>(endpoint, options, true));
              } else {
                resolve({
                  success: false,
                  statusCode: 401,
                  error: { code: 'UNAUTHORIZED', message: 'Session expired' },
                });
              }
            });
          });
        }
      }

      const json: ApiResponse<T> = await response.json();
      return json;
    } catch (err: any) {
      return {
        success: false,
        statusCode: 0,
        error: {
          code: 'NETWORK_ERROR',
          message: err?.message || 'Unable to communicate with the authentication server.',
        },
      };
    }
  }

  // 1. User Signup
  public async signup(payload: {
    name: string;
    email: string;
    mobile: string;
    mpin: string;
  }): Promise<ApiResponse<AuthSessionResponse>> {
    const res = await this.request<AuthSessionResponse>('/api/v1/auth/signup', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    if (res.success && res.data?.tokens?.access_token) {
      this.setAccessToken(res.data.tokens.access_token);
    }
    return res;
  }

  // 2. User Login
  public async login(payload: {
    email?: string;
    mobile?: string;
    mpin: string;
  }): Promise<ApiResponse<AuthSessionResponse>> {
    const res = await this.request<AuthSessionResponse>('/api/v1/auth/login', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    if (res.success && res.data?.tokens?.access_token) {
      this.setAccessToken(res.data.tokens.access_token);
    }
    return res;
  }

  // 3. Token Rotation
  public async refreshToken(): Promise<ApiResponse<TokenPair>> {
    const res = await this.request<TokenPair>('/api/v1/auth/refresh', {
      method: 'POST',
      body: JSON.stringify({}),
    });
    if (res.success && res.data?.access_token) {
      this.setAccessToken(res.data.access_token);
    }
    return res;
  }

  // 4. Send Forgot MPIN OTP
  public async forgotMpin(identifier: string): Promise<ApiResponse<{ identifier: string }>> {
    return this.request('/api/v1/auth/forgot-mpin', {
      method: 'POST',
      body: JSON.stringify({ identifier }),
    });
  }

  // 5. Verify OTP
  public async verifyOtp(
    identifier: string,
    otp: string,
    purpose = 'SIGNUP'
  ): Promise<ApiResponse<{ verified: boolean }>> {
    return this.request('/api/v1/auth/verify-otp', {
      method: 'POST',
      body: JSON.stringify({ identifier, otp, purpose }),
    });
  }

  // 6. Reset MPIN
  public async resetMpin(
    identifier: string,
    otp: string,
    newMpin: string
  ): Promise<ApiResponse<null>> {
    return this.request('/api/v1/auth/reset-mpin', {
      method: 'POST',
      body: JSON.stringify({
        identifier,
        otp,
        new_mpin: newMpin,
      }),
    });
  }

  // 7. Authenticated Change MPIN
  public async changeMpin(currentMpin: string, newMpin: string): Promise<ApiResponse<null>> {
    return this.request('/api/v1/auth/change-mpin', {
      method: 'POST',
      body: JSON.stringify({
        current_mpin: currentMpin,
        new_mpin: newMpin,
      }),
    });
  }

  // 8. Logout
  public async logout(): Promise<ApiResponse<null>> {
    const res = await this.request('/api/v1/auth/logout', {
      method: 'POST',
      body: JSON.stringify({}),
    });
    this.setAccessToken(null);
    return res;
  }

  // 9. Get Profile
  public async getMe(): Promise<ApiResponse<AuthUser>> {
    return this.request<AuthUser>('/api/v1/auth/me', {
      method: 'GET',
    });
  }
}

export const authApiClient = new AuthApiClient();
