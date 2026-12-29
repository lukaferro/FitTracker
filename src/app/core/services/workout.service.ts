import { computed, DestroyRef, effect, inject, Injectable, signal } from '@angular/core';
import {
  buildVariantKey,
  evaluateDoubleProgression,
  Exercise,
  ExerciseHistorySummary,
  getExerciseVariants,
  NewSetLog,
  normalizeVariantName,
  OfflineQueueItem,
  SessionExerciseLog,
  SetLog,
  Workout,
  WorkoutSession,
  WorkoutWithExercises,
} from '../models';
import { AuthService } from './auth.service';
import { SupabaseService } from './supabase.service';

const ACTIVE_SESSION_STORAGE_KEY = 'fittracker_active_session_id';
const ACTIVE_SESSION_DATA_STORAGE_KEY = 'fittracker_active_session_data_v1';
const WORKOUTS_CACHE_STORAGE_KEY = 'fittracker_workouts_cache_v1';
const OFFLINE_QUEUE_STORAGE_KEY = 'fittracker_offline_queue';
export const SELECTED_WORKOUT_STORAGE_KEY = 'fittracker_selected_workout_id_v1';
export const EXERCISE_VARIANTS_CACHE_KEY = 'fittracker_exercise_variants_v1';
export const HIDDEN_VARIANTS_CACHE_KEY = 'fittracker_deleted_variants_v1';
export const SESSION_EXERCISE_LOGS_CACHE_KEY = 'fittracker_session_exercise_logs_v1';
export const SET_ACTUAL_REST_CACHE_KEY = 'fittracker_set_actual_rest_v1';

interface WorkoutsLocalCache {
  active: WorkoutWithExercises[];
  archived: WorkoutWithExercises[];
  cachedAt: string;
}

export interface StartSessionResult {
  session: WorkoutSession;
  existingLogs: SetLog[];
  existingExerciseLogs: SessionExerciseLog[];
}

export interface SaveSetResult {
  logId: string;
  synced: boolean;
}

function isMissingColumnError(error: unknown, columns: readonly string[]): boolean {
  if (!error || typeof error !== 'object') {
    return false;
  }
  const errObj = error as { code?: string; message?: string; details?: string };
  const code = errObj.code ?? '';
  const text = `${errObj.message ?? ''} ${errObj.details ?? ''}`.toLowerCase();
  if (code !== '42703' && code !== 'PGRST204' && !text.includes('column')) {
    return false;
  }
  return columns.some((col) => text.includes(col.toLowerCase()));
}

function isMissingTableError(error: unknown, tableName: string): boolean {
  if (!error || typeof error !== 'object') {
    return false;
  }
  const errObj = error as { code?: string; message?: string; details?: string };
  const code = errObj.code ?? '';
  const text = `${errObj.message ?? ''} ${errObj.details ?? ''}`.toLowerCase();
  if (code === '42P01' || code === 'PGRST205') {
    return true;
  }
  return text.includes(tableName.toLowerCase()) && (text.includes('does not exist') || text.includes('schema cache'));
}

@Injectable({
  providedIn: 'root',
})
export class WorkoutService {
  private readonly supabase = inject(SupabaseService).client;
  private readonly authService = inject(AuthService);
  private readonly destroyRef = inject(DestroyRef);
  private isFlushing = false;
  private hasLoadedOnce = false;
  private lastLoadedAt = 0;
  private inFlightLoad: Promise<void> | null = null;
  private hadAuthenticatedSession = false;

  readonly workouts = signal<WorkoutWithExercises[]>([]);
  readonly archivedWorkouts = signal<WorkoutWithExercises[]>([]);
  readonly recentSessions = signal<WorkoutSession[]>([]);
  readonly activeSession = signal<WorkoutSession | null>(null);
  readonly selectedWorkoutId = signal<string | null>(this.readSelectedWorkoutId());
  readonly isLoading = signal(false);
  readonly errorMessage = signal<string | null>(null);
  readonly isOnline = signal(
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );
  readonly pendingSyncCount = signal(this.readQueue().length);

  readonly lastCompletedSession = computed<WorkoutSession | null>(() => {
    let latest: WorkoutSession | null = null;
    let latestTs = -Infinity;
    for (const s of this.recentSessions()) {
      if (!s.completed_at) {
        continue;
      }
      const ts = Date.parse(s.completed_at);
      const effectiveTs = Number.isFinite(ts) ? ts : Date.parse(s.started_at);
      if (!Number.isFinite(effectiveTs)) {
        if (!latest) {
          latest = s;
        }
        continue;
      }
      if (effectiveTs > latestTs) {
        latestTs = effectiveTs;
        latest = s;
      }
    }
    return latest;
  });

  readonly sessionsLast7Days = computed<number>(() => {
    const sevenDaysAgo = Date.now() - 7 * 24 * 60 * 60 * 1000;
    return this.recentSessions().filter((s) => {
      if (!s.completed_at) {
        return false;
      }
      const completedTs = Date.parse(s.completed_at);
      return Number.isFinite(completedTs) && completedTs >= sevenDaysAgo;
    }).length;
  });

  readonly recommendedWorkoutId = computed<string | null>(() => {
    const activeWorkouts = this.workouts();
    if (activeWorkouts.length === 0) {
      return null;
    }

    const lastCompleted = this.lastCompletedSession();
    if (!lastCompleted) {
      return activeWorkouts[0].id;
    }

    const lastIdx = activeWorkouts.findIndex(
      (w) => w.id === lastCompleted.workout_id
    );
    if (lastIdx === -1) {
      return activeWorkouts[0].id;
    }

    const nextIdx = (lastIdx + 1) % activeWorkouts.length;
    return activeWorkouts[nextIdx].id;
  });

  readonly activeHeroWorkout = computed<WorkoutWithExercises | null>(() => {
    const all = this.workouts();
    if (all.length === 0) {
      return null;
    }
    const chosenId = this.selectedWorkoutId();
    if (chosenId) {
      const chosen = all.find((w) => w.id === chosenId);
      if (chosen) {
        return chosen;
      }
    }
    const recId = this.recommendedWorkoutId();
    return all.find((w) => w.id === recId) ?? all[0];
  });

  setSelectedWorkoutId(workoutId: string | null): void {
    const clean = workoutId?.trim() || null;
    this.selectedWorkoutId.set(clean);
    this.writeSelectedWorkoutId(clean);
  }

  clearSelectedWorkoutId(): void {
    this.setSelectedWorkoutId(null);
  }

  constructor() {
    if (typeof window !== 'undefined') {
      const handleOnline = (): void => {
        this.isOnline.set(true);
        void this.flushOfflineQueue();
      };
      const handleOffline = (): void => {
        this.isOnline.set(false);
      };

      window.addEventListener('online', handleOnline);
      window.addEventListener('offline', handleOffline);

      this.destroyRef.onDestroy(() => {
        window.removeEventListener('online', handleOnline);
        window.removeEventListener('offline', handleOffline);
      });

      if (navigator.onLine && this.pendingSyncCount() > 0) {
        void this.flushOfflineQueue();
      }
    }

    this.hadAuthenticatedSession = this.authService.session() !== null;

    effect(() => {
      const session = this.authService.session();
      const offlineSession = this.authService.isOfflineSession();
      const online = this.isOnline();
      const pending = this.pendingSyncCount();
      if (session !== null) {
        this.hadAuthenticatedSession = true;
        if (!offlineSession && online && pending > 0) {
          void this.flushOfflineQueue();
        }
      } else if (this.hadAuthenticatedSession) {
        this.hadAuthenticatedSession = false;
        this.clearLocalWorkoutsCache();
      }
    });
  }

