package com.lucaferro.fittracker;

import android.Manifest;
import android.app.AlarmManager;
import android.app.NotificationManager;
import android.content.Context;
import android.content.Intent;
import android.net.Uri;
import android.os.Build;
import android.os.PowerManager;
import android.provider.Settings;
import androidx.activity.result.ActivityResult;
import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.PermissionState;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.ActivityCallback;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;
import java.lang.ref.WeakReference;

@CapacitorPlugin(
    name = "RestTimerNative",
    permissions = {
        @Permission(
            strings = { Manifest.permission.POST_NOTIFICATIONS },
            alias = RestTimerNativePlugin.NOTIFICATIONS_ALIAS
        )
    }
)
public class RestTimerNativePlugin extends Plugin {

    static final String NOTIFICATIONS_ALIAS = "notifications";
    private static final String EVENT_STATE_CHANGED = "restTimerStateChanged";
    private static final String EVENT_OPEN_WORKOUT = "restTimerOpenWorkout";

    private static volatile WeakReference<RestTimerNativePlugin> activeInstance =
        new WeakReference<>(null);
    private static volatile boolean foreground = false;

    private boolean permissionPromptAttempted = false;

    @Override
    public void load() {
        super.load();
        activeInstance = new WeakReference<>(this);
        foreground = true;
    }

    @Override
    protected void handleOnResume() {
        super.handleOnResume();
        activeInstance = new WeakReference<>(this);
        foreground = true;

        // #11 & #1: opening or returning to the app immediately dismisses timer & ringing alarm notifications.
        RestTimerController.onAppForegrounded(getContext());

        RestTimerStore.State state = RestTimerStore.loadNormalizedState(getContext());
        emitStateChanged(state.toJSObject(false));
    }

    @Override
    protected void handleOnPause() {
        foreground = false;
        RestTimerController.onAppBackgrounded(getContext());
        super.handleOnPause();
    }

    @Override
    protected void handleOnDestroy() {
        foreground = false;
        if (activeInstance.get() == this) {
            activeInstance = new WeakReference<>(null);
        }
        super.handleOnDestroy();
    }

    static boolean isInForeground() {
        return foreground;
    }

    static void emitStateChanged(JSObject state) {
        RestTimerNativePlugin instance = activeInstance.get();
        if (instance != null) {
            instance.notifyListeners(EVENT_STATE_CHANGED, state, true);
        }
    }

    static void emitOpenWorkout(String workoutId) {
        emitOpenWorkout(workoutId, null);
    }

    static void emitOpenWorkout(String workoutId, String exerciseId) {
        if (workoutId == null || workoutId.trim().isEmpty()) {
            return;
        }
        RestTimerNativePlugin instance = activeInstance.get();
        if (instance != null) {
            JSObject payload = new JSObject();
            payload.put("workoutId", workoutId.trim());
            if (exerciseId != null && !exerciseId.trim().isEmpty()) {
                payload.put("exerciseId", exerciseId.trim());
            }
            instance.notifyListeners(EVENT_OPEN_WORKOUT, payload, true);
        }
    }

    private boolean needsNotificationPermission() {
        return Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU
            && getPermissionState(NOTIFICATIONS_ALIAS) != PermissionState.GRANTED;
    }

