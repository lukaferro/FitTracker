import {
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  effect,
  inject,
  OnInit,
  signal,
} from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import {
  ActiveSetRow,
  buildRestoredSetRows,
  buildVariantKey,
  type CompactCatalogExercise,
  computeNextSetSuggestion,
  Exercise,
  ExerciseHistorySummary,
  formatCatalogExerciseTitle,
  getExerciseVariants,
  normalizeVariantName,
  SessionExerciseLog,
  SetLog,
  SetRestorationMeta,
  SPLIT_META,
  WorkoutSession,
  WorkoutWithExercises,
} from '../../core/models';
import { AiCoachService } from '../../core/services/ai-coach.service';
import { ExerciseCatalogService } from '../../core/services/exercise-catalog.service';
import { ReminderService } from '../../core/services/reminder.service';
import { TimerService } from '../../core/services/timer.service';
import { UserPreferencesService } from '../../core/services/user-preferences.service';
import { WorkoutService } from '../../core/services/workout.service';
import { HistoryService } from '../history/history.service';
import { ExerciseGuideModalComponent } from '../shared/exercise-guide-modal.component';
import { I18nService } from '../shared/i18n.service';
import { computeSessionXp } from '../shared/rpg-stats.util';
import {
  AdHocVariantEvent,
  ExerciseCardComponent,
  ExerciseGuideRequestEvent,
  LegacyVariantMigrationEvent,
  RenameVariantEvent,
  SetFieldChangeEvent,
} from './exercise-card.component';
import { RestTimerBarComponent } from './rest-timer-bar.component';

interface SessionPersonalRecord {
  exerciseId: string;
  exerciseName: string;
  weightKg: number;
  reps: number;
}

