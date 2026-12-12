package com.lucaferro.fittracker;

import android.Manifest;
import android.os.Build;
import com.getcapacitor.JSObject;
import com.getcapacitor.PermissionState;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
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

        RestTimerStore.State state = RestTimerStore.loadNormalizedState(getContext());
        if (!state.active) {
            RestTimerController.cancelNotification(
                getContext(),
                RestTimerController.NOTIFICATION_ID_ONGOING
            );
        }
        emitStateChanged(state.toJSObject(false));
    }

    @Override
    protected void handleOnPause() {
        foreground = false;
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
        if (workoutId == null || workoutId.trim().isEmpty()) {
            return;
        }
        RestTimerNativePlugin instance = activeInstance.get();
        if (instance != null) {
            JSObject payload = new JSObject();
            payload.put("workoutId", workoutId.trim());
            instance.notifyListeners(EVENT_OPEN_WORKOUT, payload, true);
        }
    }

    @PluginMethod
    public void start(PluginCall call) {
        if (
            Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU
                && getPermissionState(NOTIFICATIONS_ALIAS) != PermissionState.GRANTED
                && !permissionPromptAttempted
        ) {
            permissionPromptAttempted = true;
            requestPermissionForAlias(NOTIFICATIONS_ALIAS, call, "startAfterPermission");
            return;
        }
        performStart(call);
    }

    @PermissionCallback
    private void startAfterPermission(PluginCall call) {
        performStart(call);
    }

    private void performStart(PluginCall call) {
        int seconds = call.getInt("seconds", 90);
        String exerciseName = call.getString("exerciseName", "");
        String workoutId = call.getString("workoutId", "");
        JSObject labels = call.getObject("labels");

        RestTimerStore.State state = RestTimerController.start(
            getContext(),
            seconds,
            exerciseName,
            workoutId,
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
    public void getState(PluginCall call) {
        RestTimerStore.State state = RestTimerStore.loadNormalizedState(getContext());
        if (!state.active) {
            RestTimerController.cancelNotification(
                getContext(),
                RestTimerController.NOTIFICATION_ID_ONGOING
            );
        }
        call.resolve(state.toJSObject(false));
    }

    @PluginMethod
    public void getPendingWorkoutId(PluginCall call) {
        String workoutId = RestTimerStore.getPendingOpenWorkoutId(getContext());
        JSObject res = new JSObject();
        if (workoutId != null) {
            res.put("workoutId", workoutId);
        }
        call.resolve(res);
    }

    @PluginMethod
    public void clearPendingWorkoutId(PluginCall call) {
        RestTimerStore.clearPendingOpenWorkoutId(getContext());
        call.resolve();
    }
}