  async loadWorkoutsAndHistory(force = false): Promise<void> {
    if (!force && this.hasLoadedOnce && Date.now() - this.lastLoadedAt < 15000) {
      return;
    }

    if (this.inFlightLoad && !force) {
      return this.inFlightLoad;
    }

    const run = async (): Promise<void> => {
      if (!this.hasLoadedOnce) {
        this.isLoading.set(true);
      }
      this.errorMessage.set(null);

      if (!this.isOnline()) {
        if (!this.applyLocalWorkoutsFallback()) {
          this.errorMessage.set('Connessione assente e nessuna scheda salvata in cache.');
        }
        this.isLoading.set(false);
        this.inFlightLoad = null;
        return;
      }

      try {
        const [workoutsRes, exercisesRes, sessionsRes] = await Promise.all([
          this.supabase
            .from('workouts')
            .select('*')
            .order('order_index', { ascending: true }),
          this.supabase
            .from('exercises')
            .select('*')
            .order('order_index', { ascending: true }),
          this.supabase
            .from('workout_sessions')
            .select('*')
            .order('started_at', { ascending: false })
            .limit(30),
        ]);

        if (workoutsRes.error) {
          throw workoutsRes.error;
        }
        if (exercisesRes.error) {
          throw exercisesRes.error;
        }
        if (sessionsRes.error) {
          throw sessionsRes.error;
        }

        const rawWorkouts = (workoutsRes.data ?? []) as Workout[];
        const rawExercises = ((exercisesRes.data ?? []) as Exercise[]).map((ex) =>
          this.mergeLocalExerciseVariants(ex)
        );
        const rawSessions = (sessionsRes.data ?? []) as WorkoutSession[];

        const exercisesByWorkout = new Map<string, Exercise[]>();
        for (const ex of rawExercises) {
          const list = exercisesByWorkout.get(ex.workout_id) ?? [];
          list.push(ex);
          exercisesByWorkout.set(ex.workout_id, list);
        }

        const combined: WorkoutWithExercises[] = rawWorkouts.map((w) => ({
          ...w,
          exercises: exercisesByWorkout.get(w.id) ?? [],
        }));

        const activeList = combined
          .filter((w) => w.is_active)
          .sort((a, b) => a.order_index - b.order_index);
        const archivedList = combined
          .filter((w) => !w.is_active)
          .sort((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at));

        this.workouts.set(activeList);
        this.pruneInvalidSelectedWorkoutId(activeList);
        this.archivedWorkouts.set(archivedList);
        this.writeWorkoutsCache(activeList, archivedList);
        this.recentSessions.set(rawSessions);
        this.hasLoadedOnce = true;
        this.lastLoadedAt = Date.now();
        await this.restoreActiveSession(rawSessions);
      } catch (err) {
        if (!this.applyLocalWorkoutsFallback()) {
          const message =
            err instanceof Error ? err.message : 'Errore nel caricamento delle schede.';
          this.errorMessage.set(message);
        }
      } finally {
        this.isLoading.set(false);
        this.inFlightLoad = null;
      }
    };

    this.inFlightLoad = run();
    return this.inFlightLoad;
  }

  async getWorkoutById(workoutId: string): Promise<WorkoutWithExercises | null> {
    const cachedInMemory =
      this.workouts().find((w) => w.id === workoutId) ??
      this.archivedWorkouts().find((w) => w.id === workoutId);
    if (cachedInMemory) {
      return cachedInMemory;
    }

    const cachedLocal = this.findWorkoutInCache(workoutId);
    if (cachedLocal) {
      return cachedLocal;
    }

    if (!this.isOnline()) {
      return null;
    }

    try {
      const [workoutRes, exercisesRes] = await Promise.all([
        this.supabase.from('workouts').select('*').eq('id', workoutId).single(),
        this.supabase
          .from('exercises')
          .select('*')
          .eq('workout_id', workoutId)
          .order('order_index', { ascending: true }),
      ]);

      if (workoutRes.error || !workoutRes.data) {
        return null;
      }

      const workout = workoutRes.data as Workout;
      const exercises = ((exercisesRes.data ?? []) as Exercise[]).map((ex) =>
        this.mergeLocalExerciseVariants(ex)
      );
      const full: WorkoutWithExercises = { ...workout, exercises };

      this.workouts.update((current) => {
        if (current.some((w) => w.id === full.id)) {
          return current;
        }
        return [...current, full].sort((a, b) => a.order_index - b.order_index);
      });
      this.writeWorkoutsCache(this.workouts(), this.archivedWorkouts());

      return full;
    } catch {
      return null;
    }
  }

  async getExerciseHistory(
    exercises: readonly Exercise[],
    excludeSessionId?: string
  ): Promise<Map<string, ExerciseHistorySummary>> {
    const result = new Map<string, ExerciseHistorySummary>();
    if (exercises.length === 0 || !this.isOnline()) {
      return result;
    }

    const exerciseIds = exercises.map((e) => e.id);
    const logsPromise = (async (): Promise<SetLog[]> => {
      try {
        let query = this.supabase
          .from('set_logs')
          .select('*')
          .in('exercise_id', exerciseIds)
          .order('completed_at', { ascending: false })
          .limit(600);

        if (excludeSessionId) {
          query = query.neq('session_id', excludeSessionId);
        }

        const { data, error } = await query;
        if (error || !data) {
          return [];
        }
        return data as SetLog[];
      } catch {
        return [];
      }
    })();

    const notesPromise = this.fetchLatestExerciseNotes(exerciseIds, excludeSessionId);
    const [logs, latestNoteByExercise] = await Promise.all([logsPromise, notesPromise]);

    const logsByKey = new Map<string, SetLog[]>();
    const latestSessionByKey = new Map<string, string>();
    const knownVariantsByExercise = new Map<string, string[]>();
    const hiddenVariantsCache = this.readHiddenVariantsCache();

    for (const log of logs) {
      const variantName = log.variant_name?.trim() ? log.variant_name.trim() : null;
      if (variantName) {
        const hiddenForEx = hiddenVariantsCache[log.exercise_id] ?? [];
        const isHidden = hiddenForEx.includes(variantName.toLowerCase());
        if (!isHidden) {
          const list = knownVariantsByExercise.get(log.exercise_id) ?? [];
          if (!list.some((v) => v.toLowerCase() === variantName.toLowerCase())) {
            list.push(variantName);
            knownVariantsByExercise.set(log.exercise_id, list);
          }
        }
      }

      const key = buildVariantKey(log.exercise_id, variantName);
      const targetSessionId = latestSessionByKey.get(key);
      if (!targetSessionId) {
        latestSessionByKey.set(key, log.session_id);
        logsByKey.set(key, [log]);
      } else if (targetSessionId === log.session_id) {
        logsByKey.get(key)?.push(log);
      }
    }

    for (const ex of exercises) {
      const knownVariants = knownVariantsByExercise.get(ex.id) ?? [];
      const lastExerciseNote = latestNoteByExercise.get(ex.id) ?? null;

      // Always populate primary key entry (variantName = null)
      const primarySets = (logsByKey.get(ex.id) ?? []).sort(
        (a, b) => a.set_number - b.set_number
      );
      result.set(ex.id, {
        exerciseId: ex.id,
        variantName: null,
        lastSessionDate: primarySets[0]?.completed_at ?? null,
        lastSets: primarySets,
        readyToIncreaseWeight: evaluateDoubleProgression(
          primarySets,
          ex.target_sets,
          ex.target_reps
        ),
        lastExerciseNote,
        knownVariants,
      });

      // Populate variant-specific entries for each logged variant
      for (const variant of knownVariants) {
        const key = buildVariantKey(ex.id, variant);
        const variantSets = (logsByKey.get(key) ?? []).sort(
          (a, b) => a.set_number - b.set_number
        );
        result.set(key, {
          exerciseId: ex.id,
          variantName: variant,
          lastSessionDate: variantSets[0]?.completed_at ?? null,
          lastSets: variantSets,
          readyToIncreaseWeight: evaluateDoubleProgression(
            variantSets,
            ex.target_sets,
            ex.target_reps
          ),
          lastExerciseNote,
          knownVariants,
        });
      }
    }

    return result;
  }

  async addExerciseVariant(exerciseId: string, variantName: string): Promise<boolean> {
    const cleaned = variantName.trim().replace(/\s+/g, ' ');
    if (!cleaned) {
      return false;
    }

    let nextVariants: string[] = [];
    let primaryName = '';
    this.workouts.update((list) =>
      list.map((w) => ({
        ...w,
        exercises: w.exercises.map((ex) => {
          if (ex.id !== exerciseId) {
            return ex;
          }
          primaryName = ex.name;
          nextVariants = getExerciseVariants(ex.name, [
            ...(ex.variants ?? []),
            cleaned,
          ]);
          return { ...ex, variants: nextVariants };
        }),
      }))
    );

    if (nextVariants.length === 0) {
      const cached = this.readExerciseVariantsCache()[exerciseId] ?? [];
      nextVariants = getExerciseVariants(primaryName, [...cached, cleaned]);
    }
    this.saveExerciseVariantsCache(exerciseId, nextVariants);
    this.updateHiddenVariantsCache(exerciseId, { remove: [cleaned] });

    if (!this.isOnline()) {
      return false;
    }

    try {
      const { error } = await this.supabase
        .from('exercises')
        .update({ variants: nextVariants })
        .eq('id', exerciseId);
      if (error) {
        if (isMissingColumnError(error, ['variants'])) {
          return false;
        }
        return false;
      }
      return true;
    } catch {
      return false;
    }
  }

