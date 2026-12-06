import React, { useCallback, useEffect, useState } from 'react';
import {
  Platform,
  Pressable,
  Text,
  View,
} from 'react-native';
import * as Haptics from 'expo-haptics';
import {
  AlertCircle,
  Bell,
  CheckCircle2,
  Copy,
  Key,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Trash2,
} from '../icons';
import { DrawerShell } from '../ui/DrawerShell';
import { DrawerHeader } from '../ui/DrawerHeader';
import { ActionButton } from '../ui/ActionButton';
import { ToggleSwitch } from '../ui/ToggleSwitch';
import { FinanceService } from '@/services/FinanceService';
import {
  PermissionService,
  SmsPermissionState,
} from '@/services/PermissionService';
import {
  SmsBackgroundBridge,
  SmsBackgroundStatus,
} from '@/services/SmsBackgroundBridge';
import { SmsService } from '@/services/SmsService';
import { SmsIngestKeyStatus } from '@/services/contracts/IFinanceRepository';
import { apiClient } from '@/lib/apiClient';
import { formatDateTimeDDMMYYYY } from '@/domain/engine/dateUtils';
import { useTheme } from '@/context/ThemeContext';
import { useToast } from '@/context/ToastContext';
import { useGuardedMutation } from '@/hooks/useGuardedMutation';
import { COPY, resolveCopyErrorMessage } from '@/constants/copy';

export interface SmsAutomationDrawerProps {
  visible: boolean;
  autoDetectSms: boolean;
  onClose: () => void;
  onAutoDetectChanged: (enabled: boolean) => void;
}

