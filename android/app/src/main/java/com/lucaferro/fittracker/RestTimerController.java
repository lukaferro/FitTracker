package com.lucaferro.fittracker;

import android.app.AlarmManager;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.os.Build;
import android.os.Bundle;
import android.os.PowerManager;
import androidx.core.app.NotificationManagerCompat;
import androidx.core.content.ContextCompat;
import com.getcapacitor.JSObject;
import java.time.Duration;
import java.time.Instant;
import java.util.Locale;

final class RestTimerController {

    static final String CHANNEL_ONGOING = "fittracker_rest_timer_live_v4";
    static final String CHANNEL_FINISHED = "fittracker_rest_timer_alarm_v4";
    private static final String LEGACY_CHANNEL_ONGOING = "fittracker_rest_timer_ongoing";
    private static final String LEGACY_CHANNEL_ONGOING_V2 = "fittracker_rest_timer_ongoing_v2";
    private static final String LEGACY_CHANNEL_ONGOING_V3 = "fittracker_rest_timer_live_v3";
    private static final String LEGACY_CHANNEL_FINISHED = "fittracker_rest_timer_finished";
    private static final String LEGACY_CHANNEL_FINISHED_V2 = "fittracker_rest_timer_finished_v2";
    private static final String LEGACY_CHANNEL_FINISHED_V3 = "fittracker_rest_timer_alarm_v3";

    static final int NOTIFICATION_ID_ONGOING = 2001;
    static final int NOTIFICATION_ID_FINISHED = 2002;

    static final String ACTION_PAUSE = "com.lucaferro.fittracker.REST_TIMER_PAUSE";
    static final String ACTION_RESUME = "com.lucaferro.fittracker.REST_TIMER_RESUME";
    static final String ACTION_ADD_15 = "com.lucaferro.fittracker.REST_TIMER_ADD_15";
    static final String ACTION_SKIP = "com.lucaferro.fittracker.REST_TIMER_SKIP";
    static final String ACTION_DISMISS_ALARM = "com.lucaferro.fittracker.REST_TIMER_DISMISS_ALARM";
    static final String ACTION_START_NEXT_SET = "com.lucaferro.fittracker.REST_TIMER_START_NEXT_SET";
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
    private static final int REQ_ALARM_SHOW = 2109;

    private RestTimerController() {}

