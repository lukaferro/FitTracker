import { WorkoutWithExercises } from '../../core/models';
import { CompletedSessionDetail } from '../history/history.service';

export type RpgStatKey = 'str' | 'end' | 'agi' | 'vit';

export interface PlayerRpgProfile {
  level: number;
  totalXp: number;
  xpInLevel: number;
  xpToNextLevel: number;
  xpPercent: number;
  totalSessions: number;
  totalVolumeKg: number;
  totalWorkingSets: number;
  rankTitle: string;
  className: string;
  stats: Record<RpgStatKey, number>;
}

export interface GearItem {
  id: string;
  name: string;
  bonusLabel: string;
  icon: string;
  defaultEquipped: boolean;
  isCustom?: boolean;
}

export interface CharacterStorageState {
  equippedGearIds: string[];
  customGear: GearItem[];
}

export const CHARACTER_STORAGE_KEY = 'fittracker_character_gear_v1';

const CARDIO_PATTERN =
  /(cardio|run|corsa|bike|cyclette|hiit|burpee|jump|salto|row|vogatore|conditioning|circuit|circuito|ellittica|tapis|corda|skipping|metcon|sprint|plank|abs|addome)/i;

export const GEAR_ICON_CATALOG: readonly string[] = [
  'fitness_center',
  'shield',
  'pan_tool',
  'back_hand',
  'sports_handball',
  'water_drop',
  'headphones',
  'bolt',
  'sports_mma',
  'sports_gymnastics',
  'directions_run',
  'timer',
  'favorite',
  'local_fire_department',
  'flash_on',
  'military_tech',
  'workspace_premium',
  'accessibility_new',
  'straighten',
  'speed',
  'battery_charging_full',
  'hiking',
  'electric_bolt',
  'star',
];

export const DEFAULT_GEAR_CATALOG: readonly GearItem[] = [];

export function computeGearBonusLabel(
  name: string,
  icon: string,
  level: number,
  lang: 'it' | 'en' = 'it'
): string {
  const safeLevel = Math.max(1, Math.round(level || 1));
  const tierBonus = Math.min(6, Math.floor((safeLevel - 1) / 3));
  const s = `${name} ${icon}`.toLowerCase();

  let base = 4;
  let statIt = 'Focus Allenamento';
  let statEn = 'Training Focus';

  if (/(cintura|belt|shield|schiena|core|stacco|squat)/.test(s)) {
    base = 6;
    statIt = 'Stabilità Core';
    statEn = 'Core Bracing';
  } else if (/(pols|strap|presa|grip|chalk|magnes|pan_tool|back_hand|guant)/.test(s)) {
    base = 5;
    statIt = 'Presa & Spinta';
    statEn = 'Grip & Press';
  } else if (/(borraccia|acqua|water|idrat|shaker|integr|battery)/.test(s)) {
    base = 4;
    statIt = 'Recupero & Resistenza';
    statEn = 'Recovery & Stamina';
  } else if (/(cuffi|headphone|musica|audio|timer|speed|corsa|run|cardio)/.test(s)) {
    base = 5;
    statIt = 'Ritmo & Tempo';
    statEn = 'Tempo & Focus';
  } else if (/(scarp|shoe|ginocch|knee|gomit|elbow|gymnastics|hiking)/.test(s)) {
    base = 5;
    statIt = 'Potenza & Controllo';
    statEn = 'Power & Control';
  }

  const pct = Math.min(12, base + tierBonus);
  return `+${pct}% ${lang === 'en' ? statEn : statIt}`;
}

export function getLocalizedRankTitle(
  level: number,
  lang: 'it' | 'en' = 'it'
): string {
  if (lang === 'en') {
    return getRankTitle(level);
  }
  if (level >= 12) {
    return 'TITANO';
  }
  if (level >= 6) {
    return 'AVANGUARDIA';
  }
  if (level >= 3) {
    return 'COMBATTENTE';
  }
  return 'RECLUTA';
}

export function getLocalizedClassName(lang: 'it' | 'en' = 'it'): string {
  return lang === 'en' ? 'Cyber-Vanguard' : 'Avanguardia Cyber';
}

export function computeSessionXp(completedSets: number, volumeKg: number): number {
  return Math.max(50, completedSets * 25 + Math.floor(Math.max(0, volumeKg) / 40));
}

export function estimateWorkoutXp(workout: WorkoutWithExercises): number {
  const targetSets = workout.exercises.reduce(
    (sum, ex) => sum + Math.max(1, ex.target_sets),
    0
  );
  return targetSets * 25 + 80;
}

