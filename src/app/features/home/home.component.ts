import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  OnInit,
} from '@angular/core';
import { Router } from '@angular/router';
import { SPLIT_META, SplitType, WorkoutWithExercises } from '../../core/models';
import { WorkoutService } from '../../core/services/workout.service';

@Component({
  selector: 'app-home',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="flex min-h-dvh flex-col px-4 pt-5 pb-10">
      <!-- Top Header -->
      <header class="mb-6 flex items-center justify-between gap-3">
        <div>
          <div class="flex items-center gap-2">
            <div
              class="flex h-9 w-9 items-center justify-center rounded-xl bg-[#1A1D24] border border-white/10 shadow-sm"
            >
              <svg
                class="h-5 w-5 text-amber-400"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                stroke-width="2.2"
                stroke-linecap="round"
                stroke-linejoin="round"
              >
                <path d="M6.5 6.5h11" />
                <path d="M6.5 17.5h11" />
                <path d="M4 10v4" />
                <path d="M8 7v10" />
                <path d="M16 7v10" />
                <path d="M20 10v4" />
              </svg>
            </div>
            <div>
              <h1 class="text-lg font-bold tracking-tight text-white">
                FitTracker <span class="text-amber-400">AI</span>
              </h1>
              <p class="text-xs text-zinc-400">Rotazione Fluida · FitActive</p>
            </div>
          </div>
        </div>

        <div class="flex items-center gap-2">
          <!-- Sync / Online Status Pill -->
          @if (!workoutService.isOnline() || workoutService.pendingSyncCount() > 0) {
            <span
              class="inline-flex items-center gap-1.5 rounded-full border border-amber-500/30 bg-amber-500/10 px-2.5 py-1 text-[11px] font-medium text-amber-300 tabular-nums"
            >
              <span class="h-1.5 w-1.5 rounded-full bg-amber-400 animate-pulse"></span>
              @if (!workoutService.isOnline()) {
                Offline
              } @else {
                Sync ({{ workoutService.pendingSyncCount() }})
              }
            </span>
          }

          <!-- Weekly Frequency Pill -->
          <div
            class="flex items-center gap-1.5 rounded-full border border-white/10 bg-[#1A1D24] px-3 py-1.5 text-xs font-medium text-zinc-200 tabular-nums"
          >
            <span class="h-2 w-2 rounded-full bg-emerald-400"></span>
            <span>{{ workoutService.sessionsLast7Days() }} sedute · 7gg</span>
          </div>
        </div>
      </header>

      <!-- Active Session Resume Banner -->
      @if (activeWorkout(); as inProgress) {
        <section
          [attr.data-split]="inProgress.split_type"
          class="mb-6 rounded-2xl border p-4 shadow-lg accent-transition"
          style="
            background: linear-gradient(135deg, var(--accent-soft), #1A1D24 70%);
            border-color: var(--accent-border);
          "
        >
          <div class="flex items-center justify-between gap-3">
            <div class="min-w-0">
              <div class="mb-1 flex items-center gap-2">
                <span
                  class="inline-flex h-2 w-2 rounded-full animate-pulse"
                  style="background-color: var(--accent)"
                ></span>
                <span
                  class="text-[11px] font-semibold uppercase tracking-wider"
                  style="color: var(--accent)"
                >
                  Allenamento in corso
                </span>
              </div>
              <p class="truncate text-base font-semibold text-white">
                {{ inProgress.name }}
              </p>
              <p class="text-xs text-zinc-400 tabular-nums">
                Iniziato {{ formatSessionTime(workoutService.activeSession()?.started_at) }}
              </p>
            </div>

            <button
              type="button"
              (click)="openWorkout(inProgress.id)"
              class="min-h-[48px] shrink-0 rounded-xl px-4 text-sm font-bold shadow-md active:scale-[0.98] accent-transition"
              style="background-color: var(--accent); color: var(--accent-contrast)"
            >
              Riprendi
            </button>
          </div>
        </section>
      }

      <!-- Section Heading -->
      <div class="mb-3.5 flex items-baseline justify-between">
        <div>
          <h2 class="text-sm font-semibold uppercase tracking-wider text-zinc-400">
            Rotazione Fluida
          </h2>
          <p class="mt-0.5 text-xs text-zinc-500">
            {{ lastSessionLabel() }}
          </p>
        </div>
        <span class="text-xs text-zinc-500 tabular-nums">
          {{ workoutService.workouts().length }} schede attive
        </span>
      </div>

      <!-- Error Banner -->
      @if (workoutService.errorMessage(); as error) {
        <div
          class="mb-4 rounded-2xl border border-rose-500/30 bg-rose-500/10 p-4 text-sm text-rose-200"
        >
          <p class="font-medium">{{ error }}</p>
          <button
            type="button"
            (click)="reload()"
            class="mt-3 min-h-[44px] rounded-xl border border-rose-400/30 bg-rose-500/20 px-4 text-xs font-semibold text-rose-100 active:scale-[0.98]"
          >
            Riprova
          </button>
        </div>
      }

      <!-- Loading Skeletons -->
      @if (workoutService.isLoading() && workoutService.workouts().length === 0) {
        <div class="flex flex-col gap-4">
          @for (item of [1, 2, 3]; track item) {
            <div
              class="h-44 animate-pulse rounded-2xl border border-white/5 bg-[#1A1D24] p-4"
            >
              <div class="h-5 w-24 rounded-full bg-white/10"></div>
              <div class="mt-3 h-6 w-2/3 rounded bg-white/10"></div>
              <div class="mt-2 h-4 w-full rounded bg-white/5"></div>
              <div class="mt-6 h-12 w-full rounded-xl bg-white/10"></div>
            </div>
          }
        </div>
      } @else {
        <!-- Split Cards -->
        <div class="flex flex-col gap-4">
          @for (workout of workoutService.workouts(); track workout.id) {
            @let isRecommended = workoutService.recommendedWorkoutId() === workout.id;
            @let isInProgress = workoutService.activeSession()?.workout_id === workout.id;

            <article
              [attr.data-split]="workout.split_type"
              class="group relative overflow-hidden rounded-2xl border bg-[#1A1D24] p-4 shadow-lg accent-transition"
              [style.border-color]="
                isRecommended ? 'var(--accent-border)' : 'rgba(255, 255, 255, 0.08)'
              "
            >
              <!-- Subtle top accent bar -->
              <div
                class="absolute inset-x-0 top-0 h-[3px]"
                [style.background-color]="isRecommended ? 'var(--accent)' : 'transparent'"
              ></div>

              <div class="flex items-start justify-between gap-2">
                <div class="flex flex-wrap items-center gap-2">
                  <span
                    class="inline-flex items-center rounded-lg px-2.5 py-1 text-[11px] font-bold tracking-wider uppercase"
                    style="background-color: var(--accent-soft); color: var(--accent)"
                  >
                    {{ getSplitShortLabel(workout.split_type) }}
                  </span>

                  @if (isRecommended) {
                    <span
                      class="inline-flex items-center gap-1 rounded-lg border border-emerald-500/30 bg-emerald-500/15 px-2.5 py-1 text-[11px] font-semibold text-emerald-300"
                    >
                      <svg
                        class="h-3 w-3"
                        viewBox="0 0 20 20"
                        fill="currentColor"
                      >
                        <path
                          fill-rule="evenodd"
                          d="M10.868 2.884c-.321-.772-1.415-.772-1.736 0l-1.83 4.401-4.753.381c-.833.067-1.171 1.107-.536 1.651l3.62 3.102-1.106 4.637c-.194.813.691 1.456 1.405 1.02L10 15.591l4.069 2.485c.713.436 1.598-.207 1.404-1.02l-1.106-4.637 3.62-3.102c.635-.544.297-1.584-.536-1.65l-4.752-.382-1.831-4.401Z"
                          clip-rule="evenodd"
                        />
                      </svg>
                      Consigliato oggi
                    </span>
                  }
                </div>

                <span class="shrink-0 text-xs font-medium text-zinc-400 tabular-nums">
                  {{ workout.exercises.length }} esercizi
                </span>
              </div>

              <h3 class="mt-3 text-lg font-bold tracking-tight text-white">
                {{ workout.name }}
              </h3>

              @if (workout.description) {
                <p class="mt-1 text-sm leading-relaxed text-zinc-400">
                  {{ workout.description }}
                </p>
              }

              <!-- Muscle Group Chips -->
              <div class="mt-3 flex flex-wrap gap-1.5">
                @for (group of getUniqueMuscleGroups(workout); track group) {
                  <span
                    class="rounded-md border border-white/8 bg-[#222631] px-2 py-0.5 text-[11px] font-medium text-zinc-300"
                  >
                    {{ group }}
                  </span>
                }
              </div>

              <!-- CTA Button -->
              <button
                type="button"
                (click)="openWorkout(workout.id)"
                class="mt-4 flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl px-4 text-sm font-bold transition-transform active:scale-[0.98] accent-transition"
                [style.background-color]="
                  isRecommended || isInProgress ? 'var(--accent)' : '#222631'
                "
                [style.color]="
                  isRecommended || isInProgress ? 'var(--accent-contrast)' : '#F3F4F6'
                "
                [style.border]="
                  isRecommended || isInProgress
                    ? '1px solid transparent'
                    : '1px solid var(--accent-border)'
                "
              >
                @if (isInProgress) {
                  <span>Riprendi Allenamento</span>
                } @else {
                  <span>Inizia Allenamento</span>
                }
                <svg
                  class="h-4 w-4"
                  viewBox="0 0 20 20"
                  fill="currentColor"
                >
                  <path
                    fill-rule="evenodd"
                    d="M3 10a.75.75 0 0 1 .75-.75h10.638L10.23 5.29a.75.75 0 1 1 1.04-1.08l5.5 5.25a.75.75 0 0 1 0 1.08l-5.5 5.25a.75.75 0 1 1-1.04-1.08l4.158-3.96H3.75A.75.75 0 0 1 3 10Z"
                    clip-rule="evenodd"
                  />
                </svg>
              </button>
            </article>
          }
        </div>
      }
    </div>
  `,
})
export class HomeComponent implements OnInit {
  protected readonly workoutService = inject(WorkoutService);
  private readonly router = inject(Router);

  protected readonly activeWorkout = computed<WorkoutWithExercises | null>(() => {
    const session = this.workoutService.activeSession();
    if (!session || session.completed_at) {
      return null;
    }
    return (
      this.workoutService.workouts().find((w) => w.id === session.workout_id) ??
      null
    );
  });

  protected readonly lastSessionLabel = computed<string>(() => {
    const last = this.workoutService.lastCompletedSession();
    if (!last?.completed_at) {
      return 'Nessuna seduta completata ancora';
    }
    const workout = this.workoutService
      .workouts()
      .find((w) => w.id === last.workout_id);
    const date = new Date(last.completed_at);
    const formatted = date.toLocaleDateString('it-IT', {
      day: 'numeric',
      month: 'short',
    });
    return workout
      ? `Ultima: ${SPLIT_META[workout.split_type].shortLabel} (${formatted})`
      : `Ultima seduta: ${formatted}`;
  });

  ngOnInit(): void {
    void this.workoutService.loadWorkoutsAndHistory();
  }

  protected reload(): void {
    void this.workoutService.loadWorkoutsAndHistory();
  }

  protected openWorkout(workoutId: string): void {
    void this.router.navigate(['/workout', workoutId]);
  }

  protected getSplitShortLabel(split: SplitType): string {
    return SPLIT_META[split].shortLabel;
  }

  protected getUniqueMuscleGroups(workout: WorkoutWithExercises): string[] {
    const seen = new Set<string>();
    for (const ex of workout.exercises) {
      if (ex.muscle_group) {
        seen.add(ex.muscle_group);
      }
    }
    return Array.from(seen);
  }

  protected formatSessionTime(isoDate?: string): string {
    if (!isoDate) {
      return '';
    }
    return new Date(isoDate).toLocaleTimeString('it-IT', {
      hour: '2-digit',
      minute: '2-digit',
    });
  }
}
