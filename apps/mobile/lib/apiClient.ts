import { deleteSecureItem, getSecureItem, setSecureItem } from './secureStorage';
import { appQueryCache, QueryCache } from './queryCache';

export const AUTH_ACCESS_TOKEN_KEY = 'auth_access_token';
export const AUTH_REFRESH_TOKEN_KEY = 'auth_refresh_token';
export const AUTH_FLAG_KEY = 'is_authenticated';

export interface ApiEnvelope<T> {
  success: boolean;
  statusCode: number;
  request_id?: string;
  message: string;
  data: T;
  error?: {
    code: string;
    message: string;
    details?: any;
  };
}

export class ApiError extends Error {
  public readonly status: number;
  public readonly code: string;
  public readonly details?: any;
  public readonly requestId?: string;

  constructor(status: number, code: string, message: string, details?: any, requestId?: string) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
    this.details = details;
    this.requestId = requestId;
  }
}

export function generateClientCorrelationId(): string {
  try {
    if (typeof globalThis !== 'undefined' && typeof (globalThis as any).crypto?.randomUUID === 'function') {
      return (globalThis as any).crypto.randomUUID();
    }
  } catch {
    // Fallback below on older RN runtimes
  }
  const timePart = Date.now().toString(36);
  const randPart = Math.random().toString(36).slice(2, 10);
  return `mob_${timePart}_${randPart}`;
}

export interface ApiClientDeps {
  baseUrl?: string;
  fetchFn?: typeof fetch;
  getItem?: (key: string) => Promise<string | null>;
  setItem?: (key: string, value: string) => Promise<void>;
  deleteItem?: (key: string) => Promise<void>;
  onSessionExpired?: () => void;
  queryCache?: QueryCache;
}

export interface RequestOptions {
  method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  body?: unknown;
  headers?: Record<string, string>;
  skipAuth?: boolean;
  skipRefresh?: boolean;
  idempotencyKey?: string;
  signal?: AbortSignal;
  skipDedup?: boolean;
}

export interface BinaryDownloadResult {
  buffer: ArrayBuffer;
  contentType: string;
  filename: string;
  rowCount?: number;
}

export function resolveApiBaseUrl(): string {
  const envUrl =
    (typeof process !== 'undefined' && process.env?.EXPO_PUBLIC_API_URL) ||
    'http://localhost:8080';
  return envUrl.replace(/\/+$/, '');
}

export class ApiClient {
  private readonly baseUrl: string;
  private readonly fetchFn: typeof fetch;
  private readonly getItem: (key: string) => Promise<string | null>;
  private readonly setItem: (key: string, value: string) => Promise<void>;
  private readonly deleteItem: (key: string) => Promise<void>;
  private onSessionExpired?: () => void;
  private refreshInFlight: Promise<string | null> | null = null;
  private lastFailedRequestId: string | null = null;
  private readonly inFlightGets = new Map<string, Promise<unknown>>();
  private readonly queryCache?: QueryCache;

  constructor(deps: ApiClientDeps = {}) {
    this.baseUrl = (deps.baseUrl || resolveApiBaseUrl()).replace(/\/+$/, '');
    this.fetchFn = deps.fetchFn || fetch.bind(globalThis);
    this.getItem = deps.getItem || getSecureItem;
    this.setItem = deps.setItem || setSecureItem;
    this.deleteItem = deps.deleteItem || deleteSecureItem;
    this.onSessionExpired = deps.onSessionExpired;
    this.queryCache = deps.queryCache;
  }

  public setOnSessionExpired(handler?: () => void) {
    this.onSessionExpired = handler;
  }

  public getBaseUrl(): string {
    return this.baseUrl;
  }

  public getLastFailedRequestId(): string | null {
    return this.lastFailedRequestId;
  }

  public async storeSessionTokens(tokens: {
    access_token: string;
    refresh_token?: string;
  }): Promise<void> {
    await this.setItem(AUTH_ACCESS_TOKEN_KEY, tokens.access_token);
    if (tokens.refresh_token) {
      await this.setItem(AUTH_REFRESH_TOKEN_KEY, tokens.refresh_token);
    }
    await this.setItem(AUTH_FLAG_KEY, 'true');
  }

  public async clearSession(): Promise<void> {
    this.inFlightGets.clear();
    this.queryCache?.clear();
    await Promise.all([
      this.deleteItem(AUTH_ACCESS_TOKEN_KEY),
      this.deleteItem(AUTH_REFRESH_TOKEN_KEY),
      this.deleteItem(AUTH_FLAG_KEY),
    ]);
  }