    private boolean canScheduleExactAlarms() {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.S) {
            return true;
        }
        AlarmManager am = (AlarmManager) getContext().getSystemService(Context.ALARM_SERVICE);
        return am == null || am.canScheduleExactAlarms();
    }

    private boolean canUseFullScreenIntent() {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.UPSIDE_DOWN_CAKE) {
            return true;
        }
        NotificationManager nm = getContext().getSystemService(NotificationManager.class);
        return nm == null || nm.canUseFullScreenIntent();
    }

    private boolean canPostPromotedNotifications() {
        if (Build.VERSION.SDK_INT < 36) {
            return true;
        }
        NotificationManager nm = getContext().getSystemService(NotificationManager.class);
        return nm == null || nm.canPostPromotedNotifications();
    }

    private boolean isIgnoringBatteryOptimizations() {
        PowerManager pm = (PowerManager) getContext().getSystemService(Context.POWER_SERVICE);
        return pm == null || pm.isIgnoringBatteryOptimizations(getContext().getPackageName());
    }

    private JSObject buildPermissionResult() {
        JSObject res = new JSObject();
        res.put("batteryOptimizationIgnored", isIgnoringBatteryOptimizations());
        res.put("notificationsGranted", !needsNotificationPermission());
        res.put("exactAlarmGranted", canScheduleExactAlarms());
        res.put("fullScreenIntentGranted", canUseFullScreenIntent());
        res.put("promotedNotificationsGranted", canPostPromotedNotifications());
        return res;
    }

    @PluginMethod
    public void getPermissionStatus(PluginCall call) {
        call.resolve(buildPermissionResult());
    }

    @PluginMethod
    public void openExactAlarmSettings(PluginCall call) {
        if (!launchExactAlarmSettings(call, "afterStartupExactAlarmActivity")) {
            call.resolve(buildPermissionResult());
        }
    }

    @PluginMethod
    public void openFullScreenIntentSettings(PluginCall call) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.UPSIDE_DOWN_CAKE) {
            try {
                Intent intent = new Intent(
                    Settings.ACTION_MANAGE_APP_USE_FULL_SCREEN_INTENT,
                    Uri.parse("package:" + getContext().getPackageName())
                );
                startActivityForResult(call, intent, "afterStartupExactAlarmActivity");
                return;
            } catch (Exception ignored) {
                // Fall through and resolve current status
            }
        }
        call.resolve(buildPermissionResult());
    }

    @PluginMethod
    public void openBatteryOptimizationSettings(PluginCall call) {
        try {
            Intent intent = new Intent(Settings.ACTION_IGNORE_BATTERY_OPTIMIZATION_SETTINGS);
            startActivityForResult(call, intent, "afterStartupExactAlarmActivity");
            return;
        } catch (Exception ignored) {
            // Fall through and resolve current status
        }
        call.resolve(buildPermissionResult());
    }

    @PluginMethod
    public void openPromotedNotificationSettings(PluginCall call) {
        if (Build.VERSION.SDK_INT >= 36) {
            try {
                Intent intent = new Intent(Settings.ACTION_APP_NOTIFICATION_PROMOTION_SETTINGS);
                intent.putExtra(Settings.EXTRA_APP_PACKAGE, getContext().getPackageName());
                startActivityForResult(call, intent, "afterStartupExactAlarmActivity");
                return;
            } catch (Exception ignored) {
                // Fall back to app notification settings below
            }
        }
        try {
            Intent fallback = new Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS);
            fallback.putExtra(Settings.EXTRA_APP_PACKAGE, getContext().getPackageName());
            startActivityForResult(call, fallback, "afterStartupExactAlarmActivity");
            return;
        } catch (Exception ignored) {
            // Fall through and resolve current status
        }
        call.resolve(buildPermissionResult());
    }

    private boolean launchExactAlarmSettings(PluginCall call, String callbackName) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.S || canScheduleExactAlarms()) {
            return false;
        }
        try {
            Intent intent = new Intent(
                Settings.ACTION_REQUEST_SCHEDULE_EXACT_ALARM,
                Uri.parse("package:" + getContext().getPackageName())
            );
            startActivityForResult(call, intent, callbackName);
            return true;
        } catch (Exception ex) {
            return false;
        }
    }

    @PluginMethod
    public void requestPermissionsIfNeeded(PluginCall call) {
        if (RestTimerStore.hasPromptedStartupPermissions(getContext())) {
            call.resolve(buildPermissionResult());
            return;
        }

        RestTimerStore.setPromptedStartupPermissions(getContext(), true);
        if (needsNotificationPermission()) {
            requestPermissionForAlias(
                NOTIFICATIONS_ALIAS,
                call,
                "afterStartupNotificationsPermission"
            );
            return;
        }

        if (launchExactAlarmSettings(call, "afterStartupExactAlarmActivity")) {
            return;
        }
        call.resolve(buildPermissionResult());
    }

    @PermissionCallback
    private void afterStartupNotificationsPermission(PluginCall call) {
        if (launchExactAlarmSettings(call, "afterStartupExactAlarmActivity")) {
            return;
        }
        call.resolve(buildPermissionResult());
    }

    @ActivityCallback
    private void afterStartupExactAlarmActivity(PluginCall call, ActivityResult result) {
        call.resolve(buildPermissionResult());
    }

    @PluginMethod
    public void start(PluginCall call) {
        if (!permissionPromptAttempted) {
            if (needsNotificationPermission()) {
                permissionPromptAttempted = true;
                requestPermissionForAlias(
                    NOTIFICATIONS_ALIAS,
                    call,
                    "startAfterNotificationsPermission"
                );
                return;
            }
            if (!canScheduleExactAlarms()) {
                permissionPromptAttempted = true;
                if (launchExactAlarmSettings(call, "startAfterExactAlarmActivity")) {
                    return;
                }
            }
        }
        performStart(call);
    }

    @PermissionCallback
    private void startAfterNotificationsPermission(PluginCall call) {
        if (launchExactAlarmSettings(call, "startAfterExactAlarmActivity")) {
            return;
        }
        performStart(call);
    }

    @ActivityCallback
    private void startAfterExactAlarmActivity(PluginCall call, ActivityResult result) {
        performStart(call);
    }

    private void performStart(PluginCall call) {
        int seconds = call.getInt("seconds", 90);
        String exerciseName = call.getString("exerciseName", "");
        String workoutId = call.getString("workoutId", "");
        String exerciseId = call.getString("exerciseId", "");
        String setInfo = call.getString("setInfo", "");
        JSObject labels = call.getObject("labels");

        RestTimerStore.State state = RestTimerController.start(
            getContext(),
            seconds,
            exerciseName,
            workoutId,
            exerciseId,
            setInfo,
            labels
        );
        call.resolve(state.toJSObject(false));
    }

    @PluginMethod
    public void pause(PluginCall call) {
        RestTimerStore.State state = RestTimerController.pause(getContext());
        call.resolve(state.toJSObject(false));
    }

    @PluginMethod
    public void resume(PluginCall call) {
        RestTimerStore.State state = RestTimerController.resume(getContext());
        call.resolve(state.toJSObject(false));
    }

    @PluginMethod
    public void addSeconds(PluginCall call) {
        int delta = call.getInt("delta", 0);
        RestTimerStore.State state = RestTimerController.addSeconds(getContext(), delta);
        call.resolve(state.toJSObject(false));
    }

    @PluginMethod
    public void cancel(PluginCall call) {
        boolean emitEvent = call.getBoolean("emitEvent", false);
        RestTimerStore.State state = RestTimerController.cancel(getContext(), emitEvent);
        call.resolve(state.toJSObject(false));
    }

    @PluginMethod
    public void confirmStartNextSet(PluginCall call) {
        RestTimerStore.State state = RestTimerController.confirmStartNextSet(getContext());
        call.resolve(state.toJSObject(false));
    }

    @PluginMethod
    public void clearCapturedRest(PluginCall call) {
        RestTimerStore.clearCapturedRest(getContext());
        call.resolve();
    }

    @PluginMethod
    public void getState(PluginCall call) {
        RestTimerStore.State state = RestTimerStore.loadNormalizedState(getContext());
        if (!state.active) {
            RestTimerController.onAppForegrounded(getContext());
        }
        call.resolve(state.toJSObject(false));
    }

    @PluginMethod
    public void getPendingWorkoutId(PluginCall call) {
        String workoutId = RestTimerStore.getPendingOpenWorkoutId(getContext());
        String exerciseId = RestTimerStore.getPendingOpenExerciseId(getContext());
        JSObject res = new JSObject();
        if (workoutId != null) {
            res.put("workoutId", workoutId);
        }
        if (exerciseId != null) {
            res.put("exerciseId", exerciseId);
        }
        call.resolve(res);
    }

    @PluginMethod
    public void clearPendingWorkoutId(PluginCall call) {
        RestTimerStore.clearPendingOpenWorkoutId(getContext());
        call.resolve();
    }

    @PluginMethod
    public void scheduleReminders(PluginCall call) {
        JSArray reminders = call.getArray("reminders");
        JSObject config = call.getObject("config");
        WorkoutReminderController.scheduleReminders(getContext(), reminders, config);
        call.resolve();
    }

    @PluginMethod
    public void scheduleTestReminder(PluginCall call) {
        String title = call.getString("title", "FitTracker · Test notifica");
        String body = call.getString("body", "Le notifiche funzionano correttamente!");
        int delaySeconds = call.getInt("delaySeconds", 5);
        WorkoutReminderController.scheduleTestReminder(getContext(), title, body, delaySeconds);
        call.resolve();
    }

    @PluginMethod
    public void cancelReminders(PluginCall call) {
        WorkoutReminderController.cancelAllReminders(getContext());
        call.resolve();
    }
}
