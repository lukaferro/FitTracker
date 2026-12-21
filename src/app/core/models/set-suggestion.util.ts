import { parseRepRange } from './workout.model';

export type SuggestionAction =
  | 'increase_weight'
  | 'hold'
  | 'add_rep'
  | 'reduce_weight';

export interface NextSetSuggestion {
  weightKg: number;
  reps: number;
  action: SuggestionAction;
  reasonIt: string;
  reasonEn: string;
}

export interface NextSetSuggestionInput {
  completedWeightKg: number;
  completedReps: number;
  targetReps: string;
  targetSets?: number;
  completedSetNumber?: number;
  isDoubleProgressionReady?: boolean;
}

function roundToHalf(value: number): number {
  return Math.round(value * 2) / 2;
}

function getWeightStep(weightKg: number): number {
  if (weightKg >= 40) {
    return 2.5;
  }
  if (weightKg >= 15) {
    return 2;
  }
  return 1;
}

/**
 * Pure rule-based next-set suggestion engine (Issue #3).
 * No AI required: transparent, deterministic, and always user-overridable.
 */
export function computeNextSetSuggestion(
  input: NextSetSuggestionInput
): NextSetSuggestion {
  const safeWeight = Number.isFinite(input.completedWeightKg)
    ? Math.max(0, roundToHalf(input.completedWeightKg))
    : 0;
  const safeReps = Number.isFinite(input.completedReps)
    ? Math.max(0, Math.round(input.completedReps))
    : 0;
  const { min, max } = parseRepRange(input.targetReps);

  // Bodyweight mode (0 kg): progress via reps only
  if (safeWeight <= 0) {
    if (safeReps >= max + 2) {
      return {
        weightKg: 0,
        reps: max,
        action: 'add_rep',
        reasonIt: `Hai superato il target (${safeReps} rep). Mantieni controllo o aggiungi zavorra.`,
        reasonEn: `Beat target (${safeReps} reps). Keep strict tempo or add external load.`,
      };
    }
    if (safeReps >= min && safeReps < max) {
      const nextRep = Math.min(max, safeReps + 1);
      return {
        weightKg: 0,
        reps: safeReps,
        action: 'hold',
        reasonIt: `Corpo libero nel range (${min}-${max}): punta a ${nextRep} rep pulite.`,
        reasonEn: `Bodyweight in range (${min}-${max}): aim for ${nextRep} clean reps.`,
      };
    }
    if (safeReps >= max) {
      return {
        weightKg: 0,
        reps: max,
        action: 'hold',
        reasonIt: `Target massimo raggiunto (${max} rep): consolidalo o aggiungi zavorra.`,
        reasonEn: `Top rep target hit (${max} reps): consolidate or add load.`,
      };
    }
    return {
      weightKg: 0,
      reps: min,
      action: 'hold',
      reasonIt: `Recupera bene e punta al minimo target (${min} rep).`,
      reasonEn: `Rest fully and aim for the minimum target (${min} reps).`,
    };
  }

  const step = getWeightStep(safeWeight);

  // Clear overshoot: +2 or more reps above top of range
  if (safeReps >= max + 2) {
    const nextWeight = roundToHalf(safeWeight + step);
    return {
      weightKg: nextWeight,
      reps: min,
      action: 'increase_weight',
      reasonIt: `${safeReps} rep oltre il max (${max}): aumenta a ${nextWeight} kg (+${step} kg) per ${min} rep.`,
      reasonEn: `${safeReps} reps beat max (${max}): step up to ${nextWeight} kg (+${step} kg) for ${min} reps.`,
    };
  }

  // Top of range hit (or +1 overshoot)
  if (safeReps >= max) {
    if (input.isDoubleProgressionReady || safeReps > max) {
      const nextWeight = roundToHalf(safeWeight + step);
      return {
        weightKg: nextWeight,
        reps: min,
        action: 'increase_weight',
        reasonIt: `Progressione pronta (${safeReps}/${max} rep): prova ${nextWeight} kg (+${step} kg).`,
        reasonEn: `Ready to progress (${safeReps}/${max} reps): try ${nextWeight} kg (+${step} kg).`,
      };
    }
    return {
      weightKg: safeWeight,
      reps: max,
      action: 'hold',
      reasonIt: `Ottime ${safeReps} rep pulite: conferma ${safeWeight} kg × ${max} (poi +${step} kg).`,
      reasonEn: `Clean ${safeReps} reps: hold ${safeWeight} kg × ${max} (then +${step} kg).`,
    };
  }

  // Inside target range
  if (safeReps >= min && safeReps < max) {
    const nextRepTarget = Math.min(max, safeReps + 1);
    return {
      weightKg: safeWeight,
      reps: safeReps,
      action: 'hold',
      reasonIt: `Nel range (${min}-${max}): mantieni ${safeWeight} kg e punta a ${nextRepTarget} rep.`,
      reasonEn: `In range (${min}-${max}): hold ${safeWeight} kg and aim for ${nextRepTarget} reps.`,
    };
  }

  // 1 rep below minimum target
  if (safeReps === min - 1) {
    return {
      weightKg: safeWeight,
      reps: min,
      action: 'hold',
      reasonIt: `1 rep sotto il target (${min}): recupero completo e riprova ${safeWeight} kg.`,
      reasonEn: `1 rep shy of target (${min}): take full rest and retry ${safeWeight} kg.`,
    };
  }

  // 2+ reps below minimum target -> reduce load
  const drop = Math.max(step, roundToHalf(safeWeight * 0.1));
  const reducedWeight = Math.max(0, roundToHalf(safeWeight - drop));
  return {
    weightKg: reducedWeight,
    reps: min,
    action: 'reduce_weight',
    reasonIt: `${safeReps} rep sotto il range (${min}-${max}): scarica a ${reducedWeight} kg per ${min} rep.`,
    reasonEn: `${safeReps} reps below range (${min}-${max}): drop to ${reducedWeight} kg for ${min} reps.`,
  };
}