  /**
   * Single-flight JWT refresh mutex: guarantees that N concurrent 401 responses
   * share ONE `/api/v1/auth/refresh` network call so refresh token rotation
   * never triggers a false token-family reuse revocation.
   */
  public async refreshAccessTokenSingleFlight(): Promise<string | null> {
    if (this.refreshInFlight) {
      return this.refreshInFlight;
    }

    this.refreshInFlight = (async () => {
      try {
        const refreshToken = await this.getItem(AUTH_REFRESH_TOKEN_KEY);
        const res = await this.fetchFn(`${this.baseUrl}/api/v1/auth/refresh`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          credentials: 'include',
          body: JSON.stringify(refreshToken ? { refresh_token: refreshToken } : {}),
        });

        if (!res.ok) {
          await this.clearSession();
          this.onSessionExpired?.();
          return null;
        }

        const json = (await res.json()) as ApiEnvelope<{
          access_token: string;
          refresh_token?: string;
        }>;
        const newAccess = json?.data?.access_token;
        if (!newAccess) {
          await this.clearSession();
          this.onSessionExpired?.();
          return null;
        }

        await this.setItem(AUTH_ACCESS_TOKEN_KEY, newAccess);
        if (json.data.refresh_token) {
          await this.setItem(AUTH_REFRESH_TOKEN_KEY, json.data.refresh_token);
        }
        return newAccess;
      } catch {
        return null;
      } finally {
        this.refreshInFlight = null;
      }
    })();

