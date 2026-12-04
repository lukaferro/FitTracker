import { describe, expect, it } from 'vitest';
import { evaluateDoubleProgression, SetLog } from './session.model';
import { parseRepRange } from './workout.model';

function makeSetLog(overrides: Partial<SetLog> = {}): SetLog {
  return {
    id: 'log-1',
    session_id: 'sess-1',
    exercise_id: 'ex-1',
    set_number: 1,
    weight_kg: 60,
    reps: 10,
    rpe: null,
    is_warmup: false,
    completed_at: '2026-12-01T10:00:00Z',
    ...overrides,
  };
}

describe('parseRepRange', () => {
  it('parses standard hyphenated ranges', () => {
    expect(parseRepRange('8-10')).toEqual({ min: 8, max: 10 });
    expect(parseRepRange(' 6 - 8 ')).toEqual({ min: 6, max: 8 });
  });

  it('parses en-dash ranges and single rep targets', () => {
    expect(parseRepRange('8–12')).toEqual({ min: 8, max: 12 });
    expect(parseRepRange('15')).toEqual({ min: 15, max: 15 });
  });

  it('falls back safely on unparseable strings', () => {
    expect(parseRepRange('AMRAP')).toEqual({ min: 8, max: 12 });
    expect(parseRepRange('')).toEqual({ min: 8, max: 12 });
  });
});

describe('evaluateDoubleProgression', () => {
  it('returns true when all target working sets hit max rep range', () => {
    const sets: SetLog[] = [
      makeSetLog({ set_number: 1, reps: 10 }),
      makeSetLog({ set_number: 2, reps: 10 }),
      makeSetLog({ set_number: 3, reps: 11 }),
    ];
    expect(evaluateDoubleProgression(sets, 3, '8-10')).toBe(true);
  });

  it('returns false if any working set is below max reps', () => {
    const sets: SetLog[] = [
      makeSetLog({ set_number: 1, reps: 10 }),
      makeSetLog({ set_number: 2, reps: 9 }),
      makeSetLog({ set_number: 3, reps: 10 }),
    ];
    expect(evaluateDoubleProgression(sets, 3, '8-10')).toBe(false);
  });

  it('ignores warmup sets when counting target sets', () => {
    const sets: SetLog[] = [
      makeSetLog({ set_number: 1, reps: 12, is_warmup: true }),
      makeSetLog({ set_number: 2, reps: 10, is_warmup: false }),
      makeSetLog({ set_number: 3, reps: 10, is_warmup: false }),
    ];
    expect(evaluateDoubleProgression(sets, 3, '8-10')).toBe(false);
  });
});
