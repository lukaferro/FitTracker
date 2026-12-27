package com.lucaferro.fittracker;

import android.content.Context;
import android.content.SharedPreferences;
import com.getcapacitor.JSObject;

final class RestTimerStore {

    private static final String PREFS_NAME = "fittracker_rest_timer_prefs";

    private static final String KEY_ACTIVE = "active";
    private static final String KEY_PAUSED = "paused";
    private static final String KEY_ENDS_AT = "ends_at";
    private static final String KEY_REMAINING_SECONDS = "remaining_seconds";
    private static final String KEY_TOTAL_SECONDS = "total_seconds";
    private static final String KEY_OVERTIME = "overtime";
    private static final String KEY_COMPLETED_AT = "completed_at";
    private static final String KEY_CAPTURED_ACTUAL_REST = "captured_actual_rest_seconds";
    private static final String KEY_CAPTURED_EXTRA_REST = "captured_extra_rest_seconds";
    private static final String KEY_CAPTURED_TARGET_REST = "captured_target_rest_seconds";
    private static final String KEY_CAPTURED_EXERCISE_ID = "captured_exercise_id";
    private static final String KEY_EXERCISE_NAME = "exercise_name";
    private static final String KEY_SET_INFO = "set_info";
    private static final String KEY_WORKOUT_ID = "workout_id";
    private static final String KEY_EXERCISE_ID = "exercise_id";
    private static final String KEY_PENDING_OPEN_WORKOUT_ID = "pending_open_workout_id";
    private static final String KEY_PENDING_OPEN_EXERCISE_ID = "pending_open_exercise_id";
    private static final String KEY_STARTUP_PERMS_PROMPTED = "startup_perms_prompted";

    private static final String KEY_LABEL_PAUSE = "label_pause";
    private static final String KEY_LABEL_RESUME = "label_resume";
    private static final String KEY_LABEL_ADD15 = "label_add_15";
    private static final String KEY_LABEL_SKIP = "label_skip";
    private static final String KEY_LABEL_STOP_ALARM = "label_stop_alarm";
    private static final String KEY_LABEL_PAUSED_PREFIX = "label_paused_prefix";
    private static final String KEY_LABEL_RUNNING_SUBTITLE = "label_running_subtitle";
    private static final String KEY_LABEL_FALLBACK_TITLE = "label_fallback_title";
    private static final String KEY_LABEL_FINISHED_TITLE = "label_finished_title";
    private static final String KEY_LABEL_FINISHED_BODY = "label_finished_body";
    private static final String KEY_LABEL_FINISHED_BODY_WITH_EX = "label_finished_body_with_ex";

    private RestTimerStore() {}

    static final class State {
        boolean active;
        boolean paused;
        long endsAt;
        int remainingSeconds;
        int totalSeconds;
        boolean overtime;
        long completedAt;
        int capturedActualRestSeconds;
        int capturedExtraRestSeconds;
        int capturedTargetRestSeconds;
        String capturedExerciseId = "";
        String exerciseName = "";
        String setInfo = "";
        String workoutId = "";
        String exerciseId = "";

        String labelPause = "Pausa";
        String labelResume = "Riprendi";
        String labelAdd15 = "+15 s";
        String labelSkip = "Salta";
        String labelStopAlarm = "Ferma sveglia";
        String labelPausedPrefix = "In pausa";
        String labelRunningSubtitle = "Recupero in corso";
        String labelFallbackTitle = "Recupero";
        String labelFinishedTitle = "Recupero terminato";
        String labelFinishedBody = "Pronto per la prossima serie";
        String labelFinishedBodyWithExercise = "Pronto per la prossima serie di %s";

        JSObject toJSObject(boolean completed) {
            int overtimeSeconds = 0;
            if (overtime && completedAt > 0L) {
                overtimeSeconds = (int) Math.max(0L, (System.currentTimeMillis() - completedAt) / 1000L);
            }
            JSObject obj = new JSObject();
            obj.put("active", active);
            obj.put("running", active && !paused);
            obj.put("paused", active && paused);
            obj.put("endsAt", endsAt);
            obj.put("remainingSeconds", remainingSeconds);
            obj.put("totalSeconds", totalSeconds);
            obj.put("overtime", overtime);
            obj.put("completedAt", completedAt);
            obj.put("overtimeSeconds", overtimeSeconds);
            obj.put("capturedActualRestSeconds", capturedActualRestSeconds);
            obj.put("capturedExtraRestSeconds", capturedExtraRestSeconds);
            obj.put("capturedTargetRestSeconds", capturedTargetRestSeconds);
            obj.put("capturedExerciseId", capturedExerciseId != null ? capturedExerciseId : "");
            obj.put("exerciseName", exerciseName != null ? exerciseName : "");
            obj.put("setInfo", setInfo != null ? setInfo : "");
            obj.put("workoutId", workoutId != null ? workoutId : "");
            obj.put("exerciseId", exerciseId != null ? exerciseId : "");
            obj.put("completed", completed);
            return obj;
        }
    }