  async renameExerciseVariant(
    exerciseId: string,
    oldName: string,
    newName: string
  ): Promise<boolean> {
    const cleanedOld = oldName.trim().replace(/\s+/g, ' ');
    let primaryName = '';
    for (const w of this.workouts()) {
      const found = w.exercises.find((ex) => ex.id === exerciseId);
      if (found) {
        primaryName = found.name;
        break;
      }
    }
    const cleanedNew = normalizeVariantName(primaryName, newName);
    if (!cleanedOld || !cleanedNew || cleanedOld === cleanedNew) {
      return false;
    }

    const oldLower = cleanedOld.toLowerCase();
    let nextVariants: string[] = [];
    this.workouts.update((list) =>
      list.map((w) => ({
        ...w,
        exercises: w.exercises.map((ex) => {
          if (ex.id !== exerciseId) {
            return ex;
          }
          const replaced = (ex.variants ?? []).map((v) =>
            v.trim().toLowerCase() === oldLower ? cleanedNew : v
          );
          if (!replaced.some((v) => v.trim().toLowerCase() === cleanedNew.toLowerCase())) {
            replaced.push(cleanedNew);
          }
          nextVariants = getExerciseVariants(ex.name, replaced);
          return { ...ex, variants: nextVariants };
        }),
      }))
    );

    if (nextVariants.length === 0) {
      const cached = this.readExerciseVariantsCache()[exerciseId] ?? [];
      const replaced = cached.map((v) =>
        v.trim().toLowerCase() === oldLower ? cleanedNew : v
      );
      if (!replaced.some((v) => v.trim().toLowerCase() === cleanedNew.toLowerCase())) {
        replaced.push(cleanedNew);
      }
      nextVariants = getExerciseVariants(primaryName, replaced);
    }

    this.saveExerciseVariantsCache(exerciseId, nextVariants);
    this.updateHiddenVariantsCache(exerciseId, {
      add: oldLower !== cleanedNew.toLowerCase() ? [cleanedOld] : [],
      remove: [cleanedNew],
    });

    if (!this.isOnline()) {
      return false;
    }

    try {
      const { error } = await this.supabase
        .from('exercises')
        .update({ variants: nextVariants })
        .eq('id', exerciseId);

      // Best-effort history rename so logs stay attached to the renamed variant
      try {
        await this.supabase
          .from('set_logs')
          .update({ variant_name: cleanedNew })
          .eq('exercise_id', exerciseId)
          .eq('variant_name', cleanedOld);
      } catch {
        // Ignore if variant_name column is missing or offline
      }
      try {
        await this.supabase
          .from('session_exercise_logs')
          .update({ selected_variant: cleanedNew })
          .eq('exercise_id', exerciseId)
          .eq('selected_variant', cleanedOld);
      } catch {
        // Ignore if session_exercise_logs table is missing
      }

      return !error;
    } catch {
      return false;
    }
  }

  async deleteExerciseVariant(
    exerciseId: string,
    variantName: string
  ): Promise<boolean> {
    const cleaned = variantName.trim().replace(/\s+/g, ' ');
    if (!cleaned) {
      return false;
    }

    const targetLower = cleaned.toLowerCase();
    let nextVariants: string[] = [];
    let matchedExercise = false;

    this.workouts.update((list) =>
      list.map((w) => ({
        ...w,
        exercises: w.exercises.map((ex) => {
          if (ex.id !== exerciseId) {
            return ex;
          }
          matchedExercise = true;
          nextVariants = (ex.variants ?? []).filter(
            (v) => v.trim().toLowerCase() !== targetLower
          );
          return { ...ex, variants: nextVariants };
        }),
      }))
    );

    if (!matchedExercise) {
      const cached = this.readExerciseVariantsCache()[exerciseId] ?? [];
      nextVariants = cached.filter(
        (v) => v.trim().toLowerCase() !== targetLower
      );
    }

    this.saveExerciseVariantsCache(exerciseId, nextVariants);
    this.updateHiddenVariantsCache(exerciseId, { add: [cleaned] });

    if (!this.isOnline()) {
      return false;
    }

    try {
      const { error } = await this.supabase
        .from('exercises')
        .update({ variants: nextVariants })
        .eq('id', exerciseId);
      return !error;
    } catch {
      return false;
    }
  }

  /**
   * Migrates legacy exercises in-place (preserving UUIDs so all existing set_logs
   * and historical weights remain intact on the primary exercise) (Issue #16).
   */
  async migrateExerciseVariants(
    items: ReadonlyArray<{
      exerciseId: string;
      primaryName: string;
      variants: string[];
    }>
  ): Promise<number> {
    if (items.length === 0) {
      return 0;
    }

    const normalized = items
      .map((item) => {
        const cleanPrimary = item.primaryName.trim().replace(/\s+/g, ' ');
        const cleanVariants = getExerciseVariants(cleanPrimary, item.variants);
        return {
          exerciseId: item.exerciseId,
          primaryName: cleanPrimary,
          variants: cleanVariants,
        };
      })
      .filter((item) => item.primaryName.length > 0 && item.variants.length > 0);

    if (normalized.length === 0) {
      return 0;
    }

    const byId = new Map(normalized.map((item) => [item.exerciseId, item]));
    const applyUpdate = (list: WorkoutWithExercises[]): WorkoutWithExercises[] =>
      list.map((w) => ({
        ...w,
        exercises: w.exercises.map((ex) => {
          const patch = byId.get(ex.id);
          if (!patch) {
            return ex;
          }
          return {
            ...ex,
            name: patch.primaryName,
            variants: getExerciseVariants(patch.primaryName, [
              ...(ex.variants ?? []),
              ...patch.variants,
            ]),
          };
        }),
      }));

    this.workouts.update(applyUpdate);
    this.archivedWorkouts.update(applyUpdate);
    this.writeWorkoutsCache(this.workouts(), this.archivedWorkouts());

    for (const item of normalized) {
      this.saveExerciseVariantsCache(item.exerciseId, item.variants);
    }

    if (!this.isOnline()) {
      return normalized.length;
    }

    let updatedCount = 0;
    for (const item of normalized) {
      try {
        let { error } = await this.supabase
          .from('exercises')
          .update({ name: item.primaryName, variants: item.variants })
          .eq('id', item.exerciseId);

        if (error && isMissingColumnError(error, ['variants'])) {
          ({ error } = await this.supabase
            .from('exercises')
            .update({ name: item.primaryName })
            .eq('id', item.exerciseId));
        }

        if (!error) {
          updatedCount += 1;
        }
      } catch {
        // Keep local cache update even if a single remote update fails
      }
    }

    return updatedCount;
  }

  async fetchSessionExerciseLogs(sessionId: string): Promise<SessionExerciseLog[]> {
    const localMap = new Map<string, SessionExerciseLog>();
    const allCached = this.readSessionExerciseLogsCache();
    for (const entry of Object.values(allCached)) {
      if (entry.session_id === sessionId) {
        localMap.set(entry.exercise_id, entry);
      }
    }

    if (this.isOnline()) {
      try {
        const { data, error } = await this.supabase
          .from('session_exercise_logs')
          .select('*')
          .eq('session_id', sessionId);

        if (!error && Array.isArray(data)) {
          for (const row of data as SessionExerciseLog[]) {
            const existingLocal = localMap.get(row.exercise_id);
            if (!existingLocal) {
              localMap.set(row.exercise_id, row);
            } else {
              const dbTs = Date.parse(row.updated_at ?? '') || 0;
              const localTs = Date.parse(existingLocal.updated_at ?? '') || 0;
              if (dbTs >= localTs) {
                localMap.set(row.exercise_id, row);
              }
            }
          }
        }
      } catch {
        // Gracefully fall back to local cache if table doesn't exist yet
      }
    }

    return Array.from(localMap.values()).sort(
      (a, b) => a.execution_order - b.execution_order
    );
  }

  async upsertSessionExerciseLog(entry: SessionExerciseLog): Promise<boolean> {
    const normalized: SessionExerciseLog = {
      session_id: entry.session_id,
      exercise_id: entry.exercise_id,
      execution_order: Math.max(1, Math.round(entry.execution_order || 1)),
      notes: entry.notes?.trim() ? entry.notes.trim() : null,
      selected_variant: entry.selected_variant?.trim()
        ? entry.selected_variant.trim()
        : null,
      updated_at: entry.updated_at ?? new Date().toISOString(),
    };

    this.saveSessionExerciseLogCache(normalized);

    if (!this.isOnline()) {
      this.enqueueItem({
        kind: 'upsert_session_exercise_log',
        payload: normalized,
        enqueuedAt: normalized.updated_at!,
      });
      return false;
    }

    try {
      const { error } = await this.supabase
        .from('session_exercise_logs')
        .upsert(normalized, { onConflict: 'session_id,exercise_id' });

      if (error) {
        if (isMissingTableError(error, 'session_exercise_logs')) {
          return false;
        }
        this.enqueueItem({
          kind: 'upsert_session_exercise_log',
          payload: normalized,
          enqueuedAt: normalized.updated_at!,
        });
        return false;
      }
      return true;
    } catch {
      this.enqueueItem({
        kind: 'upsert_session_exercise_log',
        payload: normalized,
        enqueuedAt: normalized.updated_at!,
      });
      return false;
    }
  }

