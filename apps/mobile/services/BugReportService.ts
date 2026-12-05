import { Platform, Dimensions } from 'react-native';
import * as Device from 'expo-device';
import Constants from 'expo-constants';
import * as SecureStore from 'expo-secure-store';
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

const STORAGE_BACKUP_KEY = 'financetracker_diagnostic_reports_backup';
const inMemoryReports: DiagnosticReport[] = [];

let dbInstance: any = null;

function getDb(): any {
  if (dbInstance) return dbInstance;
  try {
    if (Platform.OS !== 'web') {
      const SQLite = require('expo-sqlite');
      dbInstance = SQLite.openDatabaseSync('financetracker.db');
      dbInstance.execSync(`
        CREATE TABLE IF NOT EXISTS diagnostic_reports (
          id TEXT PRIMARY KEY NOT NULL,
          featureName TEXT NOT NULL,
          remarks TEXT NOT NULL,
          status TEXT NOT NULL DEFAULT 'SUBMITTED',
          deviceInfo TEXT NOT NULL,
          createdAt INTEGER NOT NULL
        );
      `);
    }
  } catch (err) {
    console.warn('SQLite init for diagnostic_reports warning:', err);
  }
  return dbInstance;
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
    appVersion: Constants.expoConfig?.version || '1.0.0 (Release 52)',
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
  const reportId = `BUG-${Date.now().toString(36).toUpperCase()}-${Math.random().toString(36).substring(2, 6).toUpperCase()}`;
  const now = Date.now();
  const deviceInfo = getDeviceDiagnostics();

  const report: DiagnosticReport = {
    id: reportId,
    featureName: payload.featureName,
    remarks: payload.remarks,
    status: 'SUBMITTED',
    deviceInfo,
    createdAt: now,
  };

  // 1. Save directly into SQLite database (on native devices)
  try {
    const db = getDb();
    if (db) {
      await db.runAsync(
        `INSERT INTO diagnostic_reports (
          id, featureName, remarks, status, deviceInfo, createdAt
        ) VALUES (?, ?, ?, ?, ?, ?)`,
        [
          report.id,
          report.featureName,
          report.remarks,
          report.status,
          JSON.stringify(report.deviceInfo),
          report.createdAt,
        ]
      );
    }
  } catch (dbErr) {
    console.warn('Failed saving diagnostic report to SQLite:', dbErr);
  }

  // 2. Persistent backup in memory & storage
  inMemoryReports.unshift(report);
  try {
    if (Platform.OS === 'web' && typeof localStorage !== 'undefined') {
      const existing = localStorage.getItem(STORAGE_BACKUP_KEY);
      const list = existing ? JSON.parse(existing) : [];
      list.unshift(report);
      localStorage.setItem(STORAGE_BACKUP_KEY, JSON.stringify(list.slice(0, 50)));
    } else {
      const existing = await SecureStore.getItemAsync(STORAGE_BACKUP_KEY);
      const list = existing ? JSON.parse(existing) : [];
      list.unshift(report);
      await SecureStore.setItemAsync(STORAGE_BACKUP_KEY, JSON.stringify(list.slice(0, 50)));
    }
  } catch {}

  // 3. Submit to Go API server (POST /api/v1/support/bug-reports) with server-side PII redaction
  let serverReportId = reportId;
  try {
    const serverRes = await apiClient.request<{ id?: string }>('/api/v1/support/bug-reports', {
      method: 'POST',
      body: {
        title: payload.featureName,
        description: payload.remarks,
        platform: Platform.OS,
        app_version: deviceInfo.appVersion,
        metadata: deviceInfo,
      },
    });
    if (serverRes?.id) {
      serverReportId = serverRes.id;
    }
  } catch (err) {
    console.warn('Bug report server submission failed (kept local copy):', err);
  }

  return {
    success: true,
    message: 'Diagnostic report recorded.',
    reportId: serverReportId,
    deviceInfo,
  };
}

export async function getDiagnosticReports(): Promise<DiagnosticReport[]> {
  const db = getDb();
  if (db) {
    try {
      const rows = await db.getAllAsync('SELECT * FROM diagnostic_reports ORDER BY createdAt DESC');
      return rows.map((r: any) => ({
        id: r.id,
        featureName: r.featureName,
        remarks: r.remarks,
        status: r.status,
        deviceInfo: JSON.parse(r.deviceInfo),
        createdAt: r.createdAt,
      }));
    } catch (err) {
      console.warn('Querying diagnostic reports from SQLite failed:', err);
    }
  }
  return [...inMemoryReports];
}
