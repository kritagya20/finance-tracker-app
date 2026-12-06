import { Linking, PermissionsAndroid, Platform } from 'react-native';

export type PermissionStatus = 'granted' | 'denied' | 'blocked' | 'unavailable';

export interface SmsPermissionState {
  supported: boolean;
  receiveSms: PermissionStatus;
  postNotifications: PermissionStatus;
}

export interface PermissionPlatformDeps {
  os: 'android' | 'ios' | 'web';
  apiLevel: number;
  checkAndroidPermission: (permission: string) => Promise<boolean>;
  requestAndroidPermission: (permission: string) => Promise<string>;
  getExpoNotificationsPermission: () => Promise<{
    status: string;
    canAskAgain?: boolean;
    ios?: { status?: number };
  }>;
  requestExpoNotificationsPermission: () => Promise<{
    status: string;
    canAskAgain?: boolean;
    ios?: { status?: number };
  }>;
  setNotificationChannel: (channelId: string, config: Record<string, any>) => Promise<void>;
  openSettings: () => Promise<void>;
  startAndroidActivity?: (action: string, params?: Record<string, any>) => Promise<void>;
  androidPackageName?: string;
}

const ANDROID_RECEIVE_SMS = 'android.permission.RECEIVE_SMS';
const ANDROID_POST_NOTIFICATIONS = 'android.permission.POST_NOTIFICATIONS';

export const NOTIFICATION_CHANNEL_TRANSACTIONS = 'finance-transactions';
export const NOTIFICATION_CHANNEL_BILLS = 'finance-bills';

function createDefaultDeps(): PermissionPlatformDeps {
  return {
    os: Platform.OS === 'android' ? 'android' : Platform.OS === 'ios' ? 'ios' : 'web',
    apiLevel: Platform.OS === 'android' ? Number(Platform.Version) || 33 : 0,
    checkAndroidPermission: async (permission: string) => {
      if (Platform.OS !== 'android' || !PermissionsAndroid?.check) return false;
      return PermissionsAndroid.check(permission as any);
    },
    requestAndroidPermission: async (permission: string) => {
      if (Platform.OS !== 'android' || !PermissionsAndroid?.request) return 'denied';
      return PermissionsAndroid.request(permission as any);
    },
    getExpoNotificationsPermission: async () => {
      try {
        const Notifications = require('expo-notifications');
        return await Notifications.getPermissionsAsync();
      } catch {
        return { status: 'undetermined', canAskAgain: true };
      }
    },
    requestExpoNotificationsPermission: async () => {
      try {
        const Notifications = require('expo-notifications');
        return await Notifications.requestPermissionsAsync({
          ios: { allowAlert: true, allowBadge: true, allowSound: true },
        });
      } catch {
        return { status: 'denied', canAskAgain: false };
      }
    },
    setNotificationChannel: async (channelId: string, config: Record<string, any>) => {
      try {
        const Notifications = require('expo-notifications');
        if (typeof Notifications.setNotificationChannelAsync === 'function') {
          await Notifications.setNotificationChannelAsync(channelId, config);
        }
      } catch {
        // Channel setup unavailable in test or web runtimes
      }
    },
    openSettings: async () => {
      await Linking.openSettings();
    },
    startAndroidActivity: async (action: string, params?: Record<string, any>) => {
      try {
        const IntentLauncher = require('expo-intent-launcher');
        if (typeof IntentLauncher.startActivityAsync === 'function') {
          await IntentLauncher.startActivityAsync(action, params);
          return;
        }
      } catch {
        // Fallback to standard app settings below
      }
      await Linking.openSettings();
    },
    androidPackageName: 'com.financetracker.app',
  };
}

function mapAndroidResult(result: string): PermissionStatus {
  if (result === 'granted') return 'granted';
  if (result === 'never_ask_again') return 'blocked';
  return 'denied';
}

function mapExpoNotificationResult(res: {
  status: string;
  canAskAgain?: boolean;
  ios?: { status?: number };
}): PermissionStatus {
  // expo-notifications IosAuthorizationStatus PROVISIONAL = 3, AUTHORIZED = 2, EPHEMERAL = 4
  if (res.status === 'granted' || res.ios?.status === 2 || res.ios?.status === 3 || res.ios?.status === 4) {
    return 'granted';
  }
  if (res.canAskAgain === false && res.status === 'denied') {
    return 'blocked';
  }
  return 'denied';
}

