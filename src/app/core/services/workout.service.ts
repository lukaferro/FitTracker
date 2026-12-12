import { computed, DestroyRef, effect, inject, Injectable, signal } from '@angular/core';
import {
  evaluateDoubleProgression,
  Exercise,
  ExerciseHistorySummary,
  NewSetLog,
  OfflineQueueItem,
  SetLog,
  Workout,
  WorkoutSession,
  WorkoutWithExercises,
} from '../models';
import { AuthService } from './auth.service';
import { SupabaseService } from './supabase.service';

const ACTIVE_SESSION_STORAGE_KEY = 'fittracker_active_session_id';
const OFFLINE_QUEUE_STORAGE_KEY = 'fittracker_offline_queue';

export interface StartSessionResult {
  session: WorkoutSession;
  existingLogs: SetLog[];
}

export interface SaveSetResult {
  logId: string;
  synced: boolean;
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

  readonly workouts = signal<WorkoutWithExercises[]>([]);
  readonly archivedWorkouts = signal<WorkoutWithExercises[]>([]);
  readonly recentSessions = signal<WorkoutSession[]>([]);
  readonly activeSession = signal<WorkoutSession | null>(null);
  readonly isLoading = signal(false);
  readonly errorMessage = signal<string | null>(null);
  readonly isOnline = signal(
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );
  readonly pendingSyncCount = signal(this.readQueue().length);

  readonly lastCompletedSession = computed<WorkoutSession | null>(
    () => this.recentSessions().find((s) => s.completed_at !== null) ?? null
  );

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

    effect(() => {
      const session = this.authService.session();
      const offlineSession = this.authService.isOfflineSession();
      const online = this.isOnline();
      const pending = this.pendingSyncCount();
      if (session !== null && !offlineSession && online && pending > 0) {
        void this.flushOfflineQueue();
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
        const rawExercises = (exercisesRes.data ?? []) as Exercise[];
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
        this.archivedWorkouts.set(archivedList);
        this.recentSessions.set(rawSessions);
        this.hasLoadedOnce = true;
        this.lastLoadedAt = Date.now();
        await this.restoreActiveSession(rawSessions);
      } catch (err) {
        const message =
          err instanceof Error ? err.message : 'Errore nel caricamento delle schede.';
        this.errorMessage.set(message);
      } finally {
        this.isLoading.set(false);
        this.inFlightLoad = null;
      }
    };

    this.inFlightLoad = run();
    return this.inFlightLoad;
  }

  async getWorkoutById(workoutId: string): Promise<WorkoutWithExercises | null> {
    const cached =
      this.workouts().find((w) => w.id === workoutId) ??
      this.archivedWorkouts().find((w) => w.id === workoutId);
    if (cached) {
      return cached;
    }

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
    const exercises = (exercisesRes.data ?? []) as Exercise[];
    const full: WorkoutWithExercises = { ...workout, exercises };

    this.workouts.update((current) => {
      if (current.some((w) => w.id === full.id)) {
        return current;
      }
      return [...current, full].sort((a, b) => a.order_index - b.order_index);
    });

    return full;
  }

  async getExerciseHistory(
    exercises: readonly Exercise[],
    excludeSessionId?: string
  ): Promise<Map<string, ExerciseHistorySummary>> {
    const result = new Map<string, ExerciseHistorySummary>();
    if (exercises.length === 0) {
      return result;
    }

    const exerciseIds = exercises.map((e) => e.id);
    let query = this.supabase
      .from('set_logs')
      .select('*')
      .in('exercise_id', exerciseIds)
      .order('completed_at', { ascending: false })
      .limit(400);

    if (excludeSessionId) {
      query = query.neq('session_id', excludeSessionId);
    }

    const { data, error } = await query;
    if (error || !data) {
      return result;
    }

    const logs = data as SetLog[];
    const logsByExercise = new Map<string, SetLog[]>();
    const latestSessionByExercise = new Map<string, string>();

    for (const log of logs) {
      const targetSessionId = latestSessionByExercise.get(log.exercise_id);
      if (!targetSessionId) {
        latestSessionByExercise.set(log.exercise_id, log.session_id);
        logsByExercise.set(log.exercise_id, [log]);
      } else if (targetSessionId === log.session_id) {
        const list = logsByExercise.get(log.exercise_id);
        list?.push(log);
      }
    }

    for (const ex of exercises) {
      const lastSets = (logsByExercise.get(ex.id) ?? []).sort(
        (a, b) => a.set_number - b.set_number
      );
      const lastSessionDate = lastSets[0]?.completed_at ?? null;
      const readyToIncreaseWeight = evaluateDoubleProgression(
        lastSets,
        ex.target_sets,
        ex.target_reps
      );

      result.set(ex.id, {
        exerciseId: ex.id,
        lastSessionDate,
        lastSets,
        readyToIncreaseWeight,
      });
    }

    return result;
  }

  async startOrResumeSession(workoutId: string): Promise<StartSessionResult> {
    const current = this.activeSession();
    if (current && current.workout_id === workoutId && !current.completed_at) {
      const existingLogs = await this.fetchSessionLogs(current.id);
      if (existingLogs.length === 0) {
        const refreshed = await this.resetSessionStartTime(current);
        return { session: refreshed, existingLogs };
      }
      return { session: current, existingLogs };
    }

    const storedId = this.readStoredSessionId();
    if (storedId) {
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
        const existingLogs = await this.fetchSessionLogs(session.id);
        const resolvedSession =
          existingLogs.length === 0
            ? await this.resetSessionStartTime(session)
            : session;
        this.activeSession.set(resolvedSession);
        return { session: resolvedSession, existingLogs };
      }
    }

