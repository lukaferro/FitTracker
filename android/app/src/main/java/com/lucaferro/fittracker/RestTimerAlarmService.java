package com.lucaferro.fittracker;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Context;
import android.content.Intent;
import android.content.pm.ServiceInfo;
import android.media.AudioAttributes;
import android.media.AudioFocusRequest;
import android.media.AudioManager;
import android.media.MediaPlayer;
import android.media.RingtoneManager;
import android.media.ToneGenerator;
import android.net.Uri;
import android.os.Build;
import android.os.Handler;
import android.os.IBinder;
import android.os.Looper;
import android.os.PowerManager;
import android.os.VibrationAttributes;
import android.os.VibrationEffect;
import android.os.Vibrator;
import android.os.VibratorManager;
import androidx.core.content.ContextCompat;
import java.util.Locale;

/**
 * Foreground alarm service for Issue #1:
 * - Drives looping alarm sound + continuous vibration directly from the service
 *   so pulling down the notification shade NEVER interrupts the alarm.
 * - Requests transient ducking audio focus so music lowers automatically.
 * - Posts a high-importance silent channel notification with upward overtime
 *   chronometer and actions to silence the alarm or start the next set.
 */
public class RestTimerAlarmService extends Service {

    static final String ACTION_START_ALARM = "com.lucaferro.fittracker.ACTION_START_ALARM";
    static final String ACTION_STOP_ALARM = "com.lucaferro.fittracker.ACTION_STOP_ALARM";
    static final String ACTION_ALARM_STOPPED = "com.lucaferro.fittracker.ACTION_ALARM_STOPPED";

    static final String EXTRA_EXERCISE_NAME = "alarm_exercise_name";
    static final String EXTRA_SET_INFO = "alarm_set_info";
    static final String EXTRA_WORKOUT_ID = "alarm_workout_id";
    static final String EXTRA_EXERCISE_ID = "alarm_exercise_id";
    static final String EXTRA_TITLE = "alarm_title";
    static final String EXTRA_BODY = "alarm_body";
    static final String EXTRA_STOP_LABEL = "alarm_stop_label";
    static final String EXTRA_COMPLETED_AT = "alarm_completed_at";

    private static final long AUTO_STOP_TIMEOUT_MS = 60_000L;
    private static final long[] VIBRATION_PATTERN = new long[] { 0L, 650L, 300L, 650L, 450L };

    private static volatile boolean ringing = false;

    private final Handler handler = new Handler(Looper.getMainLooper());
    private PowerManager.WakeLock wakeLock;
    private AudioManager audioManager;
    private AudioFocusRequest audioFocusRequest;
    private MediaPlayer mediaPlayer;
    private ToneGenerator toneGenerator;
    private Runnable toneLoopRunnable;
    private Vibrator vibrator;
    private final Runnable autoStopRunnable = () -> {
        stopPlaybackAndVibrate();
        stopSelf();
    };

    static boolean isRinging() {
        return ringing;
    }

    static void startAlarm(Context context, RestTimerStore.State state) {
        String exercise = state.exerciseName != null ? state.exerciseName.trim() : "";
        String body = !exercise.isEmpty()
            ? String.format(Locale.getDefault(), state.labelFinishedBodyWithExercise, exercise)
            : state.labelFinishedBody;

        Intent serviceIntent = new Intent(context, RestTimerAlarmService.class);
        serviceIntent.setAction(ACTION_START_ALARM);
        serviceIntent.putExtra(EXTRA_EXERCISE_NAME, exercise);
        serviceIntent.putExtra(EXTRA_SET_INFO, state.setInfo != null ? state.setInfo.trim() : "");
        serviceIntent.putExtra(EXTRA_WORKOUT_ID, state.workoutId != null ? state.workoutId.trim() : "");
        serviceIntent.putExtra(EXTRA_EXERCISE_ID, state.exerciseId != null ? state.exerciseId.trim() : "");
        serviceIntent.putExtra(EXTRA_TITLE, state.labelFinishedTitle);
        serviceIntent.putExtra(EXTRA_BODY, body);
        serviceIntent.putExtra(EXTRA_STOP_LABEL, state.labelStopAlarm);
        serviceIntent.putExtra(
            EXTRA_COMPLETED_AT,
            state.completedAt > 0L ? state.completedAt : System.currentTimeMillis()
        );

        try {
            ContextCompat.startForegroundService(context, serviceIntent);
        } catch (RuntimeException ignored) {
            // Fallback if OS denies foreground service start from background
        }
    }

