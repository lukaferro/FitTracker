import {
  computed,
  DestroyRef,
  inject,
  InjectionToken,
  Injectable,
  signal,
} from '@angular/core';
import {
  Capacitor,
  type PluginListenerHandle,
  registerPlugin,
} from '@capacitor/core';
import { I18nService } from '../../features/shared/i18n.service';
import type { CapturedRestInfo, ScheduledReminderItem } from '../models';

export interface RestTimerNativeLabels {
  pause: string;
  resume: string;
  add15: string;
  skip: string;
  stopAlarm: string;
  pausedPrefix: string;
  runningSubtitle: string;
  fallbackTitle: string;
  finishedTitle: string;
  finishedBody: string;
  finishedBodyWithExercise: string;
}

export interface RestTimerNativeState {
  active: boolean;
  running: boolean;
  paused: boolean;
  endsAt: number;
  remainingSeconds: number;
  totalSeconds: number;
  overtime?: boolean;
  completedAt?: number;
  overtimeSeconds?: number;
  capturedActualRestSeconds?: number;
  capturedExtraRestSeconds?: number;
  capturedTargetRestSeconds?: number;
  capturedExerciseId?: string;
  exerciseName: string;
  setInfo?: string;
  workoutId: string;
  exerciseId?: string;
  completed?: boolean;
}

export interface NativePermissionStatus {
  notificationsGranted: boolean;
  exactAlarmGranted: boolean;
  fullScreenIntentGranted?: boolean;
  promotedNotificationsGranted?: boolean;
  batteryOptimizationIgnored?: boolean;
}

export interface RestTimerNativePlugin {
  start(options: {
    seconds: number;
    exerciseName: string;
    workoutId: string;
    exerciseId?: string;
    setInfo?: string;
    labels: RestTimerNativeLabels;
  }): Promise<RestTimerNativeState>;
  pause(): Promise<RestTimerNativeState>;
  resume(): Promise<RestTimerNativeState>;
  addSeconds(options: { delta: number }): Promise<RestTimerNativeState>;
  cancel(options?: { emitEvent?: boolean }): Promise<RestTimerNativeState>;
  confirmStartNextSet?(): Promise<RestTimerNativeState>;
  clearCapturedRest?(): Promise<void>;
  getState(): Promise<RestTimerNativeState>;
  getPendingWorkoutId(): Promise<{
    workoutId?: string | null;
    exerciseId?: string | null;
  }>;
  clearPendingWorkoutId(): Promise<void>;
  scheduleReminders?(options: {
    reminders: ScheduledReminderItem[];
    config?: Record<string, unknown>;
  }): Promise<void>;
  scheduleTestReminder?(options: {
    title: string;
    body: string;
    delaySeconds?: number;
  }): Promise<void>;
  cancelReminders?(): Promise<void>;
  getPermissionStatus?(): Promise<NativePermissionStatus>;
  openExactAlarmSettings?(): Promise<NativePermissionStatus>;
  openFullScreenIntentSettings?(): Promise<NativePermissionStatus>;
  openPromotedNotificationSettings?(): Promise<NativePermissionStatus>;
  openBatteryOptimizationSettings?(): Promise<NativePermissionStatus>;
  requestPermissionsIfNeeded?(options?: { source?: string }): Promise<NativePermissionStatus>;
  addListener(
    eventName: 'restTimerStateChanged',
    listenerFunc: (state: RestTimerNativeState) => void
  ): Promise<PluginListenerHandle>;
  addListener(
    eventName: 'restTimerOpenWorkout',
    listenerFunc: (payload: {
      workoutId?: string | null;
      exerciseId?: string | null;
    }) => void
  ): Promise<PluginListenerHandle>;
}

export interface RestTimerNativeBridge {
  isNative: () => boolean;
  plugin: RestTimerNativePlugin;
}

const RestTimerNative = registerPlugin<RestTimerNativePlugin>('RestTimerNative');

export const REST_TIMER_NATIVE_BRIDGE =
  new InjectionToken<RestTimerNativeBridge>('REST_TIMER_NATIVE_BRIDGE', {
    providedIn: 'root',
    factory: () => ({
      isNative: () => Capacitor.isNativePlatform(),
      plugin: RestTimerNative,
    }),
  });

