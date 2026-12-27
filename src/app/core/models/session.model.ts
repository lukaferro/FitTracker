import { NextSetSuggestion } from './set-suggestion.util';
import { parseRepRange } from './workout.model';

export interface WorkoutSession {
  id: string;
  workout_id: string;
  started_at: string;
  completed_at: string | null;
  duration_minutes: number | null;
  notes: string | null;
}

export interface SetLog {
  id: string;
  session_id: string;
  exercise_id: string;
  set_number: number;
  weight_kg: number;
  reps: number;
  rpe: number | null;
  is_warmup: boolean;
  completed_at: string;
  variant_name?: string | null;
  execution_order?: number | null;
  actual_rest_seconds?: number | null;
}

export interface NewSetLog {
  id?: string;
  session_id: string;
  exercise_id: string;
  set_number: number;
  weight_kg: number;
  reps: number;
  rpe?: number | null;
  is_warmup?: boolean;
  completed_at?: string;
  variant_name?: string | null;
  execution_order?: number | null;
  actual_rest_seconds?: number | null;
}

export interface SessionExerciseLog {
  id?: string;
  session_id: string;
  exercise_id: string;
  execution_order: number;
  notes: string | null;
  selected_variant: string | null;
  updated_at?: string;
}

export type SyncStatus = 'idle' | 'pending' | 'synced' | 'error';

export interface ActiveSetRow {
  localId: string;
  logId: string | null;
  setNumber: number;
  weightKg: number | null;
  reps: number | null;
  rpe: number | null;
  isWarmup: boolean;
  completed: boolean;
  syncStatus: SyncStatus;
  previousWeightKg: number | null;
  previousReps: number | null;
  variantName?: string | null;
  suggestion?: NextSetSuggestion | null;
  manuallyEdited?: boolean;
  actualRestSeconds?: number | null;
}

export interface CapturedRestInfo {
  exerciseId: string;
  targetRestSeconds: number;
  extraRestSeconds: number;
  actualRestSeconds: number;
}

export interface ExerciseHistorySummary {
  exerciseId: string;
  lastSessionDate: string | null;
  lastSets: SetLog[];
  readyToIncreaseWeight: boolean;
  variantName?: string | null;
  lastExerciseNote?: string | null;
  knownVariants?: string[];
}

export type OfflineQueueItem =
  | {
      kind: 'create_session';
      sessionId: string;
      workoutId: string;
      startedAt: string;
      enqueuedAt: string;
    }
  | {
      kind: 'insert_set';
      logId: string;
      payload: NewSetLog;
      enqueuedAt: string;
    }
  | {
      kind: 'update_set';
      logId: string;
      payload: NewSetLog;
      enqueuedAt: string;
    }
  | {
      kind: 'delete_set';
      logId: string;
      enqueuedAt: string;
    }
  | {
      kind: 'upsert_session_exercise_log';
      payload: SessionExerciseLog;
      enqueuedAt: string;
    }
  | {
      kind: 'complete_session';
      sessionId: string;
      completedAt: string;
      durationMinutes: number;
      notes: string | null;
      enqueuedAt: string;
    };

/**
 * Evaluates Double Progression: returns true when the user has completed at least
 * `targetSets` working sets in the last session and every working set reached or
 * exceeded the upper bound of `targetReps`.
 */
export function evaluateDoubleProgression(
  lastSets: readonly SetLog[],
  targetSets: number,
  targetReps: string
): boolean {
  const workingSets = lastSets.filter((s) => !s.is_warmup);
  if (workingSets.length < targetSets || workingSets.length === 0) {
    return false;
  }

  const { max } = parseRepRange(targetReps);
  return workingSets.every((s) => s.reps >= max);
}
