package com.lucaferro.fittracker;

import android.app.AlarmManager;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.os.Build;
import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import java.text.SimpleDateFormat;
import java.util.Calendar;
import java.util.Date;
import java.util.HashSet;
import java.util.Locale;
import java.util.Set;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

final class WorkoutReminderController {

    static final String CHANNEL_REMINDERS = "fittracker_workout_reminders_v2";
    private static final String LEGACY_CHANNEL_REMINDERS = "fittracker_workout_reminders_v1";
    static final String ACTION_REMINDER_FIRED = "com.lucaferro.fittracker.WORKOUT_REMINDER_FIRED";

    static final String EXTRA_KIND = "reminder_kind";
    static final String EXTRA_TITLE = "reminder_title";
    static final String EXTRA_BODY = "reminder_body";
    static final String EXTRA_DAY_KEY = "reminder_day_key";
    static final String EXTRA_IS_TEST = "reminder_is_test";

    private static final String PREFS_NAME = "fittracker_reminders_prefs";
    private static final String KEY_LAST_SENT_PREFIX = "last_sent_";
    private static final String KEY_SAVED_REMINDERS = "saved_reminders_json";
    private static final String KEY_SAVED_CONFIG = "saved_config_json";

    private static final int REQ_WORKOUT_DAY = 2201;
    private static final int REQ_STREAK_RISK = 2202;
    private static final int REQ_MISSED_WORKOUT = 2203;
    private static final int REQ_TEST = 2204;

    private static final int NOTIF_ID_WORKOUT_DAY = 2301;
    private static final int NOTIF_ID_STREAK_RISK = 2302;
    private static final int NOTIF_ID_MISSED_WORKOUT = 2303;
    private static final int NOTIF_ID_TEST = 2304;

    private WorkoutReminderController() {}

    static void scheduleReminders(Context context, JSArray reminders, JSObject config) {
        SharedPreferences sp = prefs(context);
        SharedPreferences.Editor editor = sp.edit();
        if (reminders != null) {
            editor.putString(KEY_SAVED_REMINDERS, reminders.toString());
        }
        if (config != null) {
            editor.putString(KEY_SAVED_CONFIG, config.toString());
        }
        editor.commit();

        cancelAllAlarms(context);
        if (reminders == null || reminders.length() == 0) {
            return;
        }
        ensureChannel(context);

        long nowMs = System.currentTimeMillis();
        for (int i = 0; i < reminders.length(); i++) {
            JSONObject obj;
            try {
                obj = reminders.getJSONObject(i);
            } catch (JSONException ignored) {
                continue;
            }
            scheduleSingleReminderObject(context, sp, obj, nowMs);
        }
    }

    /**
     * Re-schedules persisted reminders and computes the next upcoming workout_day
     * natively so reminders keep firing after device reboot, app update, or even
     * if the user does not open FitTracker for days (Issue #9).
     */
    static void rescheduleFromStorage(Context context) {
        SharedPreferences sp = prefs(context);
        String savedRemindersRaw = sp.getString(KEY_SAVED_REMINDERS, null);
        String savedConfigRaw = sp.getString(KEY_SAVED_CONFIG, null);
        long nowMs = System.currentTimeMillis();

        cancelAllAlarms(context);
        ensureChannel(context);

        boolean scheduledWorkoutDay = false;
        if (savedRemindersRaw != null && !savedRemindersRaw.trim().isEmpty()) {
            try {
                JSONArray arr = new JSONArray(savedRemindersRaw);
                for (int i = 0; i < arr.length(); i++) {
                    JSONObject obj = arr.optJSONObject(i);
                    if (obj == null) {
                        continue;
                    }
                    boolean ok = scheduleSingleReminderObject(context, sp, obj, nowMs);
                    if (ok && "workout_day".equals(obj.optString("kind", "").trim())) {
                        scheduledWorkoutDay = true;
                    }
                }
            } catch (JSONException ignored) {
                // Ignore corrupted cache
            }
        }

        if (!scheduledWorkoutDay && savedConfigRaw != null && !savedConfigRaw.trim().isEmpty()) {
            scheduleNextWorkoutDayFromConfig(context, sp, savedConfigRaw, nowMs);
        }
    }