@Injectable({
  providedIn: 'root',
})
export class TimerService {
  private readonly destroyRef = inject(DestroyRef);
  private readonly i18n = inject(I18nService);
  private readonly nativeBridge = inject(REST_TIMER_NATIVE_BRIDGE);

  private intervalId: ReturnType<typeof setInterval> | null = null;
  private overtimeIntervalId: ReturnType<typeof setInterval> | null = null;
  private endsAt = 0;
  private completedAtMs = 0;
  private activeWorkoutId = '';
  private activeExerciseId = '';
  private readonly listenerHandles: PluginListenerHandle[] = [];

  readonly remainingSeconds = signal(0);
  readonly totalSeconds = signal(0);
  readonly targetRestSeconds = signal(0);
  readonly isRunning = signal(false);
  readonly isPaused = signal(false);
  readonly isOvertime = signal(false);
  readonly overtimeSeconds = signal(0);
  readonly capturedRest = signal<CapturedRestInfo | null>(null);
  readonly exerciseName = signal('');
  readonly setInfo = signal('');
  readonly pendingOpenWorkoutId = signal<string | null>(null);
  readonly pendingFocusExerciseId = signal<string | null>(null);
  readonly deferredOpenWorkoutId = signal<string | null>(null);

  readonly isActive = computed(() => this.totalSeconds() > 0 || this.isOvertime());
  readonly isUrgent = computed(
    () => this.remainingSeconds() > 0 && this.remainingSeconds() <= 5
  );
  readonly progressPercent = computed(() => {
    const total = this.totalSeconds();
    if (total <= 0) {
      return 0;
    }
    const elapsed = total - this.remainingSeconds();
    return Math.min(100, Math.max(0, (elapsed / total) * 100));
  });
  readonly formattedTime = computed(() => this.formatSeconds(this.remainingSeconds()));
  readonly formattedOvertime = computed(() => `+${this.formatSeconds(this.overtimeSeconds())}`);
  readonly formattedTotalActualRest = computed(() =>
    this.formatSeconds(this.targetRestSeconds() + this.overtimeSeconds())
  );

  constructor() {
    let visibilityHandler: (() => void) | null = null;

    if (this.nativeBridge.isNative()) {
      this.attachNativeListeners();
      void this.syncFromNative();
      void this.loadPendingWorkoutId();

      if (typeof document !== 'undefined') {
        visibilityHandler = () => {
          if (!document.hidden) {
            // Pause local ticker briefly until native state arrives so stale timers never play a delayed beep (#1).
            this.clearTimerInterval();
            void this.syncFromNative();
            void this.loadPendingWorkoutId();
          }
        };
        document.addEventListener('visibilitychange', visibilityHandler);
      }
    }

    this.destroyRef.onDestroy(() => {
      this.clearTimerInterval();
      this.clearOvertimeInterval();
      if (visibilityHandler && typeof document !== 'undefined') {
        document.removeEventListener('visibilitychange', visibilityHandler);
      }
      for (const handle of this.listenerHandles) {
        void handle.remove().catch(() => undefined);
      }
      this.listenerHandles.length = 0;
    });
  }

  start(
    seconds: number,
    exerciseName = '',
    workoutId = '',
    exerciseId = '',
    setInfo = ''
  ): void {
    const clamped = Math.max(1, Math.min(600, Math.round(seconds)));
    this.clearTimerInterval();
    this.clearOvertimeInterval();
    this.isOvertime.set(false);
    this.overtimeSeconds.set(0);
    this.completedAtMs = 0;
    this.capturedRest.set(null);
    this.totalSeconds.set(clamped);
    this.targetRestSeconds.set(clamped);
    this.remainingSeconds.set(clamped);
    this.exerciseName.set(exerciseName);
    this.setInfo.set(setInfo);
    this.activeWorkoutId = workoutId;
    this.activeExerciseId = exerciseId;
    this.isPaused.set(false);
    this.isRunning.set(true);
    this.endsAt = Date.now() + clamped * 1000;
    this.saveLastActiveExerciseFallback(workoutId, exerciseId);
    this.startTicker();

    if (this.nativeBridge.isNative()) {
      void this.nativeBridge.plugin
        .start({
          seconds: clamped,
          exerciseName,
          workoutId,
          exerciseId,
          setInfo,
          labels: this.buildNativeLabels(),
        })
        .then((state) => {
          this.applyNativeState(state);
        })
        .catch(() => undefined);
    }
  }

