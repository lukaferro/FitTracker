export type SplitType = 'UPPER' | 'LOWER' | 'FULL_BODY' | (string & {});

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
  variants?: string[] | null;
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

export interface WorkoutCategory {
  id: string;
  label: string;
  shortLabel: string;
  colorHex: string;
  isCustom: boolean;
}

export const CATEGORY_COLOR_PALETTE: readonly string[] = [
  '#F59E0B', // Laser Amber
  '#06B6D4', // Neon Cyan
  '#10B981', // Pixel Emerald
  '#EC4899', // Accent Magenta
  '#8B5CF6', // Cyber Violet
  '#EF4444', // Crimson Pulse
  '#3B82F6', // Electric Blue
  '#84CC16', // Acid Lime
];

export const SPLIT_META: Record<string, SplitMeta> = {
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

export function getDefaultSplitMeta(split: string): SplitMeta {
  const key = split.trim().toUpperCase();
  const preset = SPLIT_META[key];
  if (preset) {
    return preset;
  }
  const cleanLabel = split.trim() || 'CUSTOM';
  return {
    label: cleanLabel,
    shortLabel: cleanLabel.toUpperCase().slice(0, 12),
    accentHex: '#EC4899',
  };
}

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

/**
 * Formats a rest duration in seconds as M:SS (e.g. 90 -> "1:30", 45 -> "0:45").
 */
export function formatRestTime(seconds: number): string {
  const safeSeconds = Number.isFinite(seconds) ? Math.max(0, Math.round(seconds)) : 0;
  const mins = Math.floor(safeSeconds / 60);
  const rem = safeSeconds % 60;
  return `${mins}:${String(rem).padStart(2, '0')}`;
}
