import { inject, Injectable, signal } from '@angular/core';
import {
  buildActionableCoachSuggestions,
  buildVariantKey,
  CoachActionSuggestion,
  DayRecommendation,
  detectExerciseReorderPatterns,
  evaluateDoubleProgression,
  Exercise,
  ExerciseReorderInsight,
  recommendWorkoutForDay,
  WorkoutWithExercises,
} from '../models';
import {
  CompletedSessionDetail,
  ExerciseTrendSeries,
  HistoryService,
} from '../../features/history/history.service';
import { AppLang, I18nService } from '../../features/shared/i18n.service';
import { SupabaseService } from './supabase.service';
import { UserPreferencesService } from './user-preferences.service';
import { WorkoutService } from './workout.service';

export interface DoubleProgressionTarget {
  exerciseId: string;
  exerciseName: string;
  muscleGroup: string;
  targetSets: number;
  targetReps: string;
  currentWeightKg: number;
  suggestedIncrementKg: number;
  nextWeightKg: number;
}

export interface StalledExerciseAlert {
  exerciseId: string;
  exerciseName: string;
  muscleGroup: string;
  sessionsWithoutProgress: number;
  plateauWeightKg: number;
  advice: string;
}

export interface VolumeTrendSummary {
  current7dVolumeKg: number;
  previous7dVolumeKg: number;
  deltaPercent: number | null;
  avgSessionVolumeKg: number;
  topMuscleGroups: Array<{ muscleGroup: string; workingSets: number }>;
}

export interface TacticalBriefing {
  lang: AppLang;
  source: 'local' | 'gemini';
  generatedAt: string;
  headline: string;
  summary: string;
  tips: string[];
  doubleProgressionTargets: DoubleProgressionTarget[];
  stalledExercises: StalledExerciseAlert[];
  volumeTrend: VolumeTrendSummary;
  readinessPct: number;
  dayRecommendation: DayRecommendation | null;
  exerciseReorderInsights: ExerciseReorderInsight[];
  actionSuggestions: CoachActionSuggestion[];
}

export interface PostWorkoutDebriefInput {
  workoutName: string;
  completedSets: number;
  sessionVolumeKg: number;
  personalRecordNames: readonly string[];
  historicalSessions: readonly CompletedSessionDetail[];
  lang: AppLang;
}

export interface PostWorkoutDebrief {
  volumeComparison: string;
  prSummary: string;
  nextSessionAdvice: string;
}

@Injectable({
  providedIn: 'root',
})
export class AiCoachService {
  private readonly supabase = inject(SupabaseService).client;
  private readonly workoutService = inject(WorkoutService);
  private readonly historyService = inject(HistoryService);
  private readonly userPreferences = inject(UserPreferencesService);
  private readonly i18n = inject(I18nService);

  readonly isEnhancing = signal(false);
  readonly enhancedBriefing = signal<TacticalBriefing | null>(null);
  readonly lastError = signal<string | null>(null);

  getTodayRecommendation(now: Date = new Date()): DayRecommendation | null {
    return recommendWorkoutForDay({
      workouts: this.workoutService.workouts(),
      baseRotationWorkoutId: this.workoutService.recommendedWorkoutId(),
      sessions: this.historyService.sessions(),
      coachContext: this.userPreferences.coachContext(),
      now,
    });
  }