  addSeconds(delta: number): void {
    if (!this.isActive()) {
      return;
    }

    if (this.nativeBridge.isNative()) {
      void this.nativeBridge.plugin
        .addSeconds({ delta })
        .then((state) => {
          this.applyNativeState(state);
        })
        .catch(() => undefined);
      return;
    }

    const nextRemaining = Math.max(
      0,
      Math.min(600, this.remainingSeconds() + delta)
    );
    if (nextRemaining === 0) {
      this.completeTimer();
      return;
    }

    this.remainingSeconds.set(nextRemaining);
    if (nextRemaining > this.totalSeconds()) {
      this.totalSeconds.set(nextRemaining);
      this.targetRestSeconds.set(nextRemaining);
    }

    if (!this.isPaused()) {
      this.endsAt = Date.now() + nextRemaining * 1000;
    }
  }

  confirmStartNextSet(): CapturedRestInfo | null {
    const target = Math.max(0, this.targetRestSeconds() || this.totalSeconds());
    const extra = this.isOvertime() ? Math.max(0, this.overtimeSeconds()) : 0;
    const actual = target + extra;
    const captured: CapturedRestInfo | null =
      actual > 0
        ? {
            exerciseId: this.activeExerciseId,
            targetRestSeconds: target,
            extraRestSeconds: extra,
            actualRestSeconds: actual,
          }
        : null;

    this.capturedRest.set(captured);
    this.resetState();

    if (
      this.nativeBridge.isNative() &&
      typeof this.nativeBridge.plugin.confirmStartNextSet === 'function'
    ) {
      void this.nativeBridge.plugin.confirmStartNextSet().catch(() => undefined);
    }
    return captured;
  }

  consumeCapturedRest(exerciseId?: string): number | null {
    const current = this.capturedRest();
    if (!current || current.actualRestSeconds <= 0) {
      return null;
    }
    if (exerciseId && current.exerciseId && current.exerciseId !== exerciseId) {
      return null;
    }
    this.capturedRest.set(null);
    if (
      this.nativeBridge.isNative() &&
      typeof this.nativeBridge.plugin.clearCapturedRest === 'function'
    ) {
      void this.nativeBridge.plugin.clearCapturedRest().catch(() => undefined);
    }
    return current.actualRestSeconds;
  }

  dismissOvertime(): void {
    this.resetState();
    if (this.nativeBridge.isNative()) {
      void this.nativeBridge.plugin
        .cancel({ emitEvent: false })
        .catch(() => undefined);
    }
  }

  togglePause(): void {
    if (!this.isActive()) {
      return;
    }

    if (this.nativeBridge.isNative()) {
      const action = this.isPaused()
        ? this.nativeBridge.plugin.resume()
        : this.nativeBridge.plugin.pause();
      void action
        .then((state) => {
          this.applyNativeState(state);
        })
        .catch(() => undefined);
      return;
    }

    if (this.isPaused()) {
      this.isPaused.set(false);
      this.isRunning.set(true);
      this.endsAt = Date.now() + this.remainingSeconds() * 1000;
      this.startTicker();
    } else {
      this.syncRemainingFromClock();
      this.clearTimerInterval();
      this.isPaused.set(true);
      this.isRunning.set(false);
    }
  }

  skip(): void {
    this.resetState();
    if (this.nativeBridge.isNative()) {
      void this.nativeBridge.plugin
        .cancel({ emitEvent: false })
        .catch(() => undefined);
    }
  }

  async syncFromNative(): Promise<void> {
    if (!this.nativeBridge.isNative()) {
      return;
    }
    try {
      const state = await this.nativeBridge.plugin.getState();
      this.applyNativeState(state);
    } catch {
      // Ignore native bridge errors
    }
  }

