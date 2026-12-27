import { ActiveSetRow, ExerciseHistorySummary, SetLog } from './session.model';
import { Exercise } from './workout.model';

export interface SetRestorationMeta {
  source: 'session' | 'history' | 'plan';
  restoredWarmupCount: number;
  restoredWorkingCount: number;
  planTargetSets: number;
  hasWarmupFromHistory: boolean;
  differsFromPlan: boolean;
}

export interface BuildRestoredSetRowsOptions {
  exercise: Exercise;
  existingLogs: readonly SetLog[];
  history?: ExerciseHistorySummary;
  variantName?: string | null;
  isPendingSync?: (logId: string) => boolean;
}

/**
 * Restores set rows for an exercise while preserving warm-up flags and total
 * set count from the previous session (Issue #17).
 *
 * Precedence:
 * 1. Existing logs of the active session (`source: 'session'`)
 * 2. Previous completed session for this exercise/variant (`source: 'history'`),
 *    keeping warm-up sets separate from working sets (e.g. 1 warm-up + 3 working = 4 rows).
 * 3. Plan `target_sets` fallback (`source: 'plan'`) when no history exists.
 */
export function buildRestoredSetRows(
  options: BuildRestoredSetRowsOptions
): { rows: ActiveSetRow[]; meta: SetRestorationMeta } {
  const { exercise, existingLogs, history, variantName, isPendingSync } = options;
  const planTargetSets = Math.max(1, exercise.target_sets || 1);

  const prevSets = [...(history?.lastSets ?? [])].sort(
    (a, b) => a.set_number - b.set_number
  );
  const prevWarmups = prevSets.filter((s) => s.is_warmup);
  const prevWorking = prevSets.filter((s) => !s.is_warmup);

  const desiredCount =
    prevSets.length > 0
      ? prevWorking.length > 0
        ? prevSets.length
        : prevWarmups.length + planTargetSets
      : planTargetSets;

  const totalRows =
    existingLogs.length > 0
      ? Math.max(
          desiredCount,
          existingLogs.length,
          ...existingLogs.map((l) => l.set_number)
        )
      : desiredCount;

  const fallbackPrev = prevWorking[prevWorking.length - 1] ?? null;
  const rows: ActiveSetRow[] = [];

  for (let idx = 0; idx < totalRows; idx += 1) {
    const setNum = idx + 1;
    const existing = existingLogs.find((l) => l.set_number === setNum);
    const prev = idx < prevSets.length ? prevSets[idx] : fallbackPrev;
    const isWarmup = existing
      ? existing.is_warmup
      : idx < prevSets.length
        ? Boolean(prev?.is_warmup)
        : false;

    rows.push({
      localId: `${exercise.id}_${setNum}`,
      logId: existing?.id ?? null,
      setNumber: setNum,
      weightKg: existing?.weight_kg ?? prev?.weight_kg ?? null,
      reps: existing?.reps ?? prev?.reps ?? null,
      rpe: existing?.rpe ?? null,
      isWarmup,
      completed: Boolean(existing),
      syncStatus: existing
        ? isPendingSync?.(existing.id)
          ? 'pending'
          : 'synced'
        : 'idle',
      previousWeightKg: prev?.weight_kg ?? null,
      previousReps: prev?.reps ?? null,
      variantName: existing?.variant_name ?? variantName ?? null,
      suggestion: null,
      manuallyEdited: false,
      actualRestSeconds: existing?.actual_rest_seconds ?? null,
    });
  }

  const meta: SetRestorationMeta = {
    source:
      existingLogs.length > 0
        ? 'session'
        : prevSets.length > 0
          ? 'history'
          : 'plan',
    restoredWarmupCount: rows.filter((r) => r.isWarmup).length,
    restoredWorkingCount: rows.filter((r) => !r.isWarmup).length,
    planTargetSets,
    hasWarmupFromHistory: prevWarmups.length > 0,
    differsFromPlan:
      prevSets.length > 0 &&
      prevWorking.length > 0 &&
      prevWorking.length !== planTargetSets,
  };

  return { rows, meta };
}