  async startOrResumeSession(workoutId: string): Promise<StartSessionResult> {
    const current = this.activeSession();
    if (current && current.workout_id === workoutId && !current.completed_at) {
      this.storeActiveSession(current);
      const [existingLogs, existingExerciseLogs] = await Promise.all([
        this.fetchSessionLogs(current.id),
        this.fetchSessionExerciseLogs(current.id),
      ]);
      if (existingLogs.length === 0) {
        const refreshed = await this.resetSessionStartTime(current);
        return { session: refreshed, existingLogs, existingExerciseLogs };
      }
      return { session: current, existingLogs, existingExerciseLogs };
    }

    const storedSessionData = this.readStoredActiveSession();
    if (
      storedSessionData &&
      storedSessionData.workout_id === workoutId &&
      !storedSessionData.completed_at &&
      (!this.isOnline() || this.hasPendingSessionCreate(storedSessionData.id))
    ) {
      const [existingLogs, existingExerciseLogs] = await Promise.all([
        this.fetchSessionLogs(storedSessionData.id),
        this.fetchSessionExerciseLogs(storedSessionData.id),
      ]);
      const resolvedSession =
        existingLogs.length === 0
          ? await this.resetSessionStartTime(storedSessionData)
          : storedSessionData;
      this.activeSession.set(resolvedSession);
      this.storeActiveSession(resolvedSession);
      return { session: resolvedSession, existingLogs, existingExerciseLogs };
    }

    const storedId = storedSessionData?.id ?? this.readStoredSessionId();
    if (storedId && this.isOnline()) {
      try {
        const { data: storedSession } = await this.supabase
          .from('workout_sessions')
          .select('*')
          .eq('id', storedId)
          .maybeSingle();

        if (
          storedSession &&
          (storedSession as WorkoutSession).workout_id === workoutId &&
          !(storedSession as WorkoutSession).completed_at
        ) {
          const session = storedSession as WorkoutSession;
          const [existingLogs, existingExerciseLogs] = await Promise.all([
            this.fetchSessionLogs(session.id),
            this.fetchSessionExerciseLogs(session.id),
          ]);
          const resolvedSession =
            existingLogs.length === 0
              ? await this.resetSessionStartTime(session)
              : session;
          this.activeSession.set(resolvedSession);
          this.storeActiveSession(resolvedSession);
          return { session: resolvedSession, existingLogs, existingExerciseLogs };
        }
      } catch {
        // Fallback to creating or resuming locally if network check fails
      }
    }

    const sessionId = this.generateUuid();
    const startedAt = new Date().toISOString();
    const newSession: WorkoutSession = {
      id: sessionId,
      workout_id: workoutId,
      started_at: startedAt,
      completed_at: null,
      duration_minutes: null,
      notes: null,
    };

    if (!this.isOnline()) {
      this.enqueueItem({
        kind: 'create_session',
        sessionId,
        workoutId,
        startedAt,
        enqueuedAt: startedAt,
      });
      this.activeSession.set(newSession);
      this.storeActiveSession(newSession);
      this.recentSessions.update((list) => [newSession, ...list]);
      return { session: newSession, existingLogs: [], existingExerciseLogs: [] };
    }

    try {
      const { error } = await this.supabase.from('workout_sessions').upsert(
        {
          id: sessionId,
          workout_id: workoutId,
          started_at: startedAt,
        },
        { onConflict: 'id', ignoreDuplicates: true }
      );

      if (error) {
        throw error;
      }
    } catch {
      this.enqueueItem({
        kind: 'create_session',
        sessionId,
        workoutId,
        startedAt,
        enqueuedAt: startedAt,
      });
    }

    this.activeSession.set(newSession);
    this.storeActiveSession(newSession);
    this.recentSessions.update((list) => [newSession, ...list]);

    return { session: newSession, existingLogs: [], existingExerciseLogs: [] };
  }

  async saveSet(
    payload: NewSetLog,
    existingLogId?: string | null
  ): Promise<SaveSetResult> {
    const normalizedPayload: NewSetLog = {
      ...payload,
      rpe: payload.rpe ?? null,
      is_warmup: payload.is_warmup ?? false,
      completed_at: payload.completed_at ?? new Date().toISOString(),
      variant_name: payload.variant_name?.trim()
        ? payload.variant_name.trim()
        : null,
      execution_order:
        typeof payload.execution_order === 'number' &&
        Number.isFinite(payload.execution_order)
          ? Math.max(1, Math.round(payload.execution_order))
          : null,
      actual_rest_seconds:
        typeof payload.actual_rest_seconds === 'number' &&
        Number.isFinite(payload.actual_rest_seconds) &&
        payload.actual_rest_seconds > 0
          ? Math.round(payload.actual_rest_seconds)
          : null,
    };

    const isPendingInsert = Boolean(
      existingLogId && this.isPendingInsertInQueue(existingLogId)
    );
    const isUpdate = Boolean(existingLogId && !isPendingInsert);
    const hasPendingSession = this.hasPendingSessionCreate(
      normalizedPayload.session_id
    );

    if (!this.isOnline() || hasPendingSession) {
      return this.enqueueSetMutation(normalizedPayload, existingLogId ?? null);
    }

    if (isUpdate && existingLogId) {
      try {
        let { data, error } = await this.supabase
          .from('set_logs')
          .update(normalizedPayload)
          .eq('id', existingLogId)
          .select('id')
          .single();

        if (
          error &&
          isMissingColumnError(error, [
            'variant_name',
            'execution_order',
            'actual_rest_seconds',
          ])
        ) {
          const legacyPayload = this.stripExtendedSetColumns(normalizedPayload);
          ({ data, error } = await this.supabase
            .from('set_logs')
            .update(legacyPayload)
            .eq('id', existingLogId)
            .select('id')
            .single());
        }

        if (error || !data) {
          throw error ?? new Error('Aggiornamento serie fallito');
        }
        if (normalizedPayload.actual_rest_seconds) {
          this.cacheSetActualRest(
            (data as { id: string }).id,
            normalizedPayload.actual_rest_seconds
          );
        }
        return { logId: (data as { id: string }).id, synced: true };
      } catch {
        return this.enqueueSetMutation(normalizedPayload, existingLogId);
      }
    }

    const logId = existingLogId ?? this.generateUuid();
    const upsertPayload: NewSetLog = {
      ...normalizedPayload,
      id: logId,
    };

    try {
      let { error } = await this.supabase
        .from('set_logs')
        .upsert(upsertPayload, { onConflict: 'id', ignoreDuplicates: true });

      if (
        error &&
        isMissingColumnError(error, [
          'variant_name',
          'execution_order',
          'actual_rest_seconds',
        ])
      ) {
        const legacyPayload = this.stripExtendedSetColumns(upsertPayload);
        ({ error } = await this.supabase
          .from('set_logs')
          .upsert(legacyPayload, { onConflict: 'id', ignoreDuplicates: true }));
      }

      if (error) {
        throw error;
      }
      if (normalizedPayload.actual_rest_seconds) {
        this.cacheSetActualRest(logId, normalizedPayload.actual_rest_seconds);
      }
      if (isPendingInsert) {
        this.removePendingSetFromQueue(logId);
      }
      return { logId, synced: true };
    } catch {
      return this.enqueueSetMutation(upsertPayload, existingLogId ?? null, logId);
    }
  }

  async deleteSet(logId: string): Promise<boolean> {
    if (this.isPendingInsertInQueue(logId)) {
      this.removePendingSetFromQueue(logId);
      return true;
    }

    if (!this.isOnline()) {
      this.enqueueItem({
        kind: 'delete_set',
        logId,
        enqueuedAt: new Date().toISOString(),
      });
      return false;
    }

    try {
      const { error } = await this.supabase
        .from('set_logs')
        .delete()
        .eq('id', logId);
      if (error) {
        throw error;
      }
      return true;
    } catch {
      this.enqueueItem({
        kind: 'delete_set',
        logId,
        enqueuedAt: new Date().toISOString(),
      });
      return false;
    }
  }

  isSetPendingSync(logId: string | null): boolean {
    if (!logId) {
      return false;
    }
    return this.readQueue().some((item) => {
      if (item.kind === 'insert_set') {
        return this.resolveInsertLogId(item) === logId;
      }
      if (item.kind === 'update_set') {
        return item.logId === logId;
      }
      return false;
    });
  }