  async loadPendingWorkoutId(): Promise<void> {
    if (!this.nativeBridge.isNative()) {
      return;
    }
    try {
      const res = await this.nativeBridge.plugin.getPendingWorkoutId();
      const workoutId = res?.workoutId?.trim();
      const exerciseId = res?.exerciseId?.trim();
      if (workoutId) {
        this.pendingOpenWorkoutId.set(workoutId);
        const resolvedExerciseId =
          exerciseId || this.readLastActiveExerciseFallback(workoutId);
        if (resolvedExerciseId) {
          this.pendingFocusExerciseId.set(resolvedExerciseId);
        }
      }
    } catch {
      // Ignore native bridge errors
    }
  }

  clearPendingOpenWorkoutId(): void {
    this.pendingOpenWorkoutId.set(null);
    if (this.nativeBridge.isNative()) {
      void this.nativeBridge.plugin
        .clearPendingWorkoutId()
        .catch(() => undefined);
    }
  }

  clearPendingFocusExerciseId(): void {
    this.pendingFocusExerciseId.set(null);
  }

  async requestNativePermissionsOnStartup(): Promise<void> {
    if (
      !this.nativeBridge.isNative() ||
      typeof this.nativeBridge.plugin.requestPermissionsIfNeeded !== 'function'
    ) {
      return;
    }
    try {
      await this.nativeBridge.plugin.requestPermissionsIfNeeded({
        source: 'startup',
      });
    } catch {
      // Ignore permission prompt failures
    }
  }

  deferOpenWorkoutUntilOnline(workoutId: string): void {
    const clean = workoutId.trim();
    if (clean) {
      this.deferredOpenWorkoutId.set(clean);
    }
  }

  clearDeferredOpenWorkoutId(): void {
    this.deferredOpenWorkoutId.set(null);
  }

  private attachNativeListeners(): void {
    void this.nativeBridge.plugin
      .addListener('restTimerStateChanged', (state) => {
        this.applyNativeState(state);
      })
      .then((handle) => this.listenerHandles.push(handle))
      .catch(() => undefined);

    void this.nativeBridge.plugin
      .addListener('restTimerOpenWorkout', (payload) => {
        const id = payload?.workoutId?.trim();
        const exerciseId = payload?.exerciseId?.trim();
        if (id) {
          this.pendingOpenWorkoutId.set(id);
          const resolvedExerciseId =
            exerciseId || this.readLastActiveExerciseFallback(id);
          if (resolvedExerciseId) {
            this.pendingFocusExerciseId.set(resolvedExerciseId);
          }
        }
      })
      .then((handle) => this.listenerHandles.push(handle))
      .catch(() => undefined);
  }