  detectDoubleProgressionTargets(
    sessions: readonly CompletedSessionDetail[],
    workouts: readonly WorkoutWithExercises[]
  ): DoubleProgressionTarget[] {
    if (sessions.length === 0) {
      return [];
    }

    const exerciseMetaMap = new Map<string, Exercise>();
    for (const workout of workouts) {
      for (const ex of workout.exercises) {
        if (!exerciseMetaMap.has(ex.id)) {
          exerciseMetaMap.set(ex.id, ex);
        }
      }
    }

    const latestExerciseEntries = new Map<
      string,
      {
        exerciseId: string;
        exerciseName: string;
        muscleGroup: string;
        sets: CompletedSessionDetail['exercises'][number]['sets'];
      }
    >();

    const sortedNewestFirst = [...sessions].sort(
      (a, b) =>
        Date.parse(b.session.completed_at ?? b.session.started_at) -
        Date.parse(a.session.completed_at ?? a.session.started_at)
    );

    for (const sess of sortedNewestFirst) {
      for (const ex of sess.exercises) {
        const key = buildVariantKey(ex.exerciseId, ex.variantName);
        if (!latestExerciseEntries.has(key)) {
          latestExerciseEntries.set(key, {
            exerciseId: ex.exerciseId,
            exerciseName: ex.exerciseName,
            muscleGroup: ex.muscleGroup,
            sets: ex.sets,
          });
        }
      }
    }

    const targets: DoubleProgressionTarget[] = [];

    for (const [entryKey, entry] of latestExerciseEntries.entries()) {
      const workingSets = entry.sets.filter((s) => !s.is_warmup);
      if (workingSets.length === 0) {
        continue;
      }

      const meta = exerciseMetaMap.get(entry.exerciseId);
      const targetSets = meta?.target_sets ?? workingSets.length;
      const targetReps = meta?.target_reps ?? '8-12';

      if (!evaluateDoubleProgression(workingSets, targetSets, targetReps)) {
        continue;
      }

      const currentWeightKg = workingSets.reduce(
        (max, s) => (s.weight_kg > max ? s.weight_kg : max),
        0
      );
      const suggestedIncrementKg = currentWeightKg >= 40 ? 2.5 : 1.25;

      const isVariant = entryKey !== entry.exerciseId;
      targets.push({
        exerciseId: entryKey,
        exerciseName: isVariant ? entry.exerciseName : meta?.name ?? entry.exerciseName,
        muscleGroup: meta?.muscle_group ?? entry.muscleGroup,
        targetSets,
        targetReps,
        currentWeightKg,
        suggestedIncrementKg,
        nextWeightKg: Number((currentWeightKg + suggestedIncrementKg).toFixed(2)),
      });
    }

    return targets;
  }

  detectStalledExercises(
    trends: readonly ExerciseTrendSeries[],
    lang: AppLang = this.i18n.lang()
  ): StalledExerciseAlert[] {
    const alerts: StalledExerciseAlert[] = [];

    for (const trend of trends) {
      if (trend.points.length < 3) {
        continue;
      }

      const recentThree = trend.points.slice(-3);
      const [first, second, third] = recentThree;

      const noWeightGain =
        second.maxWeightKg <= first.maxWeightKg &&
        third.maxWeightKg <= first.maxWeightKg;

      const volumeGrowth =
        (third.volumeKg - first.volumeKg) / Math.max(1, first.volumeKg);

      if (noWeightGain && volumeGrowth <= 0.05) {
        alerts.push({
          exerciseId: trend.exerciseId,
          exerciseName: trend.exerciseName,
          muscleGroup: trend.muscleGroup,
          sessionsWithoutProgress: 3,
          plateauWeightKg: third.maxWeightKg,
          advice:
            lang === 'en'
              ? `Stalled for 3 sessions at ${third.maxWeightKg} kg. Try a 10% deload or add 1 micro-rep per set.`
              : `In stallo da 3 sessioni a ${third.maxWeightKg} kg. Prova un deload del 10% o punta a +1 rep per serie.`,
        });
      }
    }

    return alerts;
  }

  computeVolumeTrend(
    sessions: readonly CompletedSessionDetail[]
  ): VolumeTrendSummary {
    const now = Date.now();
    const sevenDaysMs = 7 * 24 * 60 * 60 * 1000;
    const fourteenDaysMs = 14 * 24 * 60 * 60 * 1000;

    let current7dVolumeKg = 0;
    let previous7dVolumeKg = 0;
    let totalVolume = 0;
    const muscleCounts = new Map<string, number>();

    for (const sess of sessions) {
      totalVolume += sess.totalVolumeKg;
      const dateStr = sess.session.completed_at ?? sess.session.started_at;
      const ts = Date.parse(dateStr);
      if (Number.isFinite(ts)) {
        const age = now - ts;
        if (age >= 0 && age <= sevenDaysMs) {
          current7dVolumeKg += sess.totalVolumeKg;
        } else if (age > sevenDaysMs && age <= fourteenDaysMs) {
          previous7dVolumeKg += sess.totalVolumeKg;
        }
      }

      for (const ex of sess.exercises) {
        const workingCount =
          ex.sets.filter((s) => !s.is_warmup).length || (ex.totalVolumeKg > 0 ? 1 : 0);
        if (workingCount > 0) {
          const group = ex.muscleGroup || 'Generale';
          muscleCounts.set(group, (muscleCounts.get(group) ?? 0) + workingCount);
        }
      }
    }

    const deltaPercent =
      previous7dVolumeKg > 0
        ? Math.round(
            ((current7dVolumeKg - previous7dVolumeKg) / previous7dVolumeKg) * 100
          )
        : null;

    const avgSessionVolumeKg =
      sessions.length > 0 ? Math.round(totalVolume / sessions.length) : 0;

    const topMuscleGroups = Array.from(muscleCounts.entries())
      .map(([muscleGroup, workingSets]) => ({ muscleGroup, workingSets }))
      .sort((a, b) => b.workingSets - a.workingSets)
      .slice(0, 3);

    return {
      current7dVolumeKg: Math.round(current7dVolumeKg),
      previous7dVolumeKg: Math.round(previous7dVolumeKg),
      deltaPercent,
      avgSessionVolumeKg,
      topMuscleGroups,
    };
  }

