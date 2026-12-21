import type { CompletedSessionDetail } from '../../features/history/history.service';
import type {
  CoachActionSuggestion,
  CoachContextPreferences,
  DayRecommendation,
  ExerciseReorderInsight,
  Weekday,
} from './coach-context.model';
import { getExerciseVariants } from './exercise-variants.util';
import type { Exercise, WorkoutWithExercises } from './workout.model';

export interface LightweightSessionRef {
  session: { started_at: string; completed_at: string | null };
  splitType: string;
}

export interface RecommendWorkoutInput {
  workouts: readonly WorkoutWithExercises[];
  baseRotationWorkoutId: string | null;
  sessions: readonly LightweightSessionRef[];
  coachContext: CoachContextPreferences;
  now?: Date;
}

export interface ActionableSuggestionsInput {
  dayRecommendation: DayRecommendation | null;
  doubleProgressionTargets: readonly {
    exerciseId: string;
    exerciseName: string;
    currentWeightKg: number;
    nextWeightKg: number;
    suggestedIncrementKg: number;
    targetSets: number;
    targetReps: string;
  }[];
  stalledExercises: readonly {
    exerciseId: string;
    exerciseName: string;
    plateauWeightKg: number;
    sessionsWithoutProgress: number;
  }[];
  exerciseReorderInsights: readonly ExerciseReorderInsight[];
  workouts: readonly WorkoutWithExercises[];
}

function roundToHalf(value: number): number {
  return Math.round(value * 2) / 2;
}

function isLegSplit(splitType: string, workoutName: string): boolean {
  const s = `${splitType} ${workoutName}`.toLowerCase();
  return /\b(lower|gambe|legs|quad|femoral|glute)/.test(s);
}

/**
 * Pure, deterministic recommendation engine for Issue #14.
 * Never mutates the active plan or forces a swap — only returns motivated proposals.
 */