  private applyNativeState(state: RestTimerNativeState | null | undefined): void {
    if (!state) {
      return;
    }

    const wasActive = this.isActive();
    const isHidden = typeof document !== 'undefined' && document.hidden;

    if (
      typeof state.capturedActualRestSeconds === 'number' &&
      state.capturedActualRestSeconds > 0
    ) {
      this.capturedRest.set({
        exerciseId: state.capturedExerciseId ?? '',
        targetRestSeconds: Math.max(0, state.capturedTargetRestSeconds ?? 0),
        extraRestSeconds: Math.max(0, state.capturedExtraRestSeconds ?? 0),
        actualRestSeconds: Math.round(state.capturedActualRestSeconds),
      });
    }

    if (state.overtime) {
      if (state.completed && !isHidden) {
        this.triggerAlert();
      }
      this.clearTimerInterval();
      this.activeWorkoutId = state.workoutId ?? '';
      this.activeExerciseId = state.exerciseId ?? '';
      this.exerciseName.set(state.exerciseName ?? '');
      this.setInfo.set(state.setInfo ?? '');
      const target = Math.max(0, state.totalSeconds || this.targetRestSeconds());
      this.totalSeconds.set(target);
      this.targetRestSeconds.set(target);
      this.remainingSeconds.set(0);
      this.isRunning.set(false);
      this.isPaused.set(false);
      this.endsAt = 0;
      this.completedAtMs =
        typeof state.completedAt === 'number' && state.completedAt > 0
          ? state.completedAt
          : Date.now() - Math.max(0, state.overtimeSeconds ?? 0) * 1000;
      this.isOvertime.set(true);
      this.syncOvertimeFromClock();
      this.startOvertimeTicker();
      return;
    }

    if (!state.active || state.totalSeconds <= 0) {
      // Only trigger in-app alert if native explicitly flagged completion while visible (#1).
      if (state.completed && wasActive && !isHidden) {
        this.triggerAlert();
      }
      this.resetState();
      return;
    }

    this.clearOvertimeInterval();
    this.isOvertime.set(false);
    this.overtimeSeconds.set(0);
    this.completedAtMs = 0;
    this.activeWorkoutId = state.workoutId ?? '';
    this.activeExerciseId = state.exerciseId ?? '';
    this.exerciseName.set(state.exerciseName ?? '');
    this.setInfo.set(state.setInfo ?? '');
    this.totalSeconds.set(Math.max(1, state.totalSeconds));
    this.targetRestSeconds.set(Math.max(1, state.totalSeconds));

    if (state.paused || !state.running) {
      this.clearTimerInterval();
      this.isPaused.set(true);
      this.isRunning.set(false);
      this.endsAt = 0;
      this.remainingSeconds.set(Math.max(1, state.remainingSeconds));
      return;
    }

    const targetEndsAt =
      state.endsAt > 0
        ? state.endsAt
        : Date.now() + Math.max(1, state.remainingSeconds) * 1000;
    const msLeft = targetEndsAt - Date.now();
    if (msLeft <= 0) {
      this.clearTimerInterval();
      this.remainingSeconds.set(0);
      this.isRunning.set(false);
      this.isPaused.set(false);
      this.endsAt = 0;
      this.completedAtMs = targetEndsAt;
      this.isOvertime.set(true);
      this.syncOvertimeFromClock();
      this.startOvertimeTicker();
      return;
    }

    this.endsAt = targetEndsAt;
    this.remainingSeconds.set(Math.max(1, Math.ceil(msLeft / 1000)));
    this.isPaused.set(false);
    this.isRunning.set(true);
    this.startTicker();
  }

  private buildNativeLabels(): RestTimerNativeLabels {
    const isIt = this.i18n.lang() === 'it';
    if (isIt) {
      return {
        pause: 'Pausa',
        resume: 'Riprendi',
        add15: '+15 s',
        skip: 'Salta',
        stopAlarm: 'Ferma sveglia',
        pausedPrefix: 'In pausa',
        runningSubtitle: 'Recupero in corso',
        fallbackTitle: 'Recupero',
        finishedTitle: 'Recupero terminato',
        finishedBody: 'Pronto per la prossima serie',
        finishedBodyWithExercise: 'Pronto per la prossima serie di %s',
      };
    }
    return {
      pause: 'Pause',
      resume: 'Resume',
      add15: '+15 s',
      skip: 'Skip',
      stopAlarm: 'Stop alarm',
      pausedPrefix: 'Paused',
      runningSubtitle: 'Rest timer running',
      fallbackTitle: 'Rest Timer',
      finishedTitle: 'Rest complete',
      finishedBody: 'Ready for your next set',
      finishedBodyWithExercise: 'Ready for your next set of %s',
    };
  }

  private startTicker(): void {
    this.clearTimerInterval();
    this.intervalId = setInterval(() => {
      this.syncRemainingFromClock();
    }, 250);
  }

  private syncRemainingFromClock(): void {
    const msLeft = this.endsAt - Date.now();
    if (msLeft <= 0) {
      if (
        this.nativeBridge.isNative() &&
        typeof document !== 'undefined' &&
        document.hidden
      ) {
        return;
      }
      // If expired > 2.5s ago (e.g. WebView was suspended in background), reset silently without delayed beep (#1).
      if (msLeft <= -2500) {
        this.resetState();
        if (this.nativeBridge.isNative()) {
          void this.nativeBridge.plugin
            .cancel({ emitEvent: false })
            .catch(() => undefined);
        }
        return;
      }
      this.completeTimer();
      return;
    }
    const secsLeft = Math.ceil(msLeft / 1000);
    if (secsLeft !== this.remainingSeconds()) {
      this.remainingSeconds.set(secsLeft);
    }
  }

