import {
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  inject,
  OnInit,
  signal,
} from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import {
  ActiveSetRow,
  Exercise,
  ExerciseHistorySummary,
  SetLog,
  SPLIT_META,
  WorkoutSession,
  WorkoutWithExercises,
} from '../../core/models';
import { TimerService } from '../../core/services/timer.service';
import { WorkoutService } from '../../core/services/workout.service';
import {
  ExerciseCardComponent,
  SetFieldChangeEvent,
} from './exercise-card.component';
import { RestTimerBarComponent } from './rest-timer-bar.component';

@Component({
  selector: 'app-active-workout',
  imports: [ExerciseCardComponent, RestTimerBarComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div
      [attr.data-split]="workout()?.split_type ?? 'UPPER'"
      class="relative flex min-h-dvh flex-col"
    >
      <!-- Living Aurora Spectrum + Split Accent Mesh Background -->
      <div
        aria-hidden="true"
        class="aurora-layer pointer-events-none fixed inset-0 -z-10 overflow-hidden"
      >
        <div
          class="blob-1 absolute -top-28 -right-24 h-96 w-96 rounded-full opacity-28 blur-[125px] accent-transition"
          style="background-color: var(--accent)"
        ></div>
        <div
          class="blob-2 absolute top-1/3 -left-24 h-96 w-96 rounded-full bg-violet-600/20 blur-[120px]"
        ></div>
        <div
          class="blob-3 absolute -bottom-28 right-1/5 h-88 w-88 rounded-full bg-cyan-500/20 blur-[120px]"
        ></div>
      </div>

      <!-- Sticky Cyber-HUD Header -->
      <header
        class="sticky top-0 z-30 border-b border-white/10 bg-[#060912]/78 px-4 py-3 backdrop-blur-2xl"
      >
        <div class="flex items-center justify-between gap-2.5">
          <button
            type="button"
            (click)="goHome()"
            aria-label="Torna alla Home"
            class="glass-pill spring-interact flex min-h-[44px] min-w-[44px] items-center justify-center rounded-2xl text-zinc-200 active:scale-[0.93]"
          >
            <svg class="h-5 w-5" viewBox="0 0 20 20" fill="currentColor">
              <path
                fill-rule="evenodd"
                d="M17 10a.75.75 0 0 1-.75.75H5.612l4.158 3.96a.75.75 0 1 1-1.04 1.08l-5.5-5.25a.75.75 0 0 1 0-1.08l5.5-5.25a.75.75 0 1 1 1.04 1.08L5.612 9.25H16.25A.75.75 0 0 1 17 10Z"
                clip-rule="evenodd"
              />
            </svg>
          </button>

          <div class="min-w-0 flex-1 px-1">
            <div class="flex flex-wrap items-center gap-1.5">
              @if (workout(); as w) {
                <span
                  class="rounded-lg border px-2 py-0.5 font-mono text-[10px] font-black uppercase tracking-wider"
                  style="
                    background-color: var(--accent-soft);
                    border-color: var(--accent-border);
                    color: var(--accent);
                  "
                >
                  {{ splitLabel(w.split_type) }}
                </span>
              }
              <span
                class="font-mono text-xs font-bold text-zinc-200 tabular-nums"
              >
                {{ formattedElapsed() }}
              </span>

              <!-- Arcade Combo Counter Pill -->
              <span
                class="inline-flex items-center gap-1 rounded-lg border px-2 py-0.5 font-mono text-[10px] font-black uppercase tracking-wider tabular-nums accent-transition"
                [style.background-color]="
                  completedSetsCount() > 0
                    ? 'rgba(16, 185, 129, 0.18)'
                    : 'rgba(255, 255, 255, 0.05)'
                "
                [style.border-color]="
                  completedSetsCount() > 0
                    ? 'rgba(52, 211, 153, 0.5)'
                    : 'rgba(255, 255, 255, 0.1)'
                "
                [style.color]="completedSetsCount() > 0 ? '#6EE7B7' : '#A1A1AA'"
                [style.box-shadow]="
                  completedSetsCount() > 0
                    ? '0 0 14px -2px rgba(16, 185, 129, 0.55)'
                    : 'none'
                "
              >
                COMBO ×{{ completedSetsCount() }}
              </span>
            </div>

            <h1
              class="mt-0.5 truncate text-sm font-black tracking-tight text-white"
            >
              {{ workout()?.name ?? 'Caricamento...' }}
            </h1>
          </div>

          <button
            type="button"
            (click)="openFinishModal()"
            class="spring-interact min-h-[44px] shrink-0 rounded-2xl px-4 text-xs font-black uppercase tracking-wider active:scale-[0.93]"
            style="
              background-color: var(--accent);
              color: var(--accent-contrast);
              box-shadow: 0 8px 24px -6px var(--accent-glow);
            "
          >
            Termina
          </button>
        </div>

        <!-- Luminous XP / Session Progress Bar -->
        <div class="mt-3 flex items-center gap-2">
          <div class="relative h-1.5 flex-1 overflow-hidden rounded-full bg-white/10">
            <div
              class="relative h-full rounded-full transition-[width] duration-300 ease-out"
              [style.width.%]="progressPercent()"
              style="
                background-color: var(--accent);
                box-shadow: 0 0 14px var(--accent-glow);
              "
            >
              @if (progressPercent() > 0) {
                <span
                  class="absolute top-1/2 right-0 h-2.5 w-2.5 -translate-y-1/2 translate-x-1/2 rounded-full bg-white"
                  style="box-shadow: 0 0 10px 2px var(--accent)"
                ></span>
              }
            </div>
          </div>
          <span
            class="font-mono text-[10px] font-bold text-zinc-400 tabular-nums"
          >
            {{ completedSetsCount() }}/{{ totalTargetSets() }}
          </span>
        </div>
      </header>

      <!-- Offline / Pending Sync Banner -->
      @if (!workoutService.isOnline() || workoutService.pendingSyncCount() > 0) {
        <div
          class="hud-card mx-4 mt-3 flex items-center justify-between gap-2 rounded-2xl border-amber-400/40 bg-amber-500/12 px-3.5 py-2.5 text-xs font-semibold text-amber-200"
        >
          <span>
            @if (!workoutService.isOnline()) {
              Connessione assente: serie salvate in cache locale.
            } @else {
              Sync in coda ({{ workoutService.pendingSyncCount() }})...
            }
          </span>
        </div>
      }

      <!-- Main Content -->
      <main
        class="flex-1 px-4 pt-4"
        [class.pb-40]="timerService.isActive()"
        [class.pb-12]="!timerService.isActive()"
      >
        @if (isLoading()) {
          <div class="flex flex-col gap-4">
            @for (item of [1, 2, 3]; track item) {
              <div
                class="hud-card h-56 animate-pulse rounded-[26px]"
              ></div>
            }
          </div>
        } @else if (loadError(); as err) {
          <div
            class="hud-card rounded-3xl border-rose-500/40 bg-rose-500/[0.08] p-6 text-center"
          >
            <p class="text-sm font-bold text-rose-200">{{ err }}</p>
            <button
              type="button"
              (click)="goHome()"
              class="spring-interact mt-4 min-h-[48px] rounded-2xl border border-white/12 bg-white/10 px-5 text-sm font-bold text-white active:scale-[0.93]"
            >
              Torna alla Home
            </button>
          </div>
        } @else if (workout(); as w) {
          <div class="flex flex-col gap-4">
            @for (ex of w.exercises; track ex.id) {
              <app-exercise-card
                [exercise]="ex"
                [sets]="setsByExercise().get(ex.id) ?? []"
                [history]="historyByExercise().get(ex.id)"
                (fieldChanged)="onSetFieldChanged(ex.id, $event)"
                (setToggled)="onSetToggled(ex, $event)"
                (warmupToggled)="onWarmupToggled(ex.id, $event)"
                (setAdded)="onAddSet(ex.id)"
                (lastSetRemoved)="onRemoveLastSet(ex.id)"
              />
            }
          </div>
        }
      </main>

      <!-- Floating Capsule Rest Timer -->
      <app-rest-timer-bar />

      <!-- Finish Mission Cyber-HUD Modal -->
      @if (showFinishModal()) {
        <div
          class="fixed inset-0 z-50 flex items-end justify-center bg-black/75 p-3 backdrop-blur-md sm:items-center"
        >
          <div
            class="hud-card relative w-full max-w-lg overflow-hidden rounded-[28px] bg-[#0B101B]/92 p-5"
          >
            <div
              aria-hidden="true"
              class="hud-scanlines pointer-events-none absolute inset-0 opacity-45"
            ></div>

            <div class="relative">
              <span
                class="font-mono text-[10px] font-black uppercase tracking-widest text-emerald-400"
              >
                Mission Debrief
              </span>
              <h2 class="mt-0.5 text-xl font-black tracking-tight text-white">
                Concludi Allenamento
              </h2>
              <p class="mt-1 text-xs text-zinc-400">
                Controlla la telemetria prima di archiviare la seduta.
              </p>

              <!-- Summary Metrics -->
              <div class="mt-4 grid grid-cols-3 gap-2.5">
                <div class="glass-pill rounded-2xl p-3">
                  <span
                    class="block font-mono text-[10px] font-bold uppercase tracking-wider text-zinc-400"
                  >
                    Durata
                  </span>
                  <span
                    class="mt-1 block text-lg font-black text-white tabular-nums"
                  >
                    {{ elapsedMinutes() }} min
                  </span>
                </div>

                <div
                  class="glass-pill rounded-2xl border-emerald-400/40 p-3 shadow-[0_0_20px_-8px_rgba(16,185,129,0.65)]"
                >
                  <span
                    class="block font-mono text-[10px] font-bold uppercase tracking-wider text-zinc-400"
                  >
                    Combo
                  </span>
                  <span
                    class="mt-1 block text-lg font-black text-emerald-400 tabular-nums"
                  >
                    {{ completedSetsCount() }}
                  </span>
                </div>

                <div class="glass-pill rounded-2xl p-3">
                  <span
                    class="block font-mono text-[10px] font-bold uppercase tracking-wider text-zinc-400"
                  >
                    Volume
                  </span>
                  <span
                    class="mt-1 block text-lg font-black text-cyan-300 tabular-nums"
                  >
                    {{ totalVolumeKg() }} kg
                  </span>
                </div>
              </div>

              <!-- Optional Session Notes -->
              <label class="mt-4 block">
                <span class="text-xs font-bold text-zinc-300">
                  Note seduta (opzionale)
                </span>
                <textarea
                  rows="2"
                  [value]="sessionNotes()"
                  (input)="onNotesInput($event)"
                  placeholder="Es. Ottime sensazioni su panca, spalla ok..."
                  class="mt-1.5 w-full rounded-2xl border border-white/12 bg-white/[0.04] p-3 text-sm text-white placeholder-zinc-500 outline-none transition-[border-color,box-shadow] focus:border-emerald-400/65 focus:shadow-[0_0_16px_-2px_rgba(16,185,129,0.4)]"
                ></textarea>
              </label>

              <div class="mt-5 flex flex-col gap-2.5">
                <button
                  type="button"
                  [disabled]="isCompleting()"
                  (click)="confirmFinish()"
                  class="spring-interact min-h-[50px] w-full rounded-2xl bg-gradient-to-r from-emerald-400 to-cyan-400 px-4 text-sm font-black uppercase tracking-wider text-[#05070D] shadow-[0_12px_28px_-4px_rgba(16,185,129,0.7)] active:scale-[0.93] disabled:opacity-60"
                >
                  @if (isCompleting()) {
                    Salvataggio in corso...
                  } @else {
                    Salva e Concludi
                  }
                </button>

                <div class="flex gap-2">
                  <button
                    type="button"
                    (click)="showFinishModal.set(false)"
                    class="glass-pill spring-interact min-h-[48px] flex-1 rounded-2xl px-4 text-sm font-bold text-zinc-200 active:scale-[0.93]"
                  >
                    Continua
                  </button>

                  @if (completedSetsCount() === 0) {
                    <button
                      type="button"
                      (click)="discardEmptyWorkout()"
                      class="spring-interact min-h-[48px] rounded-2xl border border-rose-500/40 bg-rose-500/15 px-4 text-sm font-bold text-rose-300 active:scale-[0.93]"
                    >
                      Annulla seduta
                    </button>
                  }
                </div>
              </div>
            </div>
          </div>
        </div>
      }
    </div>
  `,
})
export class ActiveWorkoutComponent implements OnInit {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  protected readonly workoutService = inject(WorkoutService);
  protected readonly timerService = inject(TimerService);

  private clockInterval: ReturnType<typeof setInterval> | null = null;
  private readonly nowMs = signal(Date.now());

  protected readonly workout = signal<WorkoutWithExercises | null>(null);
  protected readonly session = signal<WorkoutSession | null>(null);
  protected readonly setsByExercise = signal<Map<string, ActiveSetRow[]>>(
    new Map()
  );
  protected readonly historyByExercise = signal<
    Map<string, ExerciseHistorySummary>
  >(new Map());

  protected readonly isLoading = signal(true);
  protected readonly loadError = signal<string | null>(null);
  protected readonly showFinishModal = signal(false);
  protected readonly isCompleting = signal(false);
  protected readonly sessionNotes = signal('');

  protected readonly elapsedMinutes = computed(() => {
    const s = this.session();
    if (!s) {
      return 0;
    }
    const diffMs = Math.max(0, this.nowMs() - Date.parse(s.started_at));
    return Math.max(1, Math.round(diffMs / 60000));
  });

  protected readonly formattedElapsed = computed(() => {
    const s = this.session();
    if (!s) {
      return '00:00';
    }
    const totalSecs = Math.max(
      0,
      Math.floor((this.nowMs() - Date.parse(s.started_at)) / 1000)
    );
    const hours = Math.floor(totalSecs / 3600);
    const mins = Math.floor((totalSecs % 3600) / 60);
    const secs = totalSecs % 60;
    if (hours > 0) {
      return `${hours}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
    }
    return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  });

  protected readonly totalTargetSets = computed(() => {
    const w = this.workout();
    if (!w) {
      return 0;
    }
    return w.exercises.reduce((sum, ex) => sum + ex.target_sets, 0);
  });

  protected readonly completedSetsCount = computed(() => {
    let count = 0;
    for (const rows of this.setsByExercise().values()) {
      for (const row of rows) {
        if (row.completed && !row.isWarmup) {
          count += 1;
        }
      }
    }
    return count;
  });

  protected readonly totalVolumeKg = computed(() => {
    let volume = 0;
    for (const rows of this.setsByExercise().values()) {
      for (const row of rows) {
        if (row.completed && !row.isWarmup) {
          volume += (row.weightKg ?? 0) * (row.reps ?? 0);
        }
      }
    }
    return Math.round(volume);
  });

  protected readonly progressPercent = computed(() => {
    const target = this.totalTargetSets();
    if (target <= 0) {
      return 0;
    }
    return Math.min(100, Math.round((this.completedSetsCount() / target) * 100));
  });

  ngOnInit(): void {
    this.clockInterval = setInterval(() => {
      this.nowMs.set(Date.now());
    }, 1000);
    this.destroyRef.onDestroy(() => {
      if (this.clockInterval !== null) {
        clearInterval(this.clockInterval);
      }
    });

    const workoutId = this.route.snapshot.paramMap.get('id');
    if (!workoutId) {
      this.loadError.set('Scheda non trovata.');
      this.isLoading.set(false);
      return;
    }

    void this.initWorkoutSession(workoutId);
  }

  protected splitLabel(split: keyof typeof SPLIT_META): string {
    return SPLIT_META[split].shortLabel;
  }

  protected goHome(): void {
    void this.router.navigate(['/']);
  }

  protected openFinishModal(): void {
    this.showFinishModal.set(true);
  }

  protected onNotesInput(event: Event): void {
    this.sessionNotes.set((event.target as HTMLTextAreaElement).value);
  }

  protected onSetFieldChanged(
    exerciseId: string,
    change: SetFieldChangeEvent
  ): void {
    this.updateRow(exerciseId, change.localId, (row) => ({
      ...row,
      weightKg: change.weightKg,
      reps: change.reps,
    }));
  }

  protected onWarmupToggled(exerciseId: string, localId: string): void {
    this.updateRow(exerciseId, localId, (row) => ({
      ...row,
      isWarmup: !row.isWarmup,
    }));
  }

  protected onAddSet(exerciseId: string): void {
    this.setsByExercise.update((map) => {
      const next = new Map(map);
      const current = next.get(exerciseId) ?? [];
      const last = current[current.length - 1];
      const nextNum = current.length + 1;

      const newRow: ActiveSetRow = {
        localId: `${exerciseId}_${nextNum}_${Date.now()}`,
        logId: null,
        setNumber: nextNum,
        weightKg: last?.weightKg ?? last?.previousWeightKg ?? null,
        reps: last?.reps ?? last?.previousReps ?? null,
        rpe: null,
        isWarmup: false,
        completed: false,
        syncStatus: 'idle',
        previousWeightKg: last?.previousWeightKg ?? null,
        previousReps: last?.previousReps ?? null,
      };

      next.set(exerciseId, [...current, newRow]);
      return next;
    });
  }

  protected onRemoveLastSet(exerciseId: string): void {
    this.setsByExercise.update((map) => {
      const next = new Map(map);
      const current = next.get(exerciseId) ?? [];
      if (current.length <= 1 || current[current.length - 1].completed) {
        return map;
      }
      next.set(exerciseId, current.slice(0, -1));
      return next;
    });
  }

  protected onSetToggled(exercise: Exercise, localId: string): void {
    const activeSession = this.session();
    if (!activeSession) {
      return;
    }

    const rows = this.setsByExercise().get(exercise.id) ?? [];
    const target = rows.find((r) => r.localId === localId);
    if (!target) {
      return;
    }

    if (target.completed) {
      const existingLogId = target.logId;
      this.updateRow(exercise.id, localId, (row) => ({
        ...row,
        completed: false,
        logId: null,
        syncStatus: 'idle',
      }));

      if (existingLogId) {
        void this.workoutService.deleteSet(existingLogId);
      }
      return;
    }

    const resolvedWeight = target.weightKg ?? target.previousWeightKg ?? 0;
    const resolvedReps = target.reps ?? target.previousReps ?? 0;

    // Optimistic UI update
    this.updateRow(exercise.id, localId, (row) => ({
      ...row,
      weightKg: resolvedWeight,
      reps: resolvedReps,
      completed: true,
      syncStatus: 'pending',
    }));

    if (!target.isWarmup && exercise.rest_seconds > 0) {
      this.timerService.start(exercise.rest_seconds, exercise.name);
    }

    void this.workoutService
      .saveSet(
        {
          session_id: activeSession.id,
          exercise_id: exercise.id,
          set_number: target.setNumber,
          weight_kg: resolvedWeight,
          reps: resolvedReps,
          rpe: target.rpe,
          is_warmup: target.isWarmup,
        },
        target.logId
      )
      .then((res) => {
        this.updateRow(exercise.id, localId, (row) => ({
          ...row,
          logId: res.logId,
          syncStatus: res.synced ? 'synced' : 'pending',
        }));
      });
  }

  protected async confirmFinish(): Promise<void> {
    const active = this.session();
    if (!active || this.isCompleting()) {
      return;
    }

    this.isCompleting.set(true);
    this.timerService.skip();

    try {
      await this.workoutService.completeSession(active.id, this.sessionNotes());
      this.showFinishModal.set(false);
      await this.router.navigate(['/']);
    } finally {
      this.isCompleting.set(false);
    }
  }

  protected async discardEmptyWorkout(): Promise<void> {
    const active = this.session();
    this.timerService.skip();
    if (active) {
      await this.workoutService.discardSession(active.id);
    }
    this.showFinishModal.set(false);
    await this.router.navigate(['/']);
  }

  private async initWorkoutSession(workoutId: string): Promise<void> {
    this.isLoading.set(true);
    this.loadError.set(null);

    try {
      const loadedWorkout = await this.workoutService.getWorkoutById(workoutId);
      if (!loadedWorkout) {
        this.loadError.set('Scheda non trovata o non disponibile.');
        return;
      }
      this.workout.set(loadedWorkout);

      const { session, existingLogs } =
        await this.workoutService.startOrResumeSession(workoutId);
      this.session.set(session);

      const historyMap = await this.workoutService.getExerciseHistory(
        loadedWorkout.exercises,
        session.id
      );
      this.historyByExercise.set(historyMap);

      const initialSets = new Map<string, ActiveSetRow[]>();
      for (const ex of loadedWorkout.exercises) {
        const exLogs = existingLogs
          .filter((l) => l.exercise_id === ex.id)
          .sort((a, b) => a.set_number - b.set_number);
        const exHistory = historyMap.get(ex.id);
        initialSets.set(ex.id, this.buildSetRows(ex, exLogs, exHistory));
      }

      this.setsByExercise.set(initialSets);
    } catch (err) {
      const message =
        err instanceof Error
          ? err.message
          : 'Errore durante l’avvio della seduta.';
      this.loadError.set(message);
    } finally {
      this.isLoading.set(false);
    }
  }

  private buildSetRows(
    exercise: Exercise,
    existingLogs: SetLog[],
    history?: ExerciseHistorySummary
  ): ActiveSetRow[] {
    const prevSets = history?.lastSets ?? [];
    const totalRows = Math.max(exercise.target_sets, existingLogs.length);
    const rows: ActiveSetRow[] = [];

    for (let idx = 0; idx < totalRows; idx += 1) {
      const setNum = idx + 1;
      const existing = existingLogs.find((l) => l.set_number === setNum);
      const prev =
        prevSets.find((p) => p.set_number === setNum) ??
        prevSets[prevSets.length - 1] ??
        null;

      rows.push({
        localId: `${exercise.id}_${setNum}`,
        logId: existing?.id ?? null,
        setNumber: setNum,
        weightKg: existing?.weight_kg ?? prev?.weight_kg ?? null,
        reps: existing?.reps ?? prev?.reps ?? null,
        rpe: existing?.rpe ?? null,
        isWarmup: existing?.is_warmup ?? false,
        completed: Boolean(existing),
        syncStatus: existing ? 'synced' : 'idle',
        previousWeightKg: prev?.weight_kg ?? null,
        previousReps: prev?.reps ?? null,
      });
    }

    return rows;
  }

  private updateRow(
    exerciseId: string,
    localId: string,
    updater: (row: ActiveSetRow) => ActiveSetRow
  ): void {
    this.setsByExercise.update((map) => {
      const next = new Map(map);
      const rows = next.get(exerciseId);
      if (!rows) {
        return map;
      }
      next.set(
        exerciseId,
        rows.map((r) => (r.localId === localId ? updater(r) : r))
      );
      return next;
    });
  }
}