    static void scheduleTestReminder(
        Context context,
        String title,
        String body,
        int delaySeconds
    ) {
        ensureChannel(context);
        AlarmManager am = (AlarmManager) context.getSystemService(Context.ALARM_SERVICE);
        if (am == null) {
            return;
        }

        int clampedDelay = Math.max(2, Math.min(60, delaySeconds));
        long triggerAtMs = System.currentTimeMillis() + clampedDelay * 1000L;

        Intent intent = new Intent(context, RestTimerActionReceiver.class);
        intent.setAction(ACTION_REMINDER_FIRED);
        intent.putExtra(EXTRA_KIND, "test");
        intent.putExtra(EXTRA_TITLE, title != null && !title.trim().isEmpty() ? title.trim() : "FitTracker · Test");
        intent.putExtra(EXTRA_BODY, body != null ? body.trim() : "");
        intent.putExtra(EXTRA_IS_TEST, true);

        PendingIntent pi = PendingIntent.getBroadcast(
            context,
            REQ_TEST,
            intent,
            PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
        );

        scheduleExactOrFallback(am, triggerAtMs, pi);
    }

    static void cancelAllReminders(Context context) {
        cancelAllAlarms(context);
        prefs(context)
            .edit()
            .remove(KEY_SAVED_REMINDERS)
            .remove(KEY_SAVED_CONFIG)
            .commit();

        NotificationManager nm = context.getSystemService(NotificationManager.class);
        if (nm != null) {
            nm.cancel(NOTIF_ID_WORKOUT_DAY);
            nm.cancel(NOTIF_ID_STREAK_RISK);
            nm.cancel(NOTIF_ID_MISSED_WORKOUT);
            nm.cancel(NOTIF_ID_TEST);
        }
    }

    static void onReminderAlarmFired(Context context, Intent intent) {
        if (intent == null || !RestTimerController.canPostNotifications(context)) {
            return;
        }

        boolean isTest = intent.getBooleanExtra(EXTRA_IS_TEST, false);
        String kind = intent.getStringExtra(EXTRA_KIND);
        String title = intent.getStringExtra(EXTRA_TITLE);
        String body = intent.getStringExtra(EXTRA_BODY);
        if (kind == null || kind.trim().isEmpty() || title == null || title.trim().isEmpty()) {
            return;
        }

        if (!isTest) {
            String todayKey = new SimpleDateFormat("yyyy-MM-dd", Locale.US).format(new Date());
            SharedPreferences sp = prefs(context);
            String lastSent = sp.getString(KEY_LAST_SENT_PREFIX + kind, "");
            if (todayKey.equals(lastSent)) {
                rescheduleFromStorage(context);
                return; // Strict anti-spam: max 1 per kind per day
            }
            sp.edit().putString(KEY_LAST_SENT_PREFIX + kind, todayKey).commit();
        }

        ensureChannel(context);
        NotificationManager nm = context.getSystemService(NotificationManager.class);
        if (nm == null) {
            return;
        }

        Intent launchIntent = new Intent(context, MainActivity.class);
        launchIntent.addFlags(
            Intent.FLAG_ACTIVITY_NEW_TASK
                | Intent.FLAG_ACTIVITY_SINGLE_TOP
                | Intent.FLAG_ACTIVITY_CLEAR_TOP
        );
        int notifId = isTest ? NOTIF_ID_TEST : notifIdForKind(kind);
        PendingIntent contentIntent = PendingIntent.getActivity(
            context,
            notifId,
            launchIntent,
            PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
        );

        Notification.Builder builder = new Notification.Builder(context, CHANNEL_REMINDERS)
            .setSmallIcon(R.drawable.ic_stat_dumbbell)
            .setColor(0xFF22D3EE)
            .setContentTitle(title)
            .setContentText(body != null ? body : "")
            .setAutoCancel(true)
            .setVisibility(Notification.VISIBILITY_PUBLIC)
            .setCategory(Notification.CATEGORY_REMINDER)
            .setContentIntent(contentIntent);

        try {
            nm.notify(notifId, builder.build());
        } catch (SecurityException ignored) {
            // Permission may have been revoked in settings
        }

        if (!isTest) {
            // Chain next upcoming occurrence even if the app is never opened
            rescheduleFromStorage(context);
        }
    }