    private static SharedPreferences prefs(Context context) {
        return context.getApplicationContext().getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
    }

    static State loadRawState(Context context) {
        SharedPreferences sp = prefs(context);
        State s = new State();
        s.active = sp.getBoolean(KEY_ACTIVE, false);
        s.paused = sp.getBoolean(KEY_PAUSED, false);
        s.endsAt = sp.getLong(KEY_ENDS_AT, 0L);
        s.remainingSeconds = Math.max(0, sp.getInt(KEY_REMAINING_SECONDS, 0));
        s.totalSeconds = Math.max(0, sp.getInt(KEY_TOTAL_SECONDS, 0));
        s.overtime = sp.getBoolean(KEY_OVERTIME, false);
        s.completedAt = sp.getLong(KEY_COMPLETED_AT, 0L);
        s.capturedActualRestSeconds = Math.max(0, sp.getInt(KEY_CAPTURED_ACTUAL_REST, 0));
        s.capturedExtraRestSeconds = Math.max(0, sp.getInt(KEY_CAPTURED_EXTRA_REST, 0));
        s.capturedTargetRestSeconds = Math.max(0, sp.getInt(KEY_CAPTURED_TARGET_REST, 0));
        s.capturedExerciseId = sp.getString(KEY_CAPTURED_EXERCISE_ID, "");
        s.exerciseName = sp.getString(KEY_EXERCISE_NAME, "");
        s.setInfo = sp.getString(KEY_SET_INFO, "");
        s.workoutId = sp.getString(KEY_WORKOUT_ID, "");
        s.exerciseId = sp.getString(KEY_EXERCISE_ID, "");

        s.labelPause = sp.getString(KEY_LABEL_PAUSE, "Pausa");
        s.labelResume = sp.getString(KEY_LABEL_RESUME, "Riprendi");
        s.labelAdd15 = sp.getString(KEY_LABEL_ADD15, "+15 s");
        s.labelSkip = sp.getString(KEY_LABEL_SKIP, "Salta");
        s.labelStopAlarm = sp.getString(KEY_LABEL_STOP_ALARM, "Ferma sveglia");
        s.labelPausedPrefix = sp.getString(KEY_LABEL_PAUSED_PREFIX, "In pausa");
        s.labelRunningSubtitle = sp.getString(KEY_LABEL_RUNNING_SUBTITLE, "Recupero in corso");
        s.labelFallbackTitle = sp.getString(KEY_LABEL_FALLBACK_TITLE, "Recupero");
        s.labelFinishedTitle = sp.getString(KEY_LABEL_FINISHED_TITLE, "Recupero terminato");
        s.labelFinishedBody = sp.getString(KEY_LABEL_FINISHED_BODY, "Pronto per la prossima serie");
        s.labelFinishedBodyWithExercise = sp.getString(
            KEY_LABEL_FINISHED_BODY_WITH_EX,
            "Pronto per la prossima serie di %s"
        );
        return s;
    }

    static State loadNormalizedState(Context context) {
        State s = loadRawState(context);
        if (s.overtime) {
            s.active = false;
            s.paused = false;
            s.endsAt = 0L;
            s.remainingSeconds = 0;
            if (s.completedAt <= 0L) {
                s.completedAt = System.currentTimeMillis();
                saveState(context, s);
            }
            return s;
        }

        if (!s.active) {
            s.paused = false;
            s.endsAt = 0L;
            s.remainingSeconds = 0;
            s.totalSeconds = 0;
            return s;
        }

        if (s.paused) {
            if (s.remainingSeconds <= 0) {
                clearTimerState(context);
                s.active = false;
                s.paused = false;
                s.endsAt = 0L;
                s.totalSeconds = 0;
            }
            return s;
        }

        long msLeft = s.endsAt - System.currentTimeMillis();
        if (msLeft <= 0L) {
            s.overtime = true;
            s.completedAt = s.endsAt > 0L ? s.endsAt : System.currentTimeMillis();
            s.active = false;
            s.paused = false;
            s.endsAt = 0L;
            s.remainingSeconds = 0;
            saveState(context, s);
            return s;
        }

        s.remainingSeconds = (int) Math.max(1L, (msLeft + 999L) / 1000L);
        return s;
    }