  private completeTimer(): void {
    this.triggerAlert();
    this.clearTimerInterval();
    const target = Math.max(0, this.totalSeconds());
    this.targetRestSeconds.set(target);
    this.remainingSeconds.set(0);
    this.isRunning.set(false);
    this.isPaused.set(false);
    this.endsAt = 0;
    this.completedAtMs = Date.now();
    this.isOvertime.set(true);
    this.overtimeSeconds.set(0);
    this.startOvertimeTicker();
  }

  private resetState(): void {
    this.clearTimerInterval();
    this.clearOvertimeInterval();
    this.remainingSeconds.set(0);
    this.totalSeconds.set(0);
    this.targetRestSeconds.set(0);
    this.isRunning.set(false);
    this.isPaused.set(false);
    this.isOvertime.set(false);
    this.overtimeSeconds.set(0);
    this.completedAtMs = 0;
    this.activeWorkoutId = '';
    this.activeExerciseId = '';
    this.endsAt = 0;
    this.exerciseName.set('');
    this.setInfo.set('');
  }

  private startOvertimeTicker(): void {
    this.clearOvertimeInterval();
    this.overtimeIntervalId = setInterval(() => {
      this.syncOvertimeFromClock();
    }, 250);
  }

  private syncOvertimeFromClock(): void {
    if (!this.isOvertime() || this.completedAtMs <= 0) {
      return;
    }
    const elapsed = Math.max(0, Math.floor((Date.now() - this.completedAtMs) / 1000));
    if (elapsed !== this.overtimeSeconds()) {
      this.overtimeSeconds.set(elapsed);
    }
  }

  private clearOvertimeInterval(): void {
    if (this.overtimeIntervalId !== null) {
      clearInterval(this.overtimeIntervalId);
      this.overtimeIntervalId = null;
    }
  }

  private formatSeconds(totalSeconds: number): string {
    const secs = Math.max(0, Math.floor(totalSeconds));
    const mins = Math.floor(secs / 60);
    const rem = secs % 60;
    return `${String(mins).padStart(2, '0')}:${String(rem).padStart(2, '0')}`;
  }

  private saveLastActiveExerciseFallback(
    workoutId: string,
    exerciseId: string
  ): void {
    if (!workoutId || !exerciseId || typeof localStorage === 'undefined') {
      return;
    }
    try {
      localStorage.setItem(`fittracker_last_exercise_${workoutId}`, exerciseId);
    } catch {
      // Ignore storage errors
    }
  }

  private readLastActiveExerciseFallback(workoutId: string): string | null {
    if (!workoutId || typeof localStorage === 'undefined') {
      return null;
    }
    try {
      const value = localStorage.getItem(`fittracker_last_exercise_${workoutId}`);
      return value && value.trim() ? value.trim() : null;
    } catch {
      return null;
    }
  }

  private clearTimerInterval(): void {
    if (this.intervalId !== null) {
      clearInterval(this.intervalId);
      this.intervalId = null;
    }
  }

  private triggerAlert(): void {
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      try {
        navigator.vibrate([200, 100, 200]);
      } catch {
        // Ignore vibration permission errors
      }
    }

    if (typeof window === 'undefined') {
      return;
    }

    try {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) {
        return;
      }
      const ctx = new AudioCtx();
      const now = ctx.currentTime;
      this.scheduleBeep(ctx, 880, now, 0.14);
      this.scheduleBeep(ctx, 1174.66, now + 0.18, 0.22);
      setTimeout(() => {
        void ctx.close().catch(() => undefined);
      }, 650);
    } catch {
      // Ignore audio errors when autoplay/context is blocked
    }
  }

  private scheduleBeep(
    ctx: AudioContext,
    frequency: number,
    startTime: number,
    duration: number
  ): void {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(frequency, startTime);

    gain.gain.setValueAtTime(0.001, startTime);
    gain.gain.exponentialRampToValueAtTime(0.18, startTime + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.001, startTime + duration);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(startTime);
    osc.stop(startTime + duration + 0.02);
  }
}
