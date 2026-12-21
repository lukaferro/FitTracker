import { describe, expect, it } from 'vitest';
import { CompletedSessionDetail } from '../../features/history/history.service';
import { createDefaultCoachContext } from './coach-context.model';
import {
  buildActionableCoachSuggestions,
  detectExerciseReorderPatterns,
  recommendWorkoutForDay,
} from './coach-intelligence.util';
import { WorkoutWithExercises } from './workout.model';

function makeWorkout(
  id: string,
  name: string,
  splitType: string,
  orderIndex: number,
  variants: string[] = []
): WorkoutWithExercises {
  return {
    id,
    name,
    description: null,
    split_type: splitType,
    order_index: orderIndex,
    is_active: true,
    created_at: '2026-12-01T10:00:00Z',
    exercises: [
      {
        id: `ex-${id}-1`,
        workout_id: id,
        name: `${name} Ex 1`,
        muscle_group: 'Generale',
        target_sets: 3,
        target_reps: '8-10',
        rest_seconds: 90,
        notes: null,
        order_index: 1,
        created_at: '2026-12-01T10:00:00Z',
        variants,
      },
      {
        id: `ex-${id}-2`,
        workout_id: id,
        name: `${name} Ex 2`,
        muscle_group: 'Generale',
        target_sets: 3,
        target_reps: '8-10',
        rest_seconds: 90,
        notes: null,
        order_index: 2,
        created_at: '2026-12-01T10:00:00Z',
      },
      {
        id: `ex-${id}-3`,
        workout_id: id,
        name: `${name} Ex 3`,
        muscle_group: 'Generale',
        target_sets: 3,
        target_reps: '8-10',
        rest_seconds: 90,
        notes: null,
        order_index: 3,
        created_at: '2026-12-01T10:00:00Z',
      },
    ],
  };
}

