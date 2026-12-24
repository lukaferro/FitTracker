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
import type { ScheduledReminderItem } from '../models';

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
  private finishedBannerTimeoutId: ReturnType<typeof setTimeout> | null = null;
  private endsAt = 0;
  private activeWorkoutId = '';
  private activeExerciseId = '';
  private readonly listenerHandles: PluginListenerHandle[] = [];

  readonly remainingSeconds = signal(0);
  readonly totalSeconds = signal(0);
  readonly isRunning = signal(false);
  readonly isPaused = signal(false);
  readonly justCompleted = signal(false);
  readonly exerciseName = signal('');
  readonly setInfo = signal('');
  readonly pendingOpenWorkoutId = signal<string | null>(null);
  readonly pendingFocusExerciseId = signal<string | null>(null);
  readonly deferredOpenWorkoutId = signal<string | null>(null);

  readonly isActive = computed(() => this.totalSeconds() > 0 || this.justCompleted());
  readonly isUrgent = computed(
    () => this.remainingSeconds() > 0 && this.remainingSeconds() <= 10
  );
  readonly progressPercent = computed(() => {
    const total = this.totalSeconds();
    if (total <= 0) {
      return 0;
    }
    const elapsed = total - this.remainingSeconds();
    return Math.min(100, Math.max(0, (elapsed / total) * 100));
  });
  readonly formattedTime = computed(() => {
    const secs = Math.max(0, this.remainingSeconds());
    const mins = Math.floor(secs / 60);
    const rem = secs % 60;
    return `${String(mins).padStart(2, '0')}:${String(rem).padStart(2, '0')}`;
  });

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
      this.clearFinishedBannerTimeout();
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
    this.clearFinishedBannerTimeout();
    this.justCompleted.set(false);
    this.totalSeconds.set(clamped);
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
    }

    if (!this.isPaused()) {
      this.endsAt = Date.now() + nextRemaining * 1000;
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

    if (!state.active || state.totalSeconds <= 0) {
      // Only trigger in-app alert if native explicitly flagged completion while visible (#1).
      if (state.completed && wasActive && !isHidden) {
        this.triggerAlert();
      }
      this.resetState();
      return;
    }

    this.activeWorkoutId = state.workoutId ?? '';
    this.activeExerciseId = state.exerciseId ?? '';
    this.exerciseName.set(state.exerciseName ?? '');
    this.setInfo.set(state.setInfo ?? '');
    this.justCompleted.set(false);
    this.totalSeconds.set(Math.max(1, state.totalSeconds));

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
      // Stale expiration (> 2.5s ago while backgrounded) must reset silently (#1).
      if (wasActive && !isHidden && msLeft > -2500) {
        this.triggerAlert();
      }
      this.resetState();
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
    this.resetState(true);
    if (this.nativeBridge.isNative()) {
      void this.nativeBridge.plugin
        .cancel({ emitEvent: false })
        .catch(() => undefined);
    }
  }

  private resetState(showFinishedPulse = false): void {
    this.clearTimerInterval();
    this.clearFinishedBannerTimeout();
    this.remainingSeconds.set(0);
    this.totalSeconds.set(0);
    this.isRunning.set(false);
    this.isPaused.set(false);
    this.activeWorkoutId = '';
    this.activeExerciseId = '';
    this.endsAt = 0;
    if (showFinishedPulse) {
      this.justCompleted.set(true);
      this.finishedBannerTimeoutId = setTimeout(() => {
        this.justCompleted.set(false);
        this.exerciseName.set('');
        this.setInfo.set('');
        this.finishedBannerTimeoutId = null;
      }, 2500);
    } else {
      this.justCompleted.set(false);
      this.exerciseName.set('');
      this.setInfo.set('');
    }
  }

  private clearFinishedBannerTimeout(): void {
    if (this.finishedBannerTimeoutId !== null) {
      clearTimeout(this.finishedBannerTimeoutId);
      this.finishedBannerTimeoutId = null;
    }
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
