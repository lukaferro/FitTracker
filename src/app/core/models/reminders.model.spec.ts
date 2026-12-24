import { describe, expect, it } from 'vitest';
import {
  computeNextReminders,
  computeTrainingStreak,
  createDefaultReminderPreferences,
  formatDayKey,
} from './reminders.model';

describe('reminders.model (#9)', () => {
  it('returns no reminders when globally disabled', () => {
    const prefs = createDefaultReminderPreferences();
    prefs.enabled = false;

    const result = computeNextReminders(prefs, {
      trainedToday: false,
      currentStreakDays: 5,
      daysSinceLastSession: 4,
      nextWorkoutName: 'Upper A',
      lang: 'it',
      now: new Date(2026, 11, 21, 10, 0, 0),
    });

    expect(result).toEqual([]);
  });

  it('schedules workout_day, streak_risk, and missed_workout without collisions', () => {
    const prefs = createDefaultReminderPreferences();
    prefs.enabled = true;
    prefs.trainingWeekdays = [1, 3, 5]; // Monday = 1
    prefs.workoutReminderHour = 18;
    prefs.streakReminderHour = 20;
    prefs.missedWorkoutHour = 19;

    // 2026-12-21 is Monday 10:00 local time
    const now = new Date(2026, 11, 21, 10, 0, 0);
    const items = computeNextReminders(prefs, {
      trainedToday: false,
      currentStreakDays: 4,
      daysSinceLastSession: 3,
      nextWorkoutName: 'Upper Body',
      lang: 'it',
      now,
    });

    expect(items.map((i) => i.kind)).toEqual([
      'workout_day',
      'streak_risk',
      'missed_workout',
    ]);
    expect(items[0].dayKey).toBe(formatDayKey(now));
    expect(items[0].body).toContain('Upper Body');
    expect(items[1].body).toContain('4 sedute');
    expect(items[2].body).toContain('3 giorni');
    // Distinct timestamps (no exact collision)
    expect(new Set(items.map((i) => i.triggerAtMs)).size).toBe(3);
  });

  it('shifts streak_risk to next training day when already trained today', () => {
    const prefs = createDefaultReminderPreferences();
    prefs.enabled = true;
    prefs.trainingWeekdays = [1, 3, 5];

    const now = new Date(2026, 11, 21, 10, 0, 0); // Monday
    const items = computeNextReminders(prefs, {
      trainedToday: true,
      currentStreakDays: 5,
      daysSinceLastSession: 0,
      nextWorkoutName: 'Lower B',
      lang: 'en',
      now,
    });

    expect(items.map((i) => i.kind)).toEqual(['workout_day', 'streak_risk']);
    expect(items[0].dayKey).toBe('2026-12-23');
    expect(items[1].dayKey).toBe('2026-12-23');
  });

  it('computes gym streak allowing realistic rest days between sessions', () => {
    const now = new Date(2026, 11, 23, 10, 0, 0); // Wednesday
    const monWedFri = new Set(['2026-12-16', '2026-12-18', '2026-12-21', '2026-12-23']);
    expect(computeTrainingStreak(monWedFri, now)).toBe(4);

    // Broken after > 3 rest days without a session
    const stale = new Set(['2026-12-10', '2026-12-12']);
    expect(computeTrainingStreak(stale, now)).toBe(0);
  });
});
