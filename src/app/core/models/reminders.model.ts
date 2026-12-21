import type { AppLang } from '../../features/shared/i18n.service';
import type { Weekday } from './coach-context.model';

export type ReminderKind = 'workout_day' | 'streak_risk' | 'missed_workout';

export interface ReminderPreferences {
  enabled: boolean;
  workoutReminderEnabled: boolean;
  workoutReminderHour: number;
  workoutReminderMinute: number;
  trainingWeekdays: Weekday[];
  streakReminderEnabled: boolean;
  streakReminderHour: number;
  missedWorkoutReminderEnabled: boolean;
  missedWorkoutHour: number;
}

export interface ScheduledReminderItem {
  kind: ReminderKind;
  triggerAtMs: number;
  title: string;
  body: string;
  dayKey: string;
}

export interface ComputeRemindersContext {
  trainedToday: boolean;
  currentStreakDays: number;
  daysSinceLastSession: number | null;
  nextWorkoutName: string | null;
  lang: AppLang;
  now?: Date;
}

export function createDefaultReminderPreferences(): ReminderPreferences {
  return {
    enabled: false,
    workoutReminderEnabled: true,
    workoutReminderHour: 18,
    workoutReminderMinute: 0,
    trainingWeekdays: [1, 3, 5],
    streakReminderEnabled: true,
    streakReminderHour: 20,
    missedWorkoutReminderEnabled: true,
    missedWorkoutHour: 19,
  };
}

function clampInt(raw: unknown, min: number, max: number, fallback: number): number {
  const num = Number(raw);
  if (!Number.isFinite(num)) {
    return fallback;
  }
  return Math.max(min, Math.min(max, Math.round(num)));
}

export function sanitizeReminderPreferences(raw: unknown): ReminderPreferences {
  const defaults = createDefaultReminderPreferences();
  if (!raw || typeof raw !== 'object') {
    return defaults;
  }
  const obj = raw as Record<string, unknown>;
  const rawWeekdays = Array.isArray(obj['trainingWeekdays'])
    ? obj['trainingWeekdays']
    : defaults.trainingWeekdays;
  const weekdays = Array.from(
    new Set(
      rawWeekdays
        .map((v) => Number(v))
        .filter((v): v is Weekday => Number.isInteger(v) && v >= 0 && v <= 6)
    )
  );

  return {
    enabled: typeof obj['enabled'] === 'boolean' ? obj['enabled'] : defaults.enabled,
    workoutReminderEnabled:
      typeof obj['workoutReminderEnabled'] === 'boolean'
        ? obj['workoutReminderEnabled']
        : defaults.workoutReminderEnabled,
    workoutReminderHour: clampInt(
      obj['workoutReminderHour'],
      0,
      23,
      defaults.workoutReminderHour
    ),
    workoutReminderMinute: clampInt(
      obj['workoutReminderMinute'],
      0,
      59,
      defaults.workoutReminderMinute
    ),
    trainingWeekdays: weekdays.length > 0 ? weekdays : defaults.trainingWeekdays,
    streakReminderEnabled:
      typeof obj['streakReminderEnabled'] === 'boolean'
        ? obj['streakReminderEnabled']
        : defaults.streakReminderEnabled,
    streakReminderHour: clampInt(
      obj['streakReminderHour'],
      0,
      23,
      defaults.streakReminderHour
    ),
    missedWorkoutReminderEnabled:
      typeof obj['missedWorkoutReminderEnabled'] === 'boolean'
        ? obj['missedWorkoutReminderEnabled']
        : defaults.missedWorkoutReminderEnabled,
    missedWorkoutHour: clampInt(
      obj['missedWorkoutHour'],
      0,
      23,
      defaults.missedWorkoutHour
    ),
  };
}

export function formatDayKey(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/**
 * Computes at most 1 upcoming reminder per kind per day (anti-spam guarantee).
 */
export function computeNextReminders(
  prefs: ReminderPreferences,
  ctx: ComputeRemindersContext
): ScheduledReminderItem[] {
  if (!prefs.enabled) {
    return [];
  }

  const now = ctx.now ?? new Date();
  const nowMs = now.getTime();
  const isEn = ctx.lang === 'en';
  const items: ScheduledReminderItem[] = [];

  // 1. Workout day reminder
  if (prefs.workoutReminderEnabled && prefs.trainingWeekdays.length > 0) {
    for (let offset = 0; offset <= 7; offset += 1) {
      if (offset === 0 && ctx.trainedToday) {
        continue;
      }
      const candidate = new Date(
        now.getFullYear(),
        now.getMonth(),
        now.getDate() + offset,
        prefs.workoutReminderHour,
        prefs.workoutReminderMinute,
        0,
        0
      );
      const wd = candidate.getDay() as Weekday;
      if (!prefs.trainingWeekdays.includes(wd)) {
        continue;
      }
      if (candidate.getTime() <= nowMs + 60_000) {
        continue;
      }
      const workoutLabel = ctx.nextWorkoutName?.trim();
      items.push({
        kind: 'workout_day',
        triggerAtMs: candidate.getTime(),
        dayKey: formatDayKey(candidate),
        title: isEn ? 'Time to train!' : 'È ora di allenarti!',
        body: workoutLabel
          ? isEn
            ? `Next mission queued: ${workoutLabel}. Let's go!`
            : `Prossima missione pronta: ${workoutLabel}. Si va!`
          : isEn
            ? 'Open FitTracker and start your session.'
            : 'Apri FitTracker e avvia la tua seduta.',
      });
      break;
    }
  }

  // 2. Streak at risk reminder (today only if streak >= 2 and not trained yet)
  if (
    prefs.streakReminderEnabled &&
    !ctx.trainedToday &&
    ctx.currentStreakDays >= 2
  ) {
    const candidate = new Date(
      now.getFullYear(),
      now.getMonth(),
      now.getDate(),
      prefs.streakReminderHour,
      0,
      0,
      0
    );
    if (candidate.getTime() > nowMs + 60_000) {
      items.push({
        kind: 'streak_risk',
        triggerAtMs: candidate.getTime(),
        dayKey: formatDayKey(candidate),
        title: isEn ? 'Keep your streak alive!' : 'Difendi la tua streak!',
        body: isEn
          ? `${ctx.currentStreakDays} days in a row. Don't let the combo break today.`
          : `${ctx.currentStreakDays} giorni di fila. Non spezzare la serie oggi!`,
      });
    }
  }

  // 3. Missed workout nudge (3+ days since last completed session)
  if (
    prefs.missedWorkoutReminderEnabled &&
    !ctx.trainedToday &&
    ctx.daysSinceLastSession !== null &&
    ctx.daysSinceLastSession >= 3
  ) {
    let candidate = new Date(
      now.getFullYear(),
      now.getMonth(),
      now.getDate(),
      prefs.missedWorkoutHour,
      0,
      0,
      0
    );
    if (candidate.getTime() <= nowMs + 60_000) {
      candidate = new Date(
        now.getFullYear(),
        now.getMonth(),
        now.getDate() + 1,
        prefs.missedWorkoutHour,
        0,
        0,
        0
      );
    }
    items.push({
      kind: 'missed_workout',
      triggerAtMs: candidate.getTime(),
      dayKey: formatDayKey(candidate),
      title: isEn ? 'Ready to jump back in?' : 'Pronto a rientrare in palestra?',
      body: isEn
        ? `It's been ${ctx.daysSinceLastSession} days since your last session. Even a quick run keeps momentum.`
        : `Sono passati ${ctx.daysSinceLastSession} giorni dall'ultima seduta. Anche una sessione breve mantiene il ritmo.`,
    });
  }

  return items;
}