export function recommendWorkoutForDay(
  input: RecommendWorkoutInput
): DayRecommendation | null {
  const { workouts, sessions, coachContext } = input;
  if (workouts.length === 0) {
    return null;
  }

  const nowDate = input.now ?? new Date();
  const nowMs = nowDate.getTime();
  const today = nowDate.getDay() as Weekday;

  const baseWorkout =
    workouts.find((w) => w.id === input.baseRotationWorkoutId) ?? workouts[0];
  const todayPref =
    coachContext.days.find((d) => d.weekday === today) ?? {
      weekday: today,
      canTrain: true,
      crowdLevel: today === 6 || today === 0 ? 'low' : 'high',
      preferredSplitTypes: [],
    };

  const hasOtherLowCrowdLegDay = coachContext.days.some(
    (d) =>
      d.weekday !== today &&
      d.canTrain &&
      d.crowdLevel === 'low' &&
      (d.preferredSplitTypes.some((s) => isLegSplit(s, '')) ||
        d.weekday === 6 ||
        d.weekday === 0)
  );
  const hasHighCrowdWeekday = coachContext.days.some(
    (d) => d.weekday >= 1 && d.weekday <= 5 && d.crowdLevel === 'high'
  );
  const hasNonLegWorkout = workouts.some(
    (w) => !isLegSplit(w.split_type, w.name)
  );

  // Compute last completion timestamp per splitType and historical weekday counts
  const lastCompletedTsBySplit = new Map<string, number>();
  const historicalCountTodayBySplit = new Map<string, number>();

  for (const sess of sessions) {
    const completedIso = sess.session.completed_at;
    if (!completedIso) {
      continue;
    }
    const ts = Date.parse(completedIso);
    if (!Number.isFinite(ts)) {
      continue;
    }
    const splitKey = sess.splitType.trim().toUpperCase();
    const prevTs = lastCompletedTsBySplit.get(splitKey);
    if (prevTs === undefined || ts > prevTs) {
      lastCompletedTsBySplit.set(splitKey, ts);
    }

    const sessionDay = new Date(ts).getDay() as Weekday;
    if (sessionDay === today) {
      historicalCountTodayBySplit.set(
        splitKey,
        (historicalCountTodayBySplit.get(splitKey) ?? 0) + 1
      );
    }
  }

  interface ScoredCandidate {
    workout: WorkoutWithExercises;
    score: number;
    reasonsIt: string[];
    reasonsEn: string[];
    recoveryHours: number | null;
    learnedAffinityCount: number;
  }

  const candidates: ScoredCandidate[] = workouts.map((workout) => {
    const splitKey = workout.split_type.trim().toUpperCase();
    const legDay = isLegSplit(splitKey, workout.name);
    let score = 0;
    const reasonsIt: string[] = [];
    const reasonsEn: string[] = [];

    // 1. Base continuous rotation anchor
    if (workout.id === baseWorkout.id) {
      score += 30;
      reasonsIt.push('Prossima scheda nella rotazione continua.');
      reasonsEn.push('Next workout in your continuous rotation.');
    }

    // 2. Muscle recovery window for same split
    const lastTs = lastCompletedTsBySplit.get(splitKey);
    const recoveryHours =
      lastTs !== undefined ? Math.max(0, Math.round((nowMs - lastTs) / 3_600_000)) : null;

    if (recoveryHours !== null && recoveryHours < coachContext.minRecoveryHoursSameSplit) {
      score -= 45;
      reasonsIt.push(
        `Recupero incompleto (${recoveryHours}h fa, soglia ${coachContext.minRecoveryHoursSameSplit}h).`
      );
      reasonsEn.push(
        `Incomplete recovery (${recoveryHours}h ago, threshold ${coachContext.minRecoveryHoursSameSplit}h).`
      );
    } else if (recoveryHours === null || recoveryHours >= 72) {
      score += 12;
      if (recoveryHours !== null) {
        reasonsIt.push(`Ottimo recupero (${recoveryHours}h dall'ultima seduta ${splitKey}).`);
        reasonsEn.push(`Well recovered (${recoveryHours}h since last ${splitKey} session).`);
      }
    }

    // 3. Explicit weekday preferred split
    if (todayPref.preferredSplitTypes.includes(splitKey)) {
      score += 40;
      reasonsIt.push('Preferenza configurata per questo giorno.');
      reasonsEn.push('Configured preference for this weekday.');
    }

    // 4. Crowd-aware leg-day scheduling
    if (
      legDay &&
      todayPref.crowdLevel === 'high' &&
      hasOtherLowCrowdLegDay &&
      hasNonLegWorkout
    ) {
      score -= 30;
      reasonsIt.push(
        'Palestra affollata oggi: meglio riservare le gambe per il giorno più libero.'
      );
      reasonsEn.push(
        'Gym is busy today: better to save leg day for your quieter day.'
      );
    } else if (
      !legDay &&
      todayPref.crowdLevel === 'high' &&
      hasOtherLowCrowdLegDay &&
      isLegSplit(baseWorkout.split_type, baseWorkout.name)
    ) {
      score += 15;
      reasonsIt.push(
        'Più pratico quando la palestra è piena rispetto alla zona gambe.'
      );
      reasonsEn.push(
        'Easier to run during peak hours than the busy leg zone.'
      );
    } else if (legDay && todayPref.crowdLevel === 'low' && hasHighCrowdWeekday) {
      score += 20;
      reasonsIt.push(
        'Palestra poco affollata oggi: momento ideale per la zona gambe.'
      );
      reasonsEn.push(
        'Low crowd today: ideal window for leg day.'
      );
    }

    // 5. Learned habits from real user confirmations + completed weekday sessions
    const explicitPattern = coachContext.learnedWeekdayPatterns.find(
      (p) => p.splitType.toUpperCase() === splitKey && p.weekday === today
    );
    const learnedAffinityCount =
      (explicitPattern?.count ?? 0) +
      (historicalCountTodayBySplit.get(splitKey) ?? 0);

    if (learnedAffinityCount >= 2) {
      score += Math.min(35, 15 + learnedAffinityCount * 5);
      reasonsIt.push(
        `Abitudine rilevata: scelto ${learnedAffinityCount} volte in questo giorno.`
      );
      reasonsEn.push(
        `Learned habit: chosen ${learnedAffinityCount} times on this weekday.`
      );
    }

    return {
      workout,
      score,
      reasonsIt,
      reasonsEn,
      recoveryHours,
      learnedAffinityCount,
    };
  });

  candidates.sort((a, b) => b.score - a.score);
  const best = candidates[0];
  const baseCandidate =
    candidates.find((c) => c.workout.id === baseWorkout.id) ?? best;
  const scoreDiff = best.score - baseCandidate.score;

  const isReorderSuggested =
    best.workout.id !== baseWorkout.id && scoreDiff >= 15;

  const confidence: 'low' | 'medium' | 'high' =
    scoreDiff >= 35 ? 'high' : scoreDiff >= 15 ? 'medium' : 'low';

  return {
    recommendedWorkoutId: best.workout.id,
    recommendedWorkoutName: best.workout.name,
    recommendedSplitType: best.workout.split_type,
    baseRotationWorkoutId: baseWorkout.id,
    baseRotationWorkoutName: baseWorkout.name,
    isReorderSuggested,
    confidence,
    reasonsIt:
      best.reasonsIt.length > 0
        ? best.reasonsIt
        : ['Scelta in linea con il tuo storico e recupero.'],
    reasonsEn:
      best.reasonsEn.length > 0
        ? best.reasonsEn
        : ['Aligned with your recent history and recovery.'],
    recoveryHoursSinceSameSplit: best.recoveryHours,
    crowdLevelToday: todayPref.crowdLevel,
    learnedAffinityCount: best.learnedAffinityCount,
    alternativeWorkoutIds: candidates
      .filter((c) => c.workout.id !== best.workout.id)
      .map((c) => c.workout.id),
  };
}

