package com.lucaferro.fittracker;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;

public class RestTimerActionReceiver extends BroadcastReceiver {

    @Override
    public void onReceive(Context context, Intent intent) {
        if (intent == null || intent.getAction() == null) {
            return;
        }

        String action = intent.getAction();
        switch (action) {
            case RestTimerController.ACTION_PAUSE:
                RestTimerController.pause(context);
                break;
            case RestTimerController.ACTION_RESUME:
                RestTimerController.resume(context);
                break;
            case RestTimerController.ACTION_ADD_15:
                RestTimerController.addSeconds(context, 15);
                break;
            case RestTimerController.ACTION_SKIP:
                RestTimerController.cancel(context, true);
                break;
            case RestTimerController.ACTION_DISMISS_ALARM:
                RestTimerController.dismissFinishedAlarm(context);
                break;
            case RestTimerController.ACTION_START_NEXT_SET:
                RestTimerController.confirmStartNextSet(context);
                break;
            case RestTimerController.ACTION_ALARM_FIRED:
                RestTimerController.onAlarmFired(context);
                break;
            case WorkoutReminderController.ACTION_REMINDER_FIRED:
                WorkoutReminderController.onReminderAlarmFired(context, intent);
                break;
            default:
                break;
        }
    }
}