export function computePlayerRpgProfile(
  sessions: readonly CompletedSessionDetail[],
  sessionsLast7Days: number,
  weeklyTarget = 3
): PlayerRpgProfile {
  const totalSessions = sessions.length;
  let totalVolumeKg = 0;
  let totalWorkingSets = 0;
  let bestEstimated1Rm = 0;
  let highRepWorkingSets = 0;
  let cardioHits = 0;

  for (const session of sessions) {
    const isCardioSession = CARDIO_PATTERN.test(session.workoutName);
    if (isCardioSession) {
      cardioHits += 1;
    }

    for (const ex of session.exercises) {
      const isCardioExercise =
        CARDIO_PATTERN.test(ex.exerciseName) ||
        CARDIO_PATTERN.test(ex.muscleGroup);

      const workingSets = ex.sets.filter((s) => !s.is_warmup);

      if (workingSets.length > 0) {
        if (isCardioExercise) {
          cardioHits += 1;
        }
        for (const setLog of workingSets) {
          const weight = Math.max(0, setLog.weight_kg);
          const reps = Math.max(0, setLog.reps);

          totalWorkingSets += 1;
          totalVolumeKg += weight * reps;

          if (reps >= 12) {
            highRepWorkingSets += 1;
          }

          const estimated1Rm =
            reps > 1 ? weight * (1 + Math.min(reps, 15) / 30) : weight;
          if (estimated1Rm > bestEstimated1Rm) {
            bestEstimated1Rm = estimated1Rm;
          }
        }
      } else if (ex.sets.length === 0) {
        if (ex.maxWeightKg > bestEstimated1Rm) {
          bestEstimated1Rm = ex.maxWeightKg;
        }
        totalVolumeKg += Math.max(0, ex.totalVolumeKg);
      }
    }

    if (session.exercises.length === 0) {
      totalVolumeKg += Math.max(0, session.totalVolumeKg);
      totalWorkingSets += Math.max(0, session.workingSetsCount);
    }
  }

  const roundedVolumeKg = Math.round(totalVolumeKg);

  // Gradual, realistic XP & progressive level thresholds (500, 750, 1000, ...)
  const totalXp =
    totalSessions * 120 +
    Math.floor(roundedVolumeKg / 100) +
    totalWorkingSets * 8;

  let level = 1;
  let remainingXp = totalXp;
  let threshold = 500;
  while (remainingXp >= threshold) {
    remainingXp -= threshold;
    level += 1;
    threshold = 500 + (level - 1) * 250;
  }

  const xpInLevel = remainingXp;
  const xpToNextLevel = threshold - xpInLevel;
  const xpPercent = Math.round((xpInLevel / threshold) * 100);

  // Sub-linear curves tied to real working-set 1RM, volume, tempo, and weekly HP
  const str =
    bestEstimated1Rm <= 0
      ? 0
      : clampStat(Math.round(Math.pow(bestEstimated1Rm / 220, 0.85) * 99));

  const end = clampStat(
    Math.round(
      Math.min(60, Math.sqrt(roundedVolumeKg / 120000) * 60) +
        Math.min(39, Math.sqrt(totalWorkingSets / 400) * 39)
    )
  );

  const rawAgi = highRepWorkingSets * 2.5 + cardioHits * 10;
  const agi =
    rawAgi <= 0
      ? 0
      : clampStat(Math.round(Math.sqrt(rawAgi / 180) * 99));

  const clampedWeekly = Math.max(0, sessionsLast7Days);
  const weeklyRatio = Math.min(1, clampedWeekly / Math.max(1, weeklyTarget));
  const vit =
    clampedWeekly === 0 && totalSessions === 0
      ? 0
      : clampStat(
          Math.round(
            weeklyRatio * 65 +
              Math.min(34, Math.sqrt(totalSessions / 30) * 34)
          )
        );

  return {
    level,
    totalXp,
    xpInLevel,
    xpToNextLevel,
    xpPercent,
    totalSessions,
    totalVolumeKg: roundedVolumeKg,
    totalWorkingSets,
    rankTitle: getRankTitle(level),
    className: 'Cyber-Vanguard',
    stats: { str, end, agi, vit },
  };
}

export function readCharacterStorageState(): CharacterStorageState {
  const defaultEquipped = DEFAULT_GEAR_CATALOG.filter((g) => g.defaultEquipped).map(
    (g) => g.id
  );
  const fallback: CharacterStorageState = {
    equippedGearIds: defaultEquipped,
    customGear: [],
  };

  if (typeof localStorage === 'undefined') {
    return fallback;
  }

  try {
    const raw = localStorage.getItem(CHARACTER_STORAGE_KEY);
    if (!raw) {
      return fallback;
    }
    const parsed = JSON.parse(raw) as Partial<CharacterStorageState>;
    const equippedGearIds = Array.isArray(parsed.equippedGearIds)
      ? parsed.equippedGearIds.filter((id): id is string => typeof id === 'string')
      : defaultEquipped;
    const customGear = Array.isArray(parsed.customGear)
      ? parsed.customGear
          .filter(
            (item): item is GearItem =>
              Boolean(item) &&
              typeof item.id === 'string' &&
              typeof item.name === 'string' &&
              typeof item.bonusLabel === 'string' &&
              typeof item.icon === 'string'
          )
          .map((item) => ({ ...item, isCustom: true }))
      : [];
    return { equippedGearIds, customGear };
  } catch {
    return fallback;
  }
}

export function writeCharacterStorageState(state: CharacterStorageState): void {
  if (typeof localStorage === 'undefined') {
    return;
  }
  try {
    localStorage.setItem(CHARACTER_STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore storage quota errors
  }
}

function getRankTitle(level: number): string {
  if (level >= 12) {
    return 'CYBER-TITAN';
  }
  if (level >= 6) {
    return 'VANGUARD';
  }
  if (level >= 3) {
    return 'STRIKER';
  }
  return 'ROOKIE';
}

function clampStat(value: number): number {
  return Math.max(0, Math.min(99, Math.round(value)));
}
