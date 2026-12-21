export type Weekday = 0 | 1 | 2 | 3 | 4 | 5 | 6;
export type CrowdLevel = 'low' | 'medium' | 'high';

export interface GymDayPreference {
  weekday: Weekday;
  canTrain: boolean;
  crowdLevel: CrowdLevel;
  preferredSplitTypes: string[];
  notes?: string;
}

export interface LearnedSplitPattern {
  splitType: string;
  weekday: Weekday;
  count: number;
  lastChosenAt: string;
}

export interface CoachContextPreferences {
  gymName: string;
  days: GymDayPreference[];
  busyEquipmentNotes: string;
  minRecoveryHoursSameSplit: number;
  learnedWeekdayPatterns: LearnedSplitPattern[];
}

export interface DayRecommendation {
  recommendedWorkoutId: string;
  recommendedWorkoutName: string;
  recommendedSplitType: string;
  baseRotationWorkoutId: string;
  baseRotationWorkoutName: string;
  isReorderSuggested: boolean;
  confidence: 'low' | 'medium' | 'high';
  reasonsIt: string[];
  reasonsEn: string[];
  recoveryHoursSinceSameSplit: number | null;
  crowdLevelToday: CrowdLevel;
  learnedAffinityCount: number;
  alternativeWorkoutIds: string[];
}

export interface ExerciseReorderInsight {
  exerciseId: string;
  exerciseName: string;
  planOrder: number;
  avgActualOrder: number;
  timesMoved: number;
  adviceIt: string;
  adviceEn: string;
}

export interface CoachActionSuggestion {
  id: string;
  kind:
    | 'day_swap'
    | 'deload'
    | 'load_increase'
    | 'exercise_reorder'
    | 'variant_swap';
  titleIt: string;
  titleEn: string;
  detailIt: string;
  detailEn: string;
  targetWorkoutId?: string;
  targetExerciseId?: string;
  suggestedWeightKg?: number;
}

export const WEEKDAY_ORDER: readonly Weekday[] = [1, 2, 3, 4, 5, 6, 0];

export function createDefaultCoachContext(): CoachContextPreferences {
  const days: GymDayPreference[] = WEEKDAY_ORDER.map((weekday) => ({
    weekday,
    canTrain: weekday !== 0,
    crowdLevel: weekday === 6 || weekday === 0 ? 'low' : 'high',
    preferredSplitTypes: [],
  }));

  return {
    gymName: 'FitActive',
    days,
    busyEquipmentNotes: '',
    minRecoveryHoursSameSplit: 48,
    learnedWeekdayPatterns: [],
  };
}

export function sanitizeCoachContext(raw: unknown): CoachContextPreferences {
  const defaults = createDefaultCoachContext();
  if (!raw || typeof raw !== 'object') {
    return defaults;
  }

  const obj = raw as Record<string, unknown>;
  const gymName =
    typeof obj['gymName'] === 'string' && obj['gymName'].trim()
      ? obj['gymName'].trim().slice(0, 60)
      : defaults.gymName;

  const busyEquipmentNotes =
    typeof obj['busyEquipmentNotes'] === 'string'
      ? obj['busyEquipmentNotes'].trim().slice(0, 400)
      : '';

  const rawRecovery = Number(obj['minRecoveryHoursSameSplit']);
  const minRecoveryHoursSameSplit =
    Number.isFinite(rawRecovery) && rawRecovery >= 12 && rawRecovery <= 168
      ? Math.round(rawRecovery)
      : 48;

  const rawDays = Array.isArray(obj['days']) ? obj['days'] : [];
  const dayByWeekday = new Map<Weekday, GymDayPreference>();
  for (const d of defaults.days) {
    dayByWeekday.set(d.weekday, { ...d, preferredSplitTypes: [] });
  }

  for (const item of rawDays) {
    if (!item || typeof item !== 'object') {
      continue;
    }
    const dayObj = item as Record<string, unknown>;
    const wd = Number(dayObj['weekday']);
    if (!Number.isInteger(wd) || wd < 0 || wd > 6) {
      continue;
    }
    const weekday = wd as Weekday;
    const rawCrowd = dayObj['crowdLevel'];
    const crowdLevel: CrowdLevel =
      rawCrowd === 'low' || rawCrowd === 'medium' || rawCrowd === 'high'
        ? rawCrowd
        : weekday === 6 || weekday === 0
          ? 'low'
          : 'high';
    const rawSplits = Array.isArray(dayObj['preferredSplitTypes'])
      ? dayObj['preferredSplitTypes']
      : [];
    const preferredSplitTypes = Array.from(
      new Set(
        rawSplits
          .filter((s): s is string => typeof s === 'string' && s.trim().length > 0)
          .map((s) => s.trim().toUpperCase())
      )
    );
    const notes =
      typeof dayObj['notes'] === 'string' && dayObj['notes'].trim()
        ? dayObj['notes'].trim().slice(0, 120)
        : undefined;

    dayByWeekday.set(weekday, {
      weekday,
      canTrain:
        typeof dayObj['canTrain'] === 'boolean'
          ? dayObj['canTrain']
          : weekday !== 0,
      crowdLevel,
      preferredSplitTypes,
      ...(notes ? { notes } : {}),
    });
  }

  const rawPatterns = Array.isArray(obj['learnedWeekdayPatterns'])
    ? obj['learnedWeekdayPatterns']
    : [];
  const learnedWeekdayPatterns: LearnedSplitPattern[] = [];
  const seenPattern = new Set<string>();

  for (const item of rawPatterns) {
    if (!item || typeof item !== 'object') {
      continue;
    }
    const p = item as Record<string, unknown>;
    const splitType =
      typeof p['splitType'] === 'string'
        ? p['splitType'].trim().toUpperCase()
        : '';
    const wd = Number(p['weekday']);
    const count = Number(p['count']);
    const lastChosenAt =
      typeof p['lastChosenAt'] === 'string' && p['lastChosenAt'].trim()
        ? p['lastChosenAt'].trim()
        : new Date().toISOString();

    if (
      !splitType ||
      !Number.isInteger(wd) ||
      wd < 0 ||
      wd > 6 ||
      !Number.isFinite(count) ||
      count <= 0
    ) {
      continue;
    }
    const key = `${splitType}::${wd}`;
    if (seenPattern.has(key)) {
      continue;
    }
    seenPattern.add(key);
    learnedWeekdayPatterns.push({
      splitType,
      weekday: wd as Weekday,
      count: Math.round(count),
      lastChosenAt,
    });
  }

  return {
    gymName,
    days: WEEKDAY_ORDER.map(
      (wd) =>
        dayByWeekday.get(wd) ?? {
          weekday: wd,
          canTrain: wd !== 0,
          crowdLevel: wd === 6 || wd === 0 ? 'low' : 'high',
          preferredSplitTypes: [],
        }
    ),
    busyEquipmentNotes,
    minRecoveryHoursSameSplit,
    learnedWeekdayPatterns,
  };
}
