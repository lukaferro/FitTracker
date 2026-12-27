import { inject, Injectable } from '@angular/core';
import {
  CompletedSessionDetail,
  HistoryService,
} from '../../features/history/history.service';
import { I18nService } from '../../features/shared/i18n.service';
import {
  computeNextReminders,
  computeTrainingStreak,
  formatDayKey,
  ScheduledReminderItem,
} from '../models';
import {
  NativePermissionStatus,
  REST_TIMER_NATIVE_BRIDGE,
} from './timer.service';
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

  computeUpcomingReminders(now: Date = new Date()): ScheduledReminderItem[] {
    const prefs = this.userPreferences.reminderPreferences();
    if (!prefs.enabled) {
      return [];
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

    const currentStreakDays = this.computeConsecutiveSessionStreak(sessions, now);
    const recId = this.workoutService.recommendedWorkoutId();
    const nextWorkoutName =
      this.workoutService.workouts().find((w) => w.id === recId)?.name ?? null;

    return computeNextReminders(prefs, {
      trainedToday,
      currentStreakDays,
      daysSinceLastSession,
      nextWorkoutName,
      lang: this.i18n.lang(),
      now,
    });
  }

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

    const reminders = this.computeUpcomingReminders(now);
    const recId = this.workoutService.recommendedWorkoutId();
    const nextWorkoutName =
      this.workoutService.workouts().find((w) => w.id === recId)?.name ?? '';

    const config = {
      enabled: prefs.enabled,
      workoutReminderEnabled: prefs.workoutReminderEnabled,
      workoutReminderHour: prefs.workoutReminderHour,
      workoutReminderMinute: prefs.workoutReminderMinute,
      trainingWeekdays: prefs.trainingWeekdays,
      streakReminderEnabled: prefs.streakReminderEnabled,
      streakReminderHour: prefs.streakReminderHour,
      missedWorkoutReminderEnabled: prefs.missedWorkoutReminderEnabled,
      missedWorkoutHour: prefs.missedWorkoutHour,
      lang: this.i18n.lang(),
      nextWorkoutName,
    };

    try {
      await this.nativeBridge.plugin.scheduleReminders({ reminders, config });
    } catch {
      // Ignore native scheduling errors
    }
  }

  async scheduleTestReminder(delaySeconds = 5): Promise<boolean> {
    if (
      !this.nativeBridge.isNative() ||
      typeof this.nativeBridge.plugin.scheduleTestReminder !== 'function'
    ) {
      return false;
    }
    const isEn = this.i18n.lang() === 'en';
    try {
      await this.nativeBridge.plugin.scheduleTestReminder({
        title: isEn ? 'FitTracker · Test notification' : 'FitTracker · Test notifica',
        body: isEn
          ? 'Awesome! Background reminders are working on your device.'
          : 'Perfetto! Le notifiche in background funzionano sul tuo dispositivo.',
        delaySeconds,
      });
      return true;
    } catch {
      return false;
    }
  }

  async getPermissionStatus(): Promise<NativePermissionStatus | null> {
    if (
      !this.nativeBridge.isNative() ||
      typeof this.nativeBridge.plugin.getPermissionStatus !== 'function'
    ) {
      return null;
    }
    try {
      return await this.nativeBridge.plugin.getPermissionStatus();
    } catch {
      return null;
    }
  }

  async openExactAlarmSettings(): Promise<NativePermissionStatus | null> {
    if (
      !this.nativeBridge.isNative() ||
      typeof this.nativeBridge.plugin.openExactAlarmSettings !== 'function'
    ) {
      return null;
    }
    try {
      return await this.nativeBridge.plugin.openExactAlarmSettings();
    } catch {
      return null;
    }
  }

  async openFullScreenIntentSettings(): Promise<NativePermissionStatus | null> {
    if (
      !this.nativeBridge.isNative() ||
      typeof this.nativeBridge.plugin.openFullScreenIntentSettings !== 'function'
    ) {
      return null;
    }
    try {
      return await this.nativeBridge.plugin.openFullScreenIntentSettings();
    } catch {
      return null;
    }
  }

  async openPromotedNotificationSettings(): Promise<NativePermissionStatus | null> {
    if (
      !this.nativeBridge.isNative() ||
      typeof this.nativeBridge.plugin.openPromotedNotificationSettings !== 'function'
    ) {
      return null;
    }
    try {
      return await this.nativeBridge.plugin.openPromotedNotificationSettings();
    } catch {
      return null;
    }
  }

  async openBatteryOptimizationSettings(): Promise<NativePermissionStatus | null> {
    if (
      !this.nativeBridge.isNative() ||
      typeof this.nativeBridge.plugin.openBatteryOptimizationSettings !== 'function'
    ) {
      return null;
    }
    try {
      return await this.nativeBridge.plugin.openBatteryOptimizationSettings();
    } catch {
      return null;
    }
  }

  private computeConsecutiveSessionStreak(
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
    return computeTrainingStreak(trainedDays, now);
  }
}