@Component({
  selector: 'app-active-workout',
  imports: [
    ExerciseCardComponent,
    RestTimerBarComponent,
    ExerciseGuideModalComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div
      [attr.data-split]="workout()?.split_type ?? 'UPPER'"
      [style.--accent]="activeCategory().colorHex"
      [style.--accent-soft]="userPreferences.hexToRgba(activeCategory().colorHex, 0.18)"
      [style.--accent-border]="userPreferences.hexToRgba(activeCategory().colorHex, 0.48)"
      [style.--accent-glow]="userPreferences.hexToRgba(activeCategory().colorHex, 0.42)"
      class="relative flex min-h-dvh flex-col"
    >
      <!-- Contextual Arcade Stage Header -->
      <header
        class="sticky top-[env(safe-area-inset-top)] z-30 flex items-center justify-between gap-2 border-b border-outline-variant/80 bg-surface/90 px-4 py-3 backdrop-blur-xl"
      >
        <div class="flex min-w-0 items-center gap-3">
          <button
            type="button"
            (click)="goHome()"
            aria-label="Torna alla Home"
            class="spring-interact inline-flex min-h-12 min-w-12 shrink-0 items-center justify-center rounded-sm border border-outline-variant/80 border-t-on-surface/20 bg-surface-container/80 text-on-surface backdrop-blur-md hover:border-primary hover:text-primary"
          >
            <span class="material-symbols-outlined text-[18px]" aria-hidden="true">
              arrow_back
            </span>
          </button>

          <div class="flex min-w-0 flex-col">
            @if (workout(); as w) {
              <span
                class="font-label text-[12px] tracking-wider uppercase"
                [style.color]="activeCategory().colorHex"
              >
                {{ i18n.t('workout.stage') }} · {{ splitLabel(w.split_type) }}
              </span>
            }
            <div class="flex items-center gap-2">
              <h1 class="truncate font-headline text-[16px] font-bold text-on-surface">
                {{ workout()?.name ?? i18n.t('workout.loading') }}
              </h1>
              <span class="shrink-0 font-mono text-[12px] font-semibold text-secondary tabular-nums">
                {{ formattedElapsed() }}
              </span>
            </div>
          </div>
        </div>

        <!-- Finish Action -->
        <button
          type="button"
          (click)="openFinishModal()"
          class="spring-interact inline-flex min-h-12 shrink-0 items-center justify-center rounded-sm px-4 font-label text-[13px] font-bold tracking-wider text-on-primary uppercase"
          [style.background-color]="activeCategory().colorHex"
          [style.box-shadow]="'0 0 16px ' + userPreferences.hexToRgba(activeCategory().colorHex, 0.35)"
        >
          {{ i18n.t('workout.clear') }}
        </button>
      </header>

      <!-- Combo & Set Progress Strip -->
      <div
        class="relative z-10 flex items-center justify-between gap-2 px-4 pt-3 pb-1"
      >
        <span
          class="rounded-sm border border-accent-magenta/50 bg-magenta-container px-2 py-1 font-mono text-[12px] font-semibold text-on-magenta-container uppercase tabular-nums"
        >
          {{ completedSetsCount() }}X {{ i18n.t('workout.combo') }}
        </span>
        <span class="font-mono text-[12px] font-semibold text-tertiary uppercase tabular-nums">
          {{ completedSetsCount() }} / {{ totalTargetSets() }} {{ i18n.t('workout.sets') }} · +{{ sessionXp() }} XP
        </span>
      </div>

      <!-- Offline / Pending Sync Banner -->
      @if (!workoutService.isOnline() || workoutService.pendingSyncCount() > 0) {
        <div
          class="mx-4 mt-2 flex items-center justify-between gap-2 rounded-sm border border-secondary/50 bg-secondary-container/70 px-3 py-2 font-mono text-[11px] font-semibold text-on-secondary-container"
        >
          <span>
            @if (!workoutService.isOnline()) {
              {{ i18n.t('workout.offlineBanner') }}
            } @else {
              {{ i18n.t('workout.syncQueue') }} ({{ workoutService.pendingSyncCount() }})...
            }
          </span>
        </div>
      }

      <!-- Main Exercise Stack -->
      <main
        class="relative z-10 flex-1 px-4 pt-3"
        [class.pb-40]="timerService.isActive()"
        [class.pb-24]="!timerService.isActive()"
      >
        @if (isLoading()) {
          <div class="flex flex-col gap-4" aria-label="Loading exercise cards">
            @for (item of [1, 2, 3]; track item) {
              <div class="arcade-skeleton flex flex-col gap-3 rounded-md p-4">
                <div class="flex items-start justify-between">
                  <div class="flex flex-col gap-1.5">
                    <div class="arcade-skeleton-line h-3 w-28 rounded-sm"></div>
                    <div class="arcade-skeleton-line h-5 w-44 rounded-sm"></div>
                  </div>
                  <div class="arcade-skeleton-line h-6 w-16 rounded-sm"></div>
                </div>
                <div class="arcade-skeleton-line h-12 w-full rounded-sm"></div>
                <div class="arcade-skeleton-line h-12 w-full rounded-sm"></div>
                <div class="arcade-skeleton-line h-12 w-full rounded-sm"></div>
              </div>
            }
          </div>
        } @else if (loadError(); as err) {
          <div
            class="rounded-md border border-error/50 bg-surface-container/85 p-6 text-center"
          >
            <p class="font-body text-sm font-bold text-error">{{ err }}</p>
            <button
              type="button"
              (click)="goHome()"
              class="spring-interact mt-4 min-h-12 rounded-sm border border-outline bg-surface-container-low px-5 font-label text-xs font-bold text-on-surface uppercase"
            >
              {{ i18n.t('workout.returnHome') }}
            </button>
          </div>
        } @else if (workout(); as w) {
          <div class="flex flex-col gap-4">
            @for (ex of orderedExercises(); track ex.id; let idx = $index; let last = $last) {
              <div [attr.data-exercise-id]="ex.id" class="scroll-mt-24">
                <app-exercise-card
                  [exercise]="ex"
                  [waveIndex]="idx + 1"
                  [sets]="setsByExercise().get(ex.id) ?? []"
                  [history]="getActiveHistoryForExercise(ex)"
                  [selectedVariant]="selectedVariantByExercise().get(ex.id) ?? null"
                  [availableVariants]="getAvailableVariantsForExercise(ex)"
                  [sessionNote]="exerciseNotesByExercise().get(ex.id) ?? ''"
                  [canMoveUp]="idx > 0"
                  [canMoveDown]="!last"
                  [completionPulse]="completionPulseByExercise().get(ex.id) ?? 0"
                  [restorationMeta]="restorationMetaByExercise().get(ex.id)"
                  [capturedRest]="timerService.capturedRest()?.exerciseId === ex.id ? timerService.capturedRest() : null"
                  (fieldChanged)="onSetFieldChanged(ex.id, $event)"
                  (setToggled)="onSetToggled(ex, $event)"
                  (warmupToggled)="onWarmupToggled(ex.id, $event)"
                  (setAdded)="onAddSet(ex.id)"
                  (addWarmupSet)="onAddWarmupSet(ex.id)"
                  (resetToPlanSets)="onResetToPlanSets(ex)"
                  (lastSetRemoved)="onRemoveLastSet(ex.id)"
                  (variantSelected)="onVariantSelected(ex, $event)"
                  (adHocVariantAdded)="onAdHocVariantAdded(ex, $event)"
                  (variantRenamed)="onVariantRenamed(ex, $event)"
                  (variantDeleted)="onVariantDeleted(ex, $event)"
                  (legacyVariantsMigrated)="onLegacyVariantsMigrated($event)"
                  (sessionNoteChanged)="onExerciseNoteChanged(ex.id, $event)"
                  (moveUp)="moveExercise(ex.id, -1)"
                  (moveDown)="moveExercise(ex.id, 1)"
                  (suggestionApplied)="onApplySuggestion(ex.id, $event)"
                  (guideRequested)="activeGuideContext.set($event)"
                />
              </div>
            }
          </div>
        }
      </main>

      <!-- Glowing Segmented Arcade Rest Timer Bar (Replaces Bottom Nav during Workout) -->
      <app-rest-timer-bar />

      <!-- Stage Clear Celebratory Modal (Stitch stage_clear_modal) -->
      @if (showFinishModal()) {
        <div
          class="fixed inset-0 z-[60] flex items-center justify-center bg-black/80 px-4 pt-[calc(env(safe-area-inset-top)+1rem)] pb-[calc(env(safe-area-inset-bottom)+1rem)] backdrop-blur-md"
        >
          <article
            role="dialog"
            aria-labelledby="stage-clear-title"
            class="relative z-10 flex max-h-[92dvh] w-full max-w-md flex-col gap-4 overflow-y-auto rounded-md border-2 border-primary border-t-secondary bg-surface-container/95 p-5 shadow-[0_0_48px_rgba(6,182,212,0.28),0_0_24px_rgba(245,158,11,0.18)] backdrop-blur-xl"
          >
            <!-- Top Trophy & Level Banner -->
            <header class="flex flex-col items-center gap-2 text-center">
              <div
                class="flex h-14 w-14 items-center justify-center rounded-sm border border-secondary bg-secondary-container text-secondary shadow-[0_0_24px_rgba(245,158,11,0.45)]"
              >
                <span
                  class="material-symbols-outlined text-[28px]"
                  style="font-variation-settings: 'FILL' 1;"
                  aria-hidden="true"
                >
                  emoji_events
                </span>
              </div>

              <span
                class="rounded-sm border border-accent-magenta bg-magenta-container px-3 py-1 font-label text-[11px] text-on-magenta-container uppercase"
              >
                {{ i18n.t('workout.missionDebrief') }} · {{ completedSetsCount() }}
                {{ i18n.t('workout.sets') }}
              </span>

              <h2
                id="stage-clear-title"
                class="font-display text-[22px] leading-7 font-bold text-on-surface"
              >
                {{ i18n.t('workout.stageClear') }}
              </h2>

              <p class="font-body text-[12px] text-on-surface-variant">
                {{ workout()?.name }} {{ i18n.t('workout.completedIn') }}
                {{ formattedElapsed() }} ({{ elapsedMinutes() }} min)
              </p>
            </header>

            <!-- XP Gained & Volume Score -->
            <div
              class="flex items-center justify-between rounded-sm border border-primary/40 bg-surface-container-low p-3"
            >
              <div class="flex flex-col">
                <span class="font-mono text-[11px] font-semibold text-on-surface-variant uppercase">
                  {{ i18n.t('workout.xpGained') }}
                </span>
                <span class="font-mono text-[22px] font-bold text-primary tabular-nums">
                  +{{ sessionXp() }} XP
                </span>
              </div>
              <div class="flex flex-col text-right">
                <span class="font-mono text-[11px] font-semibold text-on-surface-variant uppercase">
                  {{ i18n.t('workout.totalVolume') }}
                </span>
                <span class="font-mono text-[16px] font-bold text-secondary tabular-nums">
                  {{ totalVolumeKg() }} kg
                </span>
              </div>
            </div>

            <!-- Stat Boosts (+STR / +END) -->
            <section aria-label="Stat Boosts" class="flex flex-col gap-2">
              <h3 class="font-label text-[12px] text-on-surface-variant uppercase">
                {{ i18n.t('workout.statBoosts') }}
              </h3>
              <div class="grid grid-cols-2 gap-2">
                <div
                  class="flex items-center justify-between rounded-sm border border-primary/50 bg-primary-container/60 p-3"
                >
                  <span class="font-mono text-[12px] font-semibold text-on-primary-container uppercase">
                    STR
                  </span>
                  <span class="font-mono text-[16px] font-bold text-primary tabular-nums">
                    +{{ strBoost() }}
                  </span>
                </div>
                <div
                  class="flex items-center justify-between rounded-sm border border-secondary/50 bg-secondary-container/60 p-3"
                >
                  <span class="font-mono text-[12px] font-semibold text-on-secondary-container uppercase">
                    END
                  </span>
                  <span class="font-mono text-[16px] font-bold text-secondary tabular-nums">
                    +{{ endBoost() }}
                  </span>
                </div>
              </div>
            </section>

            <!-- New Personal Records (Detected Live) -->
            @if (personalRecords().length > 0) {
              <section aria-label="New Personal Records" class="flex flex-col gap-2">
                <h3 class="font-label text-[12px] text-tertiary uppercase">
                  {{ i18n.t('workout.newPr') }}
                </h3>
                <div class="flex flex-col gap-1.5">
                  @for (pr of personalRecords(); track pr.exerciseId) {
                    <div
                      class="flex items-center justify-between gap-2 rounded-sm border border-tertiary bg-tertiary-container/40 p-3"
                    >
                      <div class="flex min-w-0 items-center gap-2">
                        <span
                          class="material-symbols-outlined shrink-0 text-[18px] text-tertiary"
                          style="font-variation-settings: 'FILL' 1;"
                          aria-hidden="true"
                        >
                          military_tech
                        </span>
                        <span class="truncate font-headline text-[14px] font-bold text-on-surface">
                          {{ pr.exerciseName }}
                        </span>
                      </div>
                      <span class="shrink-0 font-mono text-[15px] font-bold text-tertiary tabular-nums">
                        {{ pr.weightKg }} kg × {{ pr.reps }}
                      </span>
                    </div>
                  }
                </div>
              </section>
            }

            <!-- AI Mission Debrief Box -->
            @let debrief = postWorkoutDebrief();
            <section
              aria-label="AI Mission Debrief"
              class="flex flex-col gap-1.5 rounded-sm border border-primary/50 bg-primary-container/25 p-3"
            >
              <div class="flex items-center gap-1.5">
                <span class="h-2 w-2 rounded-sm bg-primary shadow-[0_0_8px_#06B6D4]"></span>
                <h3 class="font-label text-[11px] text-primary uppercase">
                  {{ i18n.t('workout.aiDebriefTitle') }}
                </h3>
              </div>
              <p class="font-mono text-[11px] font-semibold text-on-surface tabular-nums">
                &gt; {{ i18n.t('workout.vsAvg') }}: {{ debrief.volumeComparison }}
              </p>
              <p class="font-body text-[12px] text-tertiary">
                {{ debrief.prSummary }}
              </p>
              <p class="font-body text-[12px] leading-relaxed text-on-surface-variant">
                {{ debrief.nextSessionAdvice }}
              </p>
            </section>

            <!-- Optional Session Notes -->
            <label class="flex flex-col gap-1.5">
              <span class="font-mono text-[11px] font-semibold text-on-surface-variant uppercase">
                {{ i18n.t('workout.notesLabel') }}
              </span>
              <textarea
                rows="2"
                [value]="sessionNotes()"
                (input)="onNotesInput($event)"
                [placeholder]="i18n.t('workout.notesPlaceholder')"
                class="w-full rounded-sm border border-outline-variant bg-surface-container-low p-2.5 font-body text-[13px] text-on-surface placeholder-outline outline-none focus:border-primary"
              ></textarea>
            </label>

            <!-- Claim & Continue / Resume / Discard -->
            <div class="flex flex-col gap-2">
              <button
                type="button"
                [disabled]="isCompleting()"
                (click)="confirmFinish()"
                class="spring-interact flex min-h-12 w-full items-center justify-center gap-2 rounded-sm bg-primary px-6 py-3 font-label text-[13px] font-bold tracking-wider text-on-primary uppercase shadow-[0_0_24px_rgba(6,182,212,0.4)] hover:bg-on-primary-container disabled:opacity-60"
              >
                @if (isCompleting()) {
                  {{ i18n.t('workout.savingSupabase') }}
                } @else {
                  {{ i18n.t('workout.claimContinue') }}
                }
              </button>

              <div class="flex gap-2">
                <button
                  type="button"
                  (click)="showFinishModal.set(false)"
                  class="spring-interact min-h-12 flex-1 rounded-sm border border-outline-variant bg-surface-container-low px-4 font-label text-[12px] font-bold text-on-surface uppercase hover:border-primary"
                >
                  {{ i18n.t('workout.backToStage') }}
                </button>

                @if (completedSetsCount() === 0) {
                  <button
                    type="button"
                    (click)="discardEmptyWorkout()"
                    class="spring-interact min-h-12 rounded-sm border border-error/50 bg-on-error/60 px-4 font-label text-[12px] font-bold text-error uppercase"
                  >
                    {{ i18n.t('workout.abort') }}
                  </button>
                }
              </div>
            </div>
          </article>
        </div>
      }

      @if (activeGuideContext(); as guideCtx) {
        <app-exercise-guide-modal
          [exercise]="guideCtx.catalogEntry"
          [canPickVariant]="true"
          (closed)="activeGuideContext.set(null)"
          (variantPicked)="onCatalogVariantPicked(guideCtx.exercise, $event)"
        />
      }
    </div>
  `,
})
export class ActiveWorkoutComponent implements OnInit {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  protected readonly workoutService = inject(WorkoutService);
  protected readonly reminderService = inject(ReminderService);
  protected readonly timerService = inject(TimerService);

  constructor() {
    effect(() => {
      const loading = this.isLoading();
      const loadedWorkout = this.workout();
      const pendingExId = this.timerService.pendingFocusExerciseId();
      const queryExId = this.route.snapshot.queryParamMap.get('focusExercise');
      const targetId = pendingExId ?? queryExId;

      if (loading || !loadedWorkout || !targetId) {
        return;
      }

      if (typeof document !== 'undefined') {
        setTimeout(() => {
          const el = document.querySelector(`[data-exercise-id="${targetId}"]`);
          if (el && typeof el.scrollIntoView === 'function') {
            el.scrollIntoView({ behavior: 'smooth', block: 'center' });
          }
        }, 120);
      }
      if (pendingExId) {
        this.timerService.clearPendingFocusExerciseId();
      }
    });
  }
  protected readonly userPreferences = inject(UserPreferencesService);
  protected readonly historyService = inject(HistoryService);
  protected readonly aiCoach = inject(AiCoachService);
  private readonly catalogService = inject(ExerciseCatalogService);
  protected readonly i18n = inject(I18nService);

  private clockInterval: ReturnType<typeof setInterval> | null = null;
  private sessionStartedAtMs: number | null = null;
  private readonly noteSaveTimers = new Map<string, ReturnType<typeof setTimeout>>();
  protected readonly sessionElapsedSeconds = signal(0);
  protected readonly isSessionTimerRunning = signal(false);

  protected readonly workout = signal<WorkoutWithExercises | null>(null);
  protected readonly activeCategory = computed(() =>
    this.userPreferences.getCategoryMeta(this.workout()?.split_type ?? 'UPPER')
  );
  protected readonly session = signal<WorkoutSession | null>(null);
  protected readonly orderedExerciseIds = signal<string[]>([]);
  protected readonly actualExecutionSequence = signal<string[]>([]);
  protected readonly selectedVariantByExercise = signal<Map<string, string | null>>(
    new Map()
  );
  protected readonly adHocVariantsByExercise = signal<Map<string, string[]>>(
    new Map()
  );
  protected readonly exerciseNotesByExercise = signal<Map<string, string>>(
    new Map()
  );
  protected readonly completionPulseByExercise = signal<Map<string, number>>(
    new Map()
  );
  protected readonly setsByExercise = signal<Map<string, ActiveSetRow[]>>(
    new Map()
  );
  protected readonly historyByExercise = signal<
    Map<string, ExerciseHistorySummary>
  >(new Map());
  protected readonly restorationMetaByExercise = signal<
    Map<string, SetRestorationMeta>
  >(new Map());

  protected readonly orderedExercises = computed<Exercise[]>(() => {
    const w = this.workout();
    if (!w) {
      return [];
    }
    const ids = this.orderedExerciseIds();
    if (ids.length === 0) {
      return w.exercises;
    }
    const byId = new Map<string, Exercise>(w.exercises.map((ex) => [ex.id, ex]));
    const ordered: Exercise[] = [];
    for (const id of ids) {
      const ex = byId.get(id);
      if (ex) {
        ordered.push(ex);
        byId.delete(id);
      }
    }
    for (const remaining of byId.values()) {
      ordered.push(remaining);
    }
    return ordered;
  });

  protected readonly isLoading = signal(true);
  protected readonly loadError = signal<string | null>(null);
  protected readonly showFinishModal = signal(false);
  protected readonly activeGuideContext = signal<ExerciseGuideRequestEvent | null>(null);
  protected readonly isCompleting = signal(false);
  protected readonly sessionNotes = signal('');

  protected readonly elapsedMinutes = computed(() => {
    const secs = this.sessionElapsedSeconds();
    if (secs <= 0 && !this.session()) {
      return 0;
    }
    return Math.max(1, Math.round(secs / 60));
  });

  protected readonly formattedElapsed = computed(() => {
    const totalSecs = Math.max(0, this.sessionElapsedSeconds());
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

  protected readonly sessionXp = computed(() =>
    computeSessionXp(this.completedSetsCount(), this.totalVolumeKg())
  );

  protected readonly strBoost = computed(() =>
    Math.max(1, Math.round(this.totalVolumeKg() / 1500))
  );

  protected readonly endBoost = computed(() =>
    Math.max(1, Math.round(this.completedSetsCount() / 5))
  );

  protected readonly personalRecords = computed<SessionPersonalRecord[]>(() => {
    const w = this.workout();
    if (!w) {
      return [];
    }
    const records: SessionPersonalRecord[] = [];
    const setsMap = this.setsByExercise();
    const historyMap = this.historyByExercise();

    for (const ex of w.exercises) {
      const rows = (setsMap.get(ex.id) ?? []).filter(
        (r) => r.completed && !r.isWarmup && (r.weightKg ?? 0) > 0
      );
      if (rows.length === 0) {
        continue;
      }

      const activeVariant = this.selectedVariantByExercise().get(ex.id) ?? null;
      const variantHistory = historyMap.get(buildVariantKey(ex.id, activeVariant));
      const prevMax = (variantHistory?.lastSets ?? [])
        .filter((s) => !s.is_warmup)
        .reduce((max, s) => (s.weight_kg > max ? s.weight_kg : max), 0);

      let bestRow: ActiveSetRow | null = null;
      for (const row of rows) {
        if (!bestRow || (row.weightKg ?? 0) > (bestRow.weightKg ?? 0)) {
          bestRow = row;
        }
      }

      if (bestRow && (bestRow.weightKg ?? 0) > prevMax) {
        records.push({
          exerciseId: ex.id,
          exerciseName: activeVariant ? `${ex.name} (${activeVariant})` : ex.name,
          weightKg: bestRow.weightKg ?? 0,
          reps: bestRow.reps ?? 0,
        });
      }
    }

    return records;
  });

  protected readonly postWorkoutDebrief = computed(() =>
    this.aiCoach.buildPostWorkoutDebrief({
      workoutName: this.workout()?.name ?? 'Workout',
      completedSets: this.completedSetsCount(),
      sessionVolumeKg: this.totalVolumeKg(),
      personalRecordNames: this.personalRecords().map((p) => p.exerciseName),
      historicalSessions: this.historyService.sessions(),
      lang: this.i18n.lang(),
    })
  );

  ngOnInit(): void {
    this.destroyRef.onDestroy(() => {
      this.stopSessionTimer();
      this.flushAllPendingNoteSaves();
    });
    void this.userPreferences.loadPreferences();
    void this.catalogService.ensureLoaded();
    if (this.historyService.sessions().length === 0) {
      void this.historyService.loadHistory();
    }

    const workoutId = this.route.snapshot.paramMap.get('id');
    if (!workoutId) {
      this.loadError.set('Scheda non trovata.');
      this.isLoading.set(false);
      return;
    }

    void this.initWorkoutSession(workoutId);
  }

  protected splitLabel(split: keyof typeof SPLIT_META | string): string {
    return this.userPreferences.getCategoryMeta(String(split)).shortLabel;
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

  protected getAvailableVariantsForExercise(ex: Exercise): string[] {
    const planVariants = ex.variants ?? [];
    const knownFromHistory =
      this.historyByExercise().get(ex.id)?.knownVariants ?? [];
    const adHoc = this.adHocVariantsByExercise().get(ex.id) ?? [];
    return getExerciseVariants(ex.name, [
      ...planVariants,
      ...knownFromHistory,
      ...adHoc,
    ]);
  }

  protected getActiveHistoryForExercise(
    ex: Exercise
  ): ExerciseHistorySummary | undefined {
    const activeVariant = this.selectedVariantByExercise().get(ex.id) ?? null;
    const key = buildVariantKey(ex.id, activeVariant);
    const primary = this.historyByExercise().get(ex.id);
    const specific = this.historyByExercise().get(key);
    if (specific) {
      return specific;
    }
    if (activeVariant !== null) {
      return {
        exerciseId: ex.id,
        variantName: activeVariant,
        lastSessionDate: null,
        lastSets: [],
        readyToIncreaseWeight: false,
        lastExerciseNote: primary?.lastExerciseNote ?? null,
        knownVariants: primary?.knownVariants ?? [],
      };
    }
    return primary;
  }

  protected onVariantSelected(exercise: Exercise, variant: string | null): void {
    const normalized = normalizeVariantName(exercise.name, variant);
    this.selectedVariantByExercise.update((map) => {
      const next = new Map(map);
      next.set(exercise.id, normalized);
      return next;
    });

    const historySummary = this.getActiveHistoryForExercise(exercise);
    const existingRows = this.setsByExercise().get(exercise.id) ?? [];
    const hasCompleted = existingRows.some((r) => r.completed);

    if (!hasCompleted) {
      const { rows, meta } = buildRestoredSetRows({
        exercise,
        existingLogs: [],
        history: historySummary,
        variantName: normalized,
      });
      this.setsByExercise.update((map) => {
        const next = new Map(map);
        next.set(exercise.id, rows);
        return next;
      });
      this.restorationMetaByExercise.update((map) => {
        const next = new Map(map);
        next.set(exercise.id, meta);
        return next;
      });
    } else {
      const prevSets = [...(historySummary?.lastSets ?? [])].sort(
        (a, b) => a.set_number - b.set_number
      );
      const prevWorking = prevSets.filter((s) => !s.is_warmup);
      const fallbackPrev = prevWorking[prevWorking.length - 1] ?? null;
      this.setsByExercise.update((map) => {
        const next = new Map(map);
        const rows = next.get(exercise.id) ?? [];
        next.set(
          exercise.id,
          rows.map((row, idx) => {
            if (row.completed) {
              return row;
            }
            const prev = idx < prevSets.length ? prevSets[idx] : fallbackPrev;
            return {
              ...row,
              variantName: normalized,
              isWarmup: idx < prevSets.length ? Boolean(prev?.is_warmup) : false,
              weightKg: prev?.weight_kg ?? null,
              reps: prev?.reps ?? null,
              previousWeightKg: prev?.weight_kg ?? null,
              previousReps: prev?.reps ?? null,
              suggestion: null,
              manuallyEdited: false,
            };
          })
        );
        return next;
      });
    }

    this.persistSessionExerciseLog(exercise.id);
  }

  protected async onLegacyVariantsMigrated(
    event: LegacyVariantMigrationEvent
  ): Promise<void> {
    await this.workoutService.migrateExerciseVariants([event]);
    this.workout.update((w) => {
      if (!w) {
        return w;
      }
      return {
        ...w,
        exercises: w.exercises.map((ex) =>
          ex.id === event.exerciseId
            ? {
                ...ex,
                name: event.primaryName,
                variants: getExerciseVariants(event.primaryName, [
                  ...(ex.variants ?? []),
                  ...event.variants,
                ]),
              }
            : ex
        ),
      };
    });
  }

  protected onResetToPlanSets(exercise: Exercise): void {
    const targetWorking = Math.max(1, exercise.target_sets || 1);
    this.setsByExercise.update((map) => {
      const next = new Map(map);
      const current = next.get(exercise.id) ?? [];
      const warmups = current.filter((r) => r.isWarmup);
      const working = current.filter((r) => !r.isWarmup);
      let nextWorking = working;

      if (working.length > targetWorking) {
        nextWorking = working.filter(
          (r, idx) => r.completed || idx < targetWorking
        );
      } else if (working.length < targetWorking) {
        const last = working[working.length - 1];
        const extras: ActiveSetRow[] = [];
        for (let i = working.length; i < targetWorking; i += 1) {
          extras.push({
            localId: `${exercise.id}_plan_${i + 1}_${Date.now()}`,
            logId: null,
            setNumber: warmups.length + i + 1,
            weightKg: last?.weightKg ?? last?.previousWeightKg ?? null,
            reps: last?.reps ?? last?.previousReps ?? null,
            rpe: null,
            isWarmup: false,
            completed: false,
            syncStatus: 'idle',
            previousWeightKg: last?.previousWeightKg ?? null,
            previousReps: last?.previousReps ?? null,
            variantName:
              this.selectedVariantByExercise().get(exercise.id) ?? null,
          });
        }
        nextWorking = [...working, ...extras];
      }

      const combined = [...warmups, ...nextWorking].map((r, idx) =>
        r.completed ? r : { ...r, setNumber: idx + 1 }
      );
      next.set(exercise.id, combined);
      return next;
    });

    this.restorationMetaByExercise.update((map) => {
      const next = new Map(map);
      const prevMeta = next.get(exercise.id);
      if (prevMeta) {
        next.set(exercise.id, {
          ...prevMeta,
          restoredWorkingCount: targetWorking,
          differsFromPlan: false,
        });
      }
      return next;
    });
  }

  protected onAddWarmupSet(exerciseId: string): void {
    this.setsByExercise.update((map) => {
      const next = new Map(map);
      const current = next.get(exerciseId) ?? [];
      const anyCompleted = current.some((r) => r.completed);
      const firstWorking = current.find((r) => !r.isWarmup);
      const warmupRow: ActiveSetRow = {
        localId: `${exerciseId}_w_${Date.now()}`,
        logId: null,
        setNumber: 1,
        weightKg: firstWorking?.weightKg
          ? Math.round(firstWorking.weightKg * 0.5 * 2) / 2
          : null,
        reps: 10,
        rpe: null,
        isWarmup: true,
        completed: false,
        syncStatus: 'idle',
        previousWeightKg: null,
        previousReps: null,
        variantName: this.selectedVariantByExercise().get(exerciseId) ?? null,
      };

      if (!anyCompleted) {
        const lastWarmupIdx = current.reduce(
          (idx, r, i) => (r.isWarmup ? i : idx),
          -1
        );
        const inserted = [
          ...current.slice(0, lastWarmupIdx + 1),
          warmupRow,
          ...current.slice(lastWarmupIdx + 1),
        ].map((r, i) => ({ ...r, setNumber: i + 1 }));
        next.set(exerciseId, inserted);
      } else {
        next.set(exerciseId, [
          ...current,
          { ...warmupRow, setNumber: current.length + 1 },
        ]);
      }
      return next;
    });
  }

  protected onAdHocVariantAdded(
    exercise: Exercise,
    event: AdHocVariantEvent
  ): void {
    const normalized = normalizeVariantName(exercise.name, event.name);
    if (!normalized) {
      return;
    }

    this.workout.update((w) => {
      if (!w) {
        return w;
      }
      return {
        ...w,
        exercises: w.exercises.map((ex) => {
          if (ex.id !== exercise.id) {
            return ex;
          }
          const nextVariants = getExerciseVariants(ex.name, [
            ...(ex.variants ?? []),
            normalized,
          ]);
          return { ...ex, variants: nextVariants };
        }),
      };
    });

    this.adHocVariantsByExercise.update((map) => {
      const next = new Map(map);
      const existing = next.get(exercise.id) ?? [];
      if (!existing.some((v) => v.toLowerCase() === normalized.toLowerCase())) {
        next.set(exercise.id, [...existing, normalized]);
      }
      return next;
    });

    // Always persist variants directly to Supabase + local cache (#23)
    void this.workoutService.addExerciseVariant(exercise.id, normalized);

    this.onVariantSelected(exercise, normalized);
  }

  protected onVariantRenamed(
    exercise: Exercise,
    event: RenameVariantEvent
  ): void {
    const oldLower = event.oldName.trim().toLowerCase();
    const newName = normalizeVariantName(exercise.name, event.newName);
    if (!oldLower || !newName || event.oldName.trim() === newName) {
      return;
    }

    this.workout.update((w) => {
      if (!w) {
        return w;
      }
      return {
        ...w,
        exercises: w.exercises.map((ex) => {
          if (ex.id !== exercise.id) {
            return ex;
          }
          const replaced = (ex.variants ?? []).map((v) =>
            v.trim().toLowerCase() === oldLower ? newName : v
          );
          if (!replaced.some((v) => v.trim().toLowerCase() === newName.toLowerCase())) {
            replaced.push(newName);
          }
          return {
            ...ex,
            variants: getExerciseVariants(ex.name, replaced),
          };
        }),
      };
    });

    this.adHocVariantsByExercise.update((map) => {
      const next = new Map(map);
      const existing = next.get(exercise.id) ?? [];
      const updated = existing.map((v) =>
        v.trim().toLowerCase() === oldLower ? newName : v
      );
      next.set(exercise.id, updated);
      return next;
    });

    this.historyByExercise.update((map) => {
      const next = new Map(map);
      const baseHistory = next.get(exercise.id);
      if (baseHistory?.knownVariants?.length) {
        next.set(exercise.id, {
          ...baseHistory,
          knownVariants: baseHistory.knownVariants.map((v) =>
            v.trim().toLowerCase() === oldLower ? newName : v
          ),
        });
      }
      const oldKey = buildVariantKey(exercise.id, event.oldName);
      const oldVarHist = next.get(oldKey);
      if (oldVarHist) {
        next.delete(oldKey);
        next.set(buildVariantKey(exercise.id, newName), {
          ...oldVarHist,
          variantName: newName,
        });
      }
      return next;
    });

    const currentSelected = this.selectedVariantByExercise().get(exercise.id);
    if (currentSelected && currentSelected.trim().toLowerCase() === oldLower) {
      this.selectedVariantByExercise.update((map) => {
        const next = new Map(map);
        next.set(exercise.id, newName);
        return next;
      });
      this.setsByExercise.update((map) => {
        const next = new Map(map);
        const rows = next.get(exercise.id) ?? [];
        next.set(
          exercise.id,
          rows.map((r) => ({ ...r, variantName: newName }))
        );
        return next;
      });
      this.persistSessionExerciseLog(exercise.id);
    }

    void this.workoutService.renameExerciseVariant(
      exercise.id,
      event.oldName,
      newName
    );
  }

  protected onVariantDeleted(exercise: Exercise, variantName: string): void {
    const targetLower = variantName.trim().toLowerCase();
    if (!targetLower) {
      return;
    }

    this.workout.update((w) => {
      if (!w) {
        return w;
      }
      return {
        ...w,
        exercises: w.exercises.map((ex) => {
          if (ex.id !== exercise.id) {
            return ex;
          }
          return {
            ...ex,
            variants: (ex.variants ?? []).filter(
              (v) => v.trim().toLowerCase() !== targetLower
            ),
          };
        }),
      };
    });

    this.adHocVariantsByExercise.update((map) => {
      const next = new Map(map);
      const existing = next.get(exercise.id) ?? [];
      next.set(
        exercise.id,
        existing.filter((v) => v.trim().toLowerCase() !== targetLower)
      );
      return next;
    });

    this.historyByExercise.update((map) => {
      const next = new Map(map);
      const baseHistory = next.get(exercise.id);
      if (baseHistory?.knownVariants?.length) {
        next.set(exercise.id, {
          ...baseHistory,
          knownVariants: baseHistory.knownVariants.filter(
            (v) => v.trim().toLowerCase() !== targetLower
          ),
        });
      }
      next.delete(buildVariantKey(exercise.id, variantName));
      return next;
    });

    const currentSelected = this.selectedVariantByExercise().get(exercise.id);
    if (currentSelected && currentSelected.trim().toLowerCase() === targetLower) {
      this.onVariantSelected(exercise, null);
    }

    void this.workoutService.deleteExerciseVariant(exercise.id, variantName);
  }

  protected onCatalogVariantPicked(
    exercise: Exercise,
    picked: CompactCatalogExercise
  ): void {
    this.activeGuideContext.set(null);
    this.onAdHocVariantAdded(exercise, {
      name: formatCatalogExerciseTitle(picked.n),
      saveToPlan: true,
    });
  }

  protected onExerciseNoteChanged(exerciseId: string, note: string): void {
    this.exerciseNotesByExercise.update((map) => {
      const next = new Map(map);
      next.set(exerciseId, note);
      return next;
    });

    const existingTimer = this.noteSaveTimers.get(exerciseId);
    if (existingTimer) {
      clearTimeout(existingTimer);
    }
    const timer = setTimeout(() => {
      this.noteSaveTimers.delete(exerciseId);
      this.persistSessionExerciseLog(exerciseId);
    }, 600);
    this.noteSaveTimers.set(exerciseId, timer);
  }

  protected moveExercise(exerciseId: string, delta: -1 | 1): void {
    const currentOrder = this.orderedExercises().map((ex) => ex.id);
    const idx = currentOrder.indexOf(exerciseId);
    const targetIdx = idx + delta;
    if (idx === -1 || targetIdx < 0 || targetIdx >= currentOrder.length) {
      return;
    }

    const swapped = [...currentOrder];
    const [moved] = swapped.splice(idx, 1);
    swapped.splice(targetIdx, 0, moved);
    this.orderedExerciseIds.set(swapped);

    this.persistAllSessionExerciseOrders(swapped);
  }

  protected onApplySuggestion(exerciseId: string, localId: string): void {
    this.updateRow(exerciseId, localId, (row) => {
      if (!row.suggestion) {
        return row;
      }
      return {
        ...row,
        weightKg: row.suggestion.weightKg,
        reps: row.suggestion.reps,
        manuallyEdited: false,
      };
    });
  }

  protected onSetFieldChanged(
    exerciseId: string,
    change: SetFieldChangeEvent
  ): void {
    this.updateRow(exerciseId, change.localId, (row) => ({
      ...row,
      weightKg: change.weightKg,
      reps: change.reps,
      manuallyEdited: true,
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

    const activeVariant =
      this.selectedVariantByExercise().get(exercise.id) ?? null;

    if (target.completed) {
      const existingLogId = target.logId;
      this.setsByExercise.update((map) => {
        const next = new Map(map);
        const currentRows = next.get(exercise.id) ?? [];
        const targetIndex = currentRows.findIndex((r) => r.localId === localId);
        let clearedNextSuggestion = false;
        const updatedRows = currentRows.map((row, idx) => {
          if (row.localId === localId) {
            return {
              ...row,
              completed: false,
              logId: null,
              syncStatus: 'idle' as const,
            };
          }
          if (
            !clearedNextSuggestion &&
            idx > targetIndex &&
            !row.completed &&
            !row.isWarmup
          ) {
            clearedNextSuggestion = true;
            return { ...row, suggestion: null };
          }
          return row;
        });
        next.set(exercise.id, updatedRows);
        return next;
      });

      if (existingLogId) {
        void this.workoutService.deleteSet(existingLogId);
      }
      return;
    }

    const wasAllDone =
      rows.filter((r) => r.completed && !r.isWarmup).length >=
      exercise.target_sets;
    const resolvedWeight = target.weightKg ?? target.previousWeightKg ?? 0;
    const resolvedReps = target.reps ?? target.previousReps ?? 0;
    const historyReady =
      this.getActiveHistoryForExercise(exercise)?.readyToIncreaseWeight ?? false;

    const executionOrder = this.registerExerciseExecution(exercise.id);
    const capturedRestSeconds = !target.isWarmup
      ? this.timerService.consumeCapturedRest(exercise.id)
      : null;

    const nextRowsSnapshot = [...rows];
    const targetIdx = nextRowsSnapshot.findIndex((r) => r.localId === localId);
    const suggestion =
      !target.isWarmup
        ? computeNextSetSuggestion({
            completedWeightKg: resolvedWeight,
            completedReps: resolvedReps,
            targetReps: exercise.target_reps,
            targetSets: exercise.target_sets,
            completedSetNumber: target.setNumber,
            isDoubleProgressionReady: historyReady,
          })
        : null;

    this.setsByExercise.update((map) => {
      const next = new Map(map);
      const currentRows = next.get(exercise.id) ?? [];
      let appliedSuggestion = false;
      const updatedRows = currentRows.map((row, idx) => {
        if (row.localId === localId) {
          return {
            ...row,
            weightKg: resolvedWeight,
            reps: resolvedReps,
            variantName: activeVariant,
            actualRestSeconds: capturedRestSeconds ?? row.actualRestSeconds ?? null,
            completed: true,
            syncStatus: 'pending' as const,
          };
        }
        if (
          suggestion &&
          !appliedSuggestion &&
          idx > targetIdx &&
          !row.completed &&
          !row.isWarmup
        ) {
          appliedSuggestion = true;
          return {
            ...row,
            suggestion,
            weightKg: row.manuallyEdited ? row.weightKg : suggestion.weightKg,
            reps: row.manuallyEdited ? row.reps : suggestion.reps,
          };
        }
        return row;
      });
      next.set(exercise.id, updatedRows);
      return next;
    });

    const isNowAllDone =
      (this.setsByExercise().get(exercise.id) ?? []).filter(
        (r) => r.completed && !r.isWarmup
      ).length >= exercise.target_sets;

    if (!wasAllDone && isNowAllDone) {
      this.completionPulseByExercise.update((map) => {
        const next = new Map(map);
        next.set(exercise.id, (next.get(exercise.id) ?? 0) + 1);
        return next;
      });
    }

    if (!target.isWarmup && exercise.rest_seconds > 0) {
      const completedWorking = (
        this.setsByExercise().get(exercise.id) ?? []
      ).filter((r) => r.completed && !r.isWarmup).length;
      const setInfo =
        this.i18n.lang() === 'en'
          ? `Set ${completedWorking} of ${exercise.target_sets}`
          : `Serie ${completedWorking} di ${exercise.target_sets}`;
      this.timerService.start(
        exercise.rest_seconds,
        activeVariant ?? exercise.name,
        this.workout()?.id ?? '',
        exercise.id,
        setInfo
      );
    }

    this.persistSessionExerciseLog(exercise.id, executionOrder);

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
          variant_name: activeVariant,
          execution_order: executionOrder,
          actual_rest_seconds: capturedRestSeconds ?? target.actualRestSeconds ?? null,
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
    this.stopSessionTimer();
    this.timerService.skip();
    this.flushAllPendingNoteSaves();

    try {
      await this.workoutService.completeSession(
        active.id,
        this.sessionNotes(),
        this.elapsedMinutes()
      );
      void this.reminderService.syncNativeReminders();
      this.showFinishModal.set(false);
      await this.router.navigate(['/']);
    } finally {
      this.isCompleting.set(false);
    }
  }

  protected async discardEmptyWorkout(): Promise<void> {
    const active = this.session();
    this.stopSessionTimer();
    this.timerService.skip();
    if (active) {
      await this.workoutService.discardSession(active.id);
    }
    this.showFinishModal.set(false);
    await this.router.navigate(['/']);
  }

  private startSessionTimer(startedAtMs: number): void {
    this.stopSessionTimer();
    this.sessionStartedAtMs = startedAtMs;
    this.sessionElapsedSeconds.set(
      Math.max(0, Math.floor((Date.now() - startedAtMs) / 1000))
    );
    this.isSessionTimerRunning.set(true);

    this.clockInterval = setInterval(() => {
      if (this.sessionStartedAtMs === null) {
        return;
      }
      this.sessionElapsedSeconds.set(
        Math.max(0, Math.floor((Date.now() - this.sessionStartedAtMs) / 1000))
      );
    }, 1000);
  }

  private stopSessionTimer(): void {
    if (this.clockInterval !== null) {
      clearInterval(this.clockInterval);
      this.clockInterval = null;
    }
    this.isSessionTimerRunning.set(false);
  }

  private async initWorkoutSession(workoutId: string): Promise<void> {
    this.isLoading.set(true);
    this.loadError.set(null);
    this.stopSessionTimer();
    this.sessionElapsedSeconds.set(0);

    try {
      void this.timerService.syncFromNative();
      const loadedWorkout = await this.workoutService.getWorkoutById(workoutId);
      if (!loadedWorkout) {
        if (!this.workoutService.isOnline()) {
          this.timerService.deferOpenWorkoutUntilOnline(workoutId);
        } else {
          this.timerService.clearDeferredOpenWorkoutId();
        }
        await this.router.navigate(['/']);
        return;
      }
      this.timerService.clearDeferredOpenWorkoutId();
      this.workout.set(loadedWorkout);

      const { session, existingLogs, existingExerciseLogs } =
        await this.workoutService.startOrResumeSession(workoutId);
      this.session.set(session);

      if (existingLogs.length === 0) {
        this.startSessionTimer(Date.now());
      } else {
        const parsedStartMs = Date.parse(session.started_at);
        const validStartMs = Number.isFinite(parsedStartMs)
          ? Math.min(Date.now(), parsedStartMs)
          : Date.now();
        this.startSessionTimer(validStartMs);
      }

      const historyMap = await this.workoutService.getExerciseHistory(
        loadedWorkout.exercises,
        session.id
      );
      this.historyByExercise.set(historyMap);

      // Hydrate exercise order from saved session_exercise_logs (or default plan order)
      const orderByExercise = new Map<string, number>();
      const variantMap = new Map<string, string | null>();
      const notesMap = new Map<string, string>();
      const adHocMap = new Map<string, string[]>();

      for (const metaLog of existingExerciseLogs) {
        orderByExercise.set(metaLog.exercise_id, metaLog.execution_order);
        if (metaLog.selected_variant) {
          variantMap.set(metaLog.exercise_id, metaLog.selected_variant);
        }
        if (metaLog.notes) {
          notesMap.set(metaLog.exercise_id, metaLog.notes);
        }
      }

      const initialOrderIds = [...loadedWorkout.exercises]
        .sort((a, b) => {
          const orderA = orderByExercise.get(a.id) ?? a.order_index + 1000;
          const orderB = orderByExercise.get(b.id) ?? b.order_index + 1000;
          return orderA - orderB;
        })
        .map((ex) => ex.id);
      this.orderedExerciseIds.set(initialOrderIds);

      // Hydrate actual execution sequence from earliest logged sets
      const firstLogTimeByEx = new Map<string, number>();
      for (const log of existingLogs) {
        const ts = Date.parse(log.completed_at) || 0;
        const prevTs = firstLogTimeByEx.get(log.exercise_id);
        if (prevTs === undefined || ts < prevTs) {
          firstLogTimeByEx.set(log.exercise_id, ts);
        }
        if (log.variant_name && !variantMap.has(log.exercise_id)) {
          variantMap.set(log.exercise_id, log.variant_name);
        }
      }
      const hydratedSeq = Array.from(firstLogTimeByEx.entries())
        .sort((a, b) => a[1] - b[1])
        .map(([exId]) => exId);
      this.actualExecutionSequence.set(hydratedSeq);

      // Ensure resumed selected variants appear in ad-hoc list if not in plan/history
      for (const ex of loadedWorkout.exercises) {
        const chosen = variantMap.get(ex.id);
        if (!chosen) {
          continue;
        }
        const planAndHistory = getExerciseVariants(ex.name, [
          ...(ex.variants ?? []),
          ...(historyMap.get(ex.id)?.knownVariants ?? []),
        ]);
        if (
          !planAndHistory.some((v) => v.toLowerCase() === chosen.toLowerCase()) &&
          chosen.toLowerCase() !== ex.name.toLowerCase()
        ) {
          adHocMap.set(ex.id, [chosen]);
        }
      }

      this.selectedVariantByExercise.set(variantMap);
      this.exerciseNotesByExercise.set(notesMap);
      this.adHocVariantsByExercise.set(adHocMap);

      const initialSets = new Map<string, ActiveSetRow[]>();
      const initialMeta = new Map<string, SetRestorationMeta>();
      for (const ex of loadedWorkout.exercises) {
        const exLogs = existingLogs
          .filter((l) => l.exercise_id === ex.id)
          .sort((a, b) => a.set_number - b.set_number);
        const activeVariant = variantMap.get(ex.id) ?? null;
        const exHistory =
          historyMap.get(buildVariantKey(ex.id, activeVariant)) ??
          (activeVariant ? undefined : historyMap.get(ex.id));
        const restored = buildRestoredSetRows({
          exercise: ex,
          existingLogs: exLogs,
          history: exHistory,
          variantName: activeVariant,
          isPendingSync: (id) => this.workoutService.isSetPendingSync(id),
        });
        initialSets.set(ex.id, restored.rows);
        initialMeta.set(ex.id, restored.meta);
      }

      this.setsByExercise.set(initialSets);
      this.restorationMetaByExercise.set(initialMeta);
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

  private registerExerciseExecution(exerciseId: string): number {
    const current = this.actualExecutionSequence();
    const existingIdx = current.indexOf(exerciseId);
    if (existingIdx !== -1) {
      return existingIdx + 1;
    }
    const next = [...current, exerciseId];
    this.actualExecutionSequence.set(next);
    return next.length;
  }

  private getExecutionOrderForExercise(exerciseId: string): number {
    const execIdx = this.actualExecutionSequence().indexOf(exerciseId);
    if (execIdx !== -1) {
      return execIdx + 1;
    }
    const displayIdx = this.orderedExercises().findIndex(
      (ex) => ex.id === exerciseId
    );
    return displayIdx !== -1 ? displayIdx + 1 : 1;
  }

  private persistSessionExerciseLog(
    exerciseId: string,
    explicitOrder?: number
  ): void {
    const activeSession = this.session();
    if (!activeSession) {
      return;
    }
    const entry: SessionExerciseLog = {
      session_id: activeSession.id,
      exercise_id: exerciseId,
      execution_order:
        explicitOrder ?? this.getExecutionOrderForExercise(exerciseId),
      notes: this.exerciseNotesByExercise().get(exerciseId)?.trim() || null,
      selected_variant: this.selectedVariantByExercise().get(exerciseId) ?? null,
    };
    void this.workoutService.upsertSessionExerciseLog(entry);
  }

  private persistAllSessionExerciseOrders(orderIds: string[]): void {
    const activeSession = this.session();
    if (!activeSession) {
      return;
    }
    orderIds.forEach((exId, idx) => {
      const execIdx = this.actualExecutionSequence().indexOf(exId);
      const entry: SessionExerciseLog = {
        session_id: activeSession.id,
        exercise_id: exId,
        execution_order: execIdx !== -1 ? execIdx + 1 : idx + 1,
        notes: this.exerciseNotesByExercise().get(exId)?.trim() || null,
        selected_variant: this.selectedVariantByExercise().get(exId) ?? null,
      };
      void this.workoutService.upsertSessionExerciseLog(entry);
    });
  }

  private flushAllPendingNoteSaves(): void {
    for (const [exerciseId, timer] of this.noteSaveTimers.entries()) {
      clearTimeout(timer);
      this.persistSessionExerciseLog(exerciseId);
    }
    this.noteSaveTimers.clear();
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