  buildLocalBriefing(
    sessions: readonly CompletedSessionDetail[],
    trends: readonly ExerciseTrendSeries[],
    workouts: readonly WorkoutWithExercises[],
    sessionsLast7Days: number,
    lang: AppLang = this.i18n.lang()
  ): TacticalBriefing {
    const doubleProgressionTargets = this.detectDoubleProgressionTargets(
      sessions,
      workouts
    );
    const stalledExercises = this.detectStalledExercises(trends, lang);
    const volumeTrend = this.computeVolumeTrend(sessions);
    const readinessPct = Math.min(98, 76 + Math.min(22, sessionsLast7Days * 6));
    const isEn = lang === 'en';
    const dayRecommendation = recommendWorkoutForDay({
      workouts,
      baseRotationWorkoutId: this.workoutService.recommendedWorkoutId(),
      sessions,
      coachContext: this.userPreferences.coachContext(),
    });
    const exerciseReorderInsights = detectExerciseReorderPatterns(
      sessions,
      workouts
    );
    const actionSuggestions = buildActionableCoachSuggestions({
      dayRecommendation,
      doubleProgressionTargets,
      stalledExercises,
      exerciseReorderInsights,
      workouts,
    });

    if (sessions.length === 0) {
      return {
        lang,
        source: 'local',
        generatedAt: new Date().toISOString(),
        headline: isEn ? 'AWAITING TELEMETRY' : 'IN ATTESA DI TELEMETRIA',
        summary: isEn
          ? 'No completed missions logged yet. Complete your first workout in Arcade to unlock double-progression overload targets and plateau scans.'
          : 'Nessuna sessione archiviata. Completa il primo allenamento da Arcade per sbloccare i target di carico e la scansione stalli.',
        tips: [
          isEn
            ? 'Hit the upper bound of your target rep range on every working set to unlock your first +2.5 kg progression signal.'
            : 'Raggiungi il limite massimo di ripetizioni su tutte le serie allenanti per attivare il segnale +2.5 kg.',
          isEn
            ? 'Use + LOAD NEW CARTRIDGE below to import PDF, Excel/CSV, or photo workout plans.'
            : 'Usa + CARICA NUOVA CARTUCCIA qui sotto per importare schede da PDF, Excel o foto.',
        ],
        doubleProgressionTargets: [],
        stalledExercises: [],
        volumeTrend,
        readinessPct,
        dayRecommendation,
        exerciseReorderInsights,
        actionSuggestions,
      };
    }

    const tips: string[] = [];

    if (dayRecommendation?.isReorderSuggested) {
      tips.push(
        isEn
          ? `Day swap proposal: "${dayRecommendation.recommendedWorkoutName}" today instead of "${dayRecommendation.baseRotationWorkoutName}". ${dayRecommendation.reasonsEn[0] ?? ''}`
          : `Proposta riordino: "${dayRecommendation.recommendedWorkoutName}" oggi al posto di "${dayRecommendation.baseRotationWorkoutName}". ${dayRecommendation.reasonsIt[0] ?? ''}`
      );
    }

    if (doubleProgressionTargets.length > 0) {
      const first = doubleProgressionTargets[0];
      tips.push(
        isEn
          ? `Overload ready: ${first.exerciseName} cleared ${first.targetSets}×${first.targetReps} at ${first.currentWeightKg} kg. Step up to ${first.nextWeightKg} kg (+${first.suggestedIncrementKg} kg).`
          : `Progressione pronta: ${first.exerciseName} ha completato ${first.targetSets}×${first.targetReps} a ${first.currentWeightKg} kg. Passa a ${first.nextWeightKg} kg (+${first.suggestedIncrementKg} kg).`
      );
    }

    if (stalledExercises.length > 0) {
      const stall = stalledExercises[0];
      tips.push(stall.advice);
    }

    if (volumeTrend.deltaPercent !== null) {
      const sign = volumeTrend.deltaPercent >= 0 ? '+' : '';
      tips.push(
        isEn
          ? `7-day volume is ${volumeTrend.current7dVolumeKg.toLocaleString('en-US')} kg (${sign}${volumeTrend.deltaPercent}% vs prior week).`
          : `Il volume degli ultimi 7 giorni è ${volumeTrend.current7dVolumeKg.toLocaleString('en-US')} kg (${sign}${volumeTrend.deltaPercent}% rispetto alla settimana precedente).`
      );
    } else {
      tips.push(
        isEn
          ? `Average session output: ${volumeTrend.avgSessionVolumeKg.toLocaleString('en-US')} kg across ${sessions.length} cleared stages.`
          : `Output medio per seduta: ${volumeTrend.avgSessionVolumeKg.toLocaleString('en-US')} kg su ${sessions.length} sessioni completate.`
      );
    }

    const recId = this.workoutService.recommendedWorkoutId();
    const nextWorkout = workouts.find((w) => w.id === recId) ?? workouts[0];
    if (nextWorkout) {
      tips.push(
        isEn
          ? `Weekly cadence ${sessionsLast7Days}/3. Next queued stage: "${nextWorkout.name}" (${nextWorkout.exercises.length} exercises).`
          : `Ritmo settimanale ${sessionsLast7Days}/3. Prossima scheda consigliata: "${nextWorkout.name}" (${nextWorkout.exercises.length} esercizi).`
      );
    }

    const headline =
      doubleProgressionTargets.length > 0
        ? isEn
          ? `${doubleProgressionTargets.length} OVERLOAD TARGET(S) READY`
          : `${doubleProgressionTargets.length} PROGRESSIONI PRONTE`
        : stalledExercises.length > 0
          ? isEn
            ? 'PLATEAU WARNING DETECTED'
            : 'SEGNALE DI STALLO RILEVATO'
          : isEn
            ? 'SYSTEM NOMINAL · STEADY GAIN'
            : 'SISTEMA NOMINALE · CRESCITA COSTANTE';

    const topGroup = volumeTrend.topMuscleGroups[0]?.muscleGroup;
    const summary = isEn
      ? `${sessions.length} stages analyzed · Avg ${volumeTrend.avgSessionVolumeKg.toLocaleString('en-US')} kg/session${topGroup ? ` · Top focus: ${topGroup}` : ''}.`
      : `${sessions.length} sessioni analizzate · Media ${volumeTrend.avgSessionVolumeKg.toLocaleString('en-US')} kg/seduta${topGroup ? ` · Focus principale: ${topGroup}` : ''}.`;

    return {
      lang,
      source: 'local',
      generatedAt: new Date().toISOString(),
      headline,
      summary,
      tips,
      doubleProgressionTargets,
      stalledExercises,
      volumeTrend,
      readinessPct,
      dayRecommendation,
      exerciseReorderInsights,
      actionSuggestions,
    };
  }

