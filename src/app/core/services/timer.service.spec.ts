import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  REST_TIMER_NATIVE_BRIDGE,
  type RestTimerNativeBridge,
  type RestTimerNativeState,
  TimerService,
} from './timer.service';

interface ListenerRegistry {
  stateChanged: ((state: RestTimerNativeState) => void)[];
  openWorkout: ((payload: {
    workoutId?: string | null;
    exerciseId?: string | null;
  }) => void)[];
}

function createMockNativeBridge(isNative: boolean) {
  const listeners: ListenerRegistry = {
    stateChanged: [],
    openWorkout: [],
  };

  let currentState: RestTimerNativeState = {
    active: false,
    running: false,
    paused: false,
    endsAt: 0,
    remainingSeconds: 0,
    totalSeconds: 0,
    exerciseName: '',
    workoutId: '',
  };

  const plugin = {
    start: vi.fn(
      async (opts: {
        seconds: number;
        exerciseName: string;
        workoutId: string;
      }) => {
        currentState = {
          active: true,
          running: true,
          paused: false,
          endsAt: Date.now() + opts.seconds * 1000,
          remainingSeconds: opts.seconds,
          totalSeconds: opts.seconds,
          exerciseName: opts.exerciseName,
          workoutId: opts.workoutId,
        };
        return { ...currentState };
      }
    ),
    pause: vi.fn(async () => {
      currentState = {
        ...currentState,
        running: false,
        paused: true,
        endsAt: 0,
      };
      return { ...currentState };
    }),
    resume: vi.fn(async () => {
      currentState = {
        ...currentState,
        running: true,
        paused: false,
        endsAt: Date.now() + currentState.remainingSeconds * 1000,
      };
      return { ...currentState };
    }),
    addSeconds: vi.fn(async ({ delta }: { delta: number }) => {
      const next = Math.max(0, currentState.remainingSeconds + delta);
      currentState = {
        ...currentState,
        remainingSeconds: next,
        totalSeconds: Math.max(currentState.totalSeconds, next),
        endsAt: currentState.paused ? 0 : Date.now() + next * 1000,
      };
      return { ...currentState };
    }),
    cancel: vi.fn(async () => {
      currentState = {
        active: false,
        running: false,
        paused: false,
        endsAt: 0,
        remainingSeconds: 0,
        totalSeconds: 0,
        exerciseName: '',
        workoutId: '',
      };
      return { ...currentState };
    }),
    getState: vi.fn(async () => ({ ...currentState })),
    getPendingWorkoutId: vi.fn(async () => ({
      workoutId: null as string | null,
    })),
    clearPendingWorkoutId: vi.fn(async () => undefined),
    requestPermissionsIfNeeded: vi.fn(async () => ({
      notificationsGranted: true,
      exactAlarmGranted: true,
    })),
    addListener: vi.fn(async (eventName: string, cb: unknown) => {
      if (eventName === 'restTimerStateChanged') {
        listeners.stateChanged.push(
          cb as (state: RestTimerNativeState) => void
        );
      } else if (eventName === 'restTimerOpenWorkout') {
        listeners.openWorkout.push(
          cb as (payload: {
            workoutId?: string | null;
            exerciseId?: string | null;
          }) => void
        );
      }
      return { remove: vi.fn(async () => undefined) };
    }),
  };

  const bridge: RestTimerNativeBridge = {
    isNative: () => isNative,
    plugin: plugin as unknown as RestTimerNativeBridge['plugin'],
  };

  return {
    bridge,
    plugin,
    listeners,
    setState(next: RestTimerNativeState) {
      currentState = { ...next };
    },
  };
}

async function flushMicrotasks(): Promise<void> {
  for (let i = 0; i < 6; i += 1) {
    await Promise.resolve();
  }
}

