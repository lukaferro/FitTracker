import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { SupabaseService } from './supabase.service';
import { WorkoutService } from './workout.service';

const OFFLINE_QUEUE_KEY = 'fittracker_offline_queue';

describe('WorkoutService offline sync queue', () => {
  const insertMock = vi.fn().mockResolvedValue({ error: null });
  const updateEqMock = vi.fn().mockResolvedValue({ error: null });
  const updateMock = vi.fn().mockReturnValue({ eq: updateEqMock });

  beforeEach(() => {
    localStorage.removeItem(OFFLINE_QUEUE_KEY);
    insertMock.mockClear();
    updateEqMock.mockClear();
    updateMock.mockClear();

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
});