  buildPostWorkoutDebrief(
    input: PostWorkoutDebriefInput
  ): PostWorkoutDebrief {
    const isEn = input.lang === 'en';
    const prevWithVolume = input.historicalSessions.filter(
      (s) => s.totalVolumeKg > 0
    );
    const avgVolume =
      prevWithVolume.length > 0
        ? Math.round(
            prevWithVolume.reduce((sum, s) => sum + s.totalVolumeKg, 0) /
              prevWithVolume.length
          )
        : 0;

    let volumeComparison: string;
    if (avgVolume > 0 && input.sessionVolumeKg > 0) {
      const diffPct = Math.round(
        ((input.sessionVolumeKg - avgVolume) / avgVolume) * 100
      );
      const sign = diffPct >= 0 ? '+' : '';
      volumeComparison = isEn
        ? `${input.sessionVolumeKg.toLocaleString('en-US')} kg (${sign}${diffPct}% vs ${avgVolume.toLocaleString('en-US')} kg avg)`
        : `${input.sessionVolumeKg.toLocaleString('en-US')} kg (${sign}${diffPct}% rispetto alla media di ${avgVolume.toLocaleString('en-US')} kg)`;
    } else {
      volumeComparison = isEn
        ? `${input.sessionVolumeKg.toLocaleString('en-US')} kg total across ${input.completedSets} working sets`
        : `${input.sessionVolumeKg.toLocaleString('en-US')} kg totali su ${input.completedSets} serie completate`;
    }

    const prCount = input.personalRecordNames.length;
    const prSummary =
      prCount > 0
        ? isEn
          ? `${prCount} new PR(s) set: ${input.personalRecordNames.slice(0, 2).join(', ')}.`
          : `${prCount} nuovi record battuti: ${input.personalRecordNames.slice(0, 2).join(', ')}.`
        : isEn
          ? 'Solid baseline consolidated on all exercises.'
          : 'Base tecnica consolidata su tutti gli esercizi.';

    let nextSessionAdvice: string;
    if (input.completedSets === 0) {
      nextSessionAdvice = isEn
        ? 'Log at least 1 working set so the coach can calibrate your next load target.'
        : 'Registra almeno una serie allenante per calibrare i carichi della prossima seduta.';
    } else if (prCount > 0) {
      nextSessionAdvice = isEn
        ? 'Keep current weights on PR lifts until every working set hits top target reps, then add +2.5 kg.'
        : 'Mantieni i nuovi carichi record finché non raggiungi il top delle reps su tutte le serie, poi sali di +2.5 kg.';
    } else if (avgVolume > 0 && input.sessionVolumeKg < avgVolume * 0.85) {
      nextSessionAdvice = isEn
        ? 'Volume dipped below your average—prioritize recovery and aim for +1 rep per set next run.'
        : 'Volume sotto la tua media: cura il recupero e punta a +1 ripetizione per serie al prossimo turno.';
    } else {
      nextSessionAdvice = isEn
        ? `Stage "${input.workoutName}" cleared cleanly. Prioritize sleep and protein before the next rotation.`
        : `Scheda "${input.workoutName}" completata con successo. Recupera bene prima della prossima rotazione.`;
    }

    return {
      volumeComparison,
      prSummary,
      nextSessionAdvice,
    };
  }