  async completeSession(
    sessionId: string,
    notes?: string,
    durationMinutesOverride?: number
  ): Promise<WorkoutSession | null> {
    const active = this.activeSession();
    const startedAtMs = active?.started_at
      ? Date.parse(active.started_at)
      : Date.now();
    const durationMinutes =
      durationMinutesOverride !== undefined &&
      Number.isFinite(durationMinutesOverride)
        ? Math.max(1, Math.round(durationMinutesOverride))
        : Math.max(1, Math.round((Date.now() - startedAtMs) / 60000));
    const completedAt = new Date().toISOString();
    const cleanNotes = notes?.trim() ? notes.trim() : null;

    if (!this.isOnline()) {
      this.enqueueItem({
        kind: 'complete_session',
        sessionId,
        completedAt,
        durationMinutes,
        notes: cleanNotes,
        enqueuedAt: completedAt,
      });
      this.clearLocalActiveSession(sessionId, completedAt, durationMinutes, cleanNotes);
      return null;
    }

    const hasSession = await this.authService.hasValidSession();
    if (!hasSession) {
      this.enqueueItem({
        kind: 'complete_session',
        sessionId,
        completedAt,
        durationMinutes,
        notes: cleanNotes,
        enqueuedAt: completedAt,
      });
      this.clearLocalActiveSession(sessionId, completedAt, durationMinutes, cleanNotes);
      return null;
    }

    try {
      await this.flushOfflineQueue();
      if (this.hasPendingSessionCreate(sessionId)) {
        throw new Error('Sessione ancora in coda di sincronizzazione');
      }

      const { data, error } = await this.supabase
        .from('workout_sessions')
        .update({
          completed_at: completedAt,
          duration_minutes: durationMinutes,
          notes: cleanNotes,
        })
        .eq('id', sessionId)
        .select()
        .single();

      if (error) {
        throw error;
      }

      const updated = data as WorkoutSession;
      this.clearLocalActiveSession(sessionId, completedAt, durationMinutes, cleanNotes);
      return updated;
    } catch {
      this.enqueueItem({
        kind: 'complete_session',
        sessionId,
        completedAt,
        durationMinutes,
        notes: cleanNotes,
        enqueuedAt: completedAt,
      });
      this.clearLocalActiveSession(sessionId, completedAt, durationMinutes, cleanNotes);
      return null;
    }
  }

  async discardSession(sessionId: string): Promise<void> {
    const hadPendingCreate = this.hasPendingSessionCreate(sessionId);
    if (this.activeSession()?.id === sessionId) {
      this.activeSession.set(null);
      this.clearStoredSessionId();
    }
    this.recentSessions.update((list) => list.filter((s) => s.id !== sessionId));
    this.removeSessionItemsFromQueue(sessionId);

    if (hadPendingCreate || !this.isOnline()) {
      return;
    }

    try {
      await this.supabase.from('workout_sessions').delete().eq('id', sessionId);
    } catch {
      // Ignore cleanup errors on discard
    }
  }

  async resetActiveSessionTimer(
    sessionId: string
  ): Promise<WorkoutSession | null> {
    const target =
      this.activeSession()?.id === sessionId
        ? this.activeSession()
        : this.recentSessions().find((s) => s.id === sessionId) ?? null;

    if (!target) {
      return null;
    }

    await this.resolveGhostSessions('discard', 4, sessionId);
    return this.resetSessionStartTime(target);
  }

  async resolveGhostSessions(
    mode: 'complete' | 'discard',
    thresholdHours = 4,
    excludeSessionId?: string
  ): Promise<void> {
    const cutoffMs = Date.now() - thresholdHours * 60 * 60 * 1000;
    const cutoffIso = new Date(cutoffMs).toISOString();
    const nowIso = new Date().toISOString();

    const ghostIdSet = new Set<string>();
    const active = this.activeSession();
    if (active && !active.completed_at && active.id !== excludeSessionId) {
      const startedMs = Date.parse(active.started_at);
      if (!Number.isFinite(startedMs) || startedMs < cutoffMs) {
        ghostIdSet.add(active.id);
      }
    }

    for (const s of this.recentSessions()) {
      if (!s.completed_at && s.id !== excludeSessionId) {
        const startedMs = Date.parse(s.started_at);
        if (!Number.isFinite(startedMs) || startedMs < cutoffMs) {
          ghostIdSet.add(s.id);
        }
      }
    }

    if (this.isOnline()) {
      try {
        const { data: dbGhosts } = await this.supabase
          .from('workout_sessions')
          .select('id')
          .is('completed_at', null)
          .lt('started_at', cutoffIso);

        if (Array.isArray(dbGhosts)) {
          for (const row of dbGhosts as Array<{ id: string }>) {
            if (row.id && row.id !== excludeSessionId) {
              ghostIdSet.add(row.id);
            }
          }
        }
      } catch {
        // Fallback to local ghost set
      }
    }

    const ghostIds = Array.from(ghostIdSet);
    if (ghostIds.length === 0) {
      return;
    }

    if (active && ghostIdSet.has(active.id)) {
      this.activeSession.set(null);
      this.clearStoredSessionId();
    }

    if (mode === 'complete') {
      this.clearSelectedWorkoutId();
      this.recentSessions.update((list) =>
        list.map((s) =>
          ghostIdSet.has(s.id)
            ? {
                ...s,
                completed_at: nowIso,
                duration_minutes: s.duration_minutes ?? 60,
                notes: s.notes ?? 'Archiviata da recupero sessione',
              }
            : s
        )
      );

      if (this.isOnline()) {
        try {
          const { error } = await this.supabase
            .from('workout_sessions')
            .update({
              completed_at: nowIso,
              duration_minutes: 60,
              notes: 'Archiviata da recupero sessione',
            })
            .in('id', ghostIds);
          if (error) {
            throw error;
          }
          return;
        } catch {
          // Fall through to queue offline completion
        }
      }

      for (const id of ghostIds) {
        this.enqueueItem({
          kind: 'complete_session',
          sessionId: id,
          completedAt: nowIso,
          durationMinutes: 60,
          notes: 'Archiviata da recupero sessione',
          enqueuedAt: nowIso,
        });
      }
      return;
    }

    // mode === 'discard': delete empty sessions, close sessions that have set_logs
    let loggedIdSet = new Set<string>();
    if (this.isOnline()) {
      try {
        const { data: logsData } = await this.supabase
          .from('set_logs')
          .select('session_id')
          .in('session_id', ghostIds);

        if (Array.isArray(logsData)) {
          loggedIdSet = new Set(
            (logsData as Array<{ session_id: string }>).map((l) => l.session_id)
          );
        }
      } catch {
        // Ignore log check error
      }
    }

    const emptyIds = ghostIds.filter((id) => !loggedIdSet.has(id));
    const loggedIds = ghostIds.filter((id) => loggedIdSet.has(id));

    this.recentSessions.update((list) =>
      list
        .filter((s) => !emptyIds.includes(s.id))
        .map((s) =>
          loggedIdSet.has(s.id)
            ? {
                ...s,
                completed_at: nowIso,
                duration_minutes: s.duration_minutes ?? 60,
              }
            : s
        )
    );

    if (this.isOnline()) {
      if (emptyIds.length > 0) {
        try {
          const { error } = await this.supabase
            .from('workout_sessions')
            .delete()
            .in('id', emptyIds);
          if (error) {
            await this.supabase
              .from('workout_sessions')
              .update({
                completed_at: nowIso,
                duration_minutes: 1,
                notes: 'Sessione scartata',
              })
              .in('id', emptyIds);
          }
        } catch {
          // Ignore cleanup errors
        }
      }

      if (loggedIds.length > 0) {
        try {
          await this.supabase
            .from('workout_sessions')
            .update({
              completed_at: nowIso,
              duration_minutes: 60,
            })
            .in('id', loggedIds);
        } catch {
          // Ignore cleanup errors
        }
      }
    }
  }

  async restoreArchivedWorkout(workoutId: string): Promise<void> {
    const target = this.archivedWorkouts().find((w) => w.id === workoutId);
    if (target) {
      const restored: WorkoutWithExercises = { ...target, is_active: true };
      this.archivedWorkouts.update((list) =>
        list.filter((w) => w.id !== workoutId)
      );
      this.workouts.update((list) =>
        [...list, restored].sort((a, b) => a.order_index - b.order_index)
      );
      this.writeWorkoutsCache(this.workouts(), this.archivedWorkouts());
    }

    try {
      await this.supabase
        .from('workouts')
        .update({ is_active: true })
        .eq('id', workoutId);
      await this.loadWorkoutsAndHistory(true);
    } catch {
      // Optimistic state kept
    }
  }

  async archiveWorkout(workoutId: string): Promise<void> {
    const target = this.workouts().find((w) => w.id === workoutId);
    if (target) {
      const archived: WorkoutWithExercises = { ...target, is_active: false };
      this.workouts.update((list) => list.filter((w) => w.id !== workoutId));
      this.archivedWorkouts.update((list) => [archived, ...list]);
      this.writeWorkoutsCache(this.workouts(), this.archivedWorkouts());
    }

    try {
      await this.supabase
        .from('workouts')
        .update({ is_active: false })
        .eq('id', workoutId);
    } catch {
      // Optimistic state kept
    }
  }

  async flushOfflineQueue(): Promise<void> {
    if (this.isFlushing || !this.isOnline()) {
      return;
    }

    const queue = this.readQueue();
    if (queue.length === 0) {
      return;
    }

    const hasSession = await this.authService.hasValidSession();
    if (!hasSession) {
      return;
    }

    this.isFlushing = true;
    const remaining: OfflineQueueItem[] = [];
    const blockedSessionIds = new Set<string>();

    try {
      for (const item of queue) {
        const depSessionId = this.getItemSessionId(item);
        if (depSessionId && blockedSessionIds.has(depSessionId)) {
          remaining.push(item);
          continue;
        }

        const ok = await this.processQueueItem(item);
        if (!ok) {
          if (depSessionId) {
            blockedSessionIds.add(depSessionId);
          }
          remaining.push(item);
        }
      }
      this.writeQueue(remaining);
    } finally {
      this.isFlushing = false;
    }
  }

