import { describe, expect, it } from 'vitest';
import { ExerciseHistorySummary, SetLog } from './session.model';
import { buildRestoredSetRows } from './set-restoration.util';
import { Exercise } from './workout.model';

function makeExercise(overrides: Partial<Exercise> = {}): Exercise {
  return {
    id: 'ex-1',
    workout_id: 'wrk-1',
    name: 'Panca piana',
    muscle_group: 'Petto',
    target_sets: 3,
    target_reps: '8-10',
    rest_seconds: 90,
    notes: null,
    order_index: 1,
    created_at: '2026-12-01T10:00:00Z',
    ...overrides,
  };
}

function makeSetLog(overrides: Partial<SetLog> = {}): SetLog {
  return {
    id: `log-${Math.random().toString(36).slice(2, 6)}`,
    session_id: 'sess-prev',
    exercise_id: 'ex-1',
    set_number: 1,
    weight_kg: 60,
    reps: 10,
    rpe: null,
    is_warmup: false,
    completed_at: '2026-12-20T10:00:00Z',
    ...overrides,
  };
}

describe('set-restoration.util (#17)', () => {
  it('restores 1 warm-up + 3 working sets as 4 rows on a 3-set plan and marks warm-up', () => {
    const exercise = makeExercise({ target_sets: 3 });
    const history: ExerciseHistorySummary = {
      exerciseId: exercise.id,
      lastSessionDate: '2026-12-20T10:00:00Z',
      readyToIncreaseWeight: false,
      lastSets: [
        makeSetLog({ set_number: 1, weight_kg: 30, reps: 12, is_warmup: true }),
        makeSetLog({ set_number: 2, weight_kg: 60, reps: 10, is_warmup: false }),
        makeSetLog({ set_number: 3, weight_kg: 60, reps: 9, is_warmup: false }),
        makeSetLog({ set_number: 4, weight_kg: 60, reps: 8, is_warmup: false }),
      ],
    };

    const { rows, meta } = buildRestoredSetRows({
      exercise,
      existingLogs: [],
      history,
    });

    expect(rows).toHaveLength(4);
    expect(rows[0].isWarmup).toBe(true);
    expect(rows[0].weightKg).toBe(30);
    expect(rows[1].isWarmup).toBe(false);
    expect(rows[1].weightKg).toBe(60);
    expect(rows[3].isWarmup).toBe(false);
    expect(meta).toEqual({
      source: 'history',
      restoredWarmupCount: 1,
      restoredWorkingCount: 3,
      planTargetSets: 3,
      hasWarmupFromHistory: true,
      differsFromPlan: false,
    });
  });

  it('gives precedence to history when working set count differs from plan', () => {
    const exercise = makeExercise({ target_sets: 3 });
    const history: ExerciseHistorySummary = {
      exerciseId: exercise.id,
      lastSessionDate: '2026-12-20T10:00:00Z',
      readyToIncreaseWeight: false,
      lastSets: [
        makeSetLog({ set_number: 1, weight_kg: 50, reps: 10 }),
        makeSetLog({ set_number: 2, weight_kg: 55, reps: 10 }),
        makeSetLog({ set_number: 3, weight_kg: 55, reps: 9 }),
        makeSetLog({ set_number: 4, weight_kg: 55, reps: 8 }),
      ],
    };

    const { rows, meta } = buildRestoredSetRows({
      exercise,
      existingLogs: [],
      history,
    });

    expect(rows).toHaveLength(4);
    expect(meta.source).toBe('history');
    expect(meta.restoredWarmupCount).toBe(0);
    expect(meta.restoredWorkingCount).toBe(4);
    expect(meta.differsFromPlan).toBe(true);
  });

  it('keeps working sets from plan if previous session only logged warm-ups', () => {
    const exercise = makeExercise({ target_sets: 3 });
    const history: ExerciseHistorySummary = {
      exerciseId: exercise.id,
      lastSessionDate: '2026-12-20T10:00:00Z',
      readyToIncreaseWeight: false,
      lastSets: [
        makeSetLog({ set_number: 1, weight_kg: 20, reps: 15, is_warmup: true }),
      ],
    };

    const { rows, meta } = buildRestoredSetRows({
      exercise,
      existingLogs: [],
      history,
    });

    expect(rows).toHaveLength(4);
    expect(rows[0].isWarmup).toBe(true);
    expect(rows[1].isWarmup).toBe(false);
    expect(rows[2].isWarmup).toBe(false);
    expect(rows[3].isWarmup).toBe(false);
    expect(meta.hasWarmupFromHistory).toBe(true);
    expect(meta.restoredWarmupCount).toBe(1);
    expect(meta.restoredWorkingCount).toBe(3);
  });

  it('falls back to plan target_sets when there is no history', () => {
    const exercise = makeExercise({ target_sets: 3 });
    const { rows, meta } = buildRestoredSetRows({
      exercise,
      existingLogs: [],
    });

    expect(rows).toHaveLength(3);
    expect(rows.every((r) => !r.isWarmup && !r.completed)).toBe(true);
    expect(meta).toEqual({
      source: 'plan',
      restoredWarmupCount: 0,
      restoredWorkingCount: 3,
      planTargetSets: 3,
      hasWarmupFromHistory: false,
      differsFromPlan: false,
    });
  });

  it('preserves active session existingLogs warm-up flags and sync status', () => {
    const exercise = makeExercise({ target_sets: 3 });
    const existingLogs: SetLog[] = [
      makeSetLog({
        id: 'log-1',
        session_id: 'sess-now',
        set_number: 1,
        weight_kg: 25,
        reps: 12,
        is_warmup: true,
      }),
      makeSetLog({
        id: 'log-2',
        session_id: 'sess-now',
        set_number: 2,
        weight_kg: 62.5,
        reps: 10,
        is_warmup: false,
      }),
    ];

    const { rows, meta } = buildRestoredSetRows({
      exercise,
      existingLogs,
      isPendingSync: (id) => id === 'log-2',
    });

    expect(rows).toHaveLength(3);
    expect(meta.source).toBe('session');
    expect(rows[0].isWarmup).toBe(true);
    expect(rows[0].completed).toBe(true);
    expect(rows[0].syncStatus).toBe('synced');
    expect(rows[1].isWarmup).toBe(false);
    expect(rows[1].syncStatus).toBe('pending');
    expect(rows[2].completed).toBe(false);
    expect(rows[2].syncStatus).toBe('idle');
  });
});