describe('coach-intelligence.util (#14)', () => {
  const upper = makeWorkout('w-upper', 'Upper Body', 'UPPER', 1, ['Panca manubri']);
  const lower = makeWorkout('w-lower', 'Lower / Gambe', 'LOWER', 2);
  const full = makeWorkout('w-full', 'Full Body', 'FULL_BODY', 3);
  const workouts = [upper, lower, full];

  it('suggests swapping to LOWER on a quiet Saturday when rotation says UPPER', () => {
    const ctx = createDefaultCoachContext();
    ctx.days = ctx.days.map((d) =>
      d.weekday === 6
        ? { ...d, canTrain: true, crowdLevel: 'low', preferredSplitTypes: ['LOWER'] }
        : d.weekday >= 1 && d.weekday <= 5
          ? { ...d, canTrain: true, crowdLevel: 'high' }
          : d
    );

    // 2026-12-19 is a Saturday (getDay() === 6)
    const rec = recommendWorkoutForDay({
      workouts,
      baseRotationWorkoutId: 'w-upper',
      sessions: [],
      coachContext: ctx,
      now: new Date('2026-12-19T10:00:00Z'),
    });

    expect(rec?.recommendedWorkoutId).toBe('w-lower');
    expect(rec?.baseRotationWorkoutId).toBe('w-upper');
    expect(rec?.isReorderSuggested).toBe(true);
    expect(rec?.crowdLevelToday).toBe('low');
  });

  it('defers LOWER on a crowded weekday when a quiet weekend leg day exists', () => {
    const ctx = createDefaultCoachContext();
    // 2026-12-16 is a Wednesday (getDay() === 3)
    const rec = recommendWorkoutForDay({
      workouts,
      baseRotationWorkoutId: 'w-lower',
      sessions: [],
      coachContext: ctx,
      now: new Date('2026-12-16T18:00:00Z'),
    });

    expect(rec?.recommendedWorkoutId).not.toBe('w-lower');
    expect(rec?.isReorderSuggested).toBe(true);
  });

  it('respects minimum recovery hours and avoids repeating LOWER too soon', () => {
    const ctx = createDefaultCoachContext();
    ctx.minRecoveryHoursSameSplit = 48;
    ctx.days = ctx.days.map((d) =>
      d.weekday === 6 ? { ...d, preferredSplitTypes: ['LOWER'], crowdLevel: 'low' } : d
    );

    const rec = recommendWorkoutForDay({
      workouts,
      baseRotationWorkoutId: 'w-upper',
      sessions: [
        {
          session: {
            started_at: '2026-12-18T14:00:00Z',
            completed_at: '2026-12-18T15:00:00Z',
          },
          splitType: 'LOWER',
        },
      ],
      coachContext: ctx,
      now: new Date('2026-12-19T10:00:00Z'), // only 19h after LOWER
    });

    expect(rec?.recommendedWorkoutId).toBe('w-upper');
    expect(rec?.isReorderSuggested).toBe(false);
  });

  it('learns repeated Saturday LOWER choices even without manual preference', () => {
    const ctx = createDefaultCoachContext();
    ctx.learnedWeekdayPatterns = [
      {
        splitType: 'LOWER',
        weekday: 6,
        count: 3,
        lastChosenAt: '2026-12-12T10:00:00Z',
      },
    ];

    const rec = recommendWorkoutForDay({
      workouts,
      baseRotationWorkoutId: 'w-upper',
      sessions: [],
      coachContext: ctx,
      now: new Date('2026-12-19T10:00:00Z'),
    });

    expect(rec?.recommendedWorkoutId).toBe('w-lower');
    expect(rec?.isReorderSuggested).toBe(true);
    expect(rec?.learnedAffinityCount).toBe(3);
  });

  it('detects exercises moved >= 2 slots in >= 2 sessions from #13 executionOrder', () => {
    const makeSess = (id: string, actualOrder: number): CompletedSessionDetail => ({
      session: {
        id,
        workout_id: 'w-upper',
        started_at: '2026-12-10T10:00:00Z',
        completed_at: '2026-12-10T11:00:00Z',
        duration_minutes: 60,
        notes: null,
      },
      workoutName: 'Upper Body',
      splitType: 'UPPER',
      workingSetsCount: 3,
      totalVolumeKg: 1000,
      exercises: [
        {
          exerciseId: 'ex-w-upper-1',
          exerciseName: 'Upper Body Ex 1',
          muscleGroup: 'Petto',
          sets: [],
          maxWeightKg: 60,
          totalVolumeKg: 1000,
          executionOrder: actualOrder,
        },
      ],
    });

    const insights = detectExerciseReorderPatterns(
      [makeSess('s1', 3), makeSess('s2', 4)],
      workouts
    );

    expect(insights).toHaveLength(1);
    expect(insights[0].planOrder).toBe(1);
    expect(insights[0].avgActualOrder).toBe(3.5);
    expect(insights[0].timesMoved).toBe(2);
  });

  it('builds actionable deload, variant swap, load increase, and reorder suggestions', () => {
    const suggestions = buildActionableCoachSuggestions({
      dayRecommendation: null,
      doubleProgressionTargets: [
        {
          exerciseId: 'ex-w-lower-1',
          exerciseName: 'Squat',
          currentWeightKg: 100,
          nextWeightKg: 102.5,
          suggestedIncrementKg: 2.5,
          targetSets: 4,
          targetReps: '6-8',
        },
      ],
      stalledExercises: [
        {
          exerciseId: 'ex-w-upper-1',
          exerciseName: 'Bench Press',
          plateauWeightKg: 80,
          sessionsWithoutProgress: 3,
        },
      ],
      exerciseReorderInsights: [
        {
          exerciseId: 'ex-w-upper-2',
          exerciseName: 'Row',
          planOrder: 2,
          avgActualOrder: 4,
          timesMoved: 2,
          adviceIt: 'Spostato spesso',
          adviceEn: 'Moved often',
        },
      ],
      workouts,
    });

    expect(suggestions.find((s) => s.kind === 'load_increase')?.suggestedWeightKg).toBe(102.5);
    expect(suggestions.find((s) => s.kind === 'deload')?.suggestedWeightKg).toBe(72);
    expect(suggestions.find((s) => s.kind === 'variant_swap')?.detailIt).toContain('Panca manubri');
    expect(suggestions.find((s) => s.kind === 'exercise_reorder')?.targetExerciseId).toBe('ex-w-upper-2');
  });
});