    static void stopAlarm(Context context) {
        ringing = false;
        NotificationManager nm = context.getSystemService(NotificationManager.class);
        if (nm != null) {
            nm.cancel(RestTimerController.NOTIFICATION_ID_FINISHED);
        }
        Intent stopped = new Intent(ACTION_ALARM_STOPPED);
        stopped.setPackage(context.getPackageName());
        context.sendBroadcast(stopped);

        try {
            context.stopService(new Intent(context, RestTimerAlarmService.class));
        } catch (RuntimeException ignored) {
            // Ignore if service not running
        }
    }

    @Override
    public IBinder onBind(Intent intent) {
        return null;
    }

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        String action = intent != null ? intent.getAction() : ACTION_START_ALARM;
        if (ACTION_STOP_ALARM.equals(action)) {
            stopPlaybackAndVibrate();
            stopForeground(STOP_FOREGROUND_REMOVE);
            stopSelf();
            return START_NOT_STICKY;
        }

        ensureSilentAlarmChannel(this);

        String exerciseName = intent != null ? nonNull(intent.getStringExtra(EXTRA_EXERCISE_NAME)) : "";
        String setInfo = intent != null ? nonNull(intent.getStringExtra(EXTRA_SET_INFO)) : "";
        String workoutId = intent != null ? nonNull(intent.getStringExtra(EXTRA_WORKOUT_ID)) : "";
        String exerciseId = intent != null ? nonNull(intent.getStringExtra(EXTRA_EXERCISE_ID)) : "";
        String title = intent != null && intent.getStringExtra(EXTRA_TITLE) != null
            ? intent.getStringExtra(EXTRA_TITLE)
            : "Recupero terminato";
        String body = intent != null && intent.getStringExtra(EXTRA_BODY) != null
            ? intent.getStringExtra(EXTRA_BODY)
            : "Pronto per la prossima serie";
        String stopLabel = intent != null && intent.getStringExtra(EXTRA_STOP_LABEL) != null
            ? intent.getStringExtra(EXTRA_STOP_LABEL)
            : "Ferma sveglia";
        long completedAtMs = intent != null
            ? intent.getLongExtra(EXTRA_COMPLETED_AT, System.currentTimeMillis())
            : System.currentTimeMillis();
        if (completedAtMs <= 0L) {
            completedAtMs = System.currentTimeMillis();
        }