    return this.refreshInFlight;
  }

  public async request<T>(path: string, options: RequestOptions = {}): Promise<T> {
    const method = options.method || 'GET';
    const url = path.startsWith('http') ? path : `${this.baseUrl}${path.startsWith('/') ? '' : '/'}${path}`;
    const clientCorrelationId = options.headers?.['X-Correlation-ID'] || generateClientCorrelationId();

    if (options.signal?.aborted) {
      throw new ApiError(0, 'REQUEST_ABORTED', 'Request cancelled', undefined, clientCorrelationId);
    }

    const canDedup = method === 'GET' && !options.skipDedup && !options.signal;
    const dedupKey = canDedup
      ? `${options.skipAuth ? 'pub' : 'auth'}:${url}:${JSON.stringify(
          Object.entries(options.headers || {})
            .filter(([k]) => k.toLowerCase() !== 'x-correlation-id')
            .sort(([a], [b]) => a.localeCompare(b))
        )}`
      : '';

    if (canDedup) {
      const existing = this.inFlightGets.get(dedupKey);
      if (existing) {
        return existing as Promise<T>;
      }
    }

    const run = async (): Promise<T> => {
      const isFormData = typeof FormData !== 'undefined' && options.body instanceof FormData;
      const execute = async (overrideToken?: string): Promise<Response> => {
        if (options.signal?.aborted) {
          throw new ApiError(0, 'REQUEST_ABORTED', 'Request cancelled', undefined, clientCorrelationId);
        }
        const headers: Record<string, string> = isFormData
          ? { 'X-Correlation-ID': clientCorrelationId, ...(options.headers || {}) }
          : {
              'Content-Type': 'application/json',
              'X-Correlation-ID': clientCorrelationId,
              ...(options.headers || {}),
            };
        if (options.idempotencyKey && !headers['Idempotency-Key']) {
          headers['Idempotency-Key'] = options.idempotencyKey;
        }
        if (!options.skipAuth) {
          const token = overrideToken ?? (await this.getItem(AUTH_ACCESS_TOKEN_KEY));
          if (token) {
            headers.Authorization = `Bearer ${token}`;
          }
        }
        const encodedBody =
          options.body === undefined
            ? undefined
            : isFormData
              ? (options.body as any)
              : JSON.stringify(options.body);
        return this.fetchFn(url, {
          method,
          headers,
          credentials: 'include',
          body: encodedBody,
          signal: options.signal,
        });
      };

      let response: Response;
      try {
        response = await execute();
      } catch (err: any) {
        if (err instanceof ApiError && err.code === 'REQUEST_ABORTED') {
          throw err;
        }
        if (err?.name === 'AbortError' || options.signal?.aborted) {
          throw new ApiError(0, 'REQUEST_ABORTED', 'Request cancelled', undefined, clientCorrelationId);
        }
        this.lastFailedRequestId = clientCorrelationId;
        throw new ApiError(
          0,
          'NETWORK_ERROR',
          err?.message || 'Unable to reach server. Please check your connection and retry.',
          undefined,
          clientCorrelationId
        );
      }

      if (response.status === 401 && !options.skipAuth && !options.skipRefresh) {
        const refreshedToken = await this.refreshAccessTokenSingleFlight();
        if (options.signal?.aborted) {
          throw new ApiError(0, 'REQUEST_ABORTED', 'Request cancelled', undefined, clientCorrelationId);
        }
        if (refreshedToken) {
          try {
            response = await execute(refreshedToken);
          } catch (err: any) {
            if (err instanceof ApiError && err.code === 'REQUEST_ABORTED') {
              throw err;
            }
            if (err?.name === 'AbortError' || options.signal?.aborted) {
              throw new ApiError(0, 'REQUEST_ABORTED', 'Request cancelled', undefined, clientCorrelationId);
            }
            this.lastFailedRequestId = clientCorrelationId;
            throw new ApiError(
              0,
              'NETWORK_ERROR',
              err?.message || 'Unable to reach server. Please check your connection and retry.',
              undefined,
              clientCorrelationId
            );
          }
        }
      }

      let payload: ApiEnvelope<T> | null = null;
      try {
        payload = (await response.json()) as ApiEnvelope<T>;
      } catch {
        payload = null;
      }

      const resolvedReqId =
        payload?.request_id ||
        response.headers?.get?.('x-correlation-id') ||
        clientCorrelationId;

      if (!response.ok || (payload && payload.success === false)) {
        this.lastFailedRequestId = resolvedReqId;
        const code = payload?.error?.code || `HTTP_${response.status}`;
        const message =
          payload?.error?.message ||
          payload?.message ||
          `Request failed with status ${response.status}`;
        throw new ApiError(response.status, code, message, payload?.error?.details, resolvedReqId);
      }

      if (payload && typeof payload === 'object' && 'data' in payload) {
        return payload.data as T;
      }

      return payload as unknown as T;
    };

    if (!canDedup) {
      return run();
    }

    const reqPromise = run().finally(() => {
      if (this.inFlightGets.get(dedupKey) === reqPromise) {
        this.inFlightGets.delete(dedupKey);
      }
    });
    this.inFlightGets.set(dedupKey, reqPromise);
    return reqPromise;
  }

  /**
   * Streams an authenticated binary download (e.g., .xlsx or .pdf statement) using
   * Authorization Bearer headers (never query-param tokens) with single-flight 401 refresh.
   */
  public async downloadBinary(path: string, options: RequestOptions = {}): Promise<BinaryDownloadResult> {
    const url = path.startsWith('http') ? path : `${this.baseUrl}${path.startsWith('/') ? '' : '/'}${path}`;
    const clientCorrelationId = options.headers?.['X-Correlation-ID'] || generateClientCorrelationId();
    const execute = async (overrideToken?: string): Promise<Response> => {
      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
        'X-Correlation-ID': clientCorrelationId,
        ...(options.headers || {}),
      };
      if (!options.skipAuth) {
        const token = overrideToken ?? (await this.getItem(AUTH_ACCESS_TOKEN_KEY));
        if (token) {
          headers.Authorization = `Bearer ${token}`;
        }
      }
      return this.fetchFn(url, {
        method: options.method || 'POST',
        headers,
        credentials: 'include',
        body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
      });
    };

    let response: Response;
    try {
      response = await execute();
    } catch (err: any) {
      this.lastFailedRequestId = clientCorrelationId;
      throw new ApiError(
        0,
        'NETWORK_ERROR',
        err?.message || 'Unable to reach server. Please check your connection and retry.',
        undefined,
        clientCorrelationId
      );
    }

    if (response.status === 401 && !options.skipAuth && !options.skipRefresh) {
      const refreshedToken = await this.refreshAccessTokenSingleFlight();
      if (refreshedToken) {
        response = await execute(refreshedToken);
      }
    }

    if (!response.ok) {
      let payload: ApiEnvelope<unknown> | null = null;
      try {
        payload = (await response.json()) as ApiEnvelope<unknown>;
      } catch {
        payload = null;
      }
      const resolvedReqId =
        payload?.request_id ||
        response.headers?.get?.('x-correlation-id') ||
        clientCorrelationId;
      this.lastFailedRequestId = resolvedReqId;
      const code = payload?.error?.code || `HTTP_${response.status}`;
      const message =
        payload?.error?.message ||
        payload?.message ||
        `Export failed with status ${response.status}`;
      throw new ApiError(response.status, code, message, payload?.error?.details, resolvedReqId);
    }

    const buffer = await response.arrayBuffer();
    const contentType = response.headers?.get?.('content-type') || 'application/octet-stream';
    const disposition = response.headers?.get?.('content-disposition') || '';
    const rowHeader = response.headers?.get?.('x-export-row-count');
    const rowCount = rowHeader ? parseInt(rowHeader, 10) : undefined;

    let filename = 'statement_export';
    const matchQuoted = disposition.match(/filename="([^"]+)"/i);
    const matchBare = disposition.match(/filename=([^;\s]+)/i);
    if (matchQuoted?.[1]) {
      filename = matchQuoted[1];
    } else if (matchBare?.[1]) {
      filename = matchBare[1];
    } else if (contentType.includes('pdf')) {
      filename += '.pdf';
    } else if (contentType.includes('spreadsheetml')) {
      filename += '.xlsx';
    }

    return {
      buffer,
      contentType,
      filename,
      rowCount: Number.isFinite(rowCount) ? rowCount : undefined,
    };
  }
}

export const apiClient = new ApiClient({ queryCache: appQueryCache });
