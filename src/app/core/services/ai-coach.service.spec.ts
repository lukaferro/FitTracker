import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  CompletedSessionDetail,
  ExerciseTrendSeries,
} from '../../features/history/history.service';
import { SetLog, WorkoutWithExercises } from '../models';
import { AiCoachService } from './ai-coach.service';
import { SupabaseService } from './supabase.service';
import { COACH_CONTEXT_STORAGE_KEY } from './user-preferences.service';

function makeSet(overrides: Partial<SetLog> = {}): SetLog {
  return {
    id: 'log-1',
    session_id: 'sess-1',
    exercise_id: 'ex-1',
    set_number: 1,
    weight_kg: 60,
    reps: 10,
    rpe: null,
    is_warmup: false,
    completed_at: '2026-12-08T10:00:00Z',
    ...overrides,
  };
}

function makeWorkout(
  exerciseId = 'ex-1',
  name = 'Incline DB Press',
  targetSets = 3,
  targetReps = '8-10'
): WorkoutWithExercises {
  return {
    id: 'w-1',
    name: 'Upper Body',
    description: null,
    split_type: 'UPPER',
    order_index: 1,
    is_active: true,
    created_at: '2026-12-01T10:00:00Z',
    exercises: [
      {
        id: exerciseId,
        workout_id: 'w-1',
        name,
        muscle_group: 'Petto',
        target_sets: targetSets,
        target_reps: targetReps,
        rest_seconds: 90,
        notes: null,
        order_index: 1,
        created_at: '2026-12-01T10:00:00Z',
      },
    ],
  };
}

function makeSession(
  exerciseId: string,
  sets: SetLog[],
  completedAt = '2026-12-08T10:00:00Z',
  totalVolumeKg = 1800
): CompletedSessionDetail {
  return {
    session: {
      id: `sess-${completedAt}`,
      workout_id: 'w-1',
      started_at: completedAt,
      completed_at: completedAt,
      duration_minutes: 45,
      notes: null,
    },
    workoutName: 'Upper Body',
    splitType: 'UPPER',
    workingSetsCount: sets.filter((s) => !s.is_warmup).length,
    totalVolumeKg,
    exercises: [
      {
        exerciseId,
        exerciseName: 'Incline DB Press',
        muscleGroup: 'Petto',
        sets,
        maxWeightKg: sets.reduce((m, s) => (s.weight_kg > m ? s.weight_kg : m), 0),
        totalVolumeKg,
      },
    ],
  };
}

