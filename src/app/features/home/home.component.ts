import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  OnInit,
  signal,
} from '@angular/core';
import { Router } from '@angular/router';
import {
  SPLIT_META,
  SplitType,
  Workout,
  WorkoutWithExercises,
} from '../../core/models';
import { WorkoutService } from '../../core/services/workout.service';
import { SmartImportModalComponent } from '../import/smart-import-modal.component';

const RING_RADIUS = 24;
const RING_CIRCUMFERENCE = 2 * Math.PI * RING_RADIUS;
const WEEKLY_SESSION_TARGET = 3;

@Component({
  selector: 'app-home',
  imports: [SmartImportModalComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="relative flex min-h-dvh flex-col px-4 pt-5 pb-12">
      <!-- Living Aurora Spectrum Background -->
      <div
        aria-hidden="true"
        class="aurora-layer pointer-events-none fixed inset-0 -z-10 overflow-hidden"
      >
        <div
          class="blob-1 absolute -top-28 -left-24 h-96 w-96 rounded-full bg-violet-600/24 blur-[120px]"
        ></div>
        <div
          class="blob-2 absolute top-1/4 -right-24 h-96 w-96 rounded-full bg-cyan-500/22 blur-[125px]"
        ></div>
        <div
          class="blob-3 absolute -bottom-28 left-1/6 h-88 w-88 rounded-full bg-blue-600/22 blur-[120px]"
        ></div>
        <div
          class="blob-1 absolute bottom-1/3 right-1/4 h-72 w-72 rounded-full bg-amber-500/14 blur-[110px]"
        ></div>
      </div>

      <!-- Cyber-OS Header with LF Monogram -->
      <header class="mb-6 flex items-center justify-between gap-2.5">
        <div class="flex items-center gap-3">
          <div
            class="glass-pill relative flex h-11 w-11 items-center justify-center overflow-hidden rounded-2xl border-cyan-400/35 shadow-[0_0_20px_-6px_rgba(6,182,212,0.55)]"
          >
            <div
              aria-hidden="true"
              class="hud-scanlines pointer-events-none absolute inset-0"
            ></div>
            <!-- Inline LF Cyber-Racing Monogram -->
            <svg
              class="relative h-7 w-7"
              viewBox="0 0 512 512"
              fill="none"
              aria-hidden="true"
            >
              <defs>
                <linearGradient
                  id="lf-home-grad"
                  x1="92"
                  y1="120"
                  x2="424"
                  y2="392"
                  gradientUnits="userSpaceOnUse"
                >
                  <stop offset="0%" stop-color="#06B6D4" />
                  <stop offset="55%" stop-color="#38BDF8" />
                  <stop offset="100%" stop-color="#F59E0B" />
                </linearGradient>
              </defs>
              <polygon
                points="146,120 198,120 156,336 248,336 232,392 92,392"
                fill="url(#lf-home-grad)"
              />
              <polygon
                points="270,120 424,120 406,174 312,174 299,232 384,232 368,284 287,284 264,392 212,392"
                fill="url(#lf-home-grad)"
              />
            </svg>
          </div>
          <div>
            <div class="flex items-center gap-1.5">
              <h1 class="text-lg font-black tracking-tight text-white">
                FITTRACKER
              </h1>
              <span
                class="rounded border border-cyan-400/30 bg-cyan-500/15 px-1.5 py-0.5 font-mono text-[10px] font-bold tracking-wider text-cyan-300"
              >
                // LF
              </span>
            </div>
            <p
              class="font-mono text-[10px] font-semibold uppercase tracking-widest text-zinc-400"
            >
              HUD · Rotazione Fluida
            </p>
          </div>
        </div>

        <div class="flex items-center gap-2">
          <!-- History HUD Route Button -->
          <button
            type="button"
            (click)="openHistory()"
            class="glass-pill spring-interact flex min-h-[42px] items-center gap-1.5 rounded-2xl border-cyan-400/30 px-3 font-mono text-[11px] font-bold uppercase tracking-wider text-cyan-200 active:scale-[0.93]"
          >
            <svg class="h-3.5 w-3.5 text-cyan-300" viewBox="0 0 20 20" fill="currentColor">
              <path
                d="M15.5 2A1.5 1.5 0 0 0 14 3.5v13a1.5 1.5 0 0 0 1.5 1.5h1a1.5 1.5 0 0 0 1.5-1.5v-13A1.5 1.5 0 0 0 16.5 2h-1ZM9.5 6A1.5 1.5 0 0 0 8 7.5v9A1.5 1.5 0 0 0 9.5 18h1a1.5 1.5 0 0 0 1.5-1.5v-9A1.5 1.5 0 0 0 10.5 6h-1ZM3.5 10A1.5 1.5 0 0 0 2 11.5v5A1.5 1.5 0 0 0 3.5 18h1A1.5 1.5 0 0 0 6 16.5v-5A1.5 1.5 0 0 0 4.5 10h-1Z"
              />
            </svg>
            <span>Storico</span>
          </button>

          @if (!workoutService.isOnline() || workoutService.pendingSyncCount() > 0) {
            <span
              class="glass-pill inline-flex items-center gap-1 rounded-full border-amber-400/40 px-2.5 py-1.5 font-mono text-[10px] font-bold uppercase tracking-wider text-amber-300 tabular-nums"
            >
              <span
                class="h-1.5 w-1.5 rounded-full bg-amber-400 animate-pulse shadow-[0_0_8px_#F59E0B]"
              ></span>
              @if (!workoutService.isOnline()) {
                OFF
              } @else {
                {{ workoutService.pendingSyncCount() }}
              }
            </span>
          }
        </div>
      </header>

      <!-- Import Success Toast -->
      @if (importSuccessMessage(); as msg) {
        <div
          class="hud-card mb-4 flex items-center justify-between gap-2 rounded-2xl border-emerald-400/45 bg-emerald-500/12 px-4 py-3 text-xs font-bold text-emerald-200"
        >
          <span>{{ msg }}</span>
          <button
            type="button"
            (click)="importSuccessMessage.set(null)"
            class="font-mono text-[11px] text-emerald-300"
          >
            OK
          </button>
        </div>
      }

      <!-- Active Mission Resume Banner -->
      @if (activeWorkout(); as inProgress) {
        <section
          [attr.data-split]="inProgress.split_type"
          class="hud-card spring-interact mb-5 overflow-hidden rounded-3xl p-4"
          style="
            border-color: var(--accent-border);
            box-shadow:
              inset 0 1px 0 0 rgba(255, 255, 255, 0.2),
              0 14px 36px -12px var(--accent-glow);
          "
        >
          <div
            aria-hidden="true"
            class="glass-spotlight pointer-events-none absolute inset-0"
          ></div>
          <div
            aria-hidden="true"
            class="hud-scanlines pointer-events-none absolute inset-0 opacity-60"
          ></div>

          <div class="relative flex items-center justify-between gap-3">
            <div class="min-w-0">
              <div class="mb-1 flex items-center gap-2">
                <span
                  class="inline-flex h-2 w-2 rounded-full animate-pulse"
                  style="
                    background-color: var(--accent);
                    box-shadow: 0 0 10px var(--accent);
                  "
                ></span>
                <span
                  class="font-mono text-[10px] font-extrabold uppercase tracking-widest"
                  style="color: var(--accent)"
                >
                  Missione attiva
                </span>
              </div>
              <p class="truncate text-base font-extrabold text-white">
                {{ inProgress.name }}
              </p>
              <p class="font-mono text-[11px] text-zinc-400 tabular-nums">
                START
                {{ formatSessionTime(workoutService.activeSession()?.started_at) }}
              </p>
            </div>

            <button
              type="button"
              (click)="openWorkout(inProgress.id)"
              class="spring-interact min-h-[48px] shrink-0 rounded-2xl px-4 text-xs font-black uppercase tracking-wider active:scale-[0.93]"
              style="
                background-color: var(--accent);
                color: var(--accent-contrast);
                box-shadow: 0 10px 26px -6px var(--accent-glow);
              "
            >
              Riprendi
            </button>
          </div>
        </section>
      }

      <!-- Error Banner -->
      @if (workoutService.errorMessage(); as error) {
        <div
          class="hud-card mb-5 rounded-3xl border-rose-500/40 bg-rose-500/[0.08] p-4 text-sm text-rose-200"
        >
          <p class="font-semibold">{{ error }}</p>
          <button
            type="button"
            (click)="reload()"
            class="spring-interact mt-3 min-h-[48px] rounded-2xl border border-rose-400/40 bg-rose-500/20 px-4 text-xs font-bold uppercase tracking-wider text-rose-100 active:scale-[0.93]"
          >
            Riprova
          </button>
        </div>
      }

      <!-- Loading Skeleton Bento -->
      @if (workoutService.isLoading() && workoutService.workouts().length === 0) {
        <div class="grid grid-cols-2 gap-3.5">
          <div
            class="hud-card col-span-2 h-64 animate-pulse rounded-3xl p-5"
          ></div>
          <div class="hud-card h-44 animate-pulse rounded-3xl p-4"></div>
          <div class="hud-card h-44 animate-pulse rounded-3xl p-4"></div>
        </div>
      } @else {
        <!-- SCI-FI HUD BENTO GRID -->
        <div class="grid grid-cols-2 gap-3.5">
          <!-- HERO MISSION CARD + SVG HUD CIRCULAR GAUGE -->
          @if (recommendedWorkout(); as hero) {
            @let heroInProgress =
              workoutService.activeSession()?.workout_id === hero.id;

            <article
              [attr.data-split]="hero.split_type"
              class="hud-card-hero spring-interact col-span-2 overflow-hidden rounded-[28px] p-5"
            >
              <div
                aria-hidden="true"
                class="glass-spotlight pointer-events-none absolute inset-0"
              ></div>
              <div
                aria-hidden="true"
                class="hud-scanlines pointer-events-none absolute inset-0 opacity-45"
              ></div>

              <!-- Cyber HUD Corner Ticks -->
              <span
                aria-hidden="true"
                class="pointer-events-none absolute top-3 left-3 h-2.5 w-2.5 border-t-2 border-l-2 opacity-60"
                style="border-color: var(--accent)"
              ></span>
              <span
                aria-hidden="true"
                class="pointer-events-none absolute top-3 right-3 h-2.5 w-2.5 border-t-2 border-r-2 opacity-60"
                style="border-color: var(--accent)"
              ></span>

              <!-- Top Row: Mission Badges + SVG HUD Radar Gauge -->
              <div class="relative flex items-start justify-between gap-3">
                <div class="flex flex-col items-start gap-2">
                  <div class="flex flex-wrap items-center gap-2">
                    <span
                      class="inline-flex items-center rounded-xl border px-2.5 py-1 font-mono text-[10px] font-black tracking-widest uppercase"
                      style="
                        background-color: var(--accent-soft);
                        border-color: var(--accent-border);
                        color: var(--accent);
                        box-shadow: 0 0 16px -4px var(--accent-glow);
                      "
                    >
                      {{ getSplitShortLabel(hero.split_type) }}
                    </span>

                    <span
                      class="levelup-badge inline-flex items-center gap-1.5 rounded-xl border bg-emerald-500/15 px-2.5 py-1 font-mono text-[10px] font-black uppercase tracking-wider text-emerald-300"
                    >
                      <span
                        class="h-1.5 w-1.5 rounded-full bg-emerald-400 animate-pulse"
                      ></span>
                      Prossima missione
                    </span>
                  </div>

                  <span
                    class="font-mono text-[11px] font-semibold text-zinc-400 tabular-nums"
                  >
                    {{ hero.exercises.length }} MODULI · READY
                  </span>
                </div>

                <!-- SVG HUD Circular Progress Ring (Scanline + Neon) -->
                <div
                  class="glass-pill relative flex h-[78px] w-[78px] shrink-0 items-center justify-center overflow-hidden rounded-full"
                  title="Sedute negli ultimi 7 giorni"
                >
                  <div
                    aria-hidden="true"
                    class="hud-scanlines pointer-events-none absolute inset-0 opacity-75"
                  ></div>
                  <svg
                    class="relative h-[70px] w-[70px] -rotate-90"
                    viewBox="0 0 64 64"
                    aria-hidden="true"
                  >
                    <circle
                      cx="32"
                      cy="32"
                      r="29"
                      fill="none"
                      stroke="rgba(255,255,255,0.14)"
                      stroke-width="1"
                      stroke-dasharray="3 4"
                    />
                    <circle
                      cx="32"
                      cy="32"
                      [attr.r]="ringRadius"
                      fill="none"
                      stroke="rgba(255,255,255,0.08)"
                      stroke-width="5"
                    />
                    <circle
                      cx="32"
                      cy="32"
                      [attr.r]="ringRadius"
                      fill="none"
                      stroke="var(--accent)"
                      stroke-width="5"
                      stroke-linecap="round"
                      [attr.stroke-dasharray]="ringCircumference"
                      [attr.stroke-dashoffset]="weeklyRingOffset()"
                      class="transition-[stroke-dashoffset] duration-700 ease-out"
                      style="filter: drop-shadow(0 0 8px var(--accent))"
                    />
                  </svg>
                  <div
                    class="pointer-events-none absolute inset-0 flex flex-col items-center justify-center leading-none"
                  >
                    <span class="text-sm font-black text-white tabular-nums">
                      {{ workoutService.sessionsLast7Days() }}/{{ weeklyTarget }}
                    </span>
                    <span
                      class="mt-0.5 font-mono text-[9px] font-bold tracking-widest text-cyan-300/80 uppercase"
                    >
                      7GG
                    </span>
                  </div>
                </div>
              </div>

              <!-- Hero Title & Description -->
              <div class="relative mt-4">
                <h2 class="text-2xl font-black tracking-tight text-white">
                  {{ hero.name }}
                </h2>

                @if (hero.description) {
                  <p class="mt-1.5 text-sm leading-relaxed text-zinc-300/85">
                    {{ hero.description }}
                  </p>
                }
              </div>

              <!-- Muscle Group HUD Chips -->
              <div class="relative mt-4 flex flex-wrap gap-1.5">
                @for (group of getUniqueMuscleGroups(hero); track group) {
                  <span
                    class="rounded-xl border border-white/12 bg-white/[0.04] px-2.5 py-1 text-[11px] font-semibold text-zinc-200 backdrop-blur-md"
                  >
                    {{ group }}
                  </span>
                }
              </div>

              <!-- Arcade Hero Launch Button -->
              <button
                type="button"
                (click)="openWorkout(hero.id)"
                class="spring-interact relative mt-5 flex min-h-[52px] w-full items-center justify-center gap-2 rounded-2xl px-4 text-sm font-black uppercase tracking-wider active:scale-[0.93]"
                style="
                  background-color: var(--accent);
                  color: var(--accent-contrast);
                  box-shadow:
                    0 0 0 1px rgba(255, 255, 255, 0.28) inset,
                    0 12px 30px -6px var(--accent-glow);
                "
              >
                <span>
                  {{ heroInProgress ? 'Riprendi Missione' : 'Avvia Seduta' }}
                </span>
                <svg class="h-4 w-4" viewBox="0 0 20 20" fill="currentColor">
                  <path
                    fill-rule="evenodd"
                    d="M3 10a.75.75 0 0 1 .75-.75h10.638L10.23 5.29a.75.75 0 1 1 1.04-1.08l5.5 5.25a.75.75 0 0 1 0 1.08l-5.5 5.25a.75.75 0 1 1-1.04-1.08l4.158-3.96H3.75A.75.75 0 0 1 3 10Z"
                    clip-rule="evenodd"
                  />
                </svg>
              </button>
            </article>
          }

          <!-- SECONDARY HUD BENTO TILES -->
          @for (workout of otherWorkouts(); track workout.id) {
            @let isInProgress =
              workoutService.activeSession()?.workout_id === workout.id;

            <article
              [attr.data-split]="workout.split_type"
              class="hud-card spring-interact flex flex-col justify-between overflow-hidden rounded-[24px] p-4 active:scale-[0.97]"
            >
              <div
                aria-hidden="true"
                class="glass-spotlight pointer-events-none absolute inset-0 opacity-80"
              ></div>

              <div class="relative">
                <div class="flex items-center justify-between gap-1.5">
                  <span
                    class="inline-flex items-center rounded-lg border px-2 py-0.5 font-mono text-[10px] font-black tracking-wider uppercase"
                    style="
                      background-color: var(--accent-soft);
                      border-color: var(--accent-border);
                      color: var(--accent);
                    "
                  >
                    {{ getSplitShortLabel(workout.split_type) }}
                  </span>

                  <span
                    class="font-mono text-[10px] font-bold text-zinc-400 tabular-nums"
                  >
                    {{ workout.exercises.length }} EX
                  </span>
                </div>

                <h3
                  class="mt-3 line-clamp-2 text-base font-extrabold leading-snug tracking-tight text-white"
                >
                  {{ workout.name }}
                </h3>

                <div class="mt-2.5 flex flex-wrap gap-1">
                  @for (
                    group of getUniqueMuscleGroups(workout).slice(0, 3);
                    track group
                  ) {
                    <span
                      class="rounded-lg border border-white/10 bg-white/[0.03] px-1.5 py-0.5 text-[10px] font-medium text-zinc-300"
                    >
                      {{ group }}
                    </span>
                  }
                </div>
              </div>

              <button
                type="button"
                (click)="openWorkout(workout.id)"
                class="spring-interact relative mt-4 flex min-h-[48px] w-full items-center justify-center gap-1.5 rounded-2xl border px-3 text-xs font-black uppercase tracking-wider active:scale-[0.93]"
                [style.background-color]="
                  isInProgress ? 'var(--accent)' : 'var(--accent-soft)'
                "
                [style.border-color]="
                  isInProgress ? 'transparent' : 'var(--accent-border)'
                "
                [style.color]="
                  isInProgress ? 'var(--accent-contrast)' : 'var(--accent)'
                "
                [style.box-shadow]="
                  isInProgress ? '0 8px 22px -6px var(--accent-glow)' : 'none'
                "
              >
                <span>{{ isInProgress ? 'Riprendi' : 'Avvia' }}</span>
                <svg class="h-3.5 w-3.5" viewBox="0 0 20 20" fill="currentColor">
                  <path
                    fill-rule="evenodd"
                    d="M3 10a.75.75 0 0 1 .75-.75h10.638L10.23 5.29a.75.75 0 1 1 1.04-1.08l5.5 5.25a.75.75 0 0 1 0 1.08l-5.5 5.25a.75.75 0 1 1-1.04-1.08l4.158-3.96H3.75A.75.75 0 0 1 3 10Z"
                    clip-rule="evenodd"
                  />
                </svg>
              </button>
            </article>
          }

          <!-- SMART IMPORT BENTO ACTION TILE -->
          <button
            type="button"
            (click)="showImportModal.set(true)"
            class="hud-card spring-interact col-span-2 flex min-h-[58px] items-center justify-between gap-3 rounded-2xl border-dashed border-cyan-400/35 px-4 py-3 text-left active:scale-[0.93]"
          >
            <div class="flex items-center gap-3">
              <div
                class="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-cyan-400/35 bg-cyan-500/15 text-cyan-300"
              >
                <svg class="h-5 w-5" viewBox="0 0 20 20" fill="currentColor">
                  <path
                    d="M10.75 4.75a.75.75 0 0 0-1.5 0v4.5h-4.5a.75.75 0 0 0 0 1.5h4.5v4.5a.75.75 0 0 0 1.5 0v-4.5h4.5a.75.75 0 0 0 0-1.5h-4.5v-4.5Z"
                  />
                </svg>
              </div>
              <div>
                <span class="block text-sm font-black text-white">
                  + Nuova Scheda da File / Foto
                </span>
                <span class="block font-mono text-[10px] text-zinc-400">
                  Importa PDF, Excel/CSV, testo o foto scheda
                </span>
              </div>
            </div>
            <svg
              class="h-4 w-4 shrink-0 text-cyan-300"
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

          <!-- HUD TELEMETRY FOOTER -->
          <div
            class="hud-card col-span-2 flex items-center justify-between gap-3 rounded-2xl px-4 py-3"
          >
            <div class="min-w-0">
              <span
                class="block font-mono text-[10px] font-bold uppercase tracking-widest text-cyan-300/75"
              >
                Telemetria Rotazione
              </span>
              <p class="mt-0.5 truncate text-xs font-semibold text-zinc-200">
                {{ lastSessionLabel() }}
              </p>
            </div>

            <div class="flex shrink-0 items-center gap-1.5">
              @for (w of workoutService.workouts(); track w.id) {
                @let isRec = workoutService.recommendedWorkoutId() === w.id;
                <span
                  [attr.data-split]="w.split_type"
                  class="flex h-2.5 rounded-full accent-transition"
                  [class.w-7]="isRec"
                  [class.w-2.5]="!isRec"
                  [style.background-color]="
                    isRec ? 'var(--accent)' : 'rgba(255,255,255,0.16)'
                  "
                  [style.box-shadow]="isRec ? '0 0 12px var(--accent)' : 'none'"
                ></span>
              }
            </div>
          </div>
        </div>
      }

      <!-- Smart Import Modal -->
      @if (showImportModal()) {
        <app-smart-import-modal
          (closed)="showImportModal.set(false)"
          (imported)="onWorkoutImported($event)"
        />
      }
    </div>
  `,
})
export class HomeComponent implements OnInit {
  protected readonly workoutService = inject(WorkoutService);
  private readonly router = inject(Router);

  protected readonly ringRadius = RING_RADIUS;
  protected readonly ringCircumference = RING_CIRCUMFERENCE;
  protected readonly weeklyTarget = WEEKLY_SESSION_TARGET;

  protected readonly showImportModal = signal(false);
  protected readonly importSuccessMessage = signal<string | null>(null);

  protected readonly recommendedWorkout =
    computed<WorkoutWithExercises | null>(() => {
      const all = this.workoutService.workouts();
      if (all.length === 0) {
        return null;
      }
      const recId = this.workoutService.recommendedWorkoutId();
      return all.find((w) => w.id === recId) ?? all[0];
    });

  protected readonly otherWorkouts = computed<WorkoutWithExercises[]>(() => {
    const hero = this.recommendedWorkout();
    if (!hero) {
      return [];
    }
    return this.workoutService.workouts().filter((w) => w.id !== hero.id);
  });

  protected readonly weeklyRingOffset = computed<number>(() => {
    const ratio = Math.min(
      1,
      this.workoutService.sessionsLast7Days() / WEEKLY_SESSION_TARGET
    );
    return RING_CIRCUMFERENCE * (1 - ratio);
  });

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
      return 'Pronto per la prima seduta';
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

  protected openHistory(): void {
    void this.router.navigate(['/history']);
  }

  protected onWorkoutImported(created: Workout): void {
    this.showImportModal.set(false);
    this.importSuccessMessage.set(
      `Scheda "${created.name}" salvata su Supabase!`
    );
    void this.workoutService.loadWorkoutsAndHistory();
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
