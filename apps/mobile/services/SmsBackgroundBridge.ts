import { NativeModules, Platform } from 'react-native';

export interface SmsBackgroundStatus {
  supported: boolean;
  nativeModuleAvailable: boolean;
  enabled: boolean;
  hasIngestKey: boolean;
  queueCount: number;
  lastCapturedAt?: number;
}

export interface NativeSmsCaptureModuleSpec {
  setConfig(enabled: boolean, apiBaseUrl: string, ingestKey: string): Promise<void>;
  clearConfig(): Promise<void>;
  getStatus(): Promise<{
    enabled?: boolean;
    hasIngestKey?: boolean;
    queueCount?: number;
    lastCapturedAt?: number;
  }>;
}

export interface SmsBridgeDeps {
  os: 'android' | 'ios' | 'web';
  nativeModule: NativeSmsCaptureModuleSpec | null;
}

function createDefaultDeps(): SmsBridgeDeps {
  const mod = NativeModules?.SmsCaptureModule as NativeSmsCaptureModuleSpec | undefined;
  return {
    os: Platform.OS === 'android' ? 'android' : Platform.OS === 'ios' ? 'ios' : 'web',
    nativeModule: mod || null,
  };
}

export function createSmsBackgroundBridge(overrides?: Partial<SmsBridgeDeps>) {
  const getDeps = (): SmsBridgeDeps => ({
    ...createDefaultDeps(),
    ...(overrides || {}),
  });

  return {
    isSupported(): boolean {
      return getDeps().os === 'android';
    },

    isNativeModuleAvailable(): boolean {
      const deps = getDeps();
      return deps.os === 'android' && Boolean(deps.nativeModule);
    },

    async configureBackgroundCapture(config: {
      enabled: boolean;
      apiBaseUrl: string;
      ingestKey: string;
    }): Promise<boolean> {
      const deps = getDeps();
      if (deps.os !== 'android' || !deps.nativeModule) {
        return false;
      }
      const normalizedUrl = config.apiBaseUrl.replace(/\/+$/, '');
      if (!normalizedUrl || !config.ingestKey) {
        throw new Error('Missing API URL or ingest key for background SMS capture');
      }
      await deps.nativeModule.setConfig(config.enabled, normalizedUrl, config.ingestKey);
      return true;
    },

    async disableBackgroundCapture(): Promise<void> {
      const deps = getDeps();
      if (deps.os !== 'android' || !deps.nativeModule) {
        return;
      }
      await deps.nativeModule.clearConfig();
    },

    async getStatus(): Promise<SmsBackgroundStatus> {
      const deps = getDeps();
      if (deps.os !== 'android') {
        return {
          supported: false,
          nativeModuleAvailable: false,
          enabled: false,
          hasIngestKey: false,
          queueCount: 0,
        };
      }
      if (!deps.nativeModule) {
        return {
          supported: true,
          nativeModuleAvailable: false,
          enabled: false,
          hasIngestKey: false,
          queueCount: 0,
        };
      }
      const raw = await deps.nativeModule.getStatus();
      return {
        supported: true,
        nativeModuleAvailable: true,
        enabled: Boolean(raw?.enabled),
        hasIngestKey: Boolean(raw?.hasIngestKey),
        queueCount: Number(raw?.queueCount || 0),
        lastCapturedAt:
          typeof raw?.lastCapturedAt === 'number' && raw.lastCapturedAt > 0
            ? raw.lastCapturedAt
            : undefined,
      };
    },
  };
}

export const SmsBackgroundBridge = createSmsBackgroundBridge();
