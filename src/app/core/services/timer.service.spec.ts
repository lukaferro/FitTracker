import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  REST_NOTIFICATION_BRIDGE,
  REST_TIMER_NOTIFICATION_ID,
  type RestNotificationBridge,
  TimerService,
} from './timer.service';

function createMockBridge(isNative: boolean) {
  const plugin = {
    checkPermissions: vi.fn().mockResolvedValue({ display: 'prompt' }),
    requestPermissions: vi.fn().mockResolvedValue({ display: 'granted' }),
    checkExactNotificationSetting: vi
      .fn()
      .mockResolvedValue({ exact_alarm: 'denied' }),
    createChannel: vi.fn().mockResolvedValue(undefined),
    schedule: vi.fn().mockResolvedValue({
      notifications: [{ id: REST_TIMER_NOTIFICATION_ID }],
    }),
    cancel: vi.fn().mockResolvedValue(undefined),
  };

  const bridge: RestNotificationBridge = {
    isNative: () => isNative,
    plugin: plugin as unknown as RestNotificationBridge['plugin'],
  };

  return { bridge, plugin };
}

async function flushMicrotasks(): Promise<void> {
  for (let i = 0; i < 6; i += 1) {
    await Promise.resolve();
  }
}

describe('TimerService', () => {
  let service: TimerService;

  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-12-04T12:00:00Z'));
    TestBed.configureTestingModule({});
    service = TestBed.inject(TimerService);
  });

  afterEach(() => {
    service.skip();
    vi.useRealTimers();
  });

  it('starts countdown and formats MM:SS properly', () => {
    service.start(90, 'Panca Inclinata');
    expect(service.isActive()).toBe(true);
    expect(service.isRunning()).toBe(true);
    expect(service.remainingSeconds()).toBe(90);
    expect(service.formattedTime()).toBe('01:30');
    expect(service.exerciseName()).toBe('Panca Inclinata');
    expect(service.isUrgent()).toBe(false);
  });

  it('marks timer as urgent in the last 5 seconds and completes at 0', () => {
    service.start(10, 'Lat Machine');
    vi.advanceTimersByTime(5000);
    expect(service.remainingSeconds()).toBe(5);
    expect(service.isUrgent()).toBe(true);

    vi.advanceTimersByTime(5200);
    expect(service.isActive()).toBe(false);
    expect(service.isRunning()).toBe(false);
    expect(service.remainingSeconds()).toBe(0);
  });

  it('supports addSeconds (+15 / -15) and skip', () => {
    service.start(60);
    service.addSeconds(15);
    expect(service.remainingSeconds()).toBe(75);
    expect(service.totalSeconds()).toBe(75);

    service.addSeconds(-15);
    expect(service.remainingSeconds()).toBe(60);

    service.skip();
    expect(service.isActive()).toBe(false);
    expect(service.remainingSeconds()).toBe(0);
  });
});

describe('TimerService local notifications', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it('does not invoke LocalNotifications on web platform', async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-12-04T12:00:00Z'));
    const { bridge, plugin } = createMockBridge(false);

    TestBed.configureTestingModule({
      providers: [{ provide: REST_NOTIFICATION_BRIDGE, useValue: bridge }],
    });
    const service = TestBed.inject(TimerService);

    service.start(60, 'Squat');
    service.addSeconds(15);
    service.skip();
    await flushMicrotasks();

    expect(plugin.checkPermissions).not.toHaveBeenCalled();
    expect(plugin.schedule).not.toHaveBeenCalled();
    expect(plugin.cancel).not.toHaveBeenCalled();
  });

  it('requests permission on first use and schedules inexact allowWhileIdle when exact alarm is denied', async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-12-04T12:00:00Z'));
    const { bridge, plugin } = createMockBridge(true);

    TestBed.configureTestingModule({
      providers: [{ provide: REST_NOTIFICATION_BRIDGE, useValue: bridge }],
    });
    const service = TestBed.inject(TimerService);

    service.start(90, 'Panca Piana');
    await flushMicrotasks();

    expect(plugin.checkPermissions).toHaveBeenCalledTimes(1);
    expect(plugin.requestPermissions).toHaveBeenCalledTimes(1);
    expect(plugin.createChannel).toHaveBeenCalledTimes(1);
    expect(plugin.checkExactNotificationSetting).toHaveBeenCalledTimes(1);
    expect(plugin.schedule).toHaveBeenCalledTimes(1);

    const scheduled = plugin.schedule.mock.calls[0][0].notifications[0];
    expect(scheduled.id).toBe(REST_TIMER_NOTIFICATION_ID);
    expect(scheduled.schedule.allowWhileIdle).toBe(true);
    expect(scheduled.isExactNotification).toBe(false);
    expect(scheduled.schedule.at.getTime()).toBe(
      new Date('2026-12-04T12:01:30Z').getTime()
    );
    expect(scheduled.body).toContain('Panca Piana');

    service.skip();
    await flushMicrotasks();
    expect(plugin.cancel).toHaveBeenCalledWith({
      notifications: [{ id: REST_TIMER_NOTIFICATION_ID }],
    });
  });

  it('reschedules on addSeconds/resume and cancels on pause and foreground completion', async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-12-04T12:00:00Z'));
    const { bridge, plugin } = createMockBridge(true);
    plugin.checkPermissions.mockResolvedValue({ display: 'granted' });
    plugin.checkExactNotificationSetting.mockResolvedValue({
      exact_alarm: 'granted',
    });

    TestBed.configureTestingModule({
      providers: [{ provide: REST_NOTIFICATION_BRIDGE, useValue: bridge }],
    });
    const service = TestBed.inject(TimerService);

    service.start(20, 'Military Press');
    await flushMicrotasks();
    expect(plugin.schedule).toHaveBeenCalledTimes(1);
    expect(plugin.schedule.mock.calls[0][0].notifications[0].isExactNotification).toBe(
      true
    );

    // Pause cancels notification
    service.togglePause();
    await flushMicrotasks();
    expect(plugin.cancel).toHaveBeenCalledTimes(1);

    // Resume reschedules
    vi.advanceTimersByTime(5000);
    service.togglePause();
    await flushMicrotasks();
    expect(plugin.schedule).toHaveBeenCalledTimes(2);

    // Adding seconds reschedules with updated timestamp
    service.addSeconds(15);
    await flushMicrotasks();
    expect(plugin.schedule).toHaveBeenCalledTimes(3);
    const updatedScheduledAt =
      plugin.schedule.mock.calls[2][0].notifications[0].schedule.at.getTime();
    expect(updatedScheduledAt).toBe(Date.now() + 35 * 1000);

    // Foreground completion cancels pending notification
    vi.advanceTimersByTime(35500);
    await flushMicrotasks();
    expect(service.isActive()).toBe(false);
    expect(plugin.cancel).toHaveBeenCalledTimes(2);
  });
});