    private static boolean scheduleSingleReminderObject(
        Context context,
        SharedPreferences sp,
        JSONObject obj,
        long nowMs
    ) {
        String kind = obj.optString("kind", "").trim();
        long triggerAtMs = obj.optLong("triggerAtMs", 0L);
        String title = obj.optString("title", "").trim();
        String body = obj.optString("body", "").trim();
        String dayKey = obj.optString("dayKey", "").trim();

        if (kind.isEmpty() || title.isEmpty() || triggerAtMs <= nowMs + 15_000L) {
            return false;
        }

        String lastSent = sp.getString(KEY_LAST_SENT_PREFIX + kind, "");
        if (!dayKey.isEmpty() && dayKey.equals(lastSent)) {
            return false;
        }

        int reqCode = requestCodeForKind(kind);
        if (reqCode == -1) {
            return false;
        }

        AlarmManager am = (AlarmManager) context.getSystemService(Context.ALARM_SERVICE);
        if (am == null) {
            return false;
        }

        Intent intent = new Intent(context, RestTimerActionReceiver.class);
        intent.setAction(ACTION_REMINDER_FIRED);
        intent.putExtra(EXTRA_KIND, kind);
        intent.putExtra(EXTRA_TITLE, title);
        intent.putExtra(EXTRA_BODY, body);
        intent.putExtra(EXTRA_DAY_KEY, dayKey);
        intent.putExtra(EXTRA_IS_TEST, false);

        PendingIntent pi = PendingIntent.getBroadcast(
            context,
            reqCode,
            intent,
            PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
        );

        scheduleExactOrFallback(am, triggerAtMs, pi);
        return true;
    }

    private static void scheduleNextWorkoutDayFromConfig(
        Context context,
        SharedPreferences sp,
        String configRaw,
        long nowMs
    ) {
        try {
            JSONObject cfg = new JSONObject(configRaw);
            if (!cfg.optBoolean("enabled", false) || !cfg.optBoolean("workoutReminderEnabled", true)) {
                return;
            }
            JSONArray wdArr = cfg.optJSONArray("trainingWeekdays");
            if (wdArr == null || wdArr.length() == 0) {
                return;
            }
            Set<Integer> allowedWeekdays = new HashSet<>();
            for (int i = 0; i < wdArr.length(); i++) {
                allowedWeekdays.add(wdArr.optInt(i, -1));
            }

            int hour = Math.max(0, Math.min(23, cfg.optInt("workoutReminderHour", 18)));
            int minute = Math.max(0, Math.min(59, cfg.optInt("workoutReminderMinute", 0)));
            String lang = cfg.optString("lang", "it");
            String nextWorkoutName = cfg.optString("nextWorkoutName", "").trim();
            boolean isEn = "en".equalsIgnoreCase(lang);

            String lastSent = sp.getString(KEY_LAST_SENT_PREFIX + "workout_day", "");
            SimpleDateFormat dayFmt = new SimpleDateFormat("yyyy-MM-dd", Locale.US);

            for (int offset = 0; offset <= 7; offset++) {
                Calendar cal = Calendar.getInstance();
                cal.setTimeInMillis(nowMs);
                cal.add(Calendar.DAY_OF_YEAR, offset);
                cal.set(Calendar.HOUR_OF_DAY, hour);
                cal.set(Calendar.MINUTE, minute);
                cal.set(Calendar.SECOND, 0);
                cal.set(Calendar.MILLISECOND, 0);

                // Convert Calendar.SUNDAY(1)..SATURDAY(7) to JS weekday 0..6
                int jsWeekday = cal.get(Calendar.DAY_OF_WEEK) - 1;
                if (!allowedWeekdays.contains(jsWeekday)) {
                    continue;
                }
                if (cal.getTimeInMillis() <= nowMs + 60_000L) {
                    continue;
                }
                String dayKey = dayFmt.format(cal.getTime());
                if (dayKey.equals(lastSent)) {
                    continue;
                }

                String title = isEn ? "Time to train!" : "È ora di allenarti!";
                String body = !nextWorkoutName.isEmpty()
                    ? (isEn
                        ? "Next mission queued: " + nextWorkoutName + ". Let's go!"
                        : "Prossima missione pronta: " + nextWorkoutName + ". Si va!")
                    : (isEn
                        ? "Open FitTracker and start your session."
                        : "Apri FitTracker e avvia la tua seduta.");

                JSONObject obj = new JSONObject();
                obj.put("kind", "workout_day");
                obj.put("triggerAtMs", cal.getTimeInMillis());
                obj.put("dayKey", dayKey);
                obj.put("title", title);
                obj.put("body", body);
                scheduleSingleReminderObject(context, sp, obj, nowMs);
                break;
            }
        } catch (JSONException ignored) {
            // Ignore malformed config JSON
        }
    }