    static void saveState(Context context, State s) {
        prefs(context)
            .edit()
            .putBoolean(KEY_ACTIVE, s.active)
            .putBoolean(KEY_PAUSED, s.paused)
            .putLong(KEY_ENDS_AT, s.endsAt)
            .putInt(KEY_REMAINING_SECONDS, s.remainingSeconds)
            .putInt(KEY_TOTAL_SECONDS, s.totalSeconds)
            .putBoolean(KEY_OVERTIME, s.overtime)
            .putLong(KEY_COMPLETED_AT, s.completedAt)
            .putInt(KEY_CAPTURED_ACTUAL_REST, s.capturedActualRestSeconds)
            .putInt(KEY_CAPTURED_EXTRA_REST, s.capturedExtraRestSeconds)
            .putInt(KEY_CAPTURED_TARGET_REST, s.capturedTargetRestSeconds)
            .putString(KEY_CAPTURED_EXERCISE_ID, s.capturedExerciseId != null ? s.capturedExerciseId : "")
            .putString(KEY_EXERCISE_NAME, s.exerciseName != null ? s.exerciseName : "")
            .putString(KEY_SET_INFO, s.setInfo != null ? s.setInfo : "")
            .putString(KEY_WORKOUT_ID, s.workoutId != null ? s.workoutId : "")
            .putString(KEY_EXERCISE_ID, s.exerciseId != null ? s.exerciseId : "")
            .putString(KEY_LABEL_PAUSE, s.labelPause)
            .putString(KEY_LABEL_RESUME, s.labelResume)
            .putString(KEY_LABEL_ADD15, s.labelAdd15)
            .putString(KEY_LABEL_SKIP, s.labelSkip)
            .putString(KEY_LABEL_STOP_ALARM, s.labelStopAlarm)
            .putString(KEY_LABEL_PAUSED_PREFIX, s.labelPausedPrefix)
            .putString(KEY_LABEL_RUNNING_SUBTITLE, s.labelRunningSubtitle)
            .putString(KEY_LABEL_FALLBACK_TITLE, s.labelFallbackTitle)
            .putString(KEY_LABEL_FINISHED_TITLE, s.labelFinishedTitle)
            .putString(KEY_LABEL_FINISHED_BODY, s.labelFinishedBody)
            .putString(KEY_LABEL_FINISHED_BODY_WITH_EX, s.labelFinishedBodyWithExercise)
            .commit();
    }

    static void clearTimerState(Context context) {
        prefs(context)
            .edit()
            .putBoolean(KEY_ACTIVE, false)
            .putBoolean(KEY_PAUSED, false)
            .putLong(KEY_ENDS_AT, 0L)
            .putInt(KEY_REMAINING_SECONDS, 0)
            .putInt(KEY_TOTAL_SECONDS, 0)
            .putBoolean(KEY_OVERTIME, false)
            .putLong(KEY_COMPLETED_AT, 0L)
            .commit();
    }

    static void clearCapturedRest(Context context) {
        prefs(context)
            .edit()
            .putInt(KEY_CAPTURED_ACTUAL_REST, 0)
            .putInt(KEY_CAPTURED_EXTRA_REST, 0)
            .putInt(KEY_CAPTURED_TARGET_REST, 0)
            .putString(KEY_CAPTURED_EXERCISE_ID, "")
            .commit();
    }

    static void setPendingOpenWorkoutId(Context context, String workoutId) {
        setPendingOpenTarget(context, workoutId, null);
    }

    static void setPendingOpenTarget(Context context, String workoutId, String exerciseId) {
        if (workoutId == null || workoutId.trim().isEmpty()) {
            return;
        }
        SharedPreferences.Editor editor = prefs(context).edit();
        editor.putString(KEY_PENDING_OPEN_WORKOUT_ID, workoutId.trim());
        if (exerciseId != null && !exerciseId.trim().isEmpty()) {
            editor.putString(KEY_PENDING_OPEN_EXERCISE_ID, exerciseId.trim());
        } else {
            editor.remove(KEY_PENDING_OPEN_EXERCISE_ID);
        }
        editor.commit();
    }

    static String getPendingOpenWorkoutId(Context context) {
        String id = prefs(context).getString(KEY_PENDING_OPEN_WORKOUT_ID, null);
        if (id == null || id.trim().isEmpty()) {
            return null;
        }
        return id.trim();
    }

    static String getPendingOpenExerciseId(Context context) {
        String id = prefs(context).getString(KEY_PENDING_OPEN_EXERCISE_ID, null);
        if (id == null || id.trim().isEmpty()) {
            return null;
        }
        return id.trim();
    }

    static void clearPendingOpenWorkoutId(Context context) {
        prefs(context)
            .edit()
            .remove(KEY_PENDING_OPEN_WORKOUT_ID)
            .remove(KEY_PENDING_OPEN_EXERCISE_ID)
            .commit();
    }

    static boolean hasPromptedStartupPermissions(Context context) {
        return prefs(context).getBoolean(KEY_STARTUP_PERMS_PROMPTED, false);
    }

    static void setPromptedStartupPermissions(Context context, boolean prompted) {
        prefs(context).edit().putBoolean(KEY_STARTUP_PERMS_PROMPTED, prompted).commit();
    }
}
