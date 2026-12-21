import { describe, expect, it } from 'vitest';
import {
  computeNextReminders,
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

  it('schedules workout_day, streak_risk, and missed_workout at most once per kind', () => {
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
    expect(items[1].body).toContain('4 giorni');
    expect(items[2].body).toContain('3 giorni');
  });

  it('skips today and streak/missed reminders when user already trained today', () => {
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

    expect(items).toHaveLength(1);
    expect(items[0].kind).toBe('workout_day');
    // Next workout day should be Wednesday (2026-12-23)
    expect(items[0].dayKey).toBe('2026-12-23');
  });
});