async function copyTextSafe(text: string): Promise<boolean> {
  try {
    if (Platform.OS === 'web' && typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
    const Clipboard = require('expo-clipboard');
    if (typeof Clipboard.setStringAsync === 'function') {
      await Clipboard.setStringAsync(text);
      return true;
    }
  } catch {
    // Fallback false
  }
  return false;
}

export const SmsAutomationDrawer: React.FC<SmsAutomationDrawerProps> = ({
  visible,
  autoDetectSms,
  onClose,
  onAutoDetectChanged,
}) => {
  const { colors, isDark } = useTheme();
  const toast = useToast();
  const repo = FinanceService.getRepo();

  const [permState, setPermState] = useState<SmsPermissionState>({
    supported: Platform.OS === 'android',
    receiveSms: Platform.OS === 'android' ? 'denied' : 'unavailable',
    postNotifications: Platform.OS === 'web' ? 'unavailable' : 'denied',
  });
  const [bridgeStatus, setBridgeStatus] = useState<SmsBackgroundStatus>({
    supported: Platform.OS === 'android',
    nativeModuleAvailable: false,
    enabled: false,
    hasIngestKey: false,
    queueCount: 0,
  });
  const [keyStatus, setKeyStatus] = useState<SmsIngestKeyStatus>({ active: false });
  const [revealedKey, setRevealedKey] = useState<string | null>(null);

  const ingestCopy = COPY.profile.hub.rows.smsAutomation;
  const endpointUrl = `${apiClient.getBaseUrl()}/api/v1/sms/ingest`;

  const refreshState = useCallback(async () => {
    const [perms, bridge, remoteKey] = await Promise.all([
      PermissionService.getSmsCapturePermissionState(),
      SmsBackgroundBridge.getStatus(),
      typeof repo.getSmsIngestKeyStatus === 'function'
        ? repo.getSmsIngestKeyStatus().catch(() => ({ active: false }))
        : Promise.resolve({ active: false }),
    ]);
    setPermState(perms);
    setBridgeStatus(bridge);
    setKeyStatus(remoteKey);
  }, [repo]);

  useEffect(() => {
    if (!visible) {
      setRevealedKey(null);
      return;
    }
    void refreshState();
  }, [visible, refreshState]);

  const { execute: runToggleMaster, isSubmitting: isTogglingMaster } = useGuardedMutation(
    async (_ctx, nextEnabled: boolean) => {
      try {
        if (!nextEnabled) {
          await repo.updateProfile({ autoDetectSms: false });
          await SmsBackgroundBridge.disableBackgroundCapture();
          setRevealedKey(null);
          onAutoDetectChanged(false);
          await refreshState();
          toast.info(ingestCopy.toasts.disabled, ingestCopy.title);
          return;
        }

        if (Platform.OS === 'android') {
          const smsPerm = await PermissionService.requestReceiveSmsPermission();
          if (smsPerm !== 'granted') {
            await refreshState();
            toast.warning(ingestCopy.toasts.permissionDenied, ingestCopy.title);
            return;
          }
          await PermissionService.requestNotificationPermission();
          await repo.updateProfile({ autoDetectSms: true });
          if (typeof repo.createSmsIngestKey === 'function') {
            const created = await repo.createSmsIngestKey('ANDROID_BG');
            await SmsBackgroundBridge.configureBackgroundCapture({
              enabled: true,
              apiBaseUrl: apiClient.getBaseUrl(),
              ingestKey: created.ingestKey,
            }).catch(() => {});
          }
        } else {
          await repo.updateProfile({ autoDetectSms: true });
        }

        onAutoDetectChanged(true);
        await refreshState();
        toast.success(ingestCopy.toasts.enabled, ingestCopy.title);
      } catch (err) {
        toast.error(resolveCopyErrorMessage(err, ingestCopy.toasts.setupFailed), ingestCopy.title);
      }
    }
  );

  const { execute: runGenerateShortcutKey, isSubmitting: isGeneratingKey } = useGuardedMutation(
    async () => {
      try {
        await repo.updateProfile({ autoDetectSms: true });
        onAutoDetectChanged(true);
        if (typeof repo.createSmsIngestKey !== 'function') {
          throw new Error(ingestCopy.toasts.setupFailed);
        }
        const created = await repo.createSmsIngestKey('IOS_SHORTCUT');
        setRevealedKey(created.ingestKey);
        setKeyStatus(created.status);
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
      } catch (err) {
        toast.error(resolveCopyErrorMessage(err, ingestCopy.toasts.setupFailed), ingestCopy.title);
      }
    }
  );

  const { execute: runRevokeKey, isSubmitting: isRevokingKey } = useGuardedMutation(async () => {
    try {
      if (typeof repo.revokeSmsIngestKey === 'function') {
        await repo.revokeSmsIngestKey();
      }
      await SmsBackgroundBridge.disableBackgroundCapture();
      setRevealedKey(null);
      await refreshState();
      toast.info(ingestCopy.toasts.keyRevoked, ingestCopy.title);
    } catch (err) {
      toast.error(resolveCopyErrorMessage(err, ingestCopy.toasts.setupFailed), ingestCopy.title);
    }
  });

  const { execute: runTestPing, isSubmitting: isTestingPing } = useGuardedMutation(async () => {
    try {
      const outcome = await SmsService.captureSmsAlert({
        sender: 'VM-TESTBK',
        body: 'Paid Rs. 125.00 from A/C **4102 to Blue Tokai Coffee Ref: TESTPING' + Date.now(),
      });
      if (outcome.ingested) {
        toast.success(ingestCopy.ios.testPingSuccess, ingestCopy.title);
      } else {
        toast.info(outcome.reason || ingestCopy.toasts.setupFailed, ingestCopy.title);
      }
    } catch (err) {
      toast.error(resolveCopyErrorMessage(err, ingestCopy.toasts.setupFailed), ingestCopy.title);
    }
  });

  const renderPermissionBadge = (status: string) => {
    const isOk = status === 'granted';
    const isBlocked = status === 'blocked';
    return (
      <View
        style={{
          backgroundColor: isOk ? colors.incomeBg : isBlocked ? colors.expenseBg : colors.primaryBg,
          borderColor: isOk ? colors.incomeBorder : isBlocked ? colors.expenseBorder : colors.primaryBorder,
        }}
        className="px-2 py-0.5 rounded-full border"
      >
        <Text
          style={{
            color: isOk ? colors.income : isBlocked ? colors.expense : colors.primaryLight,
            fontFamily: 'Inter-SemiBold',
          }}
          className="text-[10px]"
        >
          {isOk
            ? ingestCopy.android.grantedBadge
            : isBlocked
              ? ingestCopy.android.blockedBadge
              : ingestCopy.android.deniedBadge}
        </Text>
      </View>
    );
  };

  return (
    <DrawerShell visible={visible} onClose={onClose}>
      <DrawerHeader
        title={ingestCopy.title}
        subtitle={
          Platform.OS === 'android'
            ? ingestCopy.androidSubtitle
            : Platform.OS === 'ios'
              ? ingestCopy.iosSubtitle
              : ingestCopy.webSubtitle
        }
        onClose={onClose}
      />

      <View className="px-5 pt-4 pb-8 gap-y-4">
        {/* Privacy Guarantee Pill */}
        <View
          style={{
            backgroundColor: isDark ? 'rgba(16, 185, 129, 0.08)' : '#f0fdf4',
            borderColor: colors.incomeBorder,
          }}
          className="p-3 rounded-2xl border flex-row items-center gap-x-2.5"
        >
          <ShieldCheck size={16} color={colors.income} />
          <Text style={{ color: colors.income, fontFamily: 'Inter-Medium' }} className="text-xs flex-1">
            {ingestCopy.privacyBadge}
          </Text>
        </View>

        {/* Master Server Toggle */}
        <View
          style={{ backgroundColor: colors.bgCardSubtle, borderColor: colors.border }}
          className="p-3.5 rounded-2xl border flex-row items-center justify-between gap-x-3"
        >
          <View className="flex-1">
            <Text style={{ color: colors.textPrimary, fontFamily: 'Inter-SemiBold' }} className="text-sm">
              {ingestCopy.masterToggleLabel}
            </Text>
            <Text style={{ color: colors.textSecondary, fontFamily: 'Inter-Regular' }} className="text-xs mt-0.5">
              {ingestCopy.masterToggleHint}
            </Text>
          </View>
          <ToggleSwitch
            value={autoDetectSms}
            disabled={isTogglingMaster}
            onValueChange={(next) => {
              Haptics.selectionAsync().catch(() => {});
              void runToggleMaster(next);
            }}
            accessibilityLabel={ingestCopy.masterToggleLabel}
          />
        </View>

        {Platform.OS === 'android' ? (
          <>
            {/* Android Device Permissions */}
            <View
              style={{ backgroundColor: colors.bgCard, borderColor: colors.border }}
              className="rounded-2xl border overflow-hidden"
            >
              <View className="px-3.5 pt-3 pb-1.5">
                <Text style={{ color: colors.textSecondary, fontFamily: 'Inter-Bold' }} className="text-[11px] uppercase tracking-wider">
                  {ingestCopy.android.permissionTitle}
                </Text>
              </View>

              {/* RECEIVE_SMS */}
              <View className="px-3.5 py-2.5 flex-row items-center justify-between gap-x-3">
                <View className="flex-1">
                  <View className="flex-row items-center gap-x-2">
                    <Text style={{ color: colors.textPrimary, fontFamily: 'Inter-SemiBold' }} className="text-xs">
                      {ingestCopy.android.smsPermLabel}
                    </Text>
                    {renderPermissionBadge(permState.receiveSms)}
                  </View>
                  <Text style={{ color: colors.textSecondary, fontFamily: 'Inter-Regular' }} className="text-[11px] mt-1">
                    {ingestCopy.android.smsPermRationale}
                  </Text>
                </View>
                {permState.receiveSms !== 'granted' ? (
                  <Pressable
                    onPress={async () => {
                      if (permState.receiveSms === 'blocked') {
                        await PermissionService.openAppSettings();
                      } else {
                        await PermissionService.requestReceiveSmsPermission();
                        await refreshState();
                      }
                    }}
                    style={{ backgroundColor: colors.primaryBg, borderColor: colors.primaryBorder }}
                    className="px-3 py-1.5 rounded-xl border"
                  >
                    <Text style={{ color: colors.primaryLight, fontFamily: 'Inter-SemiBold' }} className="text-xs">
                      {permState.receiveSms === 'blocked'
                        ? ingestCopy.android.openSettingsCta
                        : ingestCopy.android.grantCta}
                    </Text>
                  </Pressable>
                ) : (
                  <CheckCircle2 size={18} color={colors.income} />
                )}
              </View>

              {/* POST_NOTIFICATIONS */}
              <View
                style={{ borderTopColor: colors.borderDivider }}
                className="px-3.5 py-2.5 border-t flex-row items-center justify-between gap-x-3"
              >
                <View className="flex-1">
                  <View className="flex-row items-center gap-x-2">
                    <Text style={{ color: colors.textPrimary, fontFamily: 'Inter-SemiBold' }} className="text-xs">
                      {ingestCopy.android.notifPermLabel}
                    </Text>
                    {renderPermissionBadge(permState.postNotifications)}
                  </View>
                  <Text style={{ color: colors.textSecondary, fontFamily: 'Inter-Regular' }} className="text-[11px] mt-1">
                    {ingestCopy.android.notifPermRationale}
                  </Text>
                </View>
                {permState.postNotifications !== 'granted' ? (
                  <Pressable
                    onPress={async () => {
                      if (permState.postNotifications === 'blocked') {
                        await PermissionService.openAppSettings();
                      } else {
                        await PermissionService.requestNotificationPermission();
                        await refreshState();
                      }
                    }}
                    style={{ backgroundColor: colors.primaryBg, borderColor: colors.primaryBorder }}
                    className="px-3 py-1.5 rounded-xl border"
                  >
                    <Text style={{ color: colors.primaryLight, fontFamily: 'Inter-SemiBold' }} className="text-xs">
                      {permState.postNotifications === 'blocked'
                        ? ingestCopy.android.openSettingsCta
                        : ingestCopy.android.grantCta}
                    </Text>
                  </Pressable>
                ) : (
                  <Bell size={18} color={colors.income} />
                )}
              </View>
            </View>

            {/* Native Bridge Status */}
            <View
              style={{ backgroundColor: colors.bgCardSubtle, borderColor: colors.border }}
              className="p-3.5 rounded-2xl border gap-y-2"
            >
              <View className="flex-row items-center justify-between">
                <Text style={{ color: colors.textSecondary, fontFamily: 'Inter-Bold' }} className="text-[11px] uppercase tracking-wider">
                  {ingestCopy.android.syncStatusTitle}
                </Text>
                {bridgeStatus.queueCount > 0 ? (
                  <Text style={{ color: colors.primaryLight, fontFamily: 'JetBrainsMono-Medium' }} className="text-[11px]">
                    {ingestCopy.android.queuedCount(bridgeStatus.queueCount)}
                  </Text>
                ) : null}
              </View>
              <View className="flex-row items-center gap-x-2">
                {bridgeStatus.nativeModuleAvailable && bridgeStatus.enabled ? (
                  <CheckCircle2 size={15} color={colors.income} />
                ) : (
                  <AlertCircle size={15} color={colors.textSecondary} />
                )}
                <Text style={{ color: colors.textPrimary, fontFamily: 'Inter-Medium' }} className="text-xs flex-1">
                  {bridgeStatus.nativeModuleAvailable
                    ? bridgeStatus.enabled
                      ? ingestCopy.android.nativeReady
                      : ingestCopy.android.disableBackgroundCta
                    : ingestCopy.android.nativeBuildRequired}
                </Text>
              </View>
              {bridgeStatus.lastCapturedAt ? (
                <Text style={{ color: colors.textMuted, fontFamily: 'Inter-Regular' }} className="text-[11px]">
                  {ingestCopy.android.lastCaptured(formatDateTimeDDMMYYYY(new Date(bridgeStatus.lastCapturedAt).toISOString()))}
                </Text>
              ) : null}
            </View>

            {/* OEM Battery Optimization Card */}
            <View
              style={{ backgroundColor: colors.bgCard, borderColor: colors.border }}
              className="p-3.5 rounded-2xl border gap-y-2.5"
            >
              <Text style={{ color: colors.textPrimary, fontFamily: 'Inter-SemiBold' }} className="text-xs">
                {ingestCopy.android.batteryTitle}
              </Text>
              <Text style={{ color: colors.textSecondary, fontFamily: 'Inter-Regular' }} className="text-[11px] leading-4">
                {ingestCopy.android.batteryBody}
              </Text>
              <Pressable
                onPress={() => void PermissionService.openBatteryOptimizationSettings()}
                style={{ backgroundColor: colors.bgCardSubtle, borderColor: colors.border }}
                className="self-start px-3 py-2 rounded-xl border"
              >
                <Text style={{ color: colors.primaryLight, fontFamily: 'Inter-SemiBold' }} className="text-xs">
                  {ingestCopy.android.batteryCta}
                </Text>
              </Pressable>
            </View>
          </>
        ) : (
          <>
            {/* iOS Shortcuts / Webhook Automation Guide */}
            <View
              style={{ backgroundColor: colors.bgCard, borderColor: colors.border }}
              className="p-3.5 rounded-2xl border gap-y-2"
            >
              <Text style={{ color: colors.textPrimary, fontFamily: 'Inter-SemiBold' }} className="text-xs">
                {ingestCopy.ios.sandboxNoteTitle}
              </Text>
              <Text style={{ color: colors.textSecondary, fontFamily: 'Inter-Regular' }} className="text-[11px] leading-4">
                {ingestCopy.ios.sandboxNoteBody}
              </Text>
            </View>

            {/* Key Generator & Status */}
            <View
              style={{ backgroundColor: colors.bgCard, borderColor: colors.border }}
              className="p-3.5 rounded-2xl border gap-y-3"
            >
              <View className="flex-row items-center justify-between">
                <View className="flex-row items-center gap-x-2">
                  <Key size={15} color={colors.primaryLight} />
                  <Text style={{ color: colors.textPrimary, fontFamily: 'Inter-SemiBold' }} className="text-xs">
                    {keyStatus.active && keyStatus.keyPrefix
                      ? ingestCopy.ios.activeKeyPrefix(keyStatus.keyPrefix)
                      : ingestCopy.ios.headerLabel}
                  </Text>
                </View>
                {keyStatus.active ? (
                  <Pressable
                    onPress={() => void runRevokeKey()}
                    disabled={isRevokingKey}
                    className="flex-row items-center gap-x-1"
                  >
                    <Trash2 size={13} color={colors.expense} />
                    <Text style={{ color: colors.expense, fontFamily: 'Inter-SemiBold' }} className="text-[11px]">
                      {ingestCopy.ios.revokeKeyCta}
                    </Text>
                  </Pressable>
                ) : null}
              </View>

              {revealedKey ? (
                <View
                  style={{ backgroundColor: colors.bgCardSubtle, borderColor: colors.primaryBorder }}
                  className="p-3 rounded-xl border gap-y-2"
                >
                  <Text style={{ color: colors.primaryLight, fontFamily: 'Inter-Medium' }} className="text-[11px]">
                    {ingestCopy.ios.keyGeneratedWarning}
                  </Text>
                  <Text
                    selectable
                    style={{ color: colors.textPrimary, fontFamily: 'JetBrainsMono-Medium' }}
                    className="text-xs"
                  >
                    {revealedKey}
                  </Text>
                  <View className="flex-row flex-wrap gap-2 mt-1">
                    <Pressable
                      onPress={async () => {
                        if (await copyTextSafe(revealedKey)) {
                          toast.success(ingestCopy.toasts.copied, ingestCopy.title);
                        }
                      }}
                      style={{ backgroundColor: colors.primaryBg, borderColor: colors.primaryBorder }}
                      className="px-2.5 py-1.5 rounded-lg border flex-row items-center gap-x-1"
                    >
                      <Copy size={12} color={colors.primaryLight} />
                      <Text style={{ color: colors.primaryLight, fontFamily: 'Inter-SemiBold' }} className="text-[11px]">
                        {ingestCopy.ios.copyKeyCta}
                      </Text>
                    </Pressable>
                    <Pressable
                      onPress={async () => {
                        if (await copyTextSafe(endpointUrl)) {
                          toast.success(ingestCopy.toasts.copied, ingestCopy.title);
                        }
                      }}
                      style={{ backgroundColor: colors.bgCard, borderColor: colors.border }}
                      className="px-2.5 py-1.5 rounded-lg border flex-row items-center gap-x-1"
                    >
                      <Copy size={12} color={colors.textSecondary} />
                      <Text style={{ color: colors.textSecondary, fontFamily: 'Inter-SemiBold' }} className="text-[11px]">
                        {ingestCopy.ios.copyUrlCta}
                      </Text>
                    </Pressable>
                    <Pressable
                      onPress={async () => {
                        const tpl = JSON.stringify({
                          sender: 'BANK-SMS',
                          body: 'Shortcut Input',
                          mode: 'auto',
                        });
                        if (await copyTextSafe(tpl)) {
                          toast.success(ingestCopy.toasts.copied, ingestCopy.title);
                        }
                      }}
                      style={{ backgroundColor: colors.bgCard, borderColor: colors.border }}
                      className="px-2.5 py-1.5 rounded-lg border flex-row items-center gap-x-1"
                    >
                      <Sparkles size={12} color={colors.textSecondary} />
                      <Text style={{ color: colors.textSecondary, fontFamily: 'Inter-SemiBold' }} className="text-[11px]">
                        {ingestCopy.ios.copyTemplateCta}
                      </Text>
                    </Pressable>
                  </View>
                </View>
              ) : null}

              <View className="flex-row gap-x-2">
                <ActionButton
                  onPress={() => void runGenerateShortcutKey()}
                  isLoading={isGeneratingKey}
                  label={keyStatus.active ? ingestCopy.ios.rotateKeyCta : ingestCopy.ios.generateKeyCta}
                  leftIcon={<RefreshCw size={14} color="#ffffff" />}
                  style={{ flex: 1, height: 42, borderRadius: 12 }}
                  textStyle={{ fontSize: 12 }}
                />
                <ActionButton
                  onPress={() => void runTestPing()}
                  isLoading={isTestingPing}
                  variant="secondary"
                  label={ingestCopy.ios.testPingCta}
                  style={{ height: 42, borderRadius: 12, paddingHorizontal: 14 }}
                  textStyle={{ fontSize: 12 }}
                />
              </View>
            </View>

            {/* 3-Step Apple Shortcuts Setup */}
            <View
              style={{ backgroundColor: colors.bgCardSubtle, borderColor: colors.border }}
              className="p-3.5 rounded-2xl border gap-y-1.5"
            >
              <Text style={{ color: colors.textSecondary, fontFamily: 'Inter-Bold' }} className="text-[11px] uppercase tracking-wider mb-1">
                {ingestCopy.ios.stepsTitle}
              </Text>
              <Text style={{ color: colors.textPrimary, fontFamily: 'Inter-Regular' }} className="text-xs leading-4">
                1. {ingestCopy.ios.step1}
              </Text>
              <Text style={{ color: colors.textPrimary, fontFamily: 'Inter-Regular' }} className="text-xs leading-4">
                2. {ingestCopy.ios.step2}
              </Text>
              <Text style={{ color: colors.textPrimary, fontFamily: 'Inter-Regular' }} className="text-xs leading-4">
                3. {ingestCopy.ios.step3}
              </Text>
            </View>
          </>
        )}
      </View>
    </DrawerShell>
  );
};
