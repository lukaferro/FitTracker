import { inject, Injectable } from '@angular/core';
import {
  CompletedSessionDetail,
  HistoryService,
} from '../../features/history/history.service';
import { I18nService } from '../../features/shared/i18n.service';
import { computeNextReminders, formatDayKey } from '../models';
import { REST_TIMER_NATIVE_BRIDGE } from './timer.service';
import { UserPreferencesService } from './user-preferences.service';
import { WorkoutService } from './workout.service';

@Injectable({
  providedIn: 'root',
})
export class ReminderService {
  private readonly userPreferences = inject(UserPreferencesService);
  private readonly workoutService = inject(WorkoutService);
  private readonly historyService = inject(HistoryService);
  private readonly i18n = inject(I18nService);
  private readonly nativeBridge = inject(REST_TIMER_NATIVE_BRIDGE);

  async syncNativeReminders(now: Date = new Date()): Promise<void> {
    if (!this.nativeBridge.isNative()) {
      return;
    }

    const prefs = this.userPreferences.reminderPreferences();
    if (!prefs.enabled) {
      if (typeof this.nativeBridge.plugin.cancelReminders === 'function') {
        try {
          await this.nativeBridge.plugin.cancelReminders();
        } catch {
          // Ignore native errors
        }
      }
      return;
    }

    if (typeof this.nativeBridge.plugin.scheduleReminders !== 'function') {
      return;
    }

    const sessions = this.historyService.sessions();
    const todayKey = formatDayKey(now);
    const trainedToday = sessions.some((s) => {
      const completed = s.session.completed_at;
      if (!completed) {
        return false;
      }
      const d = new Date(completed);
      return Number.isFinite(d.getTime()) && formatDayKey(d) === todayKey;
    });

    const lastCompleted = this.workoutService.lastCompletedSession();
    const lastCompletedTs = lastCompleted?.completed_at
      ? Date.parse(lastCompleted.completed_at)
      : NaN;
    const daysSinceLastSession = Number.isFinite(lastCompletedTs)
      ? Math.max(0, Math.floor((now.getTime() - lastCompletedTs) / 86_400_000))
      : null;

    const currentStreakDays = this.computeConsecutiveDayStreak(sessions, now);
    const recId = this.workoutService.recommendedWorkoutId();
    const nextWorkoutName =
      this.workoutService.workouts().find((w) => w.id === recId)?.name ?? null;

    const reminders = computeNextReminders(prefs, {
      trainedToday,
      currentStreakDays,
      daysSinceLastSession,
      nextWorkoutName,
      lang: this.i18n.lang(),
      now,
    });

    try {
      await this.nativeBridge.plugin.scheduleReminders({ reminders });
    } catch {
      // Ignore native scheduling errors
    }
  }

  private computeConsecutiveDayStreak(
    sessions: readonly CompletedSessionDetail[],
    now: Date
  ): number {
    const trainedDays = new Set<string>();
    for (const s of sessions) {
      const iso = s.session.completed_at;
      if (!iso) {
        continue;
      }
      const d = new Date(iso);
      if (Number.isFinite(d.getTime())) {
        trainedDays.add(formatDayKey(d));
      }
    }

    let streak = 0;
    const startOffset = trainedDays.has(formatDayKey(now)) ? 0 : 1;
    for (let i = startOffset; i < 365; i += 1) {
      const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() - i);
      if (trainedDays.has(formatDayKey(d))) {
        streak += 1;
      } else {
        break;
      }
    }
    return streak;
  }
}
