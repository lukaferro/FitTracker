import { TestBed } from '@angular/core/testing';
import { describe, expect, it, vi } from 'vitest';
import { ReminderService } from './reminder.service';
import {
  type NativePermissionStatus,
  REST_TIMER_NATIVE_BRIDGE,
  type RestTimerNativeBridge,
} from './timer.service';

describe('ReminderService (native permission bridges)', () => {
  const sampleStatus: NativePermissionStatus = {
    notificationsGranted: true,
    exactAlarmGranted: true,
    promotedNotificationsGranted: true,
  };

  function setup(
    isNative: boolean,
    overrides: Partial<RestTimerNativeBridge['plugin']> = {}
  ) {
    const plugin = {
      start: vi.fn(),
      pause: vi.fn(),
      resume: vi.fn(),
      addSeconds: vi.fn(),
      cancel: vi.fn(),
      getState: vi.fn(),
      getPendingWorkoutId: vi.fn(),
      clearPendingWorkoutId: vi.fn(),
      addListener: vi.fn(async () => ({ remove: vi.fn(async () => undefined) })),
      getPermissionStatus: vi.fn(async () => sampleStatus),
      openPromotedNotificationSettings: vi.fn(async () => sampleStatus),
      ...overrides,
    };

    const bridge: RestTimerNativeBridge = {
      isNative: () => isNative,
      plugin: plugin as unknown as RestTimerNativeBridge['plugin'],
    };

    TestBed.configureTestingModule({
      providers: [{ provide: REST_TIMER_NATIVE_BRIDGE, useValue: bridge }],
    });

    return {
      service: TestBed.inject(ReminderService),
      plugin,
    };
  }

  it('delegates getPermissionStatus() to native plugin and returns null on web', async () => {
    const nativeCtx = setup(true);
    expect(await nativeCtx.service.getPermissionStatus()).toEqual(sampleStatus);
    expect(nativeCtx.plugin.getPermissionStatus).toHaveBeenCalledTimes(1);

    TestBed.resetTestingModule();
    const webCtx = setup(false);
    expect(await webCtx.service.getPermissionStatus()).toBeNull();
    expect(webCtx.plugin.getPermissionStatus).not.toHaveBeenCalled();
  });

  it('delegates openBatteryOptimizationSettings() on native and returns null on web', async () => {
    const nativeCtx = setup(true, {
      openBatteryOptimizationSettings: vi.fn(async () => ({
        ...sampleStatus,
        batteryOptimizationIgnored: true,
      })),
    });
    const result = await nativeCtx.service.openBatteryOptimizationSettings();
    expect(result?.batteryOptimizationIgnored).toBe(true);

    TestBed.resetTestingModule();
    const webCtx = setup(false);
    expect(await webCtx.service.openBatteryOptimizationSettings()).toBeNull();
  });

  it('delegates openPromotedNotificationSettings() on native and returns null on web or when missing', async () => {
    const nativeCtx = setup(true);
    expect(await nativeCtx.service.openPromotedNotificationSettings()).toEqual(
      sampleStatus
    );
    expect(
      nativeCtx.plugin.openPromotedNotificationSettings
    ).toHaveBeenCalledTimes(1);

    TestBed.resetTestingModule();
    const missingCtx = setup(true, {
      openPromotedNotificationSettings: undefined,
    });
    expect(
      await missingCtx.service.openPromotedNotificationSettings()
    ).toBeNull();

    TestBed.resetTestingModule();
    const webCtx = setup(false);
    expect(await webCtx.service.openPromotedNotificationSettings()).toBeNull();
    expect(
      webCtx.plugin.openPromotedNotificationSettings
    ).not.toHaveBeenCalled();
  });
});