    private static void scheduleExactOrFallback(
        AlarmManager am,
        long triggerAtMs,
        PendingIntent pi
    ) {
        boolean canExact =
            Build.VERSION.SDK_INT < Build.VERSION_CODES.S || am.canScheduleExactAlarms();
        try {
            if (canExact) {
                am.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, triggerAtMs, pi);
            } else {
                am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, triggerAtMs, pi);
            }
        } catch (SecurityException secEx) {
            try {
                am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, triggerAtMs, pi);
            } catch (SecurityException ignored) {
                // Ignore if blocked by OS policy
            }
        }
    }

    private static void cancelAllAlarms(Context context) {
        AlarmManager am = (AlarmManager) context.getSystemService(Context.ALARM_SERVICE);
        if (am == null) {
            return;
        }
        int[] codes = new int[] { REQ_WORKOUT_DAY, REQ_STREAK_RISK, REQ_MISSED_WORKOUT };
        for (int code : codes) {
            Intent intent = new Intent(context, RestTimerActionReceiver.class);
            intent.setAction(ACTION_REMINDER_FIRED);
            PendingIntent existing = PendingIntent.getBroadcast(
                context,
                code,
                intent,
                PendingIntent.FLAG_NO_CREATE | PendingIntent.FLAG_IMMUTABLE
            );
            if (existing != null) {
                am.cancel(existing);
                existing.cancel();
            }
        }
    }

    private static void ensureChannel(Context context) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) {
            return;
        }
        NotificationManager nm = context.getSystemService(NotificationManager.class);
        if (nm == null) {
            return;
        }
        nm.deleteNotificationChannel(LEGACY_CHANNEL_REMINDERS);

        if (nm.getNotificationChannel(CHANNEL_REMINDERS) != null) {
            return;
        }
        NotificationChannel channel = new NotificationChannel(
            CHANNEL_REMINDERS,
            "Promemoria allenamento e streak",
            NotificationManager.IMPORTANCE_HIGH
        );
        channel.setDescription("Promemoria motivazionali giornalieri (max 1 al giorno per tipo)");
        channel.enableLights(true);
        channel.setLightColor(0xFF22D3EE);
        channel.enableVibration(true);
        channel.setLockscreenVisibility(Notification.VISIBILITY_PUBLIC);
        nm.createNotificationChannel(channel);
    }

    private static int requestCodeForKind(String kind) {
        switch (kind) {
            case "workout_day":
                return REQ_WORKOUT_DAY;
            case "streak_risk":
                return REQ_STREAK_RISK;
            case "missed_workout":
                return REQ_MISSED_WORKOUT;
            default:
                return -1;
        }
    }

    private static int notifIdForKind(String kind) {
        switch (kind) {
            case "workout_day":
                return NOTIF_ID_WORKOUT_DAY;
            case "streak_risk":
                return NOTIF_ID_STREAK_RISK;
            case "missed_workout":
                return NOTIF_ID_MISSED_WORKOUT;
            default:
                return NOTIF_ID_WORKOUT_DAY;
        }
    }

    private static SharedPreferences prefs(Context context) {
        return context.getApplicationContext().getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
    }
}
