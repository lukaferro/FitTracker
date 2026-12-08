import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  inject,
  input,
  OnInit,
  signal,
} from '@angular/core';

const MIN_MEDAL_GLITCH_MS = 6_000;
const MAX_MEDAL_GLITCH_MS = 14_000;
const MEDAL_GLITCH_DURATION_MS = 145;

@Component({
  selector: 'app-profile-medal',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div
      class="relative flex h-[74px] w-[74px] shrink-0 items-center justify-center overflow-hidden rounded-sm border border-primary/70 bg-surface-container-low shadow-[0_0_22px_rgba(6,182,212,0.34),inset_0_0_12px_rgba(245,158,11,0.16)]"
      [attr.aria-label]="rank() + ' Level ' + level() + ' Medal'"
    >
      <span
        aria-hidden="true"
        class="crt-scanlines pointer-events-none absolute inset-0 opacity-55"
      ></span>

      <!-- Cyan Chromatic Aberration Layer -->
      <svg
        aria-hidden="true"
        viewBox="0 0 64 64"
        class="pointer-events-none absolute inset-1 h-[calc(100%-8px)] w-[calc(100%-8px)] opacity-0"
        [class.medal-glitch-cyan]="isGlitching()"
        fill="none"
      >
        <polygon
          points="32,4 54,14 58,34 44,54 32,60 20,54 6,34 10,14"
          stroke="#06B6D4"
          stroke-width="2.5"
        />
        <polygon
          points="14,22 6,28 14,34"
          fill="#06B6D4"
        />
        <polygon
          points="50,22 58,28 50,34"
          fill="#06B6D4"
        />
      </svg>

      <!-- Magenta Chromatic Aberration Layer -->
      <svg
        aria-hidden="true"
        viewBox="0 0 64 64"
        class="pointer-events-none absolute inset-1 h-[calc(100%-8px)] w-[calc(100%-8px)] opacity-0"
        [class.medal-glitch-magenta]="isGlitching()"
        fill="none"
      >
        <polygon
          points="32,4 54,14 58,34 44,54 32,60 20,54 6,34 10,14"
          stroke="#EC4899"
          stroke-width="2.5"
        />
        <polygon
          points="14,22 6,28 14,34"
          fill="#EC4899"
        />
        <polygon
          points="50,22 58,28 50,34"
          fill="#EC4899"
        />
      </svg>

      <!-- Core Arcade Crest SVG -->
      <svg
        aria-hidden="true"
        viewBox="0 0 64 64"
        class="relative h-[calc(100%-8px)] w-[calc(100%-8px)] drop-shadow-[0_0_8px_rgba(6,182,212,0.5)]"
        [class.medal-glitch-active]="isGlitching()"
        fill="none"
      >
        <defs>
          <linearGradient id="medal-rim" x1="8" y1="6" x2="56" y2="58" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stop-color="#06B6D4" />
            <stop offset="50%" stop-color="#F59E0B" />
            <stop offset="100%" stop-color="#EC4899" />
          </linearGradient>
          <linearGradient id="medal-core" x1="16" y1="12" x2="48" y2="52" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stop-color="#083344" />
            <stop offset="100%" stop-color="#191F32" />
          </linearGradient>
        </defs>

        <!-- Side Arcade Crest Wings -->
        <polygon points="12,20 3,27 12,34" fill="#F59E0B" fill-opacity="0.85" />
        <polygon points="52,20 61,27 52,34" fill="#F59E0B" fill-opacity="0.85" />

        <!-- Outer Octagonal Shield Crest -->
        <polygon
          points="32,5 52,14 55,34 43,52 32,59 21,52 9,34 12,14"
          fill="url(#medal-core)"
          stroke="url(#medal-rim)"
          stroke-width="2.5"
        />

        <!-- Top Chevron Star -->
        <polygon points="32,11 35,17 41,18 36,22 38,28 32,25 26,28 28,22 23,18 29,17" fill="#F59E0B" />
      </svg>

      <!-- Level Plate -->
      <div
        class="pointer-events-none absolute inset-x-0 bottom-1.5 flex flex-col items-center leading-none"
        [class.medal-glitch-active]="isGlitching()"
      >
        <span class="rounded-xs bg-surface/90 px-1.5 py-0.5 font-mono text-[10px] font-bold tracking-wider text-primary uppercase tabular-nums shadow-[0_0_8px_rgba(6,182,212,0.5)]">
          LVL {{ level() }}
        </span>
      </div>
    </div>
  `,
})
export class ProfileMedalComponent implements OnInit {
  private readonly destroyRef = inject(DestroyRef);

  readonly level = input<number>(1);
  readonly rank = input<string>('ROOKIE');

  protected readonly isGlitching = signal(false);

  private scheduleTimer: ReturnType<typeof setTimeout> | null = null;
  private resetTimer: ReturnType<typeof setTimeout> | null = null;

  ngOnInit(): void {
    if (typeof window !== 'undefined') {
      this.scheduleNextGlitch();
      this.destroyRef.onDestroy(() => this.clearTimers());
    }
  }

  private scheduleNextGlitch(): void {
    const delay =
      MIN_MEDAL_GLITCH_MS +
      Math.floor(Math.random() * (MAX_MEDAL_GLITCH_MS - MIN_MEDAL_GLITCH_MS));

    this.scheduleTimer = setTimeout(() => {
      this.isGlitching.set(true);
      this.resetTimer = setTimeout(() => {
        this.isGlitching.set(false);
        this.scheduleNextGlitch();
      }, MEDAL_GLITCH_DURATION_MS);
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