describe('AiCoachService', () => {
  const invokeMock = vi.fn();

  beforeEach(() => {
    localStorage.removeItem(COACH_CONTEXT_STORAGE_KEY);
    invokeMock.mockReset();
    TestBed.configureTestingModule({
      providers: [
        {
          provide: SupabaseService,
          useValue: {
            client: {
              functions: {
                invoke: invokeMock,
              },
              from: vi.fn(),
            },
          },
        },
      ],
    });
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('detects Double Progression targets with +2.5 kg (>= 40kg) and +1.25 kg (< 40kg)', () => {
    const service = TestBed.inject(AiCoachService);

    const workouts: WorkoutWithExercises[] = [
      makeWorkout('ex-heavy', 'Bench Press', 3, '8-10'),
      {
        ...makeWorkout('ex-light', 'Lateral Raise', 3, '12-15'),
        id: 'w-2',
      },
      {
        ...makeWorkout('ex-not-ready', 'Pull-Ups', 3, '8-10'),
        id: 'w-3',
      },
    ];

    const sessions: CompletedSessionDetail[] = [
      makeSession('ex-heavy', [
        makeSet({ exercise_id: 'ex-heavy', set_number: 1, weight_kg: 80, reps: 10 }),
        makeSet({ exercise_id: 'ex-heavy', set_number: 2, weight_kg: 80, reps: 10 }),
        makeSet({ exercise_id: 'ex-heavy', set_number: 3, weight_kg: 80, reps: 10 }),
      ]),
      makeSession('ex-light', [
        makeSet({ exercise_id: 'ex-light', set_number: 1, weight_kg: 12.5, reps: 15 }),
        makeSet({ exercise_id: 'ex-light', set_number: 2, weight_kg: 12.5, reps: 15 }),
        makeSet({ exercise_id: 'ex-light', set_number: 3, weight_kg: 12.5, reps: 16 }),
      ]),
      makeSession('ex-not-ready', [
        makeSet({ exercise_id: 'ex-not-ready', set_number: 1, weight_kg: 20, reps: 10 }),
        makeSet({ exercise_id: 'ex-not-ready', set_number: 2, weight_kg: 20, reps: 8 }),
        makeSet({ exercise_id: 'ex-not-ready', set_number: 3, weight_kg: 20, reps: 8 }),
      ]),
    ];

    const targets = service.detectDoubleProgressionTargets(sessions, workouts);
    expect(targets.length).toBe(2);

    const heavy = targets.find((t) => t.exerciseId === 'ex-heavy');
    expect(heavy?.suggestedIncrementKg).toBe(2.5);
    expect(heavy?.nextWeightKg).toBe(82.5);

    const light = targets.find((t) => t.exerciseId === 'ex-light');
    expect(light?.suggestedIncrementKg).toBe(1.25);
    expect(light?.nextWeightKg).toBe(13.75);
  });

  it('detects stalled exercises after 3 consecutive sessions without progression', () => {
    const service = TestBed.inject(AiCoachService);

    const trends: ExerciseTrendSeries[] = [
      {
        exerciseId: 'ex-stall',
        exerciseName: 'Overhead Press',
        muscleGroup: 'Spalle',
        personalBestKg: 50,
        points: [
          { dateIso: '2026-11-20', label: '20 nov', maxWeightKg: 50, volumeKg: 1200 },
          { dateIso: '2026-11-27', label: '27 nov', maxWeightKg: 50, volumeKg: 1200 },
          { dateIso: '2026-12-04', label: '4 dic', maxWeightKg: 50, volumeKg: 1200 },
        ],
      },
      {
        exerciseId: 'ex-prog',
        exerciseName: 'Back Squat',
        muscleGroup: 'Quadricipiti',
        personalBestKg: 125,
        points: [
          { dateIso: '2026-11-20', label: '20 nov', maxWeightKg: 115, volumeKg: 2300 },
          { dateIso: '2026-11-27', label: '27 nov', maxWeightKg: 120, volumeKg: 2400 },
          { dateIso: '2026-12-04', label: '4 dic', maxWeightKg: 125, volumeKg: 2500 },
        ],
      },
    ];

    const stalls = service.detectStalledExercises(trends, 'it');
    expect(stalls.length).toBe(1);
    expect(stalls[0].exerciseId).toBe('ex-stall');
    expect(stalls[0].plateauWeightKg).toBe(50);
  });

  it('invokes ai-coach Edge Function and falls back to local engine on error or offline', async () => {
    vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(true);
    const service = TestBed.inject(AiCoachService);

    invokeMock.mockResolvedValueOnce({
      data: { briefing: 'Spinta ottimale: aumenta panca di +2.5 kg.' },
      error: null,
    });

    const geminiBriefing = await service.generateBriefing({ forceLlm: true });
    expect(invokeMock).toHaveBeenCalledWith(
      'ai-coach',
      expect.objectContaining({
        body: expect.objectContaining({ lang: 'it' }),
      })
    );
    expect(geminiBriefing.source).toBe('gemini');
    expect(geminiBriefing.summary).toContain('+2.5 kg');

    invokeMock.mockResolvedValueOnce({
      data: null,
      error: new Error('Edge Function unreachable'),
    });

    const fallbackBriefing = await service.generateBriefing({ forceLlm: true });
    expect(fallbackBriefing.source).toBe('local');
    expect(service.lastError()).toBe('Edge Function unreachable');

    const localOnly = await service.generateBriefing({ forceLlm: false });
    expect(localOnly.source).toBe('local');
  });

  it('builds a localized post-workout debrief comparing volume and PRs', () => {
    const service = TestBed.inject(AiCoachService);
    const prev = makeSession('ex-1', [makeSet()], '2026-12-01T10:00:00Z', 2000);

    const debriefIt = service.buildPostWorkoutDebrief({
      workoutName: 'Upper Body',
      completedSets: 9,
      sessionVolumeKg: 2500,
      personalRecordNames: ['Bench Press'],
      historicalSessions: [prev],
      lang: 'it',
    });

    expect(debriefIt.volumeComparison).toContain('+25%');
    expect(debriefIt.prSummary).toContain('Bench Press');

    const debriefEn = service.buildPostWorkoutDebrief({
      workoutName: 'Upper Body',
      completedSets: 9,
      sessionVolumeKg: 2500,
      personalRecordNames: ['Bench Press'],
      historicalSessions: [prev],
      lang: 'en',
    });

    expect(debriefEn.volumeComparison).toContain('+25%');
    expect(debriefEn.prSummary).toContain('new PR');
  });

  it('includes dayRecommendation and actionSuggestions in buildLocalBriefing', () => {
    const service = TestBed.inject(AiCoachService);
    const workouts: WorkoutWithExercises[] = [
      makeWorkout('ex-1', 'Bench Press', 3, '8-10'),
    ];
    const sessions: CompletedSessionDetail[] = [
      makeSession('ex-1', [
        makeSet({ exercise_id: 'ex-1', set_number: 1, weight_kg: 60, reps: 10 }),
        makeSet({ exercise_id: 'ex-1', set_number: 2, weight_kg: 60, reps: 10 }),
        makeSet({ exercise_id: 'ex-1', set_number: 3, weight_kg: 60, reps: 10 }),
      ]),
    ];

    const briefing = service.buildLocalBriefing(sessions, [], workouts, 1, 'it');
    expect(briefing.dayRecommendation?.recommendedWorkoutId).toBe('w-1');
    expect(briefing.actionSuggestions.some((s) => s.kind === 'load_increase')).toBe(true);
  });
});
