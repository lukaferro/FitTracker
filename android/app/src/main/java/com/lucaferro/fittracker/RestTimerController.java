package com.lucaferro.fittracker;

import android.app.AlarmManager;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.media.AudioAttributes;
import android.media.RingtoneManager;
import android.net.Uri;
import android.os.Build;
import android.os.PowerManager;
import android.os.SystemClock;
import android.view.View;
import android.widget.RemoteViews;
import androidx.core.app.NotificationManagerCompat;
import androidx.core.content.ContextCompat;
import com.getcapacitor.JSObject;
import java.util.Locale;

final class RestTimerController {

    static final String CHANNEL_ONGOING = "fittracker_rest_timer_ongoing_v2";
    static final String CHANNEL_FINISHED = "fittracker_rest_timer_alarm_v3";
    private static final String LEGACY_CHANNEL_ONGOING = "fittracker_rest_timer_ongoing";
    private static final String LEGACY_CHANNEL_FINISHED = "fittracker_rest_timer_finished";
    private static final String LEGACY_CHANNEL_FINISHED_V2 = "fittracker_rest_timer_finished_v2";

    static final int NOTIFICATION_ID_ONGOING = 2001;
    static final int NOTIFICATION_ID_FINISHED = 2002;

    static final String ACTION_PAUSE = "com.lucaferro.fittracker.REST_TIMER_PAUSE";
    static final String ACTION_RESUME = "com.lucaferro.fittracker.REST_TIMER_RESUME";
    static final String ACTION_ADD_15 = "com.lucaferro.fittracker.REST_TIMER_ADD_15";
    static final String ACTION_SKIP = "com.lucaferro.fittracker.REST_TIMER_SKIP";
    static final String ACTION_DISMISS_ALARM = "com.lucaferro.fittracker.REST_TIMER_DISMISS_ALARM";
    static final String ACTION_ALARM_FIRED = "com.lucaferro.fittracker.REST_TIMER_ALARM_FIRED";
    static final String ACTION_OPEN_WORKOUT = "com.lucaferro.fittracker.REST_TIMER_OPEN_WORKOUT";

    static final String EXTRA_WORKOUT_ID = "rest_timer_workout_id";
    static final String EXTRA_EXERCISE_ID = "rest_timer_exercise_id";

    private static final int REQ_PAUSE = 2101;
    private static final int REQ_RESUME = 2102;
    private static final int REQ_ADD_15 = 2103;
    private static final int REQ_SKIP = 2104;
    private static final int REQ_ALARM = 2105;
    private static final int REQ_OPEN_ONGOING = 2106;
    private static final int REQ_OPEN_FINISHED = 2107;
    private static final int REQ_DISMISS_ALARM = 2108;

    private RestTimerController() {}

    static RestTimerStore.State start(
        Context context,
        int seconds,
        String exerciseName,
        String workoutId,
        String exerciseId,
        JSObject labels
    ) {
        int clamped = Math.max(1, Math.min(600, seconds));
        long now = System.currentTimeMillis();
        long endsAt = now + clamped * 1000L;

        RestTimerStore.State s = RestTimerStore.loadRawState(context);
        s.active = true;
        s.paused = false;
        s.endsAt = endsAt;
        s.remainingSeconds = clamped;
        s.totalSeconds = clamped;
        s.exerciseName = exerciseName != null ? exerciseName.trim() : "";
        s.workoutId = workoutId != null ? workoutId.trim() : "";
        s.exerciseId = exerciseId != null ? exerciseId.trim() : "";

        if (labels != null) {
            s.labelPause = nonEmpty(labels.getString("pause"), s.labelPause);
            s.labelResume = nonEmpty(labels.getString("resume"), s.labelResume);
            s.labelAdd15 = nonEmpty(labels.getString("add15"), s.labelAdd15);
            s.labelSkip = nonEmpty(labels.getString("skip"), s.labelSkip);
            s.labelStopAlarm = nonEmpty(labels.getString("stopAlarm"), s.labelStopAlarm);
            s.labelPausedPrefix = nonEmpty(labels.getString("pausedPrefix"), s.labelPausedPrefix);
            s.labelRunningSubtitle = nonEmpty(labels.getString("runningSubtitle"), s.labelRunningSubtitle);
            s.labelFallbackTitle = nonEmpty(labels.getString("fallbackTitle"), s.labelFallbackTitle);
            s.labelFinishedTitle = nonEmpty(labels.getString("finishedTitle"), s.labelFinishedTitle);
            s.labelFinishedBody = nonEmpty(labels.getString("finishedBody"), s.labelFinishedBody);
            s.labelFinishedBodyWithExercise = nonEmpty(
                labels.getString("finishedBodyWithExercise"),
                s.labelFinishedBodyWithExercise
            );
        }

        RestTimerStore.saveState(context, s);
        ensureChannels(context);
        cancelNotification(context, NOTIFICATION_ID_FINISHED);
        cancelEndAlarm(context);
        scheduleEndAlarm(context, endsAt);

        // Only post the ongoing shade notification when the app is NOT in foreground (#11).
        if (!RestTimerNativePlugin.isInForeground()) {
            showOngoingNotification(context, s);
        } else {
            cancelNotification(context, NOTIFICATION_ID_ONGOING);
        }

        emitState(s, false);
        return s;
    }

