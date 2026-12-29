import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { TimerService } from '../../core/services/timer.service';
import { I18nService } from '../shared/i18n.service';

@Component({
  selector: 'app-rest-timer-bar',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (timer.isActive()) {
      @if (timer.isOvertime()) {
        <aside
          aria-label="Extra Rest Timer"
          data-testid="rest-timer-overtime"
          class="timer-pill-enter fixed bottom-[calc(env(safe-area-inset-bottom)+1rem)] left-1/2 z-40 w-[calc(100%-1.5rem)] max-w-md -translate-x-1/2"
        >
          <div
            class="flex flex-col gap-2.5 rounded-md border border-tertiary border-t-tertiary/80 bg-surface-container-high/95 p-3 shadow-[0_0_24px_rgba(16,185,129,0.28)] backdrop-blur-xl"
          >
            <div class="flex items-center justify-between gap-2">
              <div class="flex min-w-0 flex-1 flex-col gap-0.5">
                <div class="flex min-w-0 items-center gap-1.5">
                  <span class="shrink-0 font-label text-[10px] leading-tight font-bold tracking-wider text-tertiary uppercase">
                    +{{ i18n.t('timer.overtimeLabel') }}
                  </span>
                  <span class="truncate font-mono text-[10px] text-on-surface-variant tabular-nums">
                    · {{ i18n.t('timer.totalRest') }} {{ timer.formattedTotalActualRest() }}
                  </span>
                </div>
                <span
                  data-testid="rest-timer-overtime-value"
                  class="block font-mono text-[24px] leading-7 font-bold whitespace-nowrap text-tertiary tabular-nums"
                >
                  {{ timer.formattedOvertime() }}
                </span>
                @if (timer.exerciseName()) {
                  <p class="truncate font-body text-[11px] text-on-surface-variant">
                    {{ timer.exerciseName() }}
                  </p>
                }
              </div>

              <div class="flex shrink-0 items-center gap-1.5">
                <button
                  type="button"
                  data-testid="start-next-set-btn"
                  (click)="timer.confirmStartNextSet()"
                  class="spring-interact inline-flex min-h-11 items-center gap-1 rounded-sm bg-tertiary px-2.5 font-mono text-[11px] font-bold tracking-wide whitespace-nowrap text-[#05070D] uppercase shadow-[0_0_12px_rgba(16,185,129,0.45)]"
                >
                  <span class="material-symbols-outlined text-[16px]" aria-hidden="true">
                    play_arrow
                  </span>
                  {{ i18n.t('timer.startSet') }}
                </button>

                <button
                  type="button"
                  data-testid="dismiss-overtime-btn"
                  (click)="timer.dismissOvertime()"
                  aria-label="Chiudi timer extra"
                  class="spring-interact inline-flex min-h-11 min-w-10 items-center justify-center rounded-sm border border-outline-variant bg-surface-container-low text-on-surface-variant hover:border-error hover:text-error"
                >
                  <span class="material-symbols-outlined text-[18px]" aria-hidden="true">
                    close
                  </span>
                </button>
              </div>
            </div>

            <div class="grid grid-cols-12 gap-1" aria-hidden="true">
              @for (idx of segmentIndices; track idx) {
                <div
                  class="h-2.5 rounded-sm bg-tertiary shadow-[0_0_8px_rgba(16,185,129,0.7)]"
                ></div>
              }
            </div>
          </div>
        </aside>
      } @else {
        @let urgent = timer.isUrgent();
        <aside
          aria-label="Arcade Rest Timer"
          class="timer-pill-enter fixed bottom-[calc(env(safe-area-inset-bottom)+1rem)] left-1/2 z-40 w-[calc(100%-1.5rem)] max-w-md -translate-x-1/2"
        >
          <div
            class="flex flex-col gap-2.5 rounded-md border bg-surface-container-high/95 p-3 backdrop-blur-xl"
            [class.timer-heartbeat-idle]="!urgent"
            [class.timer-heartbeat-urgent]="urgent"
            [class]="
              urgent
                ? 'border-secondary border-t-on-secondary-container'
                : 'border-secondary/70 border-t-on-secondary-container/70'
            "
          >
            <div class="flex items-center justify-between gap-2">
              <div class="flex min-w-0 flex-1 flex-col gap-0.5">
                <div class="flex min-w-0 items-center gap-1.5">
                  <span
                    class="shrink-0 font-label text-[10px] leading-tight uppercase"
                    [class]="urgent ? 'text-primary' : 'text-secondary'"
                  >
                    @if (timer.isPaused()) {
                      {{ i18n.t('timer.paused') }}
                    } @else if (urgent) {
                      {{ i18n.t('timer.go') }}
                    } @else {
                      {{ i18n.t('timer.rest') }}
                    }
                  </span>
                  @if (timer.exerciseName()) {
                    <span class="truncate font-body text-[11px] text-on-surface-variant">
                      · {{ timer.exerciseName() }}
                    </span>
                  }
                </div>
                <span
                  data-testid="rest-timer-countdown-value"
                  class="block font-mono text-[26px] leading-7 font-bold whitespace-nowrap text-on-surface tabular-nums"
                >
                  {{ timer.formattedTime() }}
                </span>
              </div>

              <div class="flex shrink-0 items-center gap-1">
                <button
                  type="button"
                  (click)="timer.addSeconds(-15)"
                  aria-label="Sottrai 15 secondi"
                  class="spring-interact min-h-11 min-w-10 rounded-sm border border-outline-variant bg-surface-container-low px-1.5 font-mono text-[12px] font-semibold text-on-surface tabular-nums hover:border-secondary hover:text-secondary"
                >
                  -15s
                </button>

                <button
                  type="button"
                  (click)="timer.addSeconds(15)"
                  aria-label="Aggiungi 15 secondi"
                  class="spring-interact min-h-11 min-w-10 rounded-sm border border-outline-variant bg-surface-container-low px-1.5 font-mono text-[12px] font-semibold text-on-surface tabular-nums hover:border-secondary hover:text-secondary"
                >
                  +15s
                </button>

                <button
                  type="button"
                  (click)="timer.togglePause()"
                  [attr.aria-label]="timer.isPaused() ? 'Riprendi timer' : 'Pausa timer'"
                  class="spring-interact inline-flex min-h-11 min-w-10 items-center justify-center rounded-sm border border-outline-variant bg-surface-container-low text-on-surface hover:border-primary hover:text-primary"
                >
                  <span class="material-symbols-outlined text-[18px]" aria-hidden="true">
                    {{ timer.isPaused() ? 'play_arrow' : 'pause' }}
                  </span>
                </button>

                <button
                  type="button"
                  (click)="timer.skip()"
                  aria-label="Salta timer"
                  class="spring-interact inline-flex min-h-11 min-w-11 items-center justify-center rounded-sm bg-secondary text-on-secondary hover:bg-on-secondary-container"
                >
                  <span class="material-symbols-outlined text-[20px]" aria-hidden="true">
                    skip_next
                  </span>
                </button>
              </div>
            </div>

            <!-- 12-Segment Glowing Laser Amber Arcade Bar -->
            <div class="grid grid-cols-12 gap-1" aria-hidden="true">
              @for (idx of segmentIndices; track idx) {
                <div
                  class="h-2.5 rounded-sm transition-colors duration-150"
                  [class]="
                    idx < litSegments()
                      ? urgent
                        ? 'bg-primary shadow-[0_0_8px_rgba(6,182,212,0.85)]'
                        : 'bg-secondary shadow-[0_0_8px_rgba(245,158,11,0.7)]'
                      : 'border border-outline-variant/60 bg-surface-container-low'
                  "
                ></div>
              }
            </div>
          </div>
        </aside>
      }
    }
  `,
})
export class RestTimerBarComponent {
  protected readonly timer = inject(TimerService);
  protected readonly i18n = inject(I18nService);
  protected readonly segmentIndices = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11];

  protected readonly litSegments = computed(() => {
    const total = Math.max(1, this.timer.totalSeconds());
    const rem = Math.max(0, this.timer.remainingSeconds());
    return Math.min(12, Math.max(0, Math.ceil((rem / total) * 12)));
  });
}