  private async processQueueItem(item: OfflineQueueItem): Promise<boolean> {
    try {
      switch (item.kind) {
        case 'create_session': {
          const { error } = await this.supabase.from('workout_sessions').upsert(
            {
              id: item.sessionId,
              workout_id: item.workoutId,
              started_at: item.startedAt,
            },
            { onConflict: 'id', ignoreDuplicates: true }
          );
          return !error;
        }
        case 'insert_set': {
          const resolvedLogId = this.resolveInsertLogId(item);
          const upsertPayload: NewSetLog = {
            ...item.payload,
            id:
              item.payload.id ??
              (resolvedLogId && !resolvedLogId.startsWith('local_')
                ? resolvedLogId
                : undefined),
          };
          let { error } = await this.supabase
            .from('set_logs')
            .upsert(upsertPayload, {
              onConflict: 'id',
              ignoreDuplicates: true,
            });
          if (
            error &&
            isMissingColumnError(error, [
              'variant_name',
              'execution_order',
              'actual_rest_seconds',
            ])
          ) {
            ({ error } = await this.supabase
              .from('set_logs')
              .upsert(this.stripExtendedSetColumns(upsertPayload), {
                onConflict: 'id',
                ignoreDuplicates: true,
              }));
          }
          return !error;
        }
        case 'update_set': {
          let { error } = await this.supabase
            .from('set_logs')
            .update(item.payload)
            .eq('id', item.logId);
          if (
            error &&
            isMissingColumnError(error, [
              'variant_name',
              'execution_order',
              'actual_rest_seconds',
            ])
          ) {
            ({ error } = await this.supabase
              .from('set_logs')
              .update(this.stripExtendedSetColumns(item.payload))
              .eq('id', item.logId));
          }
          return !error;
        }
        case 'delete_set': {
          const { error } = await this.supabase
            .from('set_logs')
            .delete()
            .eq('id', item.logId);
          return !error;
        }
        case 'upsert_session_exercise_log': {
          const { error } = await this.supabase
            .from('session_exercise_logs')
            .upsert(item.payload, { onConflict: 'session_id,exercise_id' });
          if (error && isMissingTableError(error, 'session_exercise_logs')) {
            return true;
          }
          return !error;
        }
        case 'complete_session': {
          const { error } = await this.supabase
            .from('workout_sessions')
            .update({
              completed_at: item.completedAt,
              duration_minutes: item.durationMinutes,
              notes: item.notes,
            })
            .eq('id', item.sessionId);
          return !error;
        }
      }
    } catch {
      return false;
    }
  }

  private async resetSessionStartTime(
    session: WorkoutSession
  ): Promise<WorkoutSession> {
    const freshStartedAt = new Date().toISOString();
    const updatedLocal: WorkoutSession = {
      ...session,
      started_at: freshStartedAt,
    };

    this.activeSession.set(updatedLocal);
    this.storeActiveSession(updatedLocal);
    this.recentSessions.update((list) =>
      list.map((s) => (s.id === updatedLocal.id ? updatedLocal : s))
    );

    if (this.hasPendingSessionCreate(session.id)) {
      const updatedQueue = this.readQueue().map((item) =>
        item.kind === 'create_session' && item.sessionId === session.id
          ? { ...item, startedAt: freshStartedAt }
          : item
      );
      this.writeQueue(updatedQueue);
      return updatedLocal;
    }

    if (this.isOnline()) {
      try {
        await this.supabase
          .from('workout_sessions')
          .update({ started_at: freshStartedAt })
          .eq('id', session.id);
      } catch {
        // Ignore network errors when refreshing local session start time
      }
    }

    return updatedLocal;
  }

  private async fetchSessionLogs(sessionId: string): Promise<SetLog[]> {
    let remoteLogs: SetLog[] = [];
    if (this.isOnline() && !this.hasPendingSessionCreate(sessionId)) {
      try {
        const { data, error } = await this.supabase
          .from('set_logs')
          .select('*')
          .eq('session_id', sessionId)
          .order('set_number', { ascending: true });

        if (!error && data) {
          remoteLogs = data as SetLog[];
        }
      } catch {
        remoteLogs = [];
      }
    }

    const queue = this.readQueue();
    const mergedById = new Map<string, SetLog>();
    for (const log of remoteLogs) {
      mergedById.set(log.id, log);
    }

    for (const item of queue) {
      if (
        item.kind === 'insert_set' &&
        item.payload.session_id === sessionId
      ) {
        const logId = this.resolveInsertLogId(item);
        mergedById.set(logId, {
          id: logId,
          session_id: item.payload.session_id,
          exercise_id: item.payload.exercise_id,
          set_number: item.payload.set_number,
          weight_kg: item.payload.weight_kg,
          reps: item.payload.reps,
          rpe: item.payload.rpe ?? null,
          is_warmup: item.payload.is_warmup ?? false,
          completed_at: item.payload.completed_at ?? item.enqueuedAt,
        });
      } else if (
        item.kind === 'update_set' &&
        item.payload.session_id === sessionId
      ) {
        const prev = mergedById.get(item.logId);
        mergedById.set(item.logId, {
          id: item.logId,
          session_id: item.payload.session_id,
          exercise_id: item.payload.exercise_id,
          set_number: item.payload.set_number,
          weight_kg: item.payload.weight_kg,
          reps: item.payload.reps,
          rpe: item.payload.rpe ?? prev?.rpe ?? null,
          is_warmup: item.payload.is_warmup ?? prev?.is_warmup ?? false,
          completed_at:
            item.payload.completed_at ?? prev?.completed_at ?? item.enqueuedAt,
        });
      } else if (item.kind === 'delete_set') {
        mergedById.delete(item.logId);
      }
    }

    return Array.from(mergedById.values()).sort(
      (a, b) => a.set_number - b.set_number
    );
  }

  private async restoreActiveSession(recentSessions: WorkoutSession[]): Promise<void> {
    const storedData = this.readStoredActiveSession();
    const storedId = storedData?.id ?? this.readStoredSessionId();
    if (!storedId) {
      const openSession = recentSessions.find((s) => !s.completed_at) ?? null;
      this.activeSession.set(openSession);
      if (openSession) {
        this.storeActiveSession(openSession);
      }
      return;
    }

    const foundInRecent = recentSessions.find((s) => s.id === storedId);
    if (foundInRecent) {
      if (foundInRecent.completed_at) {
        this.clearStoredSessionId();
        this.activeSession.set(null);
      } else {
        this.activeSession.set(foundInRecent);
        this.storeActiveSession(foundInRecent);
      }
      return;
    }

    if (
      storedData &&
      !storedData.completed_at &&
      this.hasPendingSessionCreate(storedData.id)
    ) {
      this.activeSession.set(storedData);
      this.recentSessions.update((list) =>
        list.some((s) => s.id === storedData.id) ? list : [storedData, ...list]
      );
      return;
    }

    try {
      const { data } = await this.supabase
        .from('workout_sessions')
        .select('*')
        .eq('id', storedId)
        .maybeSingle();

      const fetched = data as WorkoutSession | null;
      if (fetched && !fetched.completed_at) {
        this.activeSession.set(fetched);
        this.storeActiveSession(fetched);
      } else {
        this.clearStoredSessionId();
        this.activeSession.set(null);
      }
    } catch {
      if (storedData && !storedData.completed_at) {
        this.activeSession.set(storedData);
      }
    }
  }

  private clearLocalActiveSession(
    sessionId: string,
    completedAt: string,
    durationMinutes: number,
    notes: string | null
  ): void {
    this.activeSession.set(null);
    this.clearStoredSessionId();
    this.clearSelectedWorkoutId();
    this.recentSessions.update((list) =>
      list.map((s) =>
        s.id === sessionId
          ? { ...s, completed_at: completedAt, duration_minutes: durationMinutes, notes }
          : s
      )
    );
  }

