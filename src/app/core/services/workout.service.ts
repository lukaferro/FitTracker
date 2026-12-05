import { computed, DestroyRef, inject, Injectable, signal } from '@angular/core';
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
  private readonly destroyRef = inject(DestroyRef);
  private isFlushing = false;

  readonly workouts = signal<WorkoutWithExercises[]>([]);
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
  }

  async loadWorkoutsAndHistory(): Promise<void> {
    this.isLoading.set(true);
    this.errorMessage.set(null);

    try {
      const [workoutsRes, exercisesRes, sessionsRes] = await Promise.all([
        this.supabase
          .from('workouts')
          .select('*')
          .eq('is_active', true)
          .order('order_index', { ascending: true }),
        this.supabase
          .from('exercises')
          .select('*')
          .order('order_index', { ascending: true }),
        this.supabase
          .from('workout_sessions')
          .select('*')
          .order('started_at', { ascending: false })
          .limit(20),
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

      this.workouts.set(combined);
      this.recentSessions.set(rawSessions);
      await this.restoreActiveSession(rawSessions);
    } catch (err) {
      const message =
        err instanceof Error ? err.message : 'Errore nel caricamento delle schede.';
      this.errorMessage.set(message);
    } finally {
      this.isLoading.set(false);
    }
  }

  async getWorkoutById(workoutId: string): Promise<WorkoutWithExercises | null> {
    const cached = this.workouts().find((w) => w.id === workoutId);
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

  async flushOfflineQueue(): Promise<void> {
    if (this.isFlushing || !this.isOnline()) {
      return;
    }

    const queue = this.readQueue();
    if (queue.length === 0) {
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
    const queue = this.readQueue();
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