/**
 * Analyzes #13 real executionOrder telemetry vs planned order_index
 * to spot exercises frequently moved due to congestion or preference.
 */
export function detectExerciseReorderPatterns(
  sessions: readonly CompletedSessionDetail[],
  workouts: readonly WorkoutWithExercises[]
): ExerciseReorderInsight[] {
  const planOrderByExId = new Map<string, { name: string; order: number }>();
  for (const w of workouts) {
    for (const ex of w.exercises) {
      if (!planOrderByExId.has(ex.id)) {
        planOrderByExId.set(ex.id, {
          name: ex.name,
          order: Math.max(1, ex.order_index || 1),
        });
      }
    }
  }

  const samplesByExId = new Map<
    string,
    { name: string; planOrder: number; actualOrders: number[] }
  >();

  for (const sess of sessions) {
    for (const ex of sess.exercises) {
      if (typeof ex.executionOrder !== 'number' || ex.executionOrder <= 0) {
        continue;
      }
      const planMeta = planOrderByExId.get(ex.exerciseId);
      const planOrder = planMeta?.order ?? ex.executionOrder;
      const diff = Math.abs(ex.executionOrder - planOrder);
      if (diff < 2) {
        continue;
      }
      const existing = samplesByExId.get(ex.exerciseId);
      if (existing) {
        existing.actualOrders.push(ex.executionOrder);
      } else {
        samplesByExId.set(ex.exerciseId, {
          name: planMeta?.name ?? ex.exerciseName,
          planOrder,
          actualOrders: [ex.executionOrder],
        });
      }
    }
  }

  const insights: ExerciseReorderInsight[] = [];
  for (const [exerciseId, data] of samplesByExId.entries()) {
    if (data.actualOrders.length < 2) {
      continue;
    }
    const avgActualOrder = Number(
      (
        data.actualOrders.reduce((sum, n) => sum + n, 0) /
        data.actualOrders.length
      ).toFixed(1)
    );
    insights.push({
      exerciseId,
      exerciseName: data.name,
      planOrder: data.planOrder,
      avgActualOrder,
      timesMoved: data.actualOrders.length,
      adviceIt: `Eseguito in media in posizione #${avgActualOrder} (scheda #${data.planOrder}) in ${data.actualOrders.length} sessioni: valuta di riordinarlo in scheda o prevedere una variante.`,
      adviceEn: `Performed around slot #${avgActualOrder} (plan #${data.planOrder}) across ${data.actualOrders.length} sessions: consider reordering it in the plan or adding a variant.`,
    });
  }

  return insights.sort((a, b) => b.timesMoved - a.timesMoved);
}

