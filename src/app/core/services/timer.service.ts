import { computed, DestroyRef, inject, Injectable, signal } from '@angular/core';

@Injectable({
  providedIn: 'root',
})
export class TimerService {
  private readonly destroyRef = inject(DestroyRef);

  private intervalId: ReturnType<typeof setInterval> | null = null;
  private endsAt = 0;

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
    this.destroyRef.onDestroy(() => this.clearTimerInterval());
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
    } else {
      this.syncRemainingFromClock();
      this.clearTimerInterval();
      this.isPaused.set(true);
      this.isRunning.set(false);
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
    this.remainingSeconds.set(0);
    this.totalSeconds.set(0);
    this.isRunning.set(false);
    this.isPaused.set(false);
    this.exerciseName.set('');
    this.endsAt = 0;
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
