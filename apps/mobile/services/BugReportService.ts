import { Platform, Dimensions } from 'react-native';
import * as Device from 'expo-device';
import Constants from 'expo-constants';
import { apiClient } from '@/lib/apiClient';

export interface DeviceDiagnostics {
  platform: string;
  osName: string | null;
  osVersion: string | null;
  platformVersion: string | number;
  brand: string | null;
  modelName: string | null;
  manufacturer: string | null;
  deviceType: string | null;
  isDevice: boolean;
  appVersion: string;
  screenResolution: {
    width: number;
    height: number;
    scale: number;
    fontScale: number;
  };
  timezone: string;
  locale: string;
  memory: number | null;
  timestamp: string;
}

export interface BugReportPayload {
  featureName: string;
  remarks: string;
  idempotencyKey?: string;
}

export interface DiagnosticReport {
  id: string;
  featureName: string;
  remarks: string;
  status: 'SUBMITTED' | 'PENDING' | 'RESOLVED';
  deviceInfo: DeviceDiagnostics;
  createdAt: number;
}

export interface BugReportResult {
  success: boolean;
  message: string;
  reportId: string;
  deviceInfo: DeviceDiagnostics;
}

export function getDeviceDiagnostics(): DeviceDiagnostics {
  const window = Dimensions.get('window');
  let timezone = 'UTC';
  let locale = 'en-US';
  try {
    timezone = Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
    locale = Intl.DateTimeFormat().resolvedOptions().locale || 'en-US';
  } catch {}

  const brand =
    Device.brand ||
    (Platform.OS === 'ios'
      ? 'Apple'
      : Platform.OS === 'web'
      ? 'Web Client'
      : 'Android Device');

  const modelName =
    Device.modelName ||
    (Platform.OS === 'web'
      ? typeof navigator !== 'undefined'
        ? navigator.userAgent
        : 'Web Browser'
      : 'Generic Device');

  return {
    platform: Platform.OS,
    osName: Device.osName || Platform.OS,
    osVersion: Device.osVersion ? String(Device.osVersion) : String(Platform.Version),
    platformVersion: Platform.Version,
    brand,
    modelName,
    manufacturer: Device.manufacturer || (Platform.OS === 'ios' ? 'Apple' : null),
    deviceType: Device.deviceType ? String(Device.deviceType) : 'HANDSET',
    isDevice: Device.isDevice ?? true,
    appVersion: Constants.expoConfig?.version || '1.0.0',
    screenResolution: {
      width: Math.round(window.width),
      height: Math.round(window.height),
      scale: window.scale || 1,
      fontScale: window.fontScale || 1,
    },
    timezone,
    locale,
    memory: Device.totalMemory ? Math.round(Device.totalMemory / (1024 * 1024)) : null,
    timestamp: new Date().toISOString(),
  };
}

export async function submitBugReport(payload: BugReportPayload): Promise<BugReportResult> {
  const deviceInfo = {
    ...getDeviceDiagnostics(),
    lastFailedRequestId: apiClient.getLastFailedRequestId(),
  };

  const serverRes = await apiClient.request<{ id?: string }>('/api/v1/support/bug-reports', {
    method: 'POST',
    idempotencyKey: payload.idempotencyKey,
    body: {
      title: payload.featureName,
      description: payload.remarks,
      platform: Platform.OS,
      app_version: deviceInfo.appVersion,
      metadata: deviceInfo,
    },
  });

  if (!serverRes?.id) {
    throw new Error('Failed to record bug report on backend');
  }

  return {
    success: true,
    message: 'Diagnostic report recorded on backend.',
    reportId: serverRes.id,
    deviceInfo,
  };
}

export async function getDiagnosticReports(): Promise<DiagnosticReport[]> {
  const rows = await apiClient.request<any[]>('/api/v1/support/bug-reports');
  if (!Array.isArray(rows)) return [];
  return rows.map((r) => ({
    id: r.id,
    featureName: r.title,
    remarks: r.description,
    status: (r.status as DiagnosticReport['status']) || 'SUBMITTED',
    deviceInfo: (r.metadata || {}) as DeviceDiagnostics,
    createdAt: r.created_at ? Date.parse(r.created_at) : Date.now(),
  }));
}