  private enqueueSetMutation(
    payload: NewSetLog,
    existingLogId: string | null,
    forcedLogId?: string
  ): SaveSetResult {
    const now = new Date().toISOString();

    if (existingLogId && this.isPendingInsertInQueue(existingLogId)) {
      const updatedPayload: NewSetLog = { ...payload, id: existingLogId };
      const queue = this.readQueue().map((item) =>
        item.kind === 'insert_set' &&
        this.resolveInsertLogId(item) === existingLogId
          ? { ...item, logId: existingLogId, payload: updatedPayload, enqueuedAt: now }
          : item
      );
      this.writeQueue(queue);
      return { logId: existingLogId, synced: false };
    }

    if (existingLogId) {
      this.enqueueItem({
        kind: 'update_set',
        logId: existingLogId,
        payload,
        enqueuedAt: now,
      });
      return { logId: existingLogId, synced: false };
    }

    const existingPendingInsert = this.readQueue().find(
      (item): item is Extract<OfflineQueueItem, { kind: 'insert_set' }> =>
        item.kind === 'insert_set' &&
        item.payload.session_id === payload.session_id &&
        item.payload.exercise_id === payload.exercise_id &&
        item.payload.set_number === payload.set_number
    );
    if (existingPendingInsert) {
      const preservedId =
        forcedLogId ?? this.resolveInsertLogId(existingPendingInsert);
      const updatedPayload: NewSetLog = { ...payload, id: preservedId };
      const updatedQueue = this.readQueue().map((item) =>
        item.kind === 'insert_set' &&
        this.resolveInsertLogId(item) ===
          this.resolveInsertLogId(existingPendingInsert)
          ? { ...item, logId: preservedId, payload: updatedPayload, enqueuedAt: now }
          : item
      );
      this.writeQueue(updatedQueue);
      return { logId: preservedId, synced: false };
    }

    const logId = forcedLogId ?? payload.id ?? this.generateUuid();
    this.enqueueItem({
      kind: 'insert_set',
      logId,
      payload: { ...payload, id: logId },
      enqueuedAt: now,
    });
    return { logId, synced: false };
  }

  private removePendingSetFromQueue(logId: string): void {
    const filtered = this.readQueue().filter(
      (item) =>
        !(
          (item.kind === 'insert_set' && this.resolveInsertLogId(item) === logId) ||
          (item.kind === 'update_set' && item.logId === logId)
        )
    );
    this.writeQueue(filtered);
  }

  private removeSessionItemsFromQueue(sessionId: string): void {
    const filtered = this.readQueue().filter((item) => {
      switch (item.kind) {
        case 'create_session':
        case 'complete_session':
          return item.sessionId !== sessionId;
        case 'insert_set':
        case 'update_set':
        case 'upsert_session_exercise_log':
          return item.payload.session_id !== sessionId;
        case 'delete_set':
          return true;
      }
    });
    this.writeQueue(filtered);
  }

  private enqueueItem(item: OfflineQueueItem): void {
    let queue = this.readQueue();

    switch (item.kind) {
      case 'create_session': {
        queue = queue.filter(
          (q) => !(q.kind === 'create_session' && q.sessionId === item.sessionId)
        );
        break;
      }
      case 'insert_set': {
        const targetLogId = this.resolveInsertLogId(item);
        queue = queue.filter(
          (q) =>
            !(
              q.kind === 'insert_set' &&
              (this.resolveInsertLogId(q) === targetLogId ||
                (q.payload.session_id === item.payload.session_id &&
                  q.payload.exercise_id === item.payload.exercise_id &&
                  q.payload.set_number === item.payload.set_number))
            )
        );
        break;
      }
      case 'update_set': {
        queue = queue.filter(
          (q) => !(q.kind === 'update_set' && q.logId === item.logId)
        );
        break;
      }
      case 'delete_set': {
        queue = queue.filter(
          (q) =>
            !(
              (q.kind === 'update_set' || q.kind === 'delete_set') &&
              q.logId === item.logId
            )
        );
        break;
      }
      case 'upsert_session_exercise_log': {
        queue = queue.filter(
          (q) =>
            !(
              q.kind === 'upsert_session_exercise_log' &&
              q.payload.session_id === item.payload.session_id &&
              q.payload.exercise_id === item.payload.exercise_id
            )
        );
        break;
      }
      case 'complete_session': {
        queue = queue.filter(
          (q) =>
            !(q.kind === 'complete_session' && q.sessionId === item.sessionId)
        );
        break;
      }
    }

    queue.push(item);
    this.writeQueue(queue);
  }

