import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { TimerService } from '../../core/services/timer.service';

@Component({
  selector: 'app-rest-timer-bar',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (timer.isActive()) {
      @let urgent = timer.isUrgent();
      <div
        class="fixed inset-x-0 bottom-0 z-40 mx-auto max-w-lg px-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]"
      >
        <div
          class="overflow-hidden rounded-2xl border bg-[#1A1D24]/95 shadow-2xl backdrop-blur-md accent-transition"
          [style.border-color]="
            urgent ? 'rgba(245, 158, 11, 0.55)' : 'rgba(6, 182, 212, 0.45)'
          "
        >
          <!-- Top Progress Bar -->
          <div class="h-1.5 w-full bg-white/10">
            <div
              class="h-full transition-[width,background-color] duration-200 ease-linear"
              [style.width.%]="timer.progressPercent()"
              [style.background-color]="urgent ? '#F59E0B' : '#06B6D4'"
            ></div>
          </div>

          <div class="flex items-center justify-between gap-3 px-4 py-3">
            <!-- Countdown + Label -->
            <div class="min-w-0">
              <div class="flex items-center gap-1.5">
                <span
                  class="h-2 w-2 rounded-full"
                  [class.animate-ping]="urgent"
                  [style.background-color]="urgent ? '#F59E0B' : '#06B6D4'"
                ></span>
                <span
                  class="text-[11px] font-bold uppercase tracking-wider"
                  [style.color]="urgent ? '#F59E0B' : '#06B6D4'"
                >
                  @if (timer.isPaused()) {
                    Recupero in pausa
                  } @else if (urgent) {
                    Quasi pronto!
                  } @else {
                    Recupero
                  }
                </span>
              </div>

              <div class="mt-0.5 flex items-baseline gap-2.5">
                <span
                  class="text-3xl font-extrabold tracking-tight tabular-nums"
                  [style.color]="urgent ? '#FBBF24' : '#F3F4F6'"
                >
                  {{ timer.formattedTime() }}
                </span>
                @if (timer.exerciseName()) {
                  <span class="truncate text-xs text-zinc-400">
                    {{ timer.exerciseName() }}
                  </span>
                }
              </div>
            </div>

            <!-- Tactile Controls -->
            <div class="flex shrink-0 items-center gap-1.5">
              <button
                type="button"
                (click)="timer.addSeconds(-15)"
                aria-label="Sottrai 15 secondi"
                class="min-h-[48px] min-w-[48px] rounded-xl border border-white/10 bg-[#222631] px-2.5 text-xs font-bold text-zinc-200 tabular-nums active:scale-95"
              >
                -15s
              </button>

              <button
                type="button"
                (click)="timer.addSeconds(15)"
                aria-label="Aggiungi 15 secondi"
                class="min-h-[48px] min-w-[48px] rounded-xl border border-white/10 bg-[#222631] px-2.5 text-xs font-bold text-zinc-200 tabular-nums active:scale-95"
              >
                +15s
              </button>

              <button
                type="button"
                (click)="timer.togglePause()"
                [attr.aria-label]="timer.isPaused() ? 'Riprendi timer' : 'Metti in pausa'"
                class="flex min-h-[48px] min-w-[48px] items-center justify-center rounded-xl border border-white/10 bg-[#222631] text-zinc-200 active:scale-95"
              >
                @if (timer.isPaused()) {
                  <svg class="h-5 w-5" viewBox="0 0 20 20" fill="currentColor">
                    <path
                      d="M6.3 2.84A1.5 1.5 0 0 0 4 4.11v11.78a1.5 1.5 0 0 0 2.3 1.27l9.344-5.891a1.5 1.5 0 0 0 0-2.538L6.3 2.841Z"
                    />
                  </svg>
                } @else {
                  <svg class="h-5 w-5" viewBox="0 0 20 20" fill="currentColor">
                    <path
                      d="M5.75 3a.75.75 0 0 0-.75.75v12.5c0 .414.336.75.75.75h1.5a.75.75 0 0 0 .75-.75V3.75A.75.75 0 0 0 7.25 3h-1.5ZM12.75 3a.75.75 0 0 0-.75.75v12.5c0 .414.336.75.75.75h1.5a.75.75 0 0 0 .75-.75V3.75a.75.75 0 0 0-.75-.75h-1.5Z"
                    />
                  </svg>
                }
              </button>

              <button
                type="button"
                (click)="timer.skip()"
                class="min-h-[48px] rounded-xl px-3 text-xs font-bold active:scale-95 accent-transition"
                [style.background-color]="urgent ? '#F59E0B' : '#06B6D4'"
                style="color: #0F1115"
              >
                Salta
              </button>
            </div>
          </div>
        </div>
      </div>
    }
  `,
})
export class RestTimerBarComponent {
  protected readonly timer = inject(TimerService);
}
