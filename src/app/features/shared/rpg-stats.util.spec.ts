import { describe, expect, it } from 'vitest';
import { SetLog } from '../../core/models';
import { CompletedSessionDetail } from '../history/history.service';
import {
  computeGearBonusLabel,
  computePlayerRpgProfile,
  DEFAULT_GEAR_CATALOG,
} from './rpg-stats.util';

function makeSet(overrides: Partial<SetLog> = {}): SetLog {
  return {
    id: 'log-1',
    session_id: 'sess-1',
    exercise_id: 'ex-1',
    set_number: 1,
    weight_kg: 100,
    reps: 5,
    rpe: null,
    is_warmup: false,
    completed_at: '2026-12-05T10:00:00Z',
    ...overrides,
  };
}

function makeSession(
  overrides: Partial<CompletedSessionDetail> = {}
): CompletedSessionDetail {
  return {
    session: {
      id: 'sess-1',
      workout_id: 'w-1',
      started_at: '2026-12-05T09:00:00Z',
      completed_at: '2026-12-05T09:45:00Z',
      duration_minutes: 45,
      notes: null,
    },
    workoutName: 'Upper Body',
    splitType: 'UPPER',
    workingSetsCount: 1,
    totalVolumeKg: 500,
    exercises: [
      {
        exerciseId: 'ex-1',
        exerciseName: 'Bench Press',
        muscleGroup: 'Petto',
        sets: [makeSet()],
        maxWeightKg: 100,
        totalVolumeKg: 500,
      },
    ],
    ...overrides,
  };
}

describe('computePlayerRpgProfile', () => {
  it('returns level 1, 0 XP, and zeroed stats when there are no sessions', () => {
    const profile = computePlayerRpgProfile([], 0);
    expect(profile.level).toBe(1);
    expect(profile.totalXp).toBe(0);
    expect(profile.stats).toEqual({ str: 0, end: 0, agi: 0, vit: 0 });
  });

  it('computes STR from estimated 1RM across working set_logs', () => {
    const light = computePlayerRpgProfile(
      [
        makeSession({
          exercises: [
            {
              exerciseId: 'ex-1',
              exerciseName: 'Bench Press',
              muscleGroup: 'Petto',
              sets: [makeSet({ weight_kg: 50, reps: 5 })],
              maxWeightKg: 50,
              totalVolumeKg: 250,
            },
          ],
        }),
      ],
      1
    );

    const heavy = computePlayerRpgProfile(
      [
        makeSession({
          exercises: [
            {
              exerciseId: 'ex-1',
              exerciseName: 'Back Squat',
              muscleGroup: 'Quadricipiti',
              sets: [makeSet({ weight_kg: 150, reps: 5 })],
              maxWeightKg: 150,
              totalVolumeKg: 750,
            },
          ],
        }),
      ],
      1
    );

    expect(heavy.stats.str).toBeGreaterThan(light.stats.str);
    expect(heavy.stats.str).toBeLessThanOrEqual(99);
  });

  it('computes END from total volume lifted and completed working sets', () => {
    const lowVol = computePlayerRpgProfile(
      [
        makeSession({
          exercises: [
            {
              exerciseId: 'ex-1',
              exerciseName: 'Squat',
              muscleGroup: 'Quadricipiti',
              sets: [makeSet({ weight_kg: 60, reps: 5 })],
              maxWeightKg: 60,
              totalVolumeKg: 300,
            },
          ],
        }),
      ],
      1
    );

    const manySets = Array.from({ length: 20 }, (_, i) =>
      makeSet({ id: `l-${i}`, set_number: i + 1, weight_kg: 100, reps: 10 })
    );
    const highVol = computePlayerRpgProfile(
      [
        makeSession({
          exercises: [
            {
              exerciseId: 'ex-1',
              exerciseName: 'Squat',
              muscleGroup: 'Quadricipiti',
              sets: manySets,
              maxWeightKg: 100,
              totalVolumeKg: 20000,
            },
          ],
        }),
      ],
      1
    );

    expect(highVol.totalVolumeKg).toBe(20000);
    expect(highVol.totalWorkingSets).toBe(20);
    expect(highVol.stats.end).toBeGreaterThan(lowVol.stats.end);
  });

  it('increases AGI for cardio/conditioning focus and high-rep sets (>= 12 reps)', () => {
    const strengthSession = computePlayerRpgProfile(
      [
        makeSession({
          workoutName: 'Heavy Strength',
          exercises: [
            {
              exerciseId: 'ex-1',
              exerciseName: 'Deadlift',
              muscleGroup: 'Femorali',
              sets: [makeSet({ weight_kg: 140, reps: 5 })],
              maxWeightKg: 140,
              totalVolumeKg: 700,
            },
          ],
        }),
      ],
      1
    );

    const cardioHighRepSession = computePlayerRpgProfile(
      [
        makeSession({
          workoutName: 'HIIT Conditioning',
          exercises: [
            {
              exerciseId: 'ex-2',
              exerciseName: 'Burpees & Jump Rope',
              muscleGroup: 'Cardio',
              sets: [
                makeSet({ id: 'c1', weight_kg: 10, reps: 20 }),
                makeSet({ id: 'c2', set_number: 2, weight_kg: 10, reps: 20 }),
              ],
              maxWeightKg: 10,
              totalVolumeKg: 400,
            },
          ],
        }),
      ],
      1
    );

    expect(strengthSession.stats.agi).toBe(0);
    expect(cardioHighRepSession.stats.agi).toBeGreaterThan(
      strengthSession.stats.agi
    );
  });

  it('ties VIT to weekly session completion relative to WEEKLY HP target', () => {
    const sess = [makeSession()];
    const oneOfThree = computePlayerRpgProfile(sess, 1, 3);
    const threeOfThree = computePlayerRpgProfile(sess, 3, 3);

    expect(threeOfThree.stats.vit).toBeGreaterThan(oneOfThree.stats.vit);
  });

  it('excludes warmup sets from STR, END, and AGI calculations', () => {
    const profile = computePlayerRpgProfile(
      [
        makeSession({
          workoutName: 'Upper Body',
          exercises: [
            {
              exerciseId: 'ex-1',
              exerciseName: 'Bench Press',
              muscleGroup: 'Petto',
              sets: [makeSet({ weight_kg: 180, reps: 15, is_warmup: true })],
              maxWeightKg: 0,
              totalVolumeKg: 0,
            },
          ],
        }),
      ],
      0
    );

    expect(profile.totalWorkingSets).toBe(0);
    expect(profile.totalVolumeKg).toBe(0);
    expect(profile.stats.str).toBe(0);
    expect(profile.stats.end).toBe(0);
    expect(profile.stats.agi).toBe(0);
  });

  it('starts with empty default gear and auto-calculates localized gear bonus', () => {
    expect(DEFAULT_GEAR_CATALOG).toHaveLength(0);
    const lvl1 = computeGearBonusLabel('Cintura Pesi', 'shield', 1, 'it');
    const lvl10 = computeGearBonusLabel('Cintura Pesi', 'shield', 10, 'it');
    expect(lvl1).toBe('+6% Stabilità Core');
    expect(lvl10).toBe('+9% Stabilità Core');
    expect(computeGearBonusLabel('Wrist Straps', 'pan_tool', 1, 'en')).toBe(
      '+5% Grip & Press'
    );
  });
});