export function buildActionableCoachSuggestions(
  input: ActionableSuggestionsInput
): CoachActionSuggestion[] {
  const suggestions: CoachActionSuggestion[] = [];
  const exerciseById = new Map<string, Exercise>();
  for (const w of input.workouts) {
    for (const ex of w.exercises) {
      if (!exerciseById.has(ex.id)) {
        exerciseById.set(ex.id, ex);
      }
    }
  }

  if (input.dayRecommendation?.isReorderSuggested) {
    const rec = input.dayRecommendation;
    suggestions.push({
      id: `day_swap_${rec.recommendedWorkoutId}`,
      kind: 'day_swap',
      titleIt: `Sposta oggi su ${rec.recommendedWorkoutName}`,
      titleEn: `Swap today to ${rec.recommendedWorkoutName}`,
      detailIt: rec.reasonsIt[0] ?? 'Scambio consigliato in base a recupero e affollamento.',
      detailEn: rec.reasonsEn[0] ?? 'Swap recommended based on recovery and crowd.',
      targetWorkoutId: rec.recommendedWorkoutId,
    });
  }

  for (const target of input.doubleProgressionTargets.slice(0, 2)) {
    suggestions.push({
      id: `load_${target.exerciseId}`,
      kind: 'load_increase',
      titleIt: `+${target.suggestedIncrementKg} kg su ${target.exerciseName}`,
      titleEn: `+${target.suggestedIncrementKg} kg on ${target.exerciseName}`,
      detailIt: `Target ${target.targetSets}×${target.targetReps} chiuso a ${target.currentWeightKg} kg: prova ${target.nextWeightKg} kg.`,
      detailEn: `Cleared ${target.targetSets}×${target.targetReps} at ${target.currentWeightKg} kg: try ${target.nextWeightKg} kg.`,
      targetExerciseId: target.exerciseId,
      suggestedWeightKg: target.nextWeightKg,
    });
  }

  for (const stall of input.stalledExercises.slice(0, 2)) {
    const deloadWeight = roundToHalf(Math.max(0, stall.plateauWeightKg * 0.9));
    suggestions.push({
      id: `deload_${stall.exerciseId}`,
      kind: 'deload',
      titleIt: `Deload 10% su ${stall.exerciseName}`,
      titleEn: `10% Deload on ${stall.exerciseName}`,
      detailIt: `Stallo da ${stall.sessionsWithoutProgress} sedute a ${stall.plateauWeightKg} kg: scendi temporaneamente a ${deloadWeight} kg e riparti pulito.`,
      detailEn: `Stalled for ${stall.sessionsWithoutProgress} sessions at ${stall.plateauWeightKg} kg: reset temporarily to ${deloadWeight} kg and build back cleanly.`,
      targetExerciseId: stall.exerciseId,
      suggestedWeightKg: deloadWeight,
    });

    const baseId = stall.exerciseId.split('::')[0];
    const exMeta = exerciseById.get(baseId);
    const variants = exMeta ? getExerciseVariants(exMeta.name, exMeta.variants) : [];
    if (exMeta && variants.length > 0) {
      suggestions.push({
        id: `variant_${stall.exerciseId}`,
        kind: 'variant_swap',
        titleIt: `Prova variante per ${exMeta.name}`,
        titleEn: `Try variant for ${exMeta.name}`,
        detailIt: `Per sbloccare lo stallo prova: ${variants[0]}.`,
        detailEn: `To break the plateau try: ${variants[0]}.`,
        targetExerciseId: exMeta.id,
      });
    }
  }

  for (const reorder of input.exerciseReorderInsights.slice(0, 2)) {
    suggestions.push({
      id: `reorder_${reorder.exerciseId}`,
      kind: 'exercise_reorder',
      titleIt: `Ordine reale: ${reorder.exerciseName}`,
      titleEn: `Real order: ${reorder.exerciseName}`,
      detailIt: reorder.adviceIt,
      detailEn: reorder.adviceEn,
      targetExerciseId: reorder.exerciseId,
    });
  }

  return suggestions;
}
