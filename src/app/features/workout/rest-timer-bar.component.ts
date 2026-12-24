import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { TimerService } from '../../core/services/timer.service';
import { I18nService } from '../shared/i18n.service';

@Component({
  selector: 'app-rest-timer-bar',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (timer.isActive()) {
      @let urgent = timer.isUrgent();
      @let finished = timer.justCompleted();
      @let paused = timer.isPaused();
      <aside
        aria-label="Rest Timer"
        class="timer-pill-enter fixed bottom-4 left-1/2 z-40 w-[calc(100%-2rem)] max-w-sm -translate-x-1/2"
      >
        <div
          class="flex flex-col gap-2.5 border p-3.5 shadow-[0_14px_38px_rgba(0,0,0,0.82)] backdrop-blur-xl transition-colors duration-200"
          style="background-color: #05070D; clip-path: polygon(10px 0, 100% 0, 100% calc(100% - 10px), calc(100% - 10px) 100%, 0 100%, 0 10px);"
          [class.animate-pulse]="finished"
          [class]="
            finished
              ? 'border-[#22C55E] shadow-[0_0_26px_rgba(34,197,94,0.45)]'
              : urgent || paused
                ? 'border-[#F59E0B] shadow-[0_0_22px_rgba(245,158,11,0.3)]'
                : 'border-[#22D3EE]/80 shadow-[0_0_22px_rgba(34,211,238,0.28)]'
          "
        >
          <div class="flex items-center justify-between gap-2">
            <div class="min-w-0">
              <div class="flex items-center gap-2">
                <span
                  class="material-symbols-outlined shrink-0 text-[18px]"
                  [class]="
                    finished
                      ? 'text-[#22C55E]'
                      : urgent || paused
                        ? 'text-[#F59E0B]'
                        : 'text-[#22D3EE]'
                  "
                  aria-hidden="true"
                >
                  fitness_center
                </span>
                <span
                  class="font-label text-[11px] tracking-wider uppercase"
                  [class]="
                    finished
                      ? 'text-[#22C55E]'
                      : urgent || paused
                        ? 'text-[#F59E0B]'
                        : 'text-[#22D3EE]'
                  "
                >
                  @if (finished) {
                    {{ i18n.t('timer.go') }}
                  } @else if (paused) {
                    {{ i18n.t('timer.paused') }}
                  } @else if (urgent) {
                    {{ i18n.t('timer.rest') }}
                  } @else {
                    {{ i18n.t('timer.rest') }}
                  }
                </span>
                <span
                  class="font-mono text-[24px] leading-7 font-bold text-[#E1E2EC] tabular-nums"
                >
                  {{ timer.formattedTime() }}
                </span>
              </div>
              @if (timer.exerciseName() || timer.setInfo()) {
                <p class="mt-0.5 truncate font-body text-[11px] text-on-surface-variant">
                  {{ timer.exerciseName() }}
                  @if (timer.exerciseName() && timer.setInfo()) {
                    <span> · </span>
                  }
                  @if (timer.setInfo()) {
                    <span>{{ timer.setInfo() }}</span>
                  }
                </p>
              }
            </div>

            <div class="flex shrink-0 items-center gap-1">
              @if (!finished) {
                <button
                  type="button"
                  (click)="timer.togglePause()"
                  [attr.aria-label]="paused ? 'Riprendi timer' : 'Pausa timer'"
                  class="spring-interact inline-flex min-h-11 min-w-11 items-center justify-center rounded-sm border bg-surface-container-low"
                  [class]="
                    paused || urgent
                      ? 'border-[#F59E0B]/70 text-[#F59E0B]'
                      : 'border-[#22D3EE]/70 text-[#22D3EE]'
                  "
                >
                  <span class="material-symbols-outlined text-[18px]" aria-hidden="true">
                    {{ paused ? 'play_arrow' : 'pause' }}
                  </span>
                </button>

                <button
                  type="button"
                  (click)="timer.addSeconds(15)"
                  aria-label="Aggiungi 15 secondi"
                  class="spring-interact min-h-11 min-w-11 rounded-sm border border-outline-variant bg-surface-container-low px-2 font-mono text-[11px] font-semibold text-[#E1E2EC] tabular-nums hover:border-[#22D3EE]"
                >
                  +15s
                </button>
              }

              <button
                type="button"
                (click)="timer.skip()"
                aria-label="Salta timer"
                class="spring-interact inline-flex min-h-11 min-w-11 items-center justify-center rounded-sm font-mono text-[#05070D]"
                [class]="
                  finished
                    ? 'bg-[#22C55E]'
                    : urgent || paused
                      ? 'bg-[#F59E0B]'
                      : 'bg-[#22D3EE]'
                "
              >
                <span class="material-symbols-outlined text-[20px]" aria-hidden="true">
                  {{ finished ? 'check' : 'skip_next' }}
                </span>
              </button>
            </div>
          </div>

          <!-- 12-Segment B Cyber Edge Progress Bar -->
          <div class="grid grid-cols-12 gap-1" aria-hidden="true">
            @for (idx of segmentIndices; track idx) {
              <div
                class="h-2 rounded-sm transition-colors duration-150"
                [class]="
                  finished
                    ? 'bg-[#22C55E] shadow-[0_0_8px_rgba(34,197,94,0.8)]'
                    : idx < litSegments()
                      ? urgent || paused
                        ? 'bg-[#F59E0B] shadow-[0_0_8px_rgba(245,158,11,0.7)]'
                        : 'bg-[#22D3EE] shadow-[0_0_8px_rgba(34,211,238,0.8)]'
                      : 'border border-outline-variant/60 bg-surface-container-low'
                "
              ></div>
            }
          </div>
        </div>
      </aside>
    }
  `,
})
export class RestTimerBarComponent {
  protected readonly timer = inject(TimerService);
  protected readonly i18n = inject(I18nService);
  protected readonly segmentIndices = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11];

  protected readonly litSegments = computed(() => {
    if (this.timer.justCompleted()) {
      return 12;
    }
    const total = Math.max(1, this.timer.totalSeconds());
    const rem = Math.max(0, this.timer.remainingSeconds());
    return Math.min(12, Math.max(0, Math.ceil((rem / total) * 12)));
  });
}
