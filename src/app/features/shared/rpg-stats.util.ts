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
  availableSkillPoints: number;
}

export interface GearItem {
  id: string;
  name: string;
  bonusLabel: string;
  icon: string;
  defaultEquipped: boolean;
}

export interface CharacterStorageState {
  equippedGearIds: string[];
  bonusStats: Record<RpgStatKey, number>;
}

export const CHARACTER_STORAGE_KEY = 'fittracker_character_gear_v1';

export const DEFAULT_GEAR_CATALOG: readonly GearItem[] = [
  {
    id: 'wrist-wraps',
    name: 'Titan Wrist Wraps',
    bonusLabel: '+5% Pressing Stability',
    icon: 'pan_tool',
    defaultEquipped: true,
  },
  {
    id: 'lever-belt',
    name: 'Aegis Lever Belt',
    bonusLabel: '+10% Core Bracing',
    icon: 'shield',
    defaultEquipped: true,
  },
  {
    id: 'liquid-chalk',
    name: 'Neon Liquid Chalk',
    bonusLabel: '+8% Pull Grip',
    icon: 'back_hand',
    defaultEquipped: false,
  },
  {
    id: 'synth-overdrive',
    name: 'Synthwave Overdrive',
    bonusLabel: '+15% Focus Tempo',
    icon: 'headphones',
    defaultEquipped: true,
  },
];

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
  spentBonus: Record<RpgStatKey, number> = { str: 0, end: 0, agi: 0, vit: 0 }
): PlayerRpgProfile {
  const totalSessions = sessions.length;
  let totalVolumeKg = 0;
  let totalWorkingSets = 0;
  let maxWeightKg = 0;
  let totalDurationMinutes = 0;
  let durationCount = 0;

  for (const session of sessions) {
    totalVolumeKg += session.totalVolumeKg;
    totalWorkingSets += session.workingSetsCount;

    if ((session.session.duration_minutes ?? 0) > 0) {
      totalDurationMinutes += session.session.duration_minutes ?? 0;
      durationCount += 1;
    }

    for (const ex of session.exercises) {
      if (ex.maxWeightKg > maxWeightKg) {
        maxWeightKg = ex.maxWeightKg;
      }
    }
  }

  const totalXp =
    totalSessions * 250 +
    Math.floor(totalVolumeKg / 50) +
    totalWorkingSets * 10;

  const level = Math.max(1, Math.floor(totalXp / 1000) + 1);
  const xpInLevel = totalXp % 1000;
  const xpToNextLevel = 1000 - xpInLevel;
  const xpPercent = Math.round((xpInLevel / 1000) * 100);

  const avgDuration =
    durationCount > 0 ? totalDurationMinutes / durationCount : 0;

  const baseStr = clampStat(
    25 + Math.round(maxWeightKg * 0.35) + Math.min(30, Math.floor(totalVolumeKg / 2000))
  );
  const baseEnd = clampStat(
    25 + Math.min(45, Math.round(totalWorkingSets * 0.45)) + Math.min(20, Math.round(avgDuration * 0.3))
  );
  const baseAgi = clampStat(
    25 + Math.min(40, totalSessions * 3) + Math.min(25, sessionsLast7Days * 6)
  );
  const baseVit = clampStat(
    25 + Math.min(45, sessionsLast7Days * 12) + Math.min(25, totalSessions * 2)
  );

  const stats: Record<RpgStatKey, number> = {
    str: clampStat(baseStr + (spentBonus.str ?? 0)),
    end: clampStat(baseEnd + (spentBonus.end ?? 0)),
    agi: clampStat(baseAgi + (spentBonus.agi ?? 0)),
    vit: clampStat(baseVit + (spentBonus.vit ?? 0)),
  };

  const totalSpent =
    (spentBonus.str ?? 0) +
    (spentBonus.end ?? 0) +
    (spentBonus.agi ?? 0) +
    (spentBonus.vit ?? 0);

  const availableSkillPoints = Math.max(0, (level - 1) * 2 - totalSpent);

  return {
    level,
    totalXp,
    xpInLevel,
    xpToNextLevel,
    xpPercent,
    totalSessions,
    totalVolumeKg: Math.round(totalVolumeKg),
    totalWorkingSets,
    rankTitle: getRankTitle(level),
    className: 'Cyber-Vanguard',
    stats,
    availableSkillPoints,
  };
}

export function readCharacterStorageState(): CharacterStorageState {
  const defaultEquipped = DEFAULT_GEAR_CATALOG.filter((g) => g.defaultEquipped).map(
    (g) => g.id
  );
  const fallback: CharacterStorageState = {
    equippedGearIds: defaultEquipped,
    bonusStats: { str: 0, end: 0, agi: 0, vit: 0 },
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
    const bonus = parsed.bonusStats ?? fallback.bonusStats;
    return {
      equippedGearIds,
      bonusStats: {
        str: sanitizePositiveInt(bonus.str),
        end: sanitizePositiveInt(bonus.end),
        agi: sanitizePositiveInt(bonus.agi),
        vit: sanitizePositiveInt(bonus.vit),
      },
    };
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
  return Math.max(10, Math.min(99, Math.round(value)));
}

function sanitizePositiveInt(value: unknown): number {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0) {
    return 0;
  }
  return Math.floor(value);
}