  private generateUuid(): string {
    if (
      typeof crypto !== 'undefined' &&
      typeof crypto.randomUUID === 'function'
    ) {
      return crypto.randomUUID();
    }
    return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
      const r = (Math.random() * 16) | 0;
      const v = c === 'x' ? r : (r & 0x3) | 0x8;
      return v.toString(16);
    });
  }

  private resolveInsertLogId(
    item: Extract<OfflineQueueItem, { kind: 'insert_set' }>
  ): string {
    return (
      item.logId ??
      (item as unknown as { tempId?: string }).tempId ??
      item.payload.id ??
      ''
    );
  }

  private isPendingInsertInQueue(logId: string): boolean {
    return this.readQueue().some(
      (item) =>
        item.kind === 'insert_set' && this.resolveInsertLogId(item) === logId
    );
  }

  private hasPendingSessionCreate(sessionId: string): boolean {
    return this.readQueue().some(
      (item) => item.kind === 'create_session' && item.sessionId === sessionId
    );
  }

  private getItemSessionId(item: OfflineQueueItem): string | null {
    switch (item.kind) {
      case 'create_session':
      case 'complete_session':
        return item.sessionId;
      case 'insert_set':
      case 'update_set':
      case 'upsert_session_exercise_log':
        return item.payload.session_id;
      case 'delete_set':
        return null;
    }
  }

  private applyLocalWorkoutsFallback(): boolean {
    const cache = this.readWorkoutsCache();
    if (!cache) {
      return false;
    }

    this.workouts.set(cache.active);
    this.pruneInvalidSelectedWorkoutId(cache.active);
    this.archivedWorkouts.set(cache.archived);
    this.hasLoadedOnce = true;

    const storedSession = this.readStoredActiveSession();
    if (storedSession && !storedSession.completed_at) {
      this.activeSession.set(storedSession);
      this.recentSessions.update((list) =>
        list.some((s) => s.id === storedSession.id)
          ? list
          : [storedSession, ...list]
      );
    }

    return true;
  }

  private findWorkoutInCache(workoutId: string): WorkoutWithExercises | null {
    const cache = this.readWorkoutsCache();
    if (!cache) {
      return null;
    }
    return (
      cache.active.find((w) => w.id === workoutId) ??
      cache.archived.find((w) => w.id === workoutId) ??
      null
    );
  }

  private readWorkoutsCache(): WorkoutsLocalCache | null {
    if (typeof localStorage === 'undefined') {
      return null;
    }
    try {
      const raw = localStorage.getItem(WORKOUTS_CACHE_STORAGE_KEY);
      if (!raw) {
        return null;
      }
      const parsed = JSON.parse(raw) as Partial<WorkoutsLocalCache> | null;
      if (
        !parsed ||
        !Array.isArray(parsed.active) ||
        !Array.isArray(parsed.archived)
      ) {
        return null;
      }
      return {
        active: parsed.active,
        archived: parsed.archived,
        cachedAt: typeof parsed.cachedAt === 'string' ? parsed.cachedAt : '',
      };
    } catch {
      return null;
    }
  }

  private writeWorkoutsCache(
    active: WorkoutWithExercises[],
    archived: WorkoutWithExercises[]
  ): void {
    if (typeof localStorage === 'undefined') {
      return;
    }
    try {
      const payload: WorkoutsLocalCache = {
        active,
        archived,
        cachedAt: new Date().toISOString(),
      };
      localStorage.setItem(WORKOUTS_CACHE_STORAGE_KEY, JSON.stringify(payload));
    } catch {
      // Ignore storage quota errors
    }
  }

  private clearLocalWorkoutsCache(): void {
    this.workouts.set([]);
    this.archivedWorkouts.set([]);
    this.recentSessions.set([]);
    this.activeSession.set(null);
    this.errorMessage.set(null);
    this.hasLoadedOnce = false;
    this.lastLoadedAt = 0;
    this.clearStoredSessionId();
    this.clearSelectedWorkoutId();

    if (typeof localStorage === 'undefined') {
      return;
    }
    try {
      localStorage.removeItem(WORKOUTS_CACHE_STORAGE_KEY);
    } catch {
      // Ignore storage errors
    }
  }

  private readQueue(): OfflineQueueItem[] {
    if (typeof localStorage === 'undefined') {
      return [];
    }
    try {
      const raw = localStorage.getItem(OFFLINE_QUEUE_STORAGE_KEY);
      if (!raw) {
        return [];
      }
      const parsed = JSON.parse(raw) as unknown;
      return Array.isArray(parsed) ? (parsed as OfflineQueueItem[]) : [];
    } catch {
      return [];
    }
  }

  private writeQueue(queue: OfflineQueueItem[]): void {
    this.pendingSyncCount.set(queue.length);
    if (typeof localStorage === 'undefined') {
      return;
    }
    try {
      if (queue.length === 0) {
        localStorage.removeItem(OFFLINE_QUEUE_STORAGE_KEY);
      } else {
        localStorage.setItem(OFFLINE_QUEUE_STORAGE_KEY, JSON.stringify(queue));
      }
    } catch {
      // Ignore storage quota errors
    }
  }

  private pruneInvalidSelectedWorkoutId(
    activeWorkouts: readonly WorkoutWithExercises[]
  ): void {
    const chosenId = this.selectedWorkoutId();
    if (
      chosenId !== null &&
      activeWorkouts.length > 0 &&
      !activeWorkouts.some((w) => w.id === chosenId)
    ) {
      this.clearSelectedWorkoutId();
    }
  }

  private readSelectedWorkoutId(): string | null {
    if (typeof localStorage === 'undefined') {
      return null;
    }
    try {
      const value = localStorage.getItem(SELECTED_WORKOUT_STORAGE_KEY);
      return value && value.trim() ? value.trim() : null;
    } catch {
      return null;
    }
  }

  private writeSelectedWorkoutId(workoutId: string | null): void {
    if (typeof localStorage === 'undefined') {
      return;
    }
    try {
      if (workoutId) {
        localStorage.setItem(SELECTED_WORKOUT_STORAGE_KEY, workoutId);
      } else {
        localStorage.removeItem(SELECTED_WORKOUT_STORAGE_KEY);
      }
    } catch {
      // Ignore storage quota errors
    }
  }

  private readStoredSessionId(): string | null {
    if (typeof localStorage === 'undefined') {
      return null;
    }
    try {
      return localStorage.getItem(ACTIVE_SESSION_STORAGE_KEY);
    } catch {
      return null;
    }
  }

  private readStoredActiveSession(): WorkoutSession | null {
    if (typeof localStorage === 'undefined') {
      return null;
    }
    try {
      const raw = localStorage.getItem(ACTIVE_SESSION_DATA_STORAGE_KEY);
      if (!raw) {
        return null;
      }
      const parsed = JSON.parse(raw) as Partial<WorkoutSession> | null;
      if (!parsed || typeof parsed.id !== 'string' || typeof parsed.workout_id !== 'string') {
        return null;
      }
      return parsed as WorkoutSession;
    } catch {
      return null;
    }
  }

  private storeActiveSession(session: WorkoutSession): void {
    this.storeSessionId(session.id);
    if (typeof localStorage === 'undefined') {
      return;
    }
    try {
      localStorage.setItem(ACTIVE_SESSION_DATA_STORAGE_KEY, JSON.stringify(session));
    } catch {
      // Ignore storage quota errors
    }
  }

  private storeSessionId(sessionId: string): void {
    if (typeof localStorage === 'undefined') {
      return;
    }
    try {
      localStorage.setItem(ACTIVE_SESSION_STORAGE_KEY, sessionId);
    } catch {
      // Ignore storage errors
    }
  }

  private clearStoredSessionId(): void {
    if (typeof localStorage === 'undefined') {
      return;
    }
    try {
      localStorage.removeItem(ACTIVE_SESSION_STORAGE_KEY);
      localStorage.removeItem(ACTIVE_SESSION_DATA_STORAGE_KEY);
    } catch {
      // Ignore storage errors
    }
  }

  private stripExtendedSetColumns(
    payload: NewSetLog
  ): Omit<NewSetLog, 'variant_name' | 'execution_order' | 'actual_rest_seconds'> {
    const {
      variant_name: _v,
      execution_order: _o,
      actual_rest_seconds: _r,
      ...rest
    } = payload;
    return rest;
  }

  private cacheSetActualRest(logId: string, seconds: number): void {
    if (!logId || !Number.isFinite(seconds) || seconds <= 0 || typeof localStorage === 'undefined') {
      return;
    }
    try {
      const raw = localStorage.getItem(SET_ACTUAL_REST_CACHE_KEY);
      const map = raw ? (JSON.parse(raw) as Record<string, number>) : {};
      map[logId] = Math.round(seconds);
      localStorage.setItem(SET_ACTUAL_REST_CACHE_KEY, JSON.stringify(map));
    } catch {
      // Ignore storage errors
    }
  }

  private async fetchLatestExerciseNotes(
    exerciseIds: readonly string[],
    excludeSessionId?: string
  ): Promise<Map<string, string>> {
    const notesMap = new Map<string, string>();
    const allCached = Object.values(this.readSessionExerciseLogsCache())
      .filter(
        (entry) =>
          exerciseIds.includes(entry.exercise_id) &&
          (!excludeSessionId || entry.session_id !== excludeSessionId) &&
          Boolean(entry.notes?.trim())
      )
      .sort((a, b) => (Date.parse(b.updated_at ?? '') || 0) - (Date.parse(a.updated_at ?? '') || 0));

    for (const entry of allCached) {
      if (!notesMap.has(entry.exercise_id) && entry.notes?.trim()) {
        notesMap.set(entry.exercise_id, entry.notes.trim());
      }
    }

    if (this.isOnline()) {
      try {
        let query = this.supabase
          .from('session_exercise_logs')
          .select('exercise_id,notes,updated_at,session_id')
          .in('exercise_id', exerciseIds)
          .order('updated_at', { ascending: false })
          .limit(200);

        if (excludeSessionId) {
          query = query.neq('session_id', excludeSessionId);
        }

        const { data, error } = await query;
        if (!error && Array.isArray(data)) {
          for (const row of data as Array<{
            exercise_id: string;
            notes: string | null;
          }>) {
            if (!notesMap.has(row.exercise_id) && row.notes?.trim()) {
              notesMap.set(row.exercise_id, row.notes.trim());
            }
          }
        }
      } catch {
        // Gracefully ignore missing table errors
      }
    }

    return notesMap;
  }

  private mergeLocalExerciseVariants(ex: Exercise): Exercise {
    const localVariants = this.readExerciseVariantsCache()[ex.id];
    if (!localVariants || localVariants.length === 0) {
      return {
        ...ex,
        variants: getExerciseVariants(ex.name, ex.variants ?? []),
      };
    }
    return {
      ...ex,
      variants: getExerciseVariants(ex.name, [
        ...(ex.variants ?? []),
        ...localVariants,
      ]),
    };
  }

  private readExerciseVariantsCache(): Record<string, string[]> {
    if (typeof localStorage === 'undefined') {
      return {};
    }
    try {
      const raw = localStorage.getItem(EXERCISE_VARIANTS_CACHE_KEY);
      if (!raw) {
        return {};
      }
      const parsed = JSON.parse(raw) as unknown;
      return typeof parsed === 'object' && parsed !== null
        ? (parsed as Record<string, string[]>)
        : {};
    } catch {
      return {};
    }
  }

  private saveExerciseVariantsCache(exerciseId: string, variants: string[]): void {
    if (typeof localStorage === 'undefined') {
      return;
    }
    try {
      const cache = this.readExerciseVariantsCache();
      cache[exerciseId] = variants;
      localStorage.setItem(EXERCISE_VARIANTS_CACHE_KEY, JSON.stringify(cache));
    } catch {
      // Ignore quota errors
    }
  }

  private readHiddenVariantsCache(): Record<string, string[]> {
    if (typeof localStorage === 'undefined') {
      return {};
    }
    try {
      const raw = localStorage.getItem(HIDDEN_VARIANTS_CACHE_KEY);
      if (!raw) {
        return {};
      }
      const parsed = JSON.parse(raw) as unknown;
      return typeof parsed === 'object' && parsed !== null
        ? (parsed as Record<string, string[]>)
        : {};
    } catch {
      return {};
    }
  }

  private updateHiddenVariantsCache(
    exerciseId: string,
    opts: { add?: string[]; remove?: string[] }
  ): void {
    if (typeof localStorage === 'undefined') {
      return;
    }
    try {
      const cache = this.readHiddenVariantsCache();
      const set = new Set(
        (cache[exerciseId] ?? []).map((v) => v.trim().toLowerCase())
      );
      for (const rem of opts.remove ?? []) {
        set.delete(rem.trim().toLowerCase());
      }
      for (const add of opts.add ?? []) {
        const key = add.trim().toLowerCase();
        if (key) {
          set.add(key);
        }
      }
      cache[exerciseId] = Array.from(set);
      localStorage.setItem(HIDDEN_VARIANTS_CACHE_KEY, JSON.stringify(cache));
    } catch {
      // Ignore quota errors
    }
  }

  private readSessionExerciseLogsCache(): Record<string, SessionExerciseLog> {
    if (typeof localStorage === 'undefined') {
      return {};
    }
    try {
      const raw = localStorage.getItem(SESSION_EXERCISE_LOGS_CACHE_KEY);
      if (!raw) {
        return {};
      }
      const parsed = JSON.parse(raw) as unknown;
      return typeof parsed === 'object' && parsed !== null
        ? (parsed as Record<string, SessionExerciseLog>)
        : {};
    } catch {
      return {};
    }
  }

  private saveSessionExerciseLogCache(entry: SessionExerciseLog): void {
    if (typeof localStorage === 'undefined') {
      return;
    }
    try {
      const cache = this.readSessionExerciseLogsCache();
      cache[`${entry.session_id}::${entry.exercise_id}`] = entry;
      localStorage.setItem(SESSION_EXERCISE_LOGS_CACHE_KEY, JSON.stringify(cache));
    } catch {
      // Ignore quota errors
    }
  }
}