export function createPermissionService(overrides?: Partial<PermissionPlatformDeps>) {
  const getDeps = (): PermissionPlatformDeps => ({
    ...createDefaultDeps(),
    ...(overrides || {}),
  });

  return {
    async ensureAndroidNotificationChannels(): Promise<void> {
      const deps = getDeps();
      if (deps.os !== 'android') return;
      await deps.setNotificationChannel(NOTIFICATION_CHANNEL_TRANSACTIONS, {
        name: 'Captured Transactions',
        importance: 4, // AndroidImportance.HIGH
        vibrationPattern: [0, 200, 150, 200],
        lightColor: '#6366f1',
      });
      await deps.setNotificationChannel(NOTIFICATION_CHANNEL_BILLS, {
        name: 'Bill Due Reminders',
        importance: 4,
        vibrationPattern: [0, 250, 200, 250],
        lightColor: '#f59e0b',
      });
    },

    async getNotificationPermissionStatus(): Promise<PermissionStatus> {
      const deps = getDeps();
      if (deps.os === 'web') return 'unavailable';
      if (deps.os === 'android') {
        if (deps.apiLevel < 33) {
          return 'granted';
        }
        const granted = await deps.checkAndroidPermission(ANDROID_POST_NOTIFICATIONS);
        if (granted) return 'granted';
        const expoRes = await deps.getExpoNotificationsPermission();
        return mapExpoNotificationResult(expoRes);
      }
      const res = await deps.getExpoNotificationsPermission();
      return mapExpoNotificationResult(res);
    },

    async requestNotificationPermission(): Promise<PermissionStatus> {
      const deps = getDeps();
      if (deps.os === 'web') return 'unavailable';

      if (deps.os === 'android') {
        await this.ensureAndroidNotificationChannels();
        if (deps.apiLevel < 33) {
          return 'granted';
        }
        const res = await deps.requestAndroidPermission(ANDROID_POST_NOTIFICATIONS);
        return mapAndroidResult(res);
      }

      const expoRes = await deps.requestExpoNotificationsPermission();
      return mapExpoNotificationResult(expoRes);
    },

    async getReceiveSmsPermissionStatus(): Promise<PermissionStatus> {
      const deps = getDeps();
      if (deps.os !== 'android') return 'unavailable';
      const granted = await deps.checkAndroidPermission(ANDROID_RECEIVE_SMS);
      return granted ? 'granted' : 'denied';
    },

    /**
     * Least-privilege Android SMS capture request: requests ONLY RECEIVE_SMS
     * (never READ_SMS) so existing personal inbox history stays untouched.
     */
    async requestReceiveSmsPermission(): Promise<PermissionStatus> {
      const deps = getDeps();
      if (deps.os !== 'android') return 'unavailable';
      const res = await deps.requestAndroidPermission(ANDROID_RECEIVE_SMS);
      return mapAndroidResult(res);
    },

    async getSmsCapturePermissionState(): Promise<SmsPermissionState> {
      const deps = getDeps();
      if (deps.os !== 'android') {
        return {
          supported: false,
          receiveSms: 'unavailable',
          postNotifications: await this.getNotificationPermissionStatus(),
        };
      }
      const [receiveSms, postNotifications] = await Promise.all([
        this.getReceiveSmsPermissionStatus(),
        this.getNotificationPermissionStatus(),
      ]);
      return {
        supported: true,
        receiveSms,
        postNotifications,
      };
    },

    async openAppSettings(): Promise<void> {
      const deps = getDeps();
      if (deps.os === 'web') return;
      await deps.openSettings();
    },

    async openBatteryOptimizationSettings(): Promise<void> {
      const deps = getDeps();
      if (deps.os !== 'android') return;
      if (deps.startAndroidActivity) {
        try {
          await deps.startAndroidActivity(
            'android.settings.IGNORE_BATTERY_OPTIMIZATION_SETTINGS',
            deps.androidPackageName ? { data: `package:${deps.androidPackageName}` } : undefined
          );
          return;
        } catch {
          // Fall through to app details settings
        }
      }
      await deps.openSettings();
    },
  };
}

export const PermissionService = createPermissionService();
