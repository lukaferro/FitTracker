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
import java.text.SimpleDateFormat;
import java.util.Date;
import java.util.Locale;
import org.json.JSONException;
import org.json.JSONObject;

final class WorkoutReminderController {

    static final String CHANNEL_REMINDERS = "fittracker_workout_reminders_v1";
    static final String ACTION_REMINDER_FIRED = "com.lucaferro.fittracker.WORKOUT_REMINDER_FIRED";

    static final String EXTRA_KIND = "reminder_kind";
    static final String EXTRA_TITLE = "reminder_title";
    static final String EXTRA_BODY = "reminder_body";
    static final String EXTRA_DAY_KEY = "reminder_day_key";

    private static final String PREFS_NAME = "fittracker_reminders_prefs";
    private static final String KEY_LAST_SENT_PREFIX = "last_sent_";

    private static final int REQ_WORKOUT_DAY = 2201;
    private static final int REQ_STREAK_RISK = 2202;
    private static final int REQ_MISSED_WORKOUT = 2203;

    private static final int NOTIF_ID_WORKOUT_DAY = 2301;
    private static final int NOTIF_ID_STREAK_RISK = 2302;
    private static final int NOTIF_ID_MISSED_WORKOUT = 2303;

    private WorkoutReminderController() {}

    static void scheduleReminders(Context context, JSArray reminders) {
        cancelAllAlarms(context);
        if (reminders == null || reminders.length() == 0) {
            return;
        }
        ensureChannel(context);
        AlarmManager am = (AlarmManager) context.getSystemService(Context.ALARM_SERVICE);
        if (am == null) {
            return;
        }

        SharedPreferences sp = prefs(context);
        long nowMs = System.currentTimeMillis();

        for (int i = 0; i < reminders.length(); i++) {
            JSONObject obj;
            try {
                obj = reminders.getJSONObject(i);
            } catch (JSONException ignored) {
                continue;
            }

            String kind = obj.optString("kind", "").trim();
            long triggerAtMs = obj.optLong("triggerAtMs", 0L);
            String title = obj.optString("title", "").trim();
            String body = obj.optString("body", "").trim();
            String dayKey = obj.optString("dayKey", "").trim();

            if (kind.isEmpty() || title.isEmpty() || triggerAtMs <= nowMs + 15_000L) {
                continue;
            }

            String lastSent = sp.getString(KEY_LAST_SENT_PREFIX + kind, "");
            if (!dayKey.isEmpty() && dayKey.equals(lastSent)) {
                continue;
            }

            int reqCode = requestCodeForKind(kind);
            if (reqCode == -1) {
                continue;
            }

            Intent intent = new Intent(context, RestTimerActionReceiver.class);
            intent.setAction(ACTION_REMINDER_FIRED);
            intent.putExtra(EXTRA_KIND, kind);
            intent.putExtra(EXTRA_TITLE, title);
            intent.putExtra(EXTRA_BODY, body);
            intent.putExtra(EXTRA_DAY_KEY, dayKey);

            PendingIntent pi = PendingIntent.getBroadcast(
                context,
                reqCode,
                intent,
                PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
            );

            try {
                am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, triggerAtMs, pi);
            } catch (SecurityException ignored) {
                // Ignore if alarms blocked by OS policy
            }
        }
    }

    static void cancelAllReminders(Context context) {
        cancelAllAlarms(context);
        NotificationManager nm = context.getSystemService(NotificationManager.class);
        if (nm != null) {
            nm.cancel(NOTIF_ID_WORKOUT_DAY);
            nm.cancel(NOTIF_ID_STREAK_RISK);
            nm.cancel(NOTIF_ID_MISSED_WORKOUT);
        }
    }

    static void onReminderAlarmFired(Context context, Intent intent) {
        if (intent == null || !RestTimerController.canPostNotifications(context)) {
            return;
        }
        String kind = intent.getStringExtra(EXTRA_KIND);
        String title = intent.getStringExtra(EXTRA_TITLE);
        String body = intent.getStringExtra(EXTRA_BODY);
        if (kind == null || kind.trim().isEmpty() || title == null || title.trim().isEmpty()) {
            return;
        }

        String todayKey = new SimpleDateFormat("yyyy-MM-dd", Locale.US).format(new Date());
        SharedPreferences sp = prefs(context);
        String lastSent = sp.getString(KEY_LAST_SENT_PREFIX + kind, "");
        if (todayKey.equals(lastSent)) {
            return; // Strict anti-spam: max 1 per kind per day
        }

        sp.edit().putString(KEY_LAST_SENT_PREFIX + kind, todayKey).commit();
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
        int notifId = notifIdForKind(kind);
        PendingIntent contentIntent = PendingIntent.getActivity(
            context,
            notifId,
            launchIntent,
            PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
        );

        Notification.Builder builder = new Notification.Builder(context, CHANNEL_REMINDERS)
            .setSmallIcon(R.drawable.ic_stat_lf)
            .setColor(0xFF06B6D4)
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
        if (nm == null || nm.getNotificationChannel(CHANNEL_REMINDERS) != null) {
            return;
        }
        NotificationChannel channel = new NotificationChannel(
            CHANNEL_REMINDERS,
            "Promemoria allenamento e streak",
            NotificationManager.IMPORTANCE_DEFAULT
        );
        channel.setDescription("Promemoria motivazionali giornalieri (max 1 al giorno per tipo)");
        channel.enableLights(true);
        channel.setLightColor(0xFF06B6D4);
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