    static RestTimerStore.State pause(Context context) {
        RestTimerStore.State s = RestTimerStore.loadRawState(context);
        if (!s.active) {
            return RestTimerStore.loadNormalizedState(context);
        }
        if (s.paused) {
            if (!RestTimerNativePlugin.isInForeground()) {
                showOngoingNotification(context, s);
            }
            return s;
        }

        long msLeft = s.endsAt - System.currentTimeMillis();
        if (msLeft <= 0L) {
            return cancel(context, true);
        }

        s.paused = true;
        s.endsAt = 0L;
        s.remainingSeconds = (int) Math.max(1L, (msLeft + 999L) / 1000L);
        if (s.totalSeconds < s.remainingSeconds) {
            s.totalSeconds = s.remainingSeconds;
        }

        RestTimerStore.saveState(context, s);
        cancelEndAlarm(context);
        if (!RestTimerNativePlugin.isInForeground()) {
            showOngoingNotification(context, s);
        }
        emitState(s, false);
        return s;
    }

    static RestTimerStore.State resume(Context context) {
        RestTimerStore.State s = RestTimerStore.loadRawState(context);
        if (!s.active) {
            return RestTimerStore.loadNormalizedState(context);
        }
        if (!s.paused) {
            return RestTimerStore.loadNormalizedState(context);
        }

        int remaining = Math.max(1, s.remainingSeconds);
        long endsAt = System.currentTimeMillis() + remaining * 1000L;

        s.paused = false;
        s.endsAt = endsAt;
        s.remainingSeconds = remaining;

        RestTimerStore.saveState(context, s);
        cancelEndAlarm(context);
        scheduleEndAlarm(context, endsAt);
        if (!RestTimerNativePlugin.isInForeground()) {
            showOngoingNotification(context, s);
        }
        emitState(s, false);
        return s;
    }

    static RestTimerStore.State addSeconds(Context context, int delta) {
        RestTimerStore.State s = RestTimerStore.loadRawState(context);
        if (!s.active) {
            return RestTimerStore.loadNormalizedState(context);
        }

        int currentRemaining;
        if (s.paused) {
            currentRemaining = s.remainingSeconds;
        } else {
            long msLeft = s.endsAt - System.currentTimeMillis();
            if (msLeft <= 0L) {
                return cancel(context, true);
            }
            currentRemaining = (int) Math.max(1L, (msLeft + 999L) / 1000L);
        }

        int nextRemaining = Math.max(0, Math.min(600, currentRemaining + delta));
        if (nextRemaining == 0) {
            return cancel(context, true);
        }

        s.remainingSeconds = nextRemaining;
        if (nextRemaining > s.totalSeconds) {
            s.totalSeconds = nextRemaining;
        }

        if (!s.paused) {
            long endsAt = System.currentTimeMillis() + nextRemaining * 1000L;
            s.endsAt = endsAt;
            RestTimerStore.saveState(context, s);
            cancelEndAlarm(context);
            scheduleEndAlarm(context, endsAt);
        } else {
            RestTimerStore.saveState(context, s);
        }

        if (!RestTimerNativePlugin.isInForeground()) {
            showOngoingNotification(context, s);
        }
        emitState(s, false);
        return s;
    }

