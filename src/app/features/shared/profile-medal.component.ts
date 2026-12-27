import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  inject,
  input,
  OnInit,
  signal,
} from '@angular/core';
import { LevelEmblemComponent } from './level-emblem.component';

const MIN_MEDAL_GLITCH_MS = 6_000;
const MAX_MEDAL_GLITCH_MS = 14_000;
const MEDAL_GLITCH_DURATION_MS = 145;

@Component({
  selector: 'app-profile-medal',
  imports: [LevelEmblemComponent],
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

      <!-- Evolving Level Emblem (changes with level tier, #18) -->
      <app-level-emblem
        class="relative -mt-2 h-[calc(100%-16px)] w-[calc(100%-16px)]"
        [level]="level()"
        [class.medal-glitch-active]="isGlitching()"
      />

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