        Notification notification = buildAlarmNotification(
            title,
            body,
            exerciseName,
            setInfo,
            workoutId,
            exerciseId,
            stopLabel,
            completedAtMs
        );

        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                startForeground(
                    RestTimerController.NOTIFICATION_ID_FINISHED,
                    notification,
                    ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PLAYBACK
                );
            } else {
                startForeground(RestTimerController.NOTIFICATION_ID_FINISHED, notification);
            }
        } catch (RuntimeException ex) {
            stopSelf();
            return START_NOT_STICKY;
        }

        ringing = true;
        acquireWakeLock();
        requestAudioDuckingFocus();
        startAlarmAudio();
        startContinuousVibration();

        handler.removeCallbacks(autoStopRunnable);
        handler.postDelayed(autoStopRunnable, AUTO_STOP_TIMEOUT_MS);

        return START_NOT_STICKY;
    }

    @Override
    public void onDestroy() {
        stopPlaybackAndVibrate();
        super.onDestroy();
    }

    private Notification buildAlarmNotification(
        String title,
        String body,
        String exerciseName,
        String setInfo,
        String workoutId,
        String exerciseId,
        String stopLabel,
        long completedAtMs
    ) {
        Intent openIntent = new Intent(this, MainActivity.class);
        openIntent.setAction(RestTimerController.ACTION_OPEN_WORKOUT);
        openIntent.addFlags(
            Intent.FLAG_ACTIVITY_NEW_TASK
                | Intent.FLAG_ACTIVITY_SINGLE_TOP
                | Intent.FLAG_ACTIVITY_CLEAR_TOP
        );
        if (!workoutId.isEmpty()) {
            openIntent.putExtra(RestTimerController.EXTRA_WORKOUT_ID, workoutId);
        }
        if (!exerciseId.isEmpty()) {
            openIntent.putExtra(RestTimerController.EXTRA_EXERCISE_ID, exerciseId);
        }
        PendingIntent openPi = PendingIntent.getActivity(
            this,
            3102,
            openIntent,
            PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
        );

        Intent dismissIntent = new Intent(this, RestTimerActionReceiver.class);
        dismissIntent.setAction(RestTimerController.ACTION_DISMISS_ALARM);
        PendingIntent dismissPi = PendingIntent.getBroadcast(
            this,
            3103,
            dismissIntent,
            PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
        );

        Intent startSetIntent = new Intent(this, RestTimerActionReceiver.class);
        startSetIntent.setAction(RestTimerController.ACTION_START_NEXT_SET);
        PendingIntent startSetPi = PendingIntent.getBroadcast(
            this,
            3104,
            startSetIntent,
            PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
        );

        Notification.Action stopAction = new Notification.Action.Builder(
            R.drawable.ic_notif_skip,
            stopLabel,
            dismissPi
        ).build();

        Notification.Action startSetAction = new Notification.Action.Builder(
            R.drawable.ic_notif_play,
            "Inizia serie",
            startSetPi
        ).build();

        Notification.Builder builder = new Notification.Builder(
            this,
            RestTimerController.CHANNEL_FINISHED
        )
            .setSmallIcon(R.drawable.ic_stat_dumbbell)
            .setColor(0xFF22C55E)
            .setContentTitle(title)
            .setContentText(body)
            .setWhen(completedAtMs)
            .setShowWhen(true)
            .setUsesChronometer(true)
            .setChronometerCountDown(false)
            .setOngoing(true)
            .setAutoCancel(false)
            .setOnlyAlertOnce(false)
            .setVisibility(Notification.VISIBILITY_PUBLIC)
            .setCategory(Notification.CATEGORY_ALARM)
            .setContentIntent(openPi)
            .addAction(stopAction)
            .addAction(startSetAction);

        return builder.build();
    }

    static void ensureSilentAlarmChannel(Context context) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) {
            return;
        }
        NotificationManager nm = context.getSystemService(NotificationManager.class);
        if (nm == null) {
            return;
        }
        nm.deleteNotificationChannel("fittracker_rest_timer_finished");
        nm.deleteNotificationChannel("fittracker_rest_timer_finished_v2");
        nm.deleteNotificationChannel("fittracker_rest_timer_alarm_v3");

        if (nm.getNotificationChannel(RestTimerController.CHANNEL_FINISHED) == null) {
            NotificationChannel ch = new NotificationChannel(
                RestTimerController.CHANNEL_FINISHED,
                "Sveglia fine recupero",
                NotificationManager.IMPORTANCE_HIGH
            );
            ch.setDescription("Avviso sonoro e schermata a tutto schermo al termine del recupero");
            // Sound & vibration are driven by RestTimerAlarmService so pulling down the shade never stops them.
            ch.setSound(null, null);
            ch.enableVibration(false);
            ch.enableLights(true);
            ch.setLightColor(0xFF22C55E);
            ch.setBypassDnd(false);
            ch.setLockscreenVisibility(Notification.VISIBILITY_PUBLIC);
            nm.createNotificationChannel(ch);
        }
    }

    private void acquireWakeLock() {
        PowerManager pm = (PowerManager) getSystemService(Context.POWER_SERVICE);
        if (pm == null) {
            return;
        }
        if (wakeLock == null) {
            wakeLock = pm.newWakeLock(
                PowerManager.PARTIAL_WAKE_LOCK,
                "fittracker:rest_timer_alarm_service"
            );
        }
        if (!wakeLock.isHeld()) {
            wakeLock.acquire(AUTO_STOP_TIMEOUT_MS + 5_000L);
        }
    }

    private void requestAudioDuckingFocus() {
        audioManager = (AudioManager) getSystemService(Context.AUDIO_SERVICE);
        if (audioManager == null) {
            return;
        }
        AudioAttributes attrs = new AudioAttributes.Builder()
            .setUsage(AudioAttributes.USAGE_ALARM)
            .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
            .build();
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            audioFocusRequest = new AudioFocusRequest.Builder(
                AudioManager.AUDIOFOCUS_GAIN_TRANSIENT_MAY_DUCK
            )
                .setAudioAttributes(attrs)
                .setWillPauseWhenDucked(false)
                .setAcceptsDelayedFocusGain(false)
                .build();
            try {
                audioManager.requestAudioFocus(audioFocusRequest);
            } catch (RuntimeException ignored) {
                // Ignore audio focus denial
            }
        }
    }

    private void startAlarmAudio() {
        releaseMediaPlayer();

        int usage = AudioAttributes.USAGE_ALARM;
        if (audioManager != null) {
            int alarmVol = audioManager.getStreamVolume(AudioManager.STREAM_ALARM);
            if (alarmVol <= 0) {
                usage = AudioAttributes.USAGE_MEDIA;
            }
        }

        Uri alarmUri = RingtoneManager.getDefaultUri(RingtoneManager.TYPE_ALARM);
        if (alarmUri == null) {
            alarmUri = RingtoneManager.getDefaultUri(RingtoneManager.TYPE_RINGTONE);
        }
        if (alarmUri == null) {
            alarmUri = RingtoneManager.getDefaultUri(RingtoneManager.TYPE_NOTIFICATION);
        }

        if (alarmUri != null) {
            try {
                MediaPlayer mp = new MediaPlayer();
                mp.setAudioAttributes(
                    new AudioAttributes.Builder()
                        .setUsage(usage)
                        .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
                        .build()
                );
                mp.setDataSource(this, alarmUri);
                mp.setLooping(true);
                mp.setVolume(1.0f, 1.0f);
                mp.prepare();
                mp.start();
                mediaPlayer = mp;
                return;
            } catch (Exception ignored) {
                releaseMediaPlayer();
            }
        }

        startToneFallback(usage == AudioAttributes.USAGE_MEDIA
            ? AudioManager.STREAM_MUSIC
            : AudioManager.STREAM_ALARM);
    }

    private void startToneFallback(int streamType) {
        stopToneFallback();
        try {
            toneGenerator = new ToneGenerator(streamType, 100);
            toneLoopRunnable = new Runnable() {
                @Override
                public void run() {
                    if (!ringing || toneGenerator == null) {
                        return;
                    }
                    try {
                        toneGenerator.startTone(ToneGenerator.TONE_CDMA_ALERT_CALL_GUARD, 420);
                    } catch (RuntimeException ignored) {
                        // Ignore tone errors
                    }
                    handler.postDelayed(this, 850L);
                }
            };
            handler.post(toneLoopRunnable);
        } catch (RuntimeException ignored) {
            toneGenerator = null;
        }
    }

    private void stopToneFallback() {
        if (toneLoopRunnable != null) {
            handler.removeCallbacks(toneLoopRunnable);
            toneLoopRunnable = null;
        }
        if (toneGenerator != null) {
            try {
                toneGenerator.stopTone();
                toneGenerator.release();
            } catch (RuntimeException ignored) {
                // Ignore
            }
            toneGenerator = null;
        }
    }

    private void startContinuousVibration() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
            VibratorManager vm = (VibratorManager) getSystemService(Context.VIBRATOR_MANAGER_SERVICE);
            vibrator = vm != null ? vm.getDefaultVibrator() : null;
        } else {
            vibrator = (Vibrator) getSystemService(Context.VIBRATOR_SERVICE);
        }
        if (vibrator == null || !vibrator.hasVibrator()) {
            return;
        }

        try {
            VibrationEffect effect = VibrationEffect.createWaveform(VIBRATION_PATTERN, 0);
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
                VibrationAttributes attrs = new VibrationAttributes.Builder()
                    .setUsage(VibrationAttributes.USAGE_ALARM)
                    .build();
                vibrator.vibrate(effect, attrs);
            } else {
                AudioAttributes attrs = new AudioAttributes.Builder()
                    .setUsage(AudioAttributes.USAGE_ALARM)
                    .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
                    .build();
                vibrator.vibrate(effect, attrs);
            }
        } catch (RuntimeException ignored) {
            // Ignore vibrator errors on unsupported hardware
        }
    }

    private void stopPlaybackAndVibrate() {
        ringing = false;
        handler.removeCallbacks(autoStopRunnable);
        stopToneFallback();
        releaseMediaPlayer();

        if (vibrator != null) {
            try {
                vibrator.cancel();
            } catch (RuntimeException ignored) {
                // Ignore
            }
            vibrator = null;
        }

        if (audioManager != null && Build.VERSION.SDK_INT >= Build.VERSION_CODES.O && audioFocusRequest != null) {
            try {
                audioManager.abandonAudioFocusRequest(audioFocusRequest);
            } catch (RuntimeException ignored) {
                // Ignore
            }
            audioFocusRequest = null;
        }

        if (wakeLock != null && wakeLock.isHeld()) {
            try {
                wakeLock.release();
            } catch (RuntimeException ignored) {
                // Ignore
            }
        }

        Intent stopped = new Intent(ACTION_ALARM_STOPPED);
        stopped.setPackage(getPackageName());
        sendBroadcast(stopped);
    }

    private void releaseMediaPlayer() {
        if (mediaPlayer != null) {
            try {
                if (mediaPlayer.isPlaying()) {
                    mediaPlayer.stop();
                }
            } catch (IllegalStateException ignored) {
                // Ignore
            }
            try {
                mediaPlayer.release();
            } catch (RuntimeException ignored) {
                // Ignore
            }
            mediaPlayer = null;
        }
    }

    private static String nonNull(String value) {
        return value != null ? value.trim() : "";
    }
}
