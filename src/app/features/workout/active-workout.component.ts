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
      class="flex min-h-dvh flex-col bg-[#0F1115]"
    >
      <!-- Sticky Top Bar -->
      <header
        class="sticky top-0 z-30 border-b border-white/8 bg-[#0F1115]/92 px-4 py-3 backdrop-blur-md"
      >
        <div class="flex items-center justify-between gap-2">
          <button
            type="button"
            (click)="goHome()"
            aria-label="Torna alla Home"
            class="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl border border-white/10 bg-[#1A1D24] text-zinc-200 active:scale-95"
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
            <div class="flex items-center gap-2">
              @if (workout(); as w) {
                <span
                  class="rounded-md px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider"
                  style="background-color: var(--accent-soft); color: var(--accent)"
                >
                  {{ splitLabel(w.split_type) }}
                </span>
              }
              <span class="text-xs font-semibold text-zinc-300 tabular-nums">
                {{ formattedElapsed() }}
              </span>
              <span class="text-xs text-zinc-500 tabular-nums">
                · {{ completedSetsCount() }}/{{ totalTargetSets() }} serie
              </span>
            </div>
            <h1 class="mt-0.5 truncate text-sm font-bold text-white">
              {{ workout()?.name ?? 'Caricamento...' }}
            </h1>
          </div>

          <button
            type="button"
            (click)="openFinishModal()"
            class="min-h-[44px] shrink-0 rounded-xl px-3.5 text-xs font-bold active:scale-95 accent-transition"
            style="background-color: var(--accent); color: var(--accent-contrast)"
          >
            Termina
          </button>
        </div>

        <!-- Workout Progress Strip -->
        <div class="mt-2.5 h-1 w-full overflow-hidden rounded-full bg-white/8">
          <div
            class="h-full rounded-full transition-[width] duration-300 ease-out"
            [style.width.%]="progressPercent()"
            style="background-color: var(--accent)"
          ></div>
        </div>
      </header>

      <!-- Offline / Pending Sync Banner -->
      @if (!workoutService.isOnline() || workoutService.pendingSyncCount() > 0) {
        <div
          class="mx-4 mt-3 flex items-center justify-between gap-2 rounded-xl border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs text-amber-200"
        >
          <span>
            @if (!workoutService.isOnline()) {
              Connessione assente: le serie vengono salvate in locale.
            } @else {
              Sincronizzazione di {{ workoutService.pendingSyncCount() }} operazioni in corso...
            }
          </span>
        </div>
      }

      <!-- Main Content -->
      <main
        class="flex-1 px-4 pt-4"
        [class.pb-36]="timerService.isActive()"
        [class.pb-12]="!timerService.isActive()"
      >
        @if (isLoading()) {
          <div class="flex flex-col gap-4">
            @for (item of [1, 2, 3]; track item) {
              <div
                class="h-56 animate-pulse rounded-2xl border border-white/5 bg-[#1A1D24]"
              ></div>
            }
          </div>
        } @else if (loadError(); as err) {
          <div
            class="rounded-2xl border border-rose-500/30 bg-rose-500/10 p-5 text-center"
          >
            <p class="text-sm font-medium text-rose-200">{{ err }}</p>
            <button
              type="button"
              (click)="goHome()"
              class="mt-4 min-h-[48px] rounded-xl bg-white/10 px-5 text-sm font-semibold text-white"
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

      <!-- Sticky Rest Timer Bar -->
      <app-rest-timer-bar />

      <!-- Finish Workout Modal / Bottom Sheet -->
      @if (showFinishModal()) {
        <div
          class="fixed inset-0 z-50 flex items-end justify-center bg-black/75 p-3 backdrop-blur-sm sm:items-center"
        >
          <div
            class="w-full max-w-lg rounded-3xl border border-white/10 bg-[#1A1D24] p-5 shadow-2xl"
          >
            <h2 class="text-lg font-bold text-white">Concludi Allenamento</h2>
            <p class="mt-1 text-xs text-zinc-400">
              Controlla il riepilogo prima di salvare la seduta nel diario.
            </p>

            <!-- Summary Metrics -->
            <div class="mt-4 grid grid-cols-3 gap-2">
              <div class="rounded-2xl border border-white/8 bg-[#0F1115] p-3">
                <span class="block text-[11px] text-zinc-500">Durata</span>
                <span class="mt-0.5 block text-base font-bold text-white tabular-nums">
                  {{ elapsedMinutes() }} min
                </span>
              </div>

              <div class="rounded-2xl border border-white/8 bg-[#0F1115] p-3">
                <span class="block text-[11px] text-zinc-500">Serie</span>
                <span class="mt-0.5 block text-base font-bold text-emerald-400 tabular-nums">
                  {{ completedSetsCount() }}
                </span>
              </div>

              <div class="rounded-2xl border border-white/8 bg-[#0F1115] p-3">
                <span class="block text-[11px] text-zinc-500">Volume</span>
                <span class="mt-0.5 block text-base font-bold text-white tabular-nums">
                  {{ totalVolumeKg() }} kg
                </span>
              </div>
            </div>

            <!-- Optional Session Notes -->
            <label class="mt-4 block">
              <span class="text-xs font-medium text-zinc-300">
                Note seduta (opzionale)
              </span>
              <textarea
                rows="2"
                [value]="sessionNotes()"
                (input)="onNotesInput($event)"
                placeholder="Es. Ottime sensazioni su panca, spalla ok..."
                class="mt-1.5 w-full rounded-xl border border-white/10 bg-[#0F1115] p-3 text-sm text-white placeholder-zinc-600 outline-none focus:border-emerald-500/50"
              ></textarea>
            </label>

            <div class="mt-5 flex flex-col gap-2.5">
              <button
                type="button"
                [disabled]="isCompleting()"
                (click)="confirmFinish()"
                class="min-h-[48px] w-full rounded-xl bg-emerald-500 px-4 text-sm font-bold text-[#0F1115] active:scale-[0.98] disabled:opacity-60"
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
                  class="min-h-[48px] flex-1 rounded-xl border border-white/10 bg-[#222631] px-4 text-sm font-semibold text-zinc-200 active:scale-[0.98]"
                >
                  Continua
                </button>

                @if (completedSetsCount() === 0) {
                  <button
                    type="button"
                    (click)="discardEmptyWorkout()"
                    class="min-h-[48px] rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 text-sm font-semibold text-rose-300 active:scale-[0.98]"
                  >
                    Annulla seduta
                  </button>
                }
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