describe('TimerService (Web)', () => {
  let service: TimerService;

  beforeEach(() => {
    localStorage.clear();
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

  it('marks timer as urgent in the last 5 seconds and transitions to positive overtime at 0', () => {
    service.start(10, 'Lat Machine');
    expect(service.isUrgent()).toBe(false);

    vi.advanceTimersByTime(5000);
    expect(service.remainingSeconds()).toBe(5);
    expect(service.isUrgent()).toBe(true);

    vi.advanceTimersByTime(5200);
    expect(service.isOvertime()).toBe(true);
    expect(service.isActive()).toBe(true);
    expect(service.isRunning()).toBe(false);
    expect(service.isUrgent()).toBe(false);
    expect(service.remainingSeconds()).toBe(0);
    expect(service.formattedOvertime()).toBe('+00:00');

    vi.advanceTimersByTime(25000);
    expect(service.overtimeSeconds()).toBe(25);
    expect(service.formattedOvertime()).toBe('+00:25');
    expect(service.formattedTotalActualRest()).toBe('00:35');
  });

  it('captures exact rest on confirmStartNextSet and consumes it for the matching exercise', () => {
    service.start(90, 'Squat', 'workout-1', 'exercise-42');
    vi.advanceTimersByTime(90200);

    expect(service.isOvertime()).toBe(true);

    vi.advanceTimersByTime(35000);
    expect(service.overtimeSeconds()).toBe(35);
    expect(service.formattedTotalActualRest()).toBe('02:05');

    const captured = service.confirmStartNextSet();
    expect(captured).toEqual({
      exerciseId: 'exercise-42',
      targetRestSeconds: 90,
      extraRestSeconds: 35,
      actualRestSeconds: 125,
    });
    expect(service.isOvertime()).toBe(false);
    expect(service.isActive()).toBe(false);
    expect(service.capturedRest()).toEqual(captured);

    expect(service.consumeCapturedRest('exercise-99')).toBeNull();
    expect(service.consumeCapturedRest('exercise-42')).toBe(125);
    expect(service.capturedRest()).toBeNull();
  });

  it('dismisses overtime without capturing rest', () => {
    service.start(60, 'Deadlift', 'workout-2', 'exercise-7');
    vi.advanceTimersByTime(60200);

    expect(service.isOvertime()).toBe(true);

    vi.advanceTimersByTime(20000);
    expect(service.overtimeSeconds()).toBe(20);

    service.dismissOvertime();
    expect(service.isOvertime()).toBe(false);
    expect(service.isActive()).toBe(false);
    expect(service.capturedRest()).toBeNull();
    expect(service.consumeCapturedRest('exercise-7')).toBeNull();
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

describe('TimerService (RestTimerNative Android bridge)', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it('does not call RestTimerNative when running on web', async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-12-04T12:00:00Z'));
    const { bridge, plugin } = createMockNativeBridge(false);

    TestBed.configureTestingModule({
      providers: [{ provide: REST_TIMER_NATIVE_BRIDGE, useValue: bridge }],
    });
    const service = TestBed.inject(TimerService);

    service.start(60, 'Squat', 'wk-1');
    await service.requestNativePermissionsOnStartup();
    service.addSeconds(15);
    service.togglePause();
    service.skip();
    await flushMicrotasks();

    expect(plugin.requestPermissionsIfNeeded).not.toHaveBeenCalled();
    expect(plugin.start).not.toHaveBeenCalled();
    expect(plugin.pause).not.toHaveBeenCalled();
    expect(plugin.addSeconds).not.toHaveBeenCalled();
    expect(plugin.cancel).not.toHaveBeenCalled();
    expect(plugin.getState).not.toHaveBeenCalled();
  });

  it('delegates start, pause, resume, addSeconds, and skip to RestTimerNative', async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-12-04T12:00:00Z'));
    const { bridge, plugin } = createMockNativeBridge(true);

    TestBed.configureTestingModule({
      providers: [{ provide: REST_TIMER_NATIVE_BRIDGE, useValue: bridge }],
    });
    const service = TestBed.inject(TimerService);
    await flushMicrotasks();

    service.start(90, 'Panca Piana', 'wk-upper');
    await flushMicrotasks();

    expect(plugin.start).toHaveBeenCalledTimes(1);
    expect(plugin.start.mock.calls[0][0]).toMatchObject({
      seconds: 90,
      exerciseName: 'Panca Piana',
      workoutId: 'wk-upper',
    });
    expect(service.isActive()).toBe(true);
    expect(service.isRunning()).toBe(true);

    service.togglePause();
    await flushMicrotasks();
    expect(plugin.pause).toHaveBeenCalledTimes(1);
    expect(service.isPaused()).toBe(true);
    expect(service.isRunning()).toBe(false);

    service.togglePause();
    await flushMicrotasks();
    expect(plugin.resume).toHaveBeenCalledTimes(1);
    expect(service.isPaused()).toBe(false);
    expect(service.isRunning()).toBe(true);

    service.addSeconds(15);
    await flushMicrotasks();
    expect(plugin.addSeconds).toHaveBeenCalledWith({ delta: 15 });
    expect(service.remainingSeconds()).toBe(105);

    service.skip();
    await flushMicrotasks();
    expect(plugin.cancel).toHaveBeenCalledWith({ emitEvent: false });
    expect(service.isActive()).toBe(false);
  });

  it('restores active timer state on cold start and reacts to native notification actions', async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-12-04T12:00:00Z'));
    const mock = createMockNativeBridge(true);
    mock.setState({
      active: true,
      running: false,
      paused: true,
      endsAt: 0,
      remainingSeconds: 42,
      totalSeconds: 90,
      exerciseName: 'Rematore',
      workoutId: 'wk-pull',
    });
    mock.plugin.getPendingWorkoutId.mockResolvedValue({ workoutId: 'wk-pull' });

    TestBed.configureTestingModule({
      providers: [{ provide: REST_TIMER_NATIVE_BRIDGE, useValue: mock.bridge }],
    });
    const service = TestBed.inject(TimerService);
    await flushMicrotasks();

    expect(service.isActive()).toBe(true);
    expect(service.isPaused()).toBe(true);
    expect(service.remainingSeconds()).toBe(42);
    expect(service.formattedTime()).toBe('00:42');
    expect(service.exerciseName()).toBe('Rematore');
    expect(service.pendingOpenWorkoutId()).toBe('wk-pull');

    // Notification action resumes and updates state via listener
    mock.listeners.stateChanged[0]?.({
      active: true,
      running: true,
      paused: false,
      endsAt: Date.now() + 42000,
      remainingSeconds: 42,
      totalSeconds: 90,
      exerciseName: 'Rematore',
      workoutId: 'wk-pull',
    });
    expect(service.isPaused()).toBe(false);
    expect(service.isRunning()).toBe(true);

    // Notification tap while running emits open workout event
    mock.listeners.openWorkout[0]?.({ workoutId: 'wk-legs' });
    expect(service.pendingOpenWorkoutId()).toBe('wk-legs');

    service.clearPendingOpenWorkoutId();
    expect(service.pendingOpenWorkoutId()).toBeNull();
    expect(mock.plugin.clearPendingWorkoutId).toHaveBeenCalledTimes(1);

    // Native alarm completion clears timer cleanly without re-calling cancel
    mock.listeners.stateChanged[0]?.({
      active: false,
      running: false,
      paused: false,
      endsAt: 0,
      remainingSeconds: 0,
      totalSeconds: 0,
      exerciseName: '',
      workoutId: '',
      completed: true,
    });
    expect(service.isActive()).toBe(false);
    expect(mock.plugin.cancel).not.toHaveBeenCalled();
  });

  it('requests notification and exact alarm permissions on native startup', async () => {
    const mock = createMockNativeBridge(true);
    TestBed.configureTestingModule({
      providers: [{ provide: REST_TIMER_NATIVE_BRIDGE, useValue: mock.bridge }],
    });
    const service = TestBed.inject(TimerService);

    await service.requestNativePermissionsOnStartup();
    expect(mock.plugin.requestPermissionsIfNeeded).toHaveBeenCalledWith({
      source: 'startup',
    });
  });

  it('transitions silently to overtime without firing a delayed alert when expired far in the past (#1)', async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-12-04T12:00:00Z'));
    const vibrateSpy = vi.fn();
    Object.defineProperty(navigator, 'vibrate', {
      value: vibrateSpy,
      configurable: true,
    });

    const mock = createMockNativeBridge(true);
    TestBed.configureTestingModule({
      providers: [{ provide: REST_TIMER_NATIVE_BRIDGE, useValue: mock.bridge }],
    });
    const service = TestBed.inject(TimerService);
    await flushMicrotasks();

    service.start(10, 'Leg Press', 'wk-legs', 'ex-leg-press');
    await flushMicrotasks();
    vibrateSpy.mockClear();

    // Simulate OS suspending WebView for 30 seconds past timer end
    vi.setSystemTime(new Date('2026-12-04T12:00:40Z'));
    await service.syncFromNative();

    expect(service.isOvertime()).toBe(true);
    expect(service.isActive()).toBe(true);
    expect(service.overtimeSeconds()).toBe(30);
    expect(service.formattedOvertime()).toBe('+00:30');
    expect(vibrateSpy).not.toHaveBeenCalled();
  });

  it('passes exerciseId and restores pendingFocusExerciseId when notification is tapped (#8)', async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-12-04T12:00:00Z'));
    const mock = createMockNativeBridge(true);
    mock.plugin.getPendingWorkoutId.mockResolvedValue({
      workoutId: 'wk-upper',
      exerciseId: 'ex-incline-press',
    } as { workoutId: string | null; exerciseId?: string | null });

    TestBed.configureTestingModule({
      providers: [{ provide: REST_TIMER_NATIVE_BRIDGE, useValue: mock.bridge }],
    });
    const service = TestBed.inject(TimerService);
    await flushMicrotasks();

    expect(service.pendingOpenWorkoutId()).toBe('wk-upper');
    expect(service.pendingFocusExerciseId()).toBe('ex-incline-press');

    service.start(90, 'Panca', 'wk-upper', 'ex-bench');
    await flushMicrotasks();
    expect(mock.plugin.start.mock.calls[0][0]).toMatchObject({
      workoutId: 'wk-upper',
      exerciseId: 'ex-bench',
    });

    mock.listeners.openWorkout[0]?.({
      workoutId: 'wk-upper',
      exerciseId: 'ex-bench',
    });
    expect(service.pendingFocusExerciseId()).toBe('ex-bench');

    service.clearPendingFocusExerciseId();
    expect(service.pendingFocusExerciseId()).toBeNull();
  });
});
