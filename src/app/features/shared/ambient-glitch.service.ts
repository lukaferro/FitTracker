import { DestroyRef, inject, Injectable, signal } from '@angular/core';

const MIN_INTERVAL_MS = 20_000;
const MAX_INTERVAL_MS = 40_000;
const GLITCH_DURATION_MS = 95;

@Injectable({
  providedIn: 'root',
})
export class AmbientGlitchService {
  private readonly destroyRef = inject(DestroyRef);

  private scheduleTimer: ReturnType<typeof setTimeout> | null = null;
  private resetTimer: ReturnType<typeof setTimeout> | null = null;

  readonly isGridGlitching = signal(false);
  readonly isTitleGlitching = signal(false);

  constructor() {
    if (typeof window !== 'undefined') {
      this.scheduleNextGlitch();
      this.destroyRef.onDestroy(() => this.clearTimers());
    }
  }

  private scheduleNextGlitch(): void {
    const delay =
      MIN_INTERVAL_MS +
      Math.floor(Math.random() * (MAX_INTERVAL_MS - MIN_INTERVAL_MS));

    this.scheduleTimer = setTimeout(() => {
      const targetGrid = Math.random() < 0.45;
      if (targetGrid) {
        this.isGridGlitching.set(true);
      } else {
        this.isTitleGlitching.set(true);
      }

      this.resetTimer = setTimeout(() => {
        this.isGridGlitching.set(false);
        this.isTitleGlitching.set(false);
        this.scheduleNextGlitch();
      }, GLITCH_DURATION_MS);
    }, delay);
  }

  private clearTimers(): void {
    if (this.scheduleTimer !== null) {
      clearTimeout(this.scheduleTimer);
      this.scheduleTimer = null;
    }
    if (this.resetTimer !== null) {
      clearTimeout(this.resetTimer);
      this.resetTimer = null;
    }
  }
}
