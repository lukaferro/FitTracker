import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AuthService } from './auth.service';
import { SupabaseService } from './supabase.service';
import { WorkoutService } from './workout.service';

const OFFLINE_QUEUE_KEY = 'fittracker_offline_queue';

describe('WorkoutService offline sync queue', () => {
  const insertMock = vi.fn().mockResolvedValue({ error: null });
  const updateEqMock = vi.fn().mockResolvedValue({ error: null });
  const updateMock = vi.fn().mockReturnValue({ eq: updateEqMock });
  const hasValidSessionMock = vi.fn();

  beforeEach(() => {
    localStorage.removeItem(OFFLINE_QUEUE_KEY);
    insertMock.mockClear();
    updateEqMock.mockClear();
    updateMock.mockClear();
    hasValidSessionMock.mockReset().mockResolvedValue(true);

    TestBed.configureTestingModule({
      providers: [
        {
          provide: SupabaseService,
          useValue: {
            client: {
              from: vi.fn(() => ({
                insert: insertMock,
                update: updateMock,
              })),
            },
          },
        },
        {
          provide: AuthService,
          useValue: {
            session: signal(null),
            isOfflineSession: signal(false),
            hasValidSession: hasValidSessionMock,
          },
        },
      ],
    });
  });

  afterEach(() => {
    localStorage.removeItem(OFFLINE_QUEUE_KEY);
    vi.restoreAllMocks();
  });

  it('queues set_logs offline and deduplicates repeated saves for the same set', async () => {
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
    expect(first.logId.startsWith('local_')).toBe(true);

    // Saving the same (session, exercise, set_number) again while offline updates instead of duplicating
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
    ) as Array<{ payload: { weight_kg: number; reps: number } }>;
    expect(stored.length).toBe(1);
    expect(stored[0].payload.weight_kg).toBe(75);
    expect(stored[0].payload.reps).toBe(10);
  });

  it('queues complete_session offline and flushes everything when connectivity returns', async () => {
    const service = TestBed.inject(WorkoutService);
    service.isOnline.set(false);

    await service.saveSet({
      session_id: 'sess-99',
      exercise_id: 'ex-1',
      set_number: 1,
      weight_kg: 80,
      reps: 10,
    });

    await service.completeSession('sess-99', 'Ottimo pump');
    expect(service.pendingSyncCount()).toBe(2);

    // Simulate returning online
    service.isOnline.set(true);
    await service.flushOfflineQueue();

    expect(insertMock).toHaveBeenCalledTimes(1);
    expect(updateMock).toHaveBeenCalledTimes(1);
    expect(updateEqMock).toHaveBeenCalledWith('id', 'sess-99');
    expect(service.pendingSyncCount()).toBe(0);
    expect(localStorage.getItem(OFFLINE_QUEUE_KEY)).toBeNull();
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

    // Online again, but no valid auth session yet
    hasValidSessionMock.mockResolvedValue(false);
    service.isOnline.set(true);
    await service.flushOfflineQueue();

    expect(insertMock).not.toHaveBeenCalled();
    expect(updateMock).not.toHaveBeenCalled();
    expect(service.pendingSyncCount()).toBe(2);
    expect(localStorage.getItem(OFFLINE_QUEUE_KEY)).toBe(queueSnapshotBefore);

    // Once session becomes valid, flushing syncs all queued sets with zero loss
    hasValidSessionMock.mockResolvedValue(true);
    await service.flushOfflineQueue();

    expect(insertMock).toHaveBeenCalledTimes(2);
    expect(service.pendingSyncCount()).toBe(0);
    expect(localStorage.getItem(OFFLINE_QUEUE_KEY)).toBeNull();
  });
});