    static RestTimerStore.State start(
        Context context,
        int seconds,
        String exerciseName,
        String workoutId,
        String exerciseId,
        String setInfo,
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
        s.overtime = false;
        s.completedAt = 0L;
        s.capturedActualRestSeconds = 0;
        s.capturedExtraRestSeconds = 0;
        s.capturedTargetRestSeconds = 0;
        s.capturedExerciseId = "";
        s.exerciseName = exerciseName != null ? exerciseName.trim() : "";
        s.setInfo = setInfo != null ? setInfo.trim() : "";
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
        RestTimerAlarmService.stopAlarm(context);
        cancelEndAlarm(context);
        scheduleEndAlarm(context, endsAt);

        // Only post the ongoing Live Update notification when the app is NOT in foreground (#11).
        if (!RestTimerNativePlugin.isInForeground()) {
            showOngoingNotification(context, s);
        } else {
            RestTimerLiveService.stop(context);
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
        RestTimerLiveService.stop(context);
        cancelNotification(context, NOTIFICATION_ID_ONGOING);
        RestTimerAlarmService.stopAlarm(context);
        RestTimerStore.clearTimerState(context);
        RestTimerStore.State s = RestTimerStore.loadNormalizedState(context);
        if (emitEvent) {
            emitState(s, false);
        }
        return s;
    }

    static void dismissFinishedAlarm(Context context) {
        RestTimerAlarmService.stopAlarm(context);
        RestTimerStore.State state = RestTimerStore.loadNormalizedState(context);
        emitState(state, false);
    }

    static RestTimerStore.State confirmStartNextSet(Context context) {
        RestTimerStore.State s = RestTimerStore.loadRawState(context);
        long now = System.currentTimeMillis();
        int target = Math.max(0, s.totalSeconds);
        int extra = 0;
        if (s.overtime && s.completedAt > 0L) {
            extra = (int) Math.max(0L, (now - s.completedAt) / 1000L);
        }
        int actual = Math.max(0, target + extra);

        s.capturedTargetRestSeconds = target;
        s.capturedExtraRestSeconds = extra;
        s.capturedActualRestSeconds = actual;
        s.capturedExerciseId = s.exerciseId != null ? s.exerciseId : "";
        s.active = false;
        s.paused = false;
        s.endsAt = 0L;
        s.remainingSeconds = 0;
        s.totalSeconds = 0;
        s.overtime = false;
        s.completedAt = 0L;
        RestTimerStore.saveState(context, s);

        cancelEndAlarm(context);
        RestTimerLiveService.stop(context);
        cancelNotification(context, NOTIFICATION_ID_ONGOING);
        RestTimerAlarmService.stopAlarm(context);

        emitState(s, false);
        return s;
    }

    /**
     * Called when app enters foreground (#11 & #1):
     * Dismisses both ongoing Live Update timer and any ringing foreground alarm service immediately.
     */
    static void onAppForegrounded(Context context) {
        RestTimerLiveService.stop(context);
        cancelNotification(context, NOTIFICATION_ID_ONGOING);
        RestTimerAlarmService.stopAlarm(context);
    }

    /**
     * Called when app leaves foreground:
     * Shows the native Samsung One UI Live Update notification if a rest timer is still active.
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

        s.overtime = true;
        s.completedAt = s.endsAt > 0L ? s.endsAt : now;
        s.active = false;
        s.paused = false;
        s.endsAt = 0L;
        s.remainingSeconds = 0;
        RestTimerStore.saveState(context, s);

        RestTimerLiveService.stop(context);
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
                    wakeLock.acquire(5000L);
                }
                ensureChannels(context);
                RestTimerAlarmService.startAlarm(context, s);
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
            emitState(s, false);
        } else {
            emitState(s, true);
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
        nm.deleteNotificationChannel(LEGACY_CHANNEL_ONGOING_V2);
        nm.deleteNotificationChannel(LEGACY_CHANNEL_ONGOING_V3);
        nm.deleteNotificationChannel(LEGACY_CHANNEL_FINISHED);
        nm.deleteNotificationChannel(LEGACY_CHANNEL_FINISHED_V2);
        nm.deleteNotificationChannel(LEGACY_CHANNEL_FINISHED_V3);

        if (nm.getNotificationChannel(CHANNEL_ONGOING) == null) {
            NotificationChannel ongoing = new NotificationChannel(
                CHANNEL_ONGOING,
                "Timer recupero attivo",
                NotificationManager.IMPORTANCE_DEFAULT
            );
            ongoing.setDescription("Notifica live di recupero con countdown in evidenza e comandi rapidi");
            ongoing.setSound(null, null);
            ongoing.enableVibration(false);
            ongoing.setShowBadge(false);
            ongoing.setLockscreenVisibility(Notification.VISIBILITY_PUBLIC);
            nm.createNotificationChannel(ongoing);
        }

        RestTimerAlarmService.ensureSilentAlarmChannel(context);
    }

    static Notification buildMinimalSilentNotification(Context context) {
        ensureChannels(context);
        return new Notification.Builder(context, CHANNEL_ONGOING)
            .setSmallIcon(R.drawable.ic_stat_dumbbell)
            .setContentTitle("FitTracker")
            .setOngoing(true)
            .setOnlyAlertOnce(true)
            .setCategory(Notification.CATEGORY_STOPWATCH)
            .setVisibility(Notification.VISIBILITY_PUBLIC)
            .build();
    }

    /**
     * Native Samsung One UI Live Updates notification (Issue #6):
     * - NO RemoteViews (`setCustomContentView` / `setCustomBigContentView`)
     * - NO `ProgressStyle` / `setProgress` (removes the detached empty track line)
     * - NO `setColorized(true)`
     * - On API 37+: uses `Notification.MetricStyle` + `TimeDifference` for jumbo native countdown digits.
     * - On API <= 36: places padded `MM:SS` in `contentTitle` / `BigTextStyle` + system chronometer for live pill/Now Bar.
     */
    static Notification buildOngoingNotification(Context context, RestTimerStore.State state) {
        ensureChannels(context);

        String baseName =
            state.exerciseName != null && !state.exerciseName.trim().isEmpty()
                ? state.exerciseName.trim()
                : state.labelFallbackTitle;
        String exerciseSubtitle =
            state.setInfo != null && !state.setInfo.trim().isEmpty()
                ? baseName + " · " + state.setInfo.trim()
                : baseName;

        long remMs = state.paused
            ? Math.max(0L, state.remainingSeconds * 1000L)
            : Math.max(0L, state.endsAt - System.currentTimeMillis());
        int remSecs = state.paused
            ? Math.max(0, state.remainingSeconds)
            : (int) Math.max(0L, (remMs + 999L) / 1000L);

        String formattedCountdown = formatMinutesSecondsPadded(remSecs);
        String shortChipTime = formatMinutesSeconds(remSecs);
        int accentColor = (state.paused || remMs <= 5_000L) ? 0xFFF59E0B : 0xFF22D3EE;

        Notification.Builder builder = new Notification.Builder(context, CHANNEL_ONGOING)
            .setSmallIcon(R.drawable.ic_stat_dumbbell)
            .setColor(accentColor)
            .setOngoing(true)
            .setOnlyAlertOnce(true)
            .setVisibility(Notification.VISIBILITY_PUBLIC)
            .setCategory(Notification.CATEGORY_STOPWATCH)
            .setContentIntent(buildOpenWorkoutPendingIntent(context, state));

        if (!state.paused && state.endsAt > 0L) {
            builder
                .setWhen(state.endsAt)
                .setShowWhen(true)
                .setUsesChronometer(true)
                .setChronometerCountDown(true);
        } else {
            builder
                .setShowWhen(false)
                .setUsesChronometer(false);
        }

        if (Build.VERSION.SDK_INT >= 36) {
            builder.setRequestPromotedOngoing(true);
            Bundle extras = new Bundle();
            extras.putBoolean("android.requestPromotedOngoing", true);
            builder.addExtras(extras);

            if (state.paused) {
                builder.setShortCriticalText(shortChipTime);
            }
        }

        if (Build.VERSION.SDK_INT >= 37) {
            builder.setContentTitle(exerciseSubtitle);
            builder.setContentText(!state.paused ? state.labelRunningSubtitle : state.labelPausedPrefix);

            Notification.Metric.TimeDifference timerMetric = !state.paused && state.endsAt > 0L
                ? Notification.Metric.TimeDifference.forTimer(
                    Instant.ofEpochMilli(state.endsAt),
                    Notification.Metric.TimeDifference.FORMAT_CHRONOMETER
                )
                : Notification.Metric.TimeDifference.forPausedTimer(
                    Duration.ofSeconds(remSecs),
                    Notification.Metric.TimeDifference.FORMAT_CHRONOMETER
                );

            String metricLabel = truncateLabel(
                !state.paused ? state.labelFallbackTitle : state.labelPausedPrefix,
                10
            );
            Notification.MetricStyle metricStyle = new Notification.MetricStyle()
                .addMetric(new Notification.Metric(timerMetric, metricLabel))
                .setCriticalMetric(0);
            builder.setStyle(metricStyle);
        } else {
            String heroTitle = !state.paused
                ? formattedCountdown
                : formattedCountdown + " · " + state.labelPausedPrefix;
            builder.setContentTitle(heroTitle);
            builder.setContentText(exerciseSubtitle);
            builder.setStyle(
                new Notification.BigTextStyle()
                    .setBigContentTitle(heroTitle)
                    .bigText(exerciseSubtitle)
            );

            if (Build.VERSION.SDK_INT < 36) {
                Bundle samsungExtras = new Bundle();
                samsungExtras.putInt("android.ongoingActivityNoti.style", 1);
                samsungExtras.putString("android.ongoingActivityNoti.primaryInfo", heroTitle);
                samsungExtras.putString("android.ongoingActivityNoti.secondaryInfo", exerciseSubtitle);
                samsungExtras.putString("android.ongoingActivityNoti.chipExpandedText", shortChipTime);
                builder.addExtras(samsungExtras);
            }
        }

        // Native quick actions: Pause/Resume, +15s, Skip
        if (!state.paused) {
            builder.addAction(
                new Notification.Action.Builder(
                    R.drawable.ic_notif_pause,
                    state.labelPause,
                    buildReceiverPendingIntent(context, ACTION_PAUSE, REQ_PAUSE)
                ).build()
            );
        } else {
            builder.addAction(
                new Notification.Action.Builder(
                    R.drawable.ic_notif_play,
                    state.labelResume,
                    buildReceiverPendingIntent(context, ACTION_RESUME, REQ_RESUME)
                ).build()
            );
        }
        builder.addAction(
            new Notification.Action.Builder(
                R.drawable.ic_notif_plus15,
                state.labelAdd15,
                buildReceiverPendingIntent(context, ACTION_ADD_15, REQ_ADD_15)
            ).build()
        );
        builder.addAction(
            new Notification.Action.Builder(
                R.drawable.ic_notif_skip,
                state.labelSkip,
                buildReceiverPendingIntent(context, ACTION_SKIP, REQ_SKIP)
            ).build()
        );

        return builder.build();
    }

    static void showOngoingNotification(Context context, RestTimerStore.State state) {
        if (!canPostNotifications(context)) {
            return;
        }
        if (!state.paused && state.endsAt <= System.currentTimeMillis()) {
            onAlarmFired(context);
            return;
        }
        ensureChannels(context);

        if (!RestTimerLiveService.startOrUpdate(context)) {
            NotificationManager nm = context.getSystemService(NotificationManager.class);
            if (nm == null) {
                return;
            }
            try {
                nm.notify(NOTIFICATION_ID_ONGOING, buildOngoingNotification(context, state));
            } catch (SecurityException ignored) {
                // Permission may have been revoked in system settings
            }
        }
    }

    static void scheduleEndAlarm(Context context, long endsAtMs) {
        AlarmManager alarmManager = (AlarmManager) context.getSystemService(Context.ALARM_SERVICE);
        if (alarmManager == null) {
            return;
        }

        PendingIntent pi = buildAlarmPendingIntent(context);
        PendingIntent showPi = buildAlarmShowPendingIntent(context);
        try {
            alarmManager.setAlarmClock(
                new AlarmManager.AlarmClockInfo(endsAtMs, showPi),
                pi
            );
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
        RestTimerStore.State state
    ) {
        Intent intent = new Intent(context, MainActivity.class);
        intent.setAction(ACTION_OPEN_WORKOUT);
        intent.addFlags(
            Intent.FLAG_ACTIVITY_NEW_TASK
                | Intent.FLAG_ACTIVITY_SINGLE_TOP
                | Intent.FLAG_ACTIVITY_CLEAR_TOP
        );
        if (state != null) {
            if (state.workoutId != null && !state.workoutId.trim().isEmpty()) {
                intent.putExtra(EXTRA_WORKOUT_ID, state.workoutId.trim());
            }
            if (state.exerciseId != null && !state.exerciseId.trim().isEmpty()) {
                intent.putExtra(EXTRA_EXERCISE_ID, state.exerciseId.trim());
            }
        }
        return PendingIntent.getActivity(
            context,
            REQ_OPEN_ONGOING,
            intent,
            PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
        );
    }

    private static PendingIntent buildAlarmShowPendingIntent(Context context) {
        Intent intent = new Intent(context, MainActivity.class);
        intent.setAction(ACTION_OPEN_WORKOUT);
        intent.addFlags(
            Intent.FLAG_ACTIVITY_NEW_TASK
                | Intent.FLAG_ACTIVITY_SINGLE_TOP
                | Intent.FLAG_ACTIVITY_CLEAR_TOP
        );
        return PendingIntent.getActivity(
            context,
            REQ_ALARM_SHOW,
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

    private static String formatMinutesSecondsPadded(int totalSeconds) {
        int clamped = Math.max(0, totalSeconds);
        int mins = clamped / 60;
        int secs = clamped % 60;
        return String.format(Locale.US, "%02d:%02d", mins, secs);
    }

    private static String truncateLabel(String value, int maxLen) {
        if (value == null) {
            return "";
        }
        String trimmed = value.trim();
        return trimmed.length() <= maxLen ? trimmed : trimmed.substring(0, maxLen);
    }

    private static String nonEmpty(String candidate, String fallback) {
        if (candidate == null || candidate.trim().isEmpty()) {
            return fallback;
        }
        return candidate.trim();
    }
}