  async generateBriefing(
    options: { forceLlm?: boolean } = {}
  ): Promise<TacticalBriefing> {
    const lang = this.i18n.lang();
    const sessions = this.historyService.sessions();
    const trends = this.historyService.exerciseTrends();
    const workouts = this.workoutService.workouts();
    const sessionsLast7Days = this.workoutService.sessionsLast7Days();

    const localBriefing = this.buildLocalBriefing(
      sessions,
      trends,
      workouts,
      sessionsLast7Days,
      lang
    );

    const isOnline =
      typeof navigator === 'undefined' ? true : navigator.onLine !== false;

    if (!isOnline || options.forceLlm === false) {
      this.enhancedBriefing.set(localBriefing);
      return localBriefing;
    }

    this.isEnhancing.set(true);
    this.lastError.set(null);

    try {
      const latestSession = sessions[0];
      const coachCtx = this.userPreferences.coachContext();
      const todayWd = new Date().getDay();
      const todayPref = coachCtx.days.find((d) => d.weekday === todayWd);
      const { data, error } = await this.supabase.functions.invoke<{
        briefing?: string;
      }>('ai-coach', {
        body: {
          lang,
          volumeTrend: localBriefing.volumeTrend,
          doubleProgressionTargets: localBriefing.doubleProgressionTargets,
          stalledExercises: localBriefing.stalledExercises,
          recentSessionSummary: {
            totalSessions: sessions.length,
            sessionsLast7Days,
            lastWorkoutName: latestSession?.workoutName ?? null,
            lastSessionVolumeKg: latestSession?.totalVolumeKg ?? null,
          },
          gymContext: {
            gymName: coachCtx.gymName,
            todayWeekday: todayWd,
            crowdLevel: todayPref?.crowdLevel ?? 'high',
            busyEquipmentNotes: coachCtx.busyEquipmentNotes,
            dayRecommendation: localBriefing.dayRecommendation,
            exerciseReorderInsights: localBriefing.exerciseReorderInsights,
          },
        },
      });

      if (error) {
        throw error;
      }

      const rawText = data?.briefing?.trim() ?? '';
      if (!rawText) {
        throw new Error('Empty AI Coach briefing');
      }

      const geminiBriefing: TacticalBriefing = {
        ...localBriefing,
        source: 'gemini',
        generatedAt: new Date().toISOString(),
        summary: rawText,
        tips: [rawText, ...localBriefing.tips.slice(0, 2)],
      };
      this.enhancedBriefing.set(geminiBriefing);
      return geminiBriefing;
    } catch (err) {
      this.lastError.set(
        err instanceof Error ? err.message : 'Edge function fallback to local engine'
      );
      this.enhancedBriefing.set(localBriefing);
      return localBriefing;
    } finally {
      this.isEnhancing.set(false);
    }
  }
}
