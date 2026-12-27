package com.lucaferro.fittracker;

import android.app.Notification;
import android.app.NotificationManager;
import android.app.Service;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.content.pm.ServiceInfo;
import android.os.Build;
import android.os.Handler;
import android.os.IBinder;
import android.os.Looper;
import android.os.PowerManager;
import androidx.core.content.ContextCompat;

/**
 * Lightweight Foreground Service backing the ongoing rest-timer notification (Issue #6).
 * - Attaches FLAG_FOREGROUND_SERVICE so Samsung Freecess does not freeze background updates.
 * - On API < 37, updates the bold MM:SS contentTitle every second only while the screen is on.
 * - Pauses ticks while the screen is off and refreshes immediately on ACTION_SCREEN_ON.
 * - On API 37+, MetricStyle ticks natively inside SystemUI so we only schedule the 5s color switch.
 */
public class RestTimerLiveService extends Service {

    static final String ACTION_START_OR_UPDATE = "com.lucaferro.fittracker.ACTION_LIVE_TIMER_UPDATE";
    static final String ACTION_STOP = "com.lucaferro.fittracker.ACTION_LIVE_TIMER_STOP";

    private static volatile boolean running = false;

    private final Handler handler = new Handler(Looper.getMainLooper());
    private Runnable tickRunnable;
    private BroadcastReceiver screenOnReceiver;

    static boolean startOrUpdate(Context context) {
        if (context == null) {
            return false;
        }
        Intent intent = new Intent(context, RestTimerLiveService.class);
        intent.setAction(ACTION_START_OR_UPDATE);
        try {
            ContextCompat.startForegroundService(context, intent);
            return true;
        } catch (RuntimeException ex) {
            return false;
        }
    }

    static void stop(Context context) {
        if (context == null) {
            return;
        }
        NotificationManager nm = context.getSystemService(NotificationManager.class);
        if (nm != null) {
            nm.cancel(RestTimerController.NOTIFICATION_ID_ONGOING);
        }
        if (running) {
            try {
                context.stopService(new Intent(context, RestTimerLiveService.class));
            } catch (RuntimeException ignored) {
                // Ignore if service already stopped
            }
            running = false;
        }
    }

    @Override
    public IBinder onBind(Intent intent) {
        return null;
    }

    @Override
    public void onCreate() {
        super.onCreate();
        screenOnReceiver = new BroadcastReceiver() {
            @Override
            public void onReceive(Context context, Intent intent) {
                if (!Intent.ACTION_SCREEN_ON.equals(intent != null ? intent.getAction() : null)) {
                    return;
                }
                if (RestTimerNativePlugin.isInForeground()) {
                    stopForegroundAndSelf();
                    return;
                }
                RestTimerStore.State state = RestTimerStore.loadNormalizedState(RestTimerLiveService.this);
                if (!state.active) {
                    stopForegroundAndSelf();
                    return;
                }
                if (!state.paused && state.endsAt <= System.currentTimeMillis()) {
                    RestTimerController.onAlarmFired(RestTimerLiveService.this);
                    stopForegroundAndSelf();
                    return;
                }
                refreshNotification(state);
                scheduleNextTick(state);
            }
        };
        IntentFilter filter = new IntentFilter(Intent.ACTION_SCREEN_ON);
        ContextCompat.registerReceiver(this, screenOnReceiver, filter, ContextCompat.RECEIVER_NOT_EXPORTED);
    }

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        String action = intent != null ? intent.getAction() : ACTION_START_OR_UPDATE;
        RestTimerController.ensureChannels(this);
        RestTimerStore.State state = RestTimerStore.loadNormalizedState(this);