    static RestTimerStore.State cancel(Context context, boolean emitEvent) {
        cancelEndAlarm(context);
        cancelNotification(context, NOTIFICATION_ID_ONGOING);
        cancelNotification(context, NOTIFICATION_ID_FINISHED);
        RestTimerStore.clearTimerState(context);
        RestTimerStore.State s = RestTimerStore.loadNormalizedState(context);
        if (emitEvent) {
            emitState(s, false);
        }
        return s;
    }

    static void dismissFinishedAlarm(Context context) {
        cancelNotification(context, NOTIFICATION_ID_FINISHED);
    }

    /**
     * Called when app enters foreground (#11 & #1):
     * Dismisses both ongoing shade timer and any ringing alarm notification immediately.
     */
    static void onAppForegrounded(Context context) {
        cancelNotification(context, NOTIFICATION_ID_ONGOING);
        cancelNotification(context, NOTIFICATION_ID_FINISHED);
    }

    /**
     * Called when app leaves foreground:
     * Shows the live cyberpunk countdown notification if a rest timer is still active.
     */
    static void onAppBackgrounded(Context context) {
        RestTimerStore.State state = RestTimerStore.loadNormalizedState(context);
        if (state.active) {
            showOngoingNotification(context, state);
        }
    }

    static void onAlarmFired(Context context) {
        RestTimerStore.State s = RestTimerStore.loadRawState(context);
        if (!s.active || s.paused) {
            return;
        }

        long now = System.currentTimeMillis();
        if (now + 400L < s.endsAt) {
            scheduleEndAlarm(context, s.endsAt);
            return;
        }

        RestTimerStore.clearTimerState(context);
        cancelNotification(context, NOTIFICATION_ID_ONGOING);

        boolean foregroundInteractive = isAppForegroundAndInteractive(context);
        if (!foregroundInteractive) {
            PowerManager pm = (PowerManager) context.getSystemService(Context.POWER_SERVICE);
            PowerManager.WakeLock wakeLock = null;
            try {
                if (pm != null) {
                    wakeLock = pm.newWakeLock(
                        PowerManager.PARTIAL_WAKE_LOCK,
                        "fittracker:rest_timer_alarm"
                    );
                    wakeLock.acquire(3000L);
                }
                showFinishedNotification(context, s);
            } finally {
                if (wakeLock != null && wakeLock.isHeld()) {
                    try {
                        wakeLock.release();
                    } catch (RuntimeException ignored) {
                        // Ignore already-released wake lock
                    }
                }
            }
            // Do NOT emit completed=true when backgrounded so WebView never plays a delayed beep on reopen (#1).
            RestTimerStore.State cleared = RestTimerStore.loadNormalizedState(context);
            emitState(cleared, false);
        } else {
            RestTimerStore.State cleared = RestTimerStore.loadNormalizedState(context);
            emitState(cleared, true);
        }
    }

