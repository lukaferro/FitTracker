import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { TimerService } from '../../core/services/timer.service';

@Component({
  selector: 'app-rest-timer-bar',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (timer.isActive()) {
      @let urgent = timer.isUrgent();
      <div
        class="timer-pill-enter fixed inset-x-0 bottom-[max(1rem,env(safe-area-inset-bottom))] z-40 mx-auto max-w-md px-3"
      >
        <div
          class="glass-pill relative overflow-hidden rounded-[30px] bg-[#080D18]/88 accent-transition"
          [class.timer-heartbeat-idle]="!urgent"
          [class.timer-heartbeat-urgent]="urgent"
        >
          <!-- Subtle HUD Scanlines -->
          <div
            aria-hidden="true"
            class="hud-scanlines pointer-events-none absolute inset-0 opacity-65"
          ></div>

          <!-- High-Intensity Cyan-Amber Pulse Overlay in Urgent Mode -->
          @if (urgent) {
            <div
              aria-hidden="true"
              class="pointer-events-none absolute inset-0 animate-pulse bg-gradient-to-r from-cyan-500/18 via-amber-500/20 to-amber-500/18"
            ></div>
          }

          <!-- Fluid Laser Progress Trail -->
          <div class="relative h-1.5 w-full bg-white/10">
            <div
              class="relative h-full transition-[width,background] duration-200 ease-linear"
              [style.width.%]="timer.progressPercent()"
              [style.background]="
                urgent
                  ? 'linear-gradient(90deg, #06B6D4, #F59E0B, #FDE047)'
                  : 'linear-gradient(90deg, #2563EB, #06B6D4, #67E8F9)'
              "
              [style.box-shadow]="
                urgent
                  ? '0 0 18px rgba(245, 158, 11, 0.95)'
                  : '0 0 16px rgba(6, 182, 212, 0.9)'
              "
            >
              <span
                class="absolute top-1/2 right-0 h-3 w-3 -translate-y-1/2 translate-x-1/2 rounded-full bg-white"
                [style.box-shadow]="
                  urgent
                    ? '0 0 14px 3px #F59E0B'
                    : '0 0 14px 3px #06B6D4'
                "
              ></span>
            </div>
          </div>

          <div class="relative flex items-center justify-between gap-2.5 px-4 py-3">
            <!-- Countdown + HUD Status -->
            <div class="min-w-0">
              <div class="flex items-center gap-1.5">
                <span
                  class="h-2 w-2 rounded-full"
                  [class.animate-ping]="urgent"
                  [class.animate-pulse]="!urgent"
                  [style.background-color]="urgent ? '#F59E0B' : '#06B6D4'"
                  [style.box-shadow]="
                    urgent ? '0 0 12px #F59E0B' : '0 0 12px #06B6D4'
                  "
                ></span>
                <span
                  class="font-mono text-[10px] font-black uppercase tracking-widest"
                  [style.color]="urgent ? '#FCD34D' : '#22D3EE'"
                >
                  @if (timer.isPaused()) {
                    PAUSA
                  } @else if (urgent) {
                    READY // GO!
                  } @else {
                    COOLDOWN
                  }
                </span>
              </div>

              <div class="mt-0.5 flex items-baseline gap-2">
                <span
                  class="text-3xl font-black tracking-tight tabular-nums"
                  [class.animate-pulse]="urgent"
                  [style.color]="urgent ? '#FEF08A' : '#FFFFFF'"
                  [style.text-shadow]="
                    urgent
                      ? '0 0 18px rgba(245, 158, 11, 0.65)'
                      : '0 0 16px rgba(6, 182, 212, 0.45)'
                  "
                >
                  {{ timer.formattedTime() }}
                </span>
                @if (timer.exerciseName()) {
                  <span class="truncate text-[11px] font-medium text-zinc-400">
                    {{ timer.exerciseName() }}
                  </span>
                }
              </div>
            </div>

            <!-- Spring Arcade Pill Controls -->
            <div class="flex shrink-0 items-center gap-1.5">
              <button
                type="button"
                (click)="timer.addSeconds(-15)"
                aria-label="Sottrai 15 secondi"
                class="spring-interact min-h-[48px] min-w-[44px] rounded-2xl border border-white/12 bg-white/[0.06] px-2 font-mono text-xs font-bold text-zinc-200 tabular-nums active:scale-[0.93]"
              >
                -15s
              </button>

              <button
                type="button"
                (click)="timer.addSeconds(15)"
                aria-label="Aggiungi 15 secondi"
                class="spring-interact min-h-[48px] min-w-[44px] rounded-2xl border border-white/12 bg-white/[0.06] px-2 font-mono text-xs font-bold text-zinc-200 tabular-nums active:scale-[0.93]"
              >
                +15s
              </button>

              <button
                type="button"
                (click)="timer.togglePause()"
                [attr.aria-label]="timer.isPaused() ? 'Riprendi timer' : 'Metti in pausa'"
                class="spring-interact flex min-h-[48px] min-w-[44px] items-center justify-center rounded-2xl border border-white/12 bg-white/[0.06] text-zinc-100 active:scale-[0.93]"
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
                class="spring-interact min-h-[48px] rounded-2xl px-3.5 text-xs font-black uppercase tracking-wider active:scale-[0.93]"
                [style.background]="
                  urgent
                    ? 'linear-gradient(135deg, #06B6D4, #F59E0B)'
                    : 'linear-gradient(135deg, #06B6D4, #3B82F6)'
                "
                [style.box-shadow]="
                  urgent
                    ? '0 8px 24px -4px rgba(245, 158, 11, 0.8)'
                    : '0 8px 22px -4px rgba(6, 182, 212, 0.7)'
                "
                style="color: #05070D"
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