        // Always call startForeground() first to prevent ForegroundServiceDidNotStartInTimeException.
        Notification notification = state.active
            ? RestTimerController.buildOngoingNotification(this, state)
            : RestTimerController.buildMinimalSilentNotification(this);

        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.UPSIDE_DOWN_CAKE) {
                startForeground(
                    RestTimerController.NOTIFICATION_ID_ONGOING,
                    notification,
                    ServiceInfo.FOREGROUND_SERVICE_TYPE_SPECIAL_USE
                );
            } else {
                startForeground(RestTimerController.NOTIFICATION_ID_ONGOING, notification);
            }
            running = true;
        } catch (RuntimeException ex) {
            running = false;
            stopSelf();
            return START_NOT_STICKY;
        }

        if (ACTION_STOP.equals(action) || !state.active || RestTimerNativePlugin.isInForeground()) {
            stopForegroundAndSelf();
            return START_NOT_STICKY;
        }

        if (!state.paused && state.endsAt <= System.currentTimeMillis()) {
            RestTimerController.onAlarmFired(this);
            stopForegroundAndSelf();
            return START_NOT_STICKY;
        }

        scheduleNextTick(state);
        return START_NOT_STICKY;
    }

    @Override
    public void onDestroy() {
        stopTicking();
        if (screenOnReceiver != null) {
            try {
                unregisterReceiver(screenOnReceiver);
            } catch (IllegalArgumentException ignored) {
                // Already unregistered
            }
            screenOnReceiver = null;
        }
        running = false;
        super.onDestroy();
    }

    private void refreshNotification(RestTimerStore.State state) {
        if (!RestTimerController.canPostNotifications(this)) {
            return;
        }
        NotificationManager nm = getSystemService(NotificationManager.class);
        if (nm == null) {
            return;
        }
        try {
            nm.notify(
                RestTimerController.NOTIFICATION_ID_ONGOING,
                RestTimerController.buildOngoingNotification(this, state)
            );
        } catch (SecurityException ignored) {
            // Permission may have been revoked in settings
        }
    }

    private void scheduleNextTick(RestTimerStore.State state) {
        stopTicking();
        if (state.paused || RestTimerNativePlugin.isInForeground()) {
            return;
        }
        long remMs = state.endsAt - System.currentTimeMillis();
        if (remMs <= 0L) {
            RestTimerController.onAlarmFired(this);
            stopForegroundAndSelf();
            return;
        }

        long delayMs;
        if (Build.VERSION.SDK_INT >= 37) {
            // MetricStyle ticks natively inside SystemUI; only wake once at 5s remaining for cyan -> amber switch.
            if (remMs <= 5_000L) {
                return;
            }
            delayMs = Math.max(250L, remMs - 5_000L);
        } else {
            PowerManager pm = (PowerManager) getSystemService(Context.POWER_SERVICE);
            if (pm != null && !pm.isInteractive()) {
                // Pause updates while screen is off; ACTION_SCREEN_ON will resume immediately.
                return;
            }
            delayMs = Math.max(200L, (remMs % 1000L) + 25L);
        }

        tickRunnable = () -> {
            tickRunnable = null;
            if (RestTimerNativePlugin.isInForeground()) {
                stopForegroundAndSelf();
                return;
            }
            RestTimerStore.State current = RestTimerStore.loadNormalizedState(RestTimerLiveService.this);
            if (!current.active) {
                stopForegroundAndSelf();
                return;
            }
            if (current.paused) {
                refreshNotification(current);
                return;
            }
            long currentRemMs = current.endsAt - System.currentTimeMillis();
            if (currentRemMs <= 0L) {
                RestTimerController.onAlarmFired(RestTimerLiveService.this);
                stopForegroundAndSelf();
                return;
            }
            PowerManager pm = (PowerManager) getSystemService(Context.POWER_SERVICE);
            if (pm == null || pm.isInteractive()) {
                refreshNotification(current);
                scheduleNextTick(current);
            }
        };
        handler.postDelayed(tickRunnable, delayMs);
    }

    private void stopTicking() {
        if (tickRunnable != null) {
            handler.removeCallbacks(tickRunnable);
            tickRunnable = null;
        }
    }

    private void stopForegroundAndSelf() {
        stopTicking();
        running = false;
        try {
            stopForeground(STOP_FOREGROUND_REMOVE);
        } catch (RuntimeException ignored) {
            // Ignore if not in foreground
        }
        stopSelf();
    }
}
