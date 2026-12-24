import { describe, expect, it } from 'vitest';
import {
  buildVariantKey,
  detectLegacyUnparsedVariants,
  getExerciseVariants,
  normalizeVariantName,
  parseExerciseVariants,
} from './exercise-variants.util';
import type { WorkoutWithExercises } from './workout.model';

describe('exercise-variants.util', () => {
  it('parses slash-separated exercises and expands short equipment shorthands', () => {
    expect(parseExerciseVariants('Alzate laterali ai cavi / ai manubri')).toEqual({
      primaryName: 'Alzate laterali ai cavi',
      variants: ['Alzate laterali ai manubri'],
    });

    expect(parseExerciseVariants('Alzate laterali cavi / manubri')).toEqual({
      primaryName: 'Alzate laterali cavi',
      variants: ['Alzate laterali manubri'],
    });
  });

  it('parses parenthetical alternative lists', () => {
    expect(
      parseExerciseVariants('Alzate laterali (cavi / manubri / macchina)')
    ).toEqual({
      primaryName: 'Alzate laterali (cavi)',
      variants: ['Alzate laterali (manubri)', 'Alzate laterali (macchina)'],
    });

    expect(parseExerciseVariants('Chest Press (manubri, macchina)')).toEqual({
      primaryName: 'Chest Press (manubri)',
      variants: ['Chest Press (macchina)'],
    });
  });

  it('supports oppure, o, or, semicolon, plus, and spaced dashes', () => {
    expect(
      parseExerciseVariants('Panca piana bilanciere oppure Panca manubri')
    ).toEqual({
      primaryName: 'Panca piana bilanciere',
      variants: ['Panca manubri'],
    });

    expect(parseExerciseVariants('Lat machine o Trazioni')).toEqual({
      primaryName: 'Lat machine',
      variants: ['Trazioni'],
    });

    expect(parseExerciseVariants('Leg Press or Hack Squat')).toEqual({
      primaryName: 'Leg Press',
      variants: ['Hack Squat'],
    });

    expect(parseExerciseVariants('Curl bilanciere; Curl manubri')).toEqual({
      primaryName: 'Curl bilanciere',
      variants: ['Curl manubri'],
    });

    expect(parseExerciseVariants('Spinte manubri + Chest Press')).toEqual({
      primaryName: 'Spinte manubri',
      variants: ['Chest Press'],
    });

    expect(parseExerciseVariants('Rematore manubrio - Pulley basso')).toEqual({
      primaryName: 'Rematore manubrio',
      variants: ['Pulley basso'],
    });
  });

  it('splits comma-separated alternatives but ignores technical modifier clauses', () => {
    expect(parseExerciseVariants('Squat, Leg Press')).toEqual({
      primaryName: 'Squat',
      variants: ['Leg Press'],
    });

    expect(parseExerciseVariants('Panca piana, fermo 1s')).toEqual({
      primaryName: 'Panca piana, fermo 1s',
      variants: [],
    });

    expect(parseExerciseVariants('Lat machine, presa larga')).toEqual({
      primaryName: 'Lat machine, presa larga',
      variants: [],
    });
  });

  it('does not split hyphenated exercise names', () => {
    expect(parseExerciseVariants('Pull-up')).toEqual({
      primaryName: 'Pull-up',
      variants: [],
    });
    expect(parseExerciseVariants('T-Bar Row')).toEqual({
      primaryName: 'T-Bar Row',
      variants: [],
    });
    expect(parseExerciseVariants('Push-down corda')).toEqual({
      primaryName: 'Push-down corda',
      variants: [],
    });
  });

  it('normalizes, deduplicates, and builds stable variant keys', () => {
    expect(normalizeVariantName('Alzate laterali', 'alzate laterali')).toBeNull();
    expect(normalizeVariantName('Alzate laterali', '  Alzate cavi  ')).toBe(
      'Alzate cavi'
    );
    expect(
      getExerciseVariants('Alzate laterali', [
        'Alzate laterali',
        ' Alzate cavi ',
        'alzate cavi',
        'Alzate macchina',
        '',
      ])
    ).toEqual(['Alzate cavi', 'Alzate macchina']);
    expect(buildVariantKey('ex-1', null)).toBe('ex-1');
    expect(buildVariantKey('ex-1', '  Ai Cavi ')).toBe('ex-1::ai cavi');
  });

  it('preserves newlines and supports backslash and modifier shorthands (#5)', () => {
    expect(parseExerciseVariants('Alzate laterali cavi\nAlzate laterali manubri')).toEqual({
      primaryName: 'Alzate laterali cavi',
      variants: ['Alzate laterali manubri'],
    });

    expect(parseExerciseVariants('Panca piana \\ Panca manubri')).toEqual({
      primaryName: 'Panca piana',
      variants: ['Panca manubri'],
    });

    expect(parseExerciseVariants('Panca piana / inclinata')).toEqual({
      primaryName: 'Panca piana',
      variants: ['Panca inclinata'],
    });

    expect(parseExerciseVariants('Lat machine presa larga / stretta')).toEqual({
      primaryName: 'Lat machine presa larga',
      variants: ['Lat machine presa stretta'],
    });

    expect(parseExerciseVariants('Pushdown corda / asta')).toEqual({
      primaryName: 'Pushdown corda',
      variants: ['Pushdown asta'],
    });
  });

  it('detects legacy unparsed variants inside existing workouts (#16)', () => {
    const workouts: WorkoutWithExercises[] = [
      {
        id: 'w-1',
        name: 'Upper A',
        description: null,
        split_type: 'UPPER',
        order_index: 1,
        is_active: true,
        created_at: '2026-12-01T00:00:00Z',
        exercises: [
          {
            id: 'e-1',
            workout_id: 'w-1',
            name: 'Alzate laterali ai cavi / ai manubri',
            muscle_group: 'Spalle',
            target_sets: 3,
            target_reps: '12-15',
            rest_seconds: 60,
            notes: null,
            order_index: 1,
            created_at: '2026-12-01T00:00:00Z',
            variants: [],
          },
          {
            id: 'e-2',
            workout_id: 'w-1',
            name: 'Panca piana',
            muscle_group: 'Petto',
            target_sets: 4,
            target_reps: '8-10',
            rest_seconds: 120,
            notes: null,
            order_index: 2,
            created_at: '2026-12-01T00:00:00Z',
            variants: [],
          },
        ],
      },
    ];

    const candidates = detectLegacyUnparsedVariants(workouts);
    expect(candidates).toHaveLength(1);
    expect(candidates[0]).toEqual({
      workoutId: 'w-1',
      workoutName: 'Upper A',
      exerciseId: 'e-1',
      originalName: 'Alzate laterali ai cavi / ai manubri',
      primaryName: 'Alzate laterali ai cavi',
      variants: ['Alzate laterali ai manubri'],
    });
  });
});