    static void ensureChannels(Context context) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) {
            return;
        }
        NotificationManager nm = context.getSystemService(NotificationManager.class);
        if (nm == null) {
            return;
        }

        nm.deleteNotificationChannel(LEGACY_CHANNEL_ONGOING);
        nm.deleteNotificationChannel(LEGACY_CHANNEL_FINISHED);
        nm.deleteNotificationChannel(LEGACY_CHANNEL_FINISHED_V2);

        if (nm.getNotificationChannel(CHANNEL_ONGOING) == null) {
            NotificationChannel ongoing = new NotificationChannel(
                CHANNEL_ONGOING,
                "Timer recupero attivo",
                NotificationManager.IMPORTANCE_DEFAULT
            );
            ongoing.setDescription("Conto alla rovescia del recupero tra le serie");
            ongoing.setSound(null, null);
            ongoing.enableVibration(false);
            ongoing.setShowBadge(false);
            ongoing.setLockscreenVisibility(Notification.VISIBILITY_PUBLIC);
            nm.createNotificationChannel(ongoing);
        }

        if (nm.getNotificationChannel(CHANNEL_FINISHED) == null) {
            NotificationChannel finished = new NotificationChannel(
                CHANNEL_FINISHED,
                "Sveglia fine recupero",
                NotificationManager.IMPORTANCE_HIGH
            );
            finished.setDescription("Avviso sonoro tipo sveglia al termine del recupero");
            Uri soundUri = RingtoneManager.getDefaultUri(RingtoneManager.TYPE_ALARM);
            if (soundUri == null) {
                soundUri = RingtoneManager.getDefaultUri(RingtoneManager.TYPE_RINGTONE);
            }
            if (soundUri == null) {
                soundUri = RingtoneManager.getDefaultUri(RingtoneManager.TYPE_NOTIFICATION);
            }
            AudioAttributes audioAttrs = new AudioAttributes.Builder()
                .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
                .setUsage(AudioAttributes.USAGE_ALARM)
                .build();
            finished.setSound(soundUri, audioAttrs);
            finished.enableVibration(true);
            finished.setVibrationPattern(new long[] { 0L, 500L, 250L, 500L, 250L, 500L });
            finished.enableLights(true);
            finished.setLightColor(0xFF06B6D4);
            finished.setBypassDnd(false);
            finished.setLockscreenVisibility(Notification.VISIBILITY_PUBLIC);
            nm.createNotificationChannel(finished);
        }
    }

    static void showOngoingNotification(Context context, RestTimerStore.State state) {
        if (!canPostNotifications(context)) {
            return;
        }
        ensureChannels(context);
        NotificationManager nm = context.getSystemService(NotificationManager.class);
        if (nm == null) {
            return;
        }

        String title =
            state.exerciseName != null && !state.exerciseName.trim().isEmpty()
                ? state.exerciseName.trim()
                : state.labelFallbackTitle;

        RemoteViews collapsed = buildTimerRemoteViews(
            context,
            state,
            title,
            R.layout.notification_rest_timer_collapsed,
            false
        );
        RemoteViews expanded = buildTimerRemoteViews(
            context,
            state,
            title,
            R.layout.notification_rest_timer_expanded,
            true
        );

        String fallbackBody = !state.paused
            ? state.labelRunningSubtitle
            : state.labelPausedPrefix + " " + formatMinutesSeconds(state.remainingSeconds);

        Notification.Builder builder = new Notification.Builder(context, CHANNEL_ONGOING)
            .setSmallIcon(R.drawable.ic_stat_lf)
            .setColor(0xFF06B6D4)
            .setContentTitle(title)
            .setContentText(fallbackBody)
            .setStyle(new Notification.DecoratedCustomViewStyle())
            .setCustomContentView(collapsed)
            .setCustomBigContentView(expanded)
            .setOngoing(true)
            .setOnlyAlertOnce(true)
            .setVisibility(Notification.VISIBILITY_PUBLIC)
            .setCategory(Notification.CATEGORY_STOPWATCH)
            .setContentIntent(
                buildOpenWorkoutPendingIntent(
                    context,
                    state.workoutId,
                    state.exerciseId,
                    REQ_OPEN_ONGOING
                )
            );

        try {
            nm.notify(NOTIFICATION_ID_ONGOING, builder.build());
        } catch (SecurityException ignored) {
            // Permission may have been revoked in system settings
        }
    }

    private static RemoteViews buildTimerRemoteViews(
        Context context,
        RestTimerStore.State state,
        String title,
        int layoutResId,
        boolean expanded
    ) {
        RemoteViews views = new RemoteViews(context.getPackageName(), layoutResId);
        views.setTextViewText(R.id.notif_exercise_title, title);

        if (!state.paused) {
            long remainingMs = Math.max(0L, state.endsAt - System.currentTimeMillis());
            long chronometerBase = SystemClock.elapsedRealtime() + remainingMs;
            views.setViewVisibility(R.id.notif_chronometer, View.VISIBLE);
            views.setViewVisibility(R.id.notif_paused_time, View.GONE);
            views.setChronometer(R.id.notif_chronometer, chronometerBase, null, true);
            views.setChronometerCountDown(R.id.notif_chronometer, true);

            views.setTextViewText(R.id.notif_status_badge, state.labelRunningSubtitle);
            views.setTextColor(R.id.notif_status_badge, 0xFF22D3EE);

            views.setInt(
                R.id.notif_btn_pause_resume,
                "setBackgroundResource",
                R.drawable.bg_notif_btn_hud
            );
            views.setImageViewResource(R.id.notif_btn_pause_resume_icon, R.drawable.ic_notif_pause);
            views.setOnClickPendingIntent(
                R.id.notif_btn_pause_resume,
                buildReceiverPendingIntent(context, ACTION_PAUSE, REQ_PAUSE)
            );
            if (expanded) {
                views.setTextViewText(R.id.notif_label_pause_resume, state.labelPause);
            }
        } else {
            String formatted = formatMinutesSeconds(state.remainingSeconds);
            views.setChronometer(
                R.id.notif_chronometer,
                SystemClock.elapsedRealtime(),
                null,
                false
            );
            views.setViewVisibility(R.id.notif_chronometer, View.GONE);
            views.setViewVisibility(R.id.notif_paused_time, View.VISIBLE);
            views.setTextViewText(R.id.notif_paused_time, formatted);

            views.setTextViewText(R.id.notif_status_badge, state.labelPausedPrefix);
            views.setTextColor(R.id.notif_status_badge, 0xFFF59E0B);

            views.setInt(
                R.id.notif_btn_pause_resume,
                "setBackgroundResource",
                R.drawable.bg_notif_btn_paused
            );
            views.setImageViewResource(R.id.notif_btn_pause_resume_icon, R.drawable.ic_notif_play);
            views.setOnClickPendingIntent(
                R.id.notif_btn_pause_resume,
                buildReceiverPendingIntent(context, ACTION_RESUME, REQ_RESUME)
            );
            if (expanded) {
                views.setTextViewText(R.id.notif_label_pause_resume, state.labelResume);
            }
        }

        views.setOnClickPendingIntent(
            R.id.notif_btn_add15,
            buildReceiverPendingIntent(context, ACTION_ADD_15, REQ_ADD_15)
        );
        views.setOnClickPendingIntent(
            R.id.notif_btn_skip,
            buildReceiverPendingIntent(context, ACTION_SKIP, REQ_SKIP)
        );

        if (expanded) {
            views.setTextViewText(R.id.notif_label_add15, state.labelAdd15);
            views.setTextViewText(R.id.notif_label_skip, state.labelSkip);
        }

        return views;
    }

    private static void showFinishedNotification(Context context, RestTimerStore.State state) {
        if (!canPostNotifications(context)) {
            return;
        }
        ensureChannels(context);
        NotificationManager nm = context.getSystemService(NotificationManager.class);
        if (nm == null) {
            return;
        }

        String exercise = state.exerciseName != null ? state.exerciseName.trim() : "";
        String body = !exercise.isEmpty()
            ? String.format(Locale.getDefault(), state.labelFinishedBodyWithExercise, exercise)
            : state.labelFinishedBody;

        PendingIntent openIntent = buildOpenWorkoutPendingIntent(
            context,
            state.workoutId,
            state.exerciseId,
            REQ_OPEN_FINISHED
        );
        PendingIntent dismissIntent = buildReceiverPendingIntent(
            context,
            ACTION_DISMISS_ALARM,
            REQ_DISMISS_ALARM
        );

        Notification.Action stopAction = new Notification.Action.Builder(
            R.drawable.ic_notif_skip,
            state.labelStopAlarm,
            dismissIntent
        ).build();

        Notification.Builder builder = new Notification.Builder(context, CHANNEL_FINISHED)
            .setSmallIcon(R.drawable.ic_stat_lf)
            .setColor(0xFFF59E0B)
            .setContentTitle(state.labelFinishedTitle)
            .setContentText(body)
            .setAutoCancel(true)
            .setOnlyAlertOnce(false)
            .setVisibility(Notification.VISIBILITY_PUBLIC)
            .setCategory(Notification.CATEGORY_ALARM)
            .setContentIntent(openIntent)
            .setFullScreenIntent(openIntent, true)
            .addAction(stopAction);

        Notification notification = builder.build();
        notification.flags |= Notification.FLAG_INSISTENT;

        try {
            nm.notify(NOTIFICATION_ID_FINISHED, notification);
        } catch (SecurityException ignored) {
            // Permission may have been revoked in system settings
        }
    }

    static void scheduleEndAlarm(Context context, long endsAtMs) {
        AlarmManager alarmManager = (AlarmManager) context.getSystemService(Context.ALARM_SERVICE);
        if (alarmManager == null) {
            return;
        }

        PendingIntent pi = buildAlarmPendingIntent(context);
        boolean canExact =
            Build.VERSION.SDK_INT < Build.VERSION_CODES.S || alarmManager.canScheduleExactAlarms();
        try {
            if (canExact) {
                alarmManager.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, endsAtMs, pi);
            } else {
                alarmManager.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, endsAtMs, pi);
            }
        } catch (SecurityException secEx) {
            alarmManager.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, endsAtMs, pi);
        }
    }

    static void cancelEndAlarm(Context context) {
        AlarmManager alarmManager = (AlarmManager) context.getSystemService(Context.ALARM_SERVICE);
        if (alarmManager == null) {
            return;
        }
        Intent intent = new Intent(context, RestTimerActionReceiver.class);
        intent.setAction(ACTION_ALARM_FIRED);
        PendingIntent existing = PendingIntent.getBroadcast(
            context,
            REQ_ALARM,
            intent,
            PendingIntent.FLAG_NO_CREATE | PendingIntent.FLAG_IMMUTABLE
        );
        if (existing != null) {
            alarmManager.cancel(existing);
            existing.cancel();
        }
    }

    static void cancelNotification(Context context, int notificationId) {
        NotificationManager nm = context.getSystemService(NotificationManager.class);
        if (nm != null) {
            nm.cancel(notificationId);
        }
    }

    private static PendingIntent buildReceiverPendingIntent(
        Context context,
        String action,
        int requestCode
    ) {
        Intent intent = new Intent(context, RestTimerActionReceiver.class);
        intent.setAction(action);
        return PendingIntent.getBroadcast(
            context,
            requestCode,
            intent,
            PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
        );
    }

    private static PendingIntent buildAlarmPendingIntent(Context context) {
        Intent intent = new Intent(context, RestTimerActionReceiver.class);
        intent.setAction(ACTION_ALARM_FIRED);
        return PendingIntent.getBroadcast(
            context,
            REQ_ALARM,
            intent,
            PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
        );
    }

    private static PendingIntent buildOpenWorkoutPendingIntent(
        Context context,
        String workoutId,
        String exerciseId,
        int requestCode
    ) {
        Intent intent = new Intent(context, MainActivity.class);
        intent.setAction(ACTION_OPEN_WORKOUT);
        intent.addFlags(
            Intent.FLAG_ACTIVITY_NEW_TASK
                | Intent.FLAG_ACTIVITY_SINGLE_TOP
                | Intent.FLAG_ACTIVITY_CLEAR_TOP
        );
        if (workoutId != null && !workoutId.trim().isEmpty()) {
            intent.putExtra(EXTRA_WORKOUT_ID, workoutId.trim());
        }
        if (exerciseId != null && !exerciseId.trim().isEmpty()) {
            intent.putExtra(EXTRA_EXERCISE_ID, exerciseId.trim());
        }
        return PendingIntent.getActivity(
            context,
            requestCode,
            intent,
            PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
        );
    }

    static boolean canPostNotifications(Context context) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            if (
                ContextCompat.checkSelfPermission(context, android.Manifest.permission.POST_NOTIFICATIONS)
                    != PackageManager.PERMISSION_GRANTED
            ) {
                return false;
            }
        }
        return NotificationManagerCompat.from(context).areNotificationsEnabled();
    }

    private static boolean isAppForegroundAndInteractive(Context context) {
        if (!RestTimerNativePlugin.isInForeground()) {
            return false;
        }
        PowerManager pm = (PowerManager) context.getSystemService(Context.POWER_SERVICE);
        return pm == null || pm.isInteractive();
    }

    private static void emitState(RestTimerStore.State state, boolean completed) {
        RestTimerNativePlugin.emitStateChanged(state.toJSObject(completed));
    }

    private static String formatMinutesSeconds(int totalSeconds) {
        int clamped = Math.max(0, totalSeconds);
        int mins = clamped / 60;
        int secs = clamped % 60;
        return String.format(Locale.US, "%d:%02d", mins, secs);
    }

    private static String nonEmpty(String candidate, String fallback) {
        if (candidate == null || candidate.trim().isEmpty()) {
            return fallback;
        }
        return candidate.trim();
    }
}
