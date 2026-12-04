export type SplitType = 'UPPER' | 'LOWER' | 'FULL_BODY';

export interface Workout {
  id: string;
  name: string;
  description: string | null;
  split_type: SplitType;
  order_index: number;
  is_active: boolean;
  created_at: string;
}

export interface Exercise {
  id: string;
  workout_id: string;
  name: string;
  muscle_group: string;
  target_sets: number;
  target_reps: string;
  rest_seconds: number;
  notes: string | null;
  order_index: number;
  created_at: string;
}

export interface WorkoutWithExercises extends Workout {
  exercises: Exercise[];
}

export interface RepRange {
  min: number;
  max: number;
}

export interface SplitMeta {
  label: string;
  shortLabel: string;
  accentHex: string;
}

export const SPLIT_META: Record<SplitType, SplitMeta> = {
  UPPER: {
    label: 'Upper Body',
    shortLabel: 'UPPER',
    accentHex: '#F59E0B',
  },
  LOWER: {
    label: 'Lower Body',
    shortLabel: 'LOWER',
    accentHex: '#06B6D4',
  },
  FULL_BODY: {
    label: 'Full Body',
    shortLabel: 'FULL BODY',
    accentHex: '#10B981',
  },
};

/**
 * Parses a target_reps string (e.g. "8-10", "8–12", "12") into numeric bounds.
 * Falls back safely to { min: 8, max: 12 } if the string cannot be parsed.
 */
export function parseRepRange(targetReps: string): RepRange {
  const normalized = targetReps.trim().replace(/[–—]/g, '-');
  const rangeMatch = /^(\d+)\s*-\s*(\d+)$/.exec(normalized);
  if (rangeMatch) {
    const min = Number.parseInt(rangeMatch[1], 10);
    const max = Number.parseInt(rangeMatch[2], 10);
    if (Number.isFinite(min) && Number.isFinite(max) && min > 0 && max >= min) {
      return { min, max };
    }
  }

  const singleMatch = /^(\d+)$/.exec(normalized);
  if (singleMatch) {
    const exact = Number.parseInt(singleMatch[1], 10);
    if (Number.isFinite(exact) && exact > 0) {
      return { min: exact, max: exact };
    }
  }

  return { min: 8, max: 12 };
}
