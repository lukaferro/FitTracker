import {
  computed,
  DestroyRef,
  inject,
  InjectionToken,
  Injectable,
  signal,
} from '@angular/core';
import { Capacitor } from '@capacitor/core';
import {
  LocalNotifications,
  type LocalNotificationsPlugin,
} from '@capacitor/local-notifications';
import { I18nService } from '../../features/shared/i18n.service';

export const REST_TIMER_NOTIFICATION_ID = 1001;
export const REST_TIMER_CHANNEL_ID = 'fittracker_rest_timer';

export interface RestNotificationBridge {
  isNative: () => boolean;
  plugin: Pick<
    LocalNotificationsPlugin,
    | 'checkPermissions'
    | 'requestPermissions'
    | 'checkExactNotificationSetting'
    | 'createChannel'
    | 'schedule'
    | 'cancel'
  >;
}

export const REST_NOTIFICATION_BRIDGE = new InjectionToken<RestNotificationBridge>(
  'REST_NOTIFICATION_BRIDGE',
  {
    providedIn: 'root',
    factory: () => ({
      isNative: () => Capacitor.isNativePlatform(),
      plugin: LocalNotifications,
    }),
  }
);

@Injectable({
  providedIn: 'root',
})
export class TimerService {
  private readonly destroyRef = inject(DestroyRef);
  private readonly i18n = inject(I18nService);
  private readonly notificationBridge = inject(REST_NOTIFICATION_BRIDGE);

  private intervalId: ReturnType<typeof setInterval> | null = null;
  private endsAt = 0;
  private notificationGeneration = 0;
  private permissionPromptAttempted = false;
  private channelCreated = false;

  readonly remainingSeconds = signal(0);
  readonly totalSeconds = signal(0);
  readonly isRunning = signal(false);
  readonly isPaused = signal(false);
  readonly exerciseName = signal('');

  readonly isActive = computed(() => this.totalSeconds() > 0);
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
  readonly formattedTime = computed(() => {
    const secs = Math.max(0, this.remainingSeconds());
    const mins = Math.floor(secs / 60);
    const rem = secs % 60;
    return `${String(mins).padStart(2, '0')}:${String(rem).padStart(2, '0')}`;
  });

  constructor() {
    this.destroyRef.onDestroy(() => {
      this.clearTimerInterval();
      this.cancelNativeRestNotification();
    });
  }

  start(seconds: number, exerciseName = ''): void {
    const clamped = Math.max(1, Math.round(seconds));
    this.clearTimerInterval();
    this.totalSeconds.set(clamped);
    this.remainingSeconds.set(clamped);
    this.exerciseName.set(exerciseName);
    this.isPaused.set(false);
    this.isRunning.set(true);
    this.endsAt = Date.now() + clamped * 1000;
    this.startTicker();
    void this.scheduleNativeRestNotification(this.endsAt, exerciseName);
  }

  addSeconds(delta: number): void {
    if (!this.isActive()) {
      return;
    }

    const nextRemaining = Math.max(0, Math.min(600, this.remainingSeconds() + delta));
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
      void this.scheduleNativeRestNotification(this.endsAt, this.exerciseName());
    }
  }

  togglePause(): void {
    if (!this.isActive()) {
      return;
    }

    if (this.isPaused()) {
      this.isPaused.set(false);
      this.isRunning.set(true);
      this.endsAt = Date.now() + this.remainingSeconds() * 1000;
      this.startTicker();
      void this.scheduleNativeRestNotification(this.endsAt, this.exerciseName());
    } else {
      this.syncRemainingFromClock();
      this.clearTimerInterval();
      this.isPaused.set(true);
      this.isRunning.set(false);
      this.cancelNativeRestNotification();
    }
  }

  skip(): void {
    this.resetState();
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
    this.resetState();
  }

  private resetState(): void {
    this.clearTimerInterval();
    this.cancelNativeRestNotification();
    this.remainingSeconds.set(0);
    this.totalSeconds.set(0);
    this.isRunning.set(false);
    this.isPaused.set(false);
    this.exerciseName.set('');
    this.endsAt = 0;
  }

  private async scheduleNativeRestNotification(
    targetEndsAtMs: number,
    exerciseName: string
  ): Promise<void> {
    const generation = ++this.notificationGeneration;
    if (!this.notificationBridge.isNative()) {
      return;
    }

    const plugin = this.notificationBridge.plugin;
    try {
      const hasPermission = await this.ensureNativeNotificationPermission(plugin);
      if (
        !hasPermission ||
        generation !== this.notificationGeneration ||
        !this.isRunning() ||
        this.isPaused()
      ) {
        return;
      }

      await this.ensureRestNotificationChannel(plugin);
      if (
        generation !== this.notificationGeneration ||
        !this.isRunning() ||
        this.isPaused()
      ) {
        return;
      }

      let exactAllowed = false;
      try {
        const exactStatus = await plugin.checkExactNotificationSetting();
        exactAllowed = exactStatus?.exact_alarm === 'granted';
      } catch {
        exactAllowed = false;
      }

      if (
        generation !== this.notificationGeneration ||
        !this.isRunning() ||
        this.isPaused()
      ) {
        return;
      }

      const isIt = this.i18n.lang() === 'it';
      const cleanName = exerciseName.trim();
      const title = isIt ? 'Recupero terminato' : 'Rest complete';
      const body = cleanName
        ? isIt
          ? `Pronto per la prossima serie di ${cleanName}`
          : `Ready for your next set of ${cleanName}`
        : isIt
          ? 'Pronto per la prossima serie'
          : 'Ready for your next set';

      await plugin.schedule({
        notifications: [
          {
            id: REST_TIMER_NOTIFICATION_ID,
            title,
            body,
            channelId: REST_TIMER_CHANNEL_ID,
            schedule: {
              at: new Date(targetEndsAtMs),
              allowWhileIdle: true,
            },
            isExactNotification: exactAllowed,
            autoCancel: true,
          },
        ],
      });
    } catch {
      // Native notification failures must not interrupt the workout rest timer
    }
  }

  private async ensureNativeNotificationPermission(
    plugin: RestNotificationBridge['plugin']
  ): Promise<boolean> {
    const current = await plugin.checkPermissions();
    if (current.display === 'granted') {
      return true;
    }
    if (this.permissionPromptAttempted) {
      return false;
    }
    this.permissionPromptAttempted = true;
    const requested = await plugin.requestPermissions();
    return requested.display === 'granted';
  }

  private async ensureRestNotificationChannel(
    plugin: RestNotificationBridge['plugin']
  ): Promise<void> {
    if (this.channelCreated) {
      return;
    }
    try {
      await plugin.createChannel({
        id: REST_TIMER_CHANNEL_ID,
        name: 'Timer Recupero',
        description: 'Avviso al termine del recupero tra le serie',
        importance: 4,
        visibility: 1,
        vibration: true,
      });
      this.channelCreated = true;
    } catch {
      // Channel creation may be a no-op or unsupported on some devices
    }
  }

  private cancelNativeRestNotification(): void {
    this.notificationGeneration += 1;
    if (!this.notificationBridge.isNative()) {
      return;
    }

    void this.notificationBridge.plugin
      .cancel({
        notifications: [{ id: REST_TIMER_NOTIFICATION_ID }],
      })
      .catch(() => undefined);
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
