import { signal, type WritableSignal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import type { Session } from '@supabase/supabase-js';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AuthService } from './auth.service';
import { SupabaseService } from './supabase.service';
import {
  EXERCISE_VARIANTS_CACHE_KEY,
  SESSION_EXERCISE_LOGS_CACHE_KEY,
  WorkoutService,
} from './workout.service';

const OFFLINE_QUEUE_KEY = 'fittracker_offline_queue';
const WORKOUTS_CACHE_KEY = 'fittracker_workouts_cache_v1';
const ACTIVE_SESSION_ID_KEY = 'fittracker_active_session_id';
const ACTIVE_SESSION_DATA_KEY = 'fittracker_active_session_data_v1';

const UUID_V4_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function clearWorkoutStorage(): void {
  localStorage.removeItem(OFFLINE_QUEUE_KEY);
  localStorage.removeItem(WORKOUTS_CACHE_KEY);
  localStorage.removeItem(ACTIVE_SESSION_ID_KEY);
  localStorage.removeItem(ACTIVE_SESSION_DATA_KEY);
  localStorage.removeItem(EXERCISE_VARIANTS_CACHE_KEY);
  localStorage.removeItem(SESSION_EXERCISE_LOGS_CACHE_KEY);
}

describe('WorkoutService offline sync queue & local cache', () => {
  const upsertMock = vi.fn();
  const insertMock = vi.fn();
  const updateEqMock = vi.fn();
  const updateMock = vi.fn();
  const deleteEqMock = vi.fn();
  const deleteMock = vi.fn();
  const hasValidSessionMock = vi.fn();
  let authSessionSignal: WritableSignal<Session | null>;
  let isOfflineSessionSignal: WritableSignal<boolean>;
  let selectByTable: Record<string, unknown[]>;

  function buildFromMock() {
    return vi.fn((table: string) => ({
      upsert: (payload: unknown, options?: unknown) =>
        upsertMock(table, payload, options),
      insert: (payload: unknown) => insertMock(table, payload),
      update: (payload: unknown) => {
        updateMock(table, payload);
        return {
          eq: (col: string, val: string) => updateEqMock(col, val, table, payload),
        };
      },
      delete: () => {
        deleteMock(table);
        return {
          eq: (col: string, val: string) => deleteEqMock(col, val, table),
        };
      },
      select: () => {
        const rows = selectByTable[table] ?? [];
        const query = {
          order: () => query,
          limit: async () => ({ data: rows, error: null }),
          eq: () => ({
            maybeSingle: async () => ({ data: null, error: null }),
            single: async () => ({ data: rows[0] ?? null, error: null }),
            order: async () => ({ data: rows, error: null }),
          }),
          then: (resolve: (val: { data: unknown[]; error: null }) => void) =>
            resolve({ data: rows, error: null }),
        };
        return query;
      },
    }));
  }

  beforeEach(() => {
    clearWorkoutStorage();
    upsertMock.mockReset().mockResolvedValue({ error: null });
    insertMock.mockReset().mockResolvedValue({ error: null });
    updateEqMock.mockReset().mockResolvedValue({ error: null });
    updateMock.mockReset();
    deleteEqMock.mockReset().mockResolvedValue({ error: null });
    deleteMock.mockReset();
    hasValidSessionMock.mockReset().mockResolvedValue(true);
    authSessionSignal = signal<Session | null>(null);
    isOfflineSessionSignal = signal<boolean>(false);

    selectByTable = {
      workouts: [
        {
          id: 'wk-upper',
          name: 'Upper Power',
          split_type: 'UPPER',
          order_index: 0,
          is_active: true,
          created_at: '2026-12-01T10:00:00Z',
        },
      ],
      exercises: [
        {
          id: 'ex-bench',
          workout_id: 'wk-upper',
          name: 'Bench Press',
          muscle_group: 'Petto',
          target_sets: 3,
          target_reps: '6-8',
          rest_seconds: 120,
          order_index: 0,
          notes: null,
        },
      ],
      workout_sessions: [],
      set_logs: [],
    };

    TestBed.configureTestingModule({
      providers: [
        {
          provide: SupabaseService,
          useValue: {
            client: {
              from: buildFromMock(),
            },
          },
        },
        {
          provide: AuthService,
          useValue: {
            session: authSessionSignal,
            isOfflineSession: isOfflineSessionSignal,
            hasValidSession: hasValidSessionMock,
          },
        },
      ],
    });
  });

  afterEach(() => {
    clearWorkoutStorage();
    vi.restoreAllMocks();
  });

  it('queues set_logs offline with client UUID and deduplicates repeated saves for the same set', async () => {
    const service = TestBed.inject(WorkoutService);
    service.isOnline.set(false);

    const first = await service.saveSet({
      session_id: 'sess-1',
      exercise_id: 'ex-1',
      set_number: 1,
      weight_kg: 70,
      reps: 8,
    });
    expect(first.synced).toBe(false);
    expect(first.logId).toMatch(UUID_V4_REGEX);
    expect(first.logId.startsWith('local_')).toBe(false);

    const second = await service.saveSet({
      session_id: 'sess-1',
      exercise_id: 'ex-1',
      set_number: 1,
      weight_kg: 75,
      reps: 10,
    });
    expect(second.logId).toBe(first.logId);
    expect(service.pendingSyncCount()).toBe(1);

    const stored = JSON.parse(
      localStorage.getItem(OFFLINE_QUEUE_KEY) ?? '[]'
    ) as Array<{ logId: string; payload: { id?: string; weight_kg: number; reps: number } }>;
    expect(stored.length).toBe(1);
    expect(stored[0].logId).toBe(first.logId);
    expect(stored[0].payload.id).toBe(first.logId);
    expect(stored[0].payload.weight_kg).toBe(75);
    expect(stored[0].payload.reps).toBe(10);
  });

  it('starts a workout offline with real UUID, logs sets, resumes offline, and syncs on reconnect', async () => {
    const service = TestBed.inject(WorkoutService);
    service.isOnline.set(false);

    const started = await service.startOrResumeSession('wk-upper');
    expect(started.session.id).toMatch(UUID_V4_REGEX);
    expect(started.session.workout_id).toBe('wk-upper');
    expect(started.existingLogs).toEqual([]);
    expect(upsertMock).not.toHaveBeenCalled();
    expect(service.pendingSyncCount()).toBe(1);

    const logged = await service.saveSet({
      session_id: started.session.id,
      exercise_id: 'ex-bench',
      set_number: 1,
      weight_kg: 82.5,
      reps: 8,
    });
    expect(logged.synced).toBe(false);
    expect(logged.logId).toMatch(UUID_V4_REGEX);
    expect(service.pendingSyncCount()).toBe(2);

    // Resuming offline restores both the created session and queued sets
    const resumed = await service.startOrResumeSession('wk-upper');
    expect(resumed.session.id).toBe(started.session.id);
    expect(resumed.existingLogs).toHaveLength(1);
    expect(resumed.existingLogs[0]).toMatchObject({
      id: logged.logId,
      session_id: started.session.id,
      weight_kg: 82.5,
      reps: 8,
    });

    await service.completeSession(started.session.id, 'Ottimo pump');
    expect(service.pendingSyncCount()).toBe(3);

    service.isOnline.set(true);
    await service.flushOfflineQueue();

    expect(upsertMock).toHaveBeenCalledTimes(2);
    expect(upsertMock.mock.calls[0][0]).toBe('workout_sessions');
    expect(upsertMock.mock.calls[0][1]).toMatchObject({
      id: started.session.id,
      workout_id: 'wk-upper',
    });
    expect(upsertMock.mock.calls[0][2]).toEqual({
      onConflict: 'id',
      ignoreDuplicates: true,
    });

    expect(upsertMock.mock.calls[1][0]).toBe('set_logs');
    expect(upsertMock.mock.calls[1][1]).toMatchObject({
      id: logged.logId,
      session_id: started.session.id,
      weight_kg: 82.5,
      reps: 8,
    });
    expect(upsertMock.mock.calls[1][2]).toEqual({
      onConflict: 'id',
      ignoreDuplicates: true,
    });

    expect(updateMock).toHaveBeenCalledWith('workout_sessions', expect.objectContaining({
      notes: 'Ottimo pump',
    }));
    expect(updateEqMock).toHaveBeenCalledWith('id', started.session.id, 'workout_sessions', expect.anything());
    expect(service.pendingSyncCount()).toBe(0);
    expect(localStorage.getItem(OFFLINE_QUEUE_KEY)).toBeNull();
  });

  it('keeps a single DB row when the same session and set are re-sent after a post-write network drop', async () => {
    const dbSessions = new Map<string, Record<string, unknown>>();
    const dbSets = new Map<string, Record<string, unknown>>();
    let simulateDropAfterWrite = true;

    upsertMock.mockImplementation(
      async (
        table: string,
        payload: Record<string, unknown>,
        options?: { onConflict?: string; ignoreDuplicates?: boolean }
      ) => {
        const store = table === 'workout_sessions' ? dbSessions : dbSets;
        const id = String(payload['id']);
        if (options?.onConflict === 'id' && options?.ignoreDuplicates) {
          if (!store.has(id)) {
            store.set(id, payload);
          }
        } else {
          store.set(id, payload);
        }

        if (simulateDropAfterWrite && table === 'workout_sessions') {
          simulateDropAfterWrite = false;
          return { error: { message: 'network timeout after commit' } };
        }
        return { error: null };
      }
    );

    const service = TestBed.inject(WorkoutService);
    service.isOnline.set(false);

    const { session } = await service.startOrResumeSession('wk-upper');
    const saved = await service.saveSet({
      session_id: session.id,
      exercise_id: 'ex-bench',
      set_number: 1,
      weight_kg: 100,
      reps: 6,
    });

    // First reconnect attempt: DB wrote workout_sessions row, then transport failed
    service.isOnline.set(true);
    await service.flushOfflineQueue();
    expect(dbSessions.size).toBe(1);
    expect(dbSets.size).toBe(0);
    expect(service.pendingSyncCount()).toBe(2);

    // Retry flush: sends create_session again with same UUID, then insert_set
    await service.flushOfflineQueue();
    expect(dbSessions.size).toBe(1);
    expect(dbSets.size).toBe(1);
    expect(dbSets.has(saved.logId)).toBe(true);

    // Force-enqueue another duplicate insert with same ID and flush again
    const storedQueueBefore = [
      {
        kind: 'insert_set',
        logId: saved.logId,
        payload: {
          id: saved.logId,
          session_id: session.id,
          exercise_id: 'ex-bench',
          set_number: 1,
          weight_kg: 100,
          reps: 6,
        },
        enqueuedAt: new Date().toISOString(),
      },
    ];
    localStorage.setItem(OFFLINE_QUEUE_KEY, JSON.stringify(storedQueueBefore));
    await service.flushOfflineQueue();

    expect(dbSessions.size).toBe(1);
    expect(dbSets.size).toBe(1);
    expect(service.pendingSyncCount()).toBe(0);
  });

  it('loads workouts and exercises from local cache when offline', async () => {
    const service = TestBed.inject(WorkoutService);
    service.isOnline.set(true);
    await service.loadWorkoutsAndHistory(true);

    expect(service.workouts()).toHaveLength(1);
    expect(localStorage.getItem(WORKOUTS_CACHE_KEY)).not.toBeNull();

    // Simulate cold state with offline network and empty remote payload
    service.workouts.set([]);
    selectByTable['workouts'] = [];
    selectByTable['exercises'] = [];
    service.isOnline.set(false);

    await service.loadWorkoutsAndHistory(true);
    expect(service.workouts()).toHaveLength(1);
    expect(service.workouts()[0].name).toBe('Upper Power');
    expect(service.workouts()[0].exercises).toHaveLength(1);
    expect(service.errorMessage()).toBeNull();

    service.workouts.set([]);
    const foundById = await service.getWorkoutById('wk-upper');
    expect(foundById?.name).toBe('Upper Power');
    expect(foundById?.exercises[0].name).toBe('Bench Press');
  });

  it('does not sync or clear the offline queue when there is no valid session, and syncs once session is valid', async () => {
    const service = TestBed.inject(WorkoutService);
    service.isOnline.set(false);

    await service.saveSet({
      session_id: 'sess-sec-1',
      exercise_id: 'ex-2',
      set_number: 1,
      weight_kg: 90,
      reps: 6,
    });
    await service.saveSet({
      session_id: 'sess-sec-1',
      exercise_id: 'ex-2',
      set_number: 2,
      weight_kg: 90,
      reps: 6,
    });
    expect(service.pendingSyncCount()).toBe(2);

    const queueSnapshotBefore = localStorage.getItem(OFFLINE_QUEUE_KEY);
    expect(queueSnapshotBefore).not.toBeNull();

    hasValidSessionMock.mockResolvedValue(false);
    service.isOnline.set(true);
    await service.flushOfflineQueue();

    expect(upsertMock).not.toHaveBeenCalled();
    expect(updateMock).not.toHaveBeenCalled();
    expect(service.pendingSyncCount()).toBe(2);
    expect(localStorage.getItem(OFFLINE_QUEUE_KEY)).toBe(queueSnapshotBefore);

    hasValidSessionMock.mockResolvedValue(true);
    await service.flushOfflineQueue();

    expect(upsertMock).toHaveBeenCalledTimes(2);
    expect(service.pendingSyncCount()).toBe(0);
    expect(localStorage.getItem(OFFLINE_QUEUE_KEY)).toBeNull();
  });

  it('clears cached workouts on logout while preserving the offline queue', async () => {
    const service = TestBed.inject(WorkoutService);

    // User logs in and loads workouts (cached locally)
    authSessionSignal.set({ access_token: 'tok-1', user: { id: 'u-1' } } as Session);
    TestBed.flushEffects();
    service.isOnline.set(true);
    await service.loadWorkoutsAndHistory(true);
    expect(localStorage.getItem(WORKOUTS_CACHE_KEY)).not.toBeNull();
    expect(service.workouts()).toHaveLength(1);

    // Offline set saved into queue
    service.isOnline.set(false);
    await service.saveSet({
      session_id: 'sess-logout',
      exercise_id: 'ex-bench',
      set_number: 1,
      weight_kg: 60,
      reps: 10,
    });
    expect(service.pendingSyncCount()).toBe(1);
    const queueBeforeLogout = localStorage.getItem(OFFLINE_QUEUE_KEY);
    expect(queueBeforeLogout).not.toBeNull();

    // User logs out -> cache cleared, offline queue preserved
    authSessionSignal.set(null);
    TestBed.flushEffects();

    expect(localStorage.getItem(WORKOUTS_CACHE_KEY)).toBeNull();
    expect(service.workouts()).toEqual([]);
    expect(service.pendingSyncCount()).toBe(1);
    expect(localStorage.getItem(OFFLINE_QUEUE_KEY)).toBe(queueBeforeLogout);
  });

  it('queues and deduplicates upsert_session_exercise_log offline and flushes variant/order/note data', async () => {
    const service = TestBed.inject(WorkoutService);
    service.isOnline.set(false);

    await service.upsertSessionExerciseLog({
      session_id: 'sess-meta-1',
      exercise_id: 'ex-1',
      execution_order: 2,
      notes: 'Prima nota',
      selected_variant: 'Alzate cavi',
    });
    await service.upsertSessionExerciseLog({
      session_id: 'sess-meta-1',
      exercise_id: 'ex-1',
      execution_order: 1,
      notes: 'Nota aggiornata',
      selected_variant: 'Alzate manubri',
    });

    expect(service.pendingSyncCount()).toBe(1);

    service.isOnline.set(true);
    await service.flushOfflineQueue();

    expect(upsertMock).toHaveBeenCalledTimes(1);
    expect(upsertMock).toHaveBeenCalledWith(
      'session_exercise_logs',
      expect.objectContaining({
        session_id: 'sess-meta-1',
        exercise_id: 'ex-1',
        execution_order: 1,
        notes: 'Nota aggiornata',
        selected_variant: 'Alzate manubri',
      }),
      { onConflict: 'session_id,exercise_id' }
    );
    expect(service.pendingSyncCount()).toBe(0);
  });
});
