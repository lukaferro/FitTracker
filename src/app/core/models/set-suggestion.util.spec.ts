import { describe, expect, it } from 'vitest';
import { computeNextSetSuggestion } from './set-suggestion.util';

describe('computeNextSetSuggestion', () => {
  it('increases weight on clear overshoot (>= max + 2 reps)', () => {
    const sug = computeNextSetSuggestion({
      completedWeightKg: 40,
      completedReps: 12,
      targetReps: '8-10',
    });
    expect(sug.action).toBe('increase_weight');
    expect(sug.weightKg).toBe(42.5);
    expect(sug.reps).toBe(8);
  });

  it('holds at top of range when not yet flagged ready, or increases when double progression is ready', () => {
    const hold = computeNextSetSuggestion({
      completedWeightKg: 20,
      completedReps: 10,
      targetReps: '8-10',
      isDoubleProgressionReady: false,
    });
    expect(hold.action).toBe('hold');
    expect(hold.weightKg).toBe(20);
    expect(hold.reps).toBe(10);

    const increase = computeNextSetSuggestion({
      completedWeightKg: 20,
      completedReps: 10,
      targetReps: '8-10',
      isDoubleProgressionReady: true,
    });
    expect(increase.action).toBe('increase_weight');
    expect(increase.weightKg).toBe(22);
    expect(increase.reps).toBe(8);
  });

  it('holds load inside target rep range and aims for +1 rep', () => {
    const sug = computeNextSetSuggestion({
      completedWeightKg: 60,
      completedReps: 9,
      targetReps: '8-12',
    });
    expect(sug.action).toBe('hold');
    expect(sug.weightKg).toBe(60);
    expect(sug.reps).toBe(9);
    expect(sug.reasonIt).toContain('10');
    expect(sug.reasonEn).toContain('10');
  });

  it('holds load when only 1 rep shy of minimum target', () => {
    const sug = computeNextSetSuggestion({
      completedWeightKg: 50,
      completedReps: 7,
      targetReps: '8-10',
    });
    expect(sug.action).toBe('hold');
    expect(sug.weightKg).toBe(50);
    expect(sug.reps).toBe(8);
  });

  it('reduces weight when 2 or more reps below minimum target', () => {
    const sug = computeNextSetSuggestion({
      completedWeightKg: 50,
      completedReps: 6,
      targetReps: '8-10',
    });
    expect(sug.action).toBe('reduce_weight');
    expect(sug.weightKg).toBe(45);
    expect(sug.reps).toBe(8);
  });

  it('handles bodyweight (0 kg) exercises without negative or added weight', () => {
    const inRange = computeNextSetSuggestion({
      completedWeightKg: 0,
      completedReps: 9,
      targetReps: '8-12',
    });
    expect(inRange.weightKg).toBe(0);
    expect(inRange.action).toBe('hold');

    const overshoot = computeNextSetSuggestion({
      completedWeightKg: 0,
      completedReps: 15,
      targetReps: '8-12',
    });
    expect(overshoot.weightKg).toBe(0);
    expect(overshoot.action).toBe('add_rep');
  });
});