    const { data, error } = await this.supabase
      .from('workout_sessions')
      .insert({
        workout_id: workoutId,
        started_at: new Date().toISOString(),
      })
      .select()
      .single();

    if (error || !data) {
      throw error ?? new Error('Impossibile avviare la sessione di allenamento.');
    }

    const session = data as WorkoutSession;
    this.activeSession.set(session);
    this.storeSessionId(session.id);
    this.recentSessions.update((list) => [session, ...list]);

    return { session, existingLogs: [] };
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
    };

    const isUpdate = Boolean(existingLogId && !existingLogId.startsWith('local_'));

    if (!this.isOnline()) {
      return this.enqueueSetMutation(normalizedPayload, existingLogId ?? null);
    }

    try {
      if (isUpdate && existingLogId) {
        const { data, error } = await this.supabase
          .from('set_logs')
          .update(normalizedPayload)
          .eq('id', existingLogId)
          .select('id')
          .single();

        if (error || !data) {
          throw error ?? new Error('Aggiornamento serie fallito');
        }
        return { logId: (data as { id: string }).id, synced: true };
      }

      const { data, error } = await this.supabase
        .from('set_logs')
        .insert(normalizedPayload)
        .select('id')
        .single();

      if (error || !data) {
        throw error ?? new Error('Salvataggio serie fallito');
      }
      return { logId: (data as { id: string }).id, synced: true };
    } catch {
      return this.enqueueSetMutation(normalizedPayload, existingLogId ?? null);
    }
  }

  async deleteSet(logId: string): Promise<boolean> {
    if (logId.startsWith('local_')) {
      this.removeLocalTempFromQueue(logId);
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
    if (this.activeSession()?.id === sessionId) {
      this.activeSession.set(null);
      this.clearStoredSessionId();
    }
    this.recentSessions.update((list) => list.filter((s) => s.id !== sessionId));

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

    try {
      for (const item of queue) {
        const ok = await this.processQueueItem(item);
        if (!ok) {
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
        case 'insert_set': {
          const { error } = await this.supabase.from('set_logs').insert(item.payload);
          return !error;
        }
        case 'update_set': {
          const { error } = await this.supabase
            .from('set_logs')
            .update(item.payload)
            .eq('id', item.logId);
          return !error;
        }
        case 'delete_set': {
          const { error } = await this.supabase
            .from('set_logs')
            .delete()
            .eq('id', item.logId);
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
    this.storeSessionId(updatedLocal.id);
    this.recentSessions.update((list) =>
      list.map((s) => (s.id === updatedLocal.id ? updatedLocal : s))
    );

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
    const { data, error } = await this.supabase
      .from('set_logs')
      .select('*')
      .eq('session_id', sessionId)
      .order('set_number', { ascending: true });

    if (error || !data) {
      return [];
    }
    return data as SetLog[];
  }

  private async restoreActiveSession(recentSessions: WorkoutSession[]): Promise<void> {
    const storedId = this.readStoredSessionId();
    if (!storedId) {
      const openSession = recentSessions.find((s) => !s.completed_at) ?? null;
      this.activeSession.set(openSession);
      return;
    }

    const foundInRecent = recentSessions.find((s) => s.id === storedId);
    if (foundInRecent) {
      if (foundInRecent.completed_at) {
        this.clearStoredSessionId();
        this.activeSession.set(null);
      } else {
        this.activeSession.set(foundInRecent);
      }
      return;
    }

    const { data } = await this.supabase
      .from('workout_sessions')
      .select('*')
      .eq('id', storedId)
      .maybeSingle();

    const fetched = data as WorkoutSession | null;
    if (fetched && !fetched.completed_at) {
      this.activeSession.set(fetched);
    } else {
      this.clearStoredSessionId();
      this.activeSession.set(null);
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
    existingLogId: string | null
  ): SaveSetResult {
    const now = new Date().toISOString();

    if (existingLogId && existingLogId.startsWith('local_')) {
      const queue = this.readQueue().map((item) =>
        item.kind === 'insert_set' && item.tempId === existingLogId
          ? { ...item, payload, enqueuedAt: now }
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
      const updatedQueue = this.readQueue().map((item) =>
        item.kind === 'insert_set' && item.tempId === existingPendingInsert.tempId
          ? { ...item, payload, enqueuedAt: now }
          : item
      );
      this.writeQueue(updatedQueue);
      return { logId: existingPendingInsert.tempId, synced: false };
    }

    const tempId = `local_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
    this.enqueueItem({
      kind: 'insert_set',
      tempId,
      payload,
      enqueuedAt: now,
    });
    return { logId: tempId, synced: false };
  }

  private removeLocalTempFromQueue(tempId: string): void {
    const filtered = this.readQueue().filter(
      (item) => !(item.kind === 'insert_set' && item.tempId === tempId)
    );
    this.writeQueue(filtered);
  }

  private enqueueItem(item: OfflineQueueItem): void {
    let queue = this.readQueue();

    switch (item.kind) {
      case 'insert_set': {
        queue = queue.filter(
          (q) =>
            !(
              q.kind === 'insert_set' &&
              (q.tempId === item.tempId ||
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
    } catch {
      // Ignore storage errors
    }
  }
}
