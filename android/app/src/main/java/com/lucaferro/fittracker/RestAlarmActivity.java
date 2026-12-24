package com.lucaferro.fittracker;

import android.animation.ObjectAnimator;
import android.animation.ValueAnimator;
import android.app.Activity;
import android.app.KeyguardManager;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.graphics.Color;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.os.Build;
import android.os.Bundle;
import android.util.TypedValue;
import android.view.Gravity;
import android.view.View;
import android.view.WindowManager;
import android.widget.Button;
import android.widget.ImageView;
import android.widget.LinearLayout;
import android.widget.TextView;
import androidx.core.content.ContextCompat;

/**
 * Full-screen lock-screen alarm UI styled in B Cyber Edge (Issue #1).
 */
public class RestAlarmActivity extends Activity {

    private ObjectAnimator pulseAnimator;
    private boolean receiverRegistered = false;

    private final BroadcastReceiver stopReceiver = new BroadcastReceiver() {
        @Override
        public void onReceive(Context context, Intent intent) {
            finish();
        }
    };

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O_MR1) {
            setShowWhenLocked(true);
            setTurnScreenOn(true);
        } else {
            getWindow().addFlags(
                WindowManager.LayoutParams.FLAG_SHOW_WHEN_LOCKED
                    | WindowManager.LayoutParams.FLAG_TURN_SCREEN_ON
            );
        }
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);

        Intent intent = getIntent();
        String title = intent != null && intent.getStringExtra(RestTimerAlarmService.EXTRA_TITLE) != null
            ? intent.getStringExtra(RestTimerAlarmService.EXTRA_TITLE)
            : "RECUPERO TERMINATO";
        String exerciseName = intent != null ? nonNull(intent.getStringExtra(RestTimerAlarmService.EXTRA_EXERCISE_NAME)) : "";
        String setInfo = intent != null ? nonNull(intent.getStringExtra(RestTimerAlarmService.EXTRA_SET_INFO)) : "";
        String workoutId = intent != null ? nonNull(intent.getStringExtra(RestTimerAlarmService.EXTRA_WORKOUT_ID)) : "";
        String exerciseId = intent != null ? nonNull(intent.getStringExtra(RestTimerAlarmService.EXTRA_EXERCISE_ID)) : "";
        String stopLabel = intent != null && intent.getStringExtra(RestTimerAlarmService.EXTRA_STOP_LABEL) != null
            ? intent.getStringExtra(RestTimerAlarmService.EXTRA_STOP_LABEL)
            : "FERMA SVEGLIA";

        LinearLayout root = new LinearLayout(this);
        root.setOrientation(LinearLayout.VERTICAL);
        root.setGravity(Gravity.CENTER);
        root.setBackgroundColor(Color.parseColor("#05070D"));
        int pad = dp(24);
        root.setPadding(pad, pad, pad, pad);

        LinearLayout card = new LinearLayout(this);
        card.setOrientation(LinearLayout.VERTICAL);
        card.setGravity(Gravity.CENTER_HORIZONTAL);
        int cardPad = dp(28);
        card.setPadding(cardPad, cardPad, cardPad, cardPad);
        GradientDrawable cardBg = new GradientDrawable();
        cardBg.setColor(Color.parseColor("#0B0E17"));
        cardBg.setStroke(dp(2), Color.parseColor("#22C55E"));
        cardBg.setCornerRadius(dp(12));
        card.setBackground(cardBg);

        ImageView icon = new ImageView(this);
        icon.setImageResource(R.drawable.ic_stat_dumbbell);
        icon.setColorFilter(Color.parseColor("#22C55E"));
        LinearLayout.LayoutParams iconLp = new LinearLayout.LayoutParams(dp(44), dp(44));
        iconLp.bottomMargin = dp(12);
        card.addView(icon, iconLp);

        TextView badge = new TextView(this);
        badge.setText(title.toUpperCase());
        badge.setTextColor(Color.parseColor("#22C55E"));
        badge.setTypeface(Typeface.MONOSPACE, Typeface.BOLD);
        badge.setTextSize(TypedValue.COMPLEX_UNIT_SP, 12);
        badge.setLetterSpacing(0.14f);
        card.addView(badge);

        TextView timeView = new TextView(this);
        timeView.setText("00:00");
        timeView.setTextColor(Color.parseColor("#E1E2EC"));
        timeView.setTypeface(Typeface.MONOSPACE, Typeface.BOLD);
        timeView.setTextSize(TypedValue.COMPLEX_UNIT_SP, 58);
        timeView.setFontFeatureSettings("tnum");
        LinearLayout.LayoutParams timeLp = new LinearLayout.LayoutParams(
            LinearLayout.LayoutParams.WRAP_CONTENT,
            LinearLayout.LayoutParams.WRAP_CONTENT
        );
        timeLp.topMargin = dp(8);
        timeLp.bottomMargin = dp(8);
        card.addView(timeView, timeLp);

        String subtitle = !exerciseName.isEmpty()
            ? (!setInfo.isEmpty() ? exerciseName + " · " + setInfo : exerciseName)
            : "Pronto per la prossima serie";
        TextView subView = new TextView(this);
        subView.setText(subtitle);
        subView.setTextColor(Color.parseColor("#A9ABB4"));
        subView.setTextSize(TypedValue.COMPLEX_UNIT_SP, 15);
        subView.setGravity(Gravity.CENTER);
        LinearLayout.LayoutParams subLp = new LinearLayout.LayoutParams(
            LinearLayout.LayoutParams.MATCH_PARENT,
            LinearLayout.LayoutParams.WRAP_CONTENT
        );
        subLp.bottomMargin = dp(28);
        card.addView(subView, subLp);

        Button stopBtn = new Button(this);
        stopBtn.setText(stopLabel.toUpperCase());
        stopBtn.setTextColor(Color.parseColor("#05070D"));
        stopBtn.setTypeface(Typeface.MONOSPACE, Typeface.BOLD);
        stopBtn.setTextSize(TypedValue.COMPLEX_UNIT_SP, 14);
        GradientDrawable stopBg = new GradientDrawable();
        stopBg.setColor(Color.parseColor("#22C55E"));
        stopBg.setCornerRadius(dp(6));
        stopBtn.setBackground(stopBg);
        LinearLayout.LayoutParams stopLp = new LinearLayout.LayoutParams(
            LinearLayout.LayoutParams.MATCH_PARENT,
            dp(56)
        );
        stopLp.bottomMargin = dp(12);
        stopBtn.setOnClickListener(v -> {
            RestTimerController.dismissFinishedAlarm(this);
            finish();
        });
        card.addView(stopBtn, stopLp);

        Button openBtn = new Button(this);
        openBtn.setText("VAI ALL'ESERCIZIO");
        openBtn.setTextColor(Color.parseColor("#22D3EE"));
        openBtn.setTypeface(Typeface.MONOSPACE, Typeface.BOLD);
        openBtn.setTextSize(TypedValue.COMPLEX_UNIT_SP, 13);
        GradientDrawable openBg = new GradientDrawable();
        openBg.setColor(Color.parseColor("#083344"));
        openBg.setStroke(dp(1), Color.parseColor("#22D3EE"));
        openBg.setCornerRadius(dp(6));
        openBtn.setBackground(openBg);
        LinearLayout.LayoutParams openLp = new LinearLayout.LayoutParams(
            LinearLayout.LayoutParams.MATCH_PARENT,
            dp(50)
        );
        openBtn.setOnClickListener(v -> openWorkoutAndClose(workoutId, exerciseId));
        card.addView(openBtn, openLp);

        root.addView(
            card,
            new LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT,
                LinearLayout.LayoutParams.WRAP_CONTENT
            )
        );
        setContentView(root);

        pulseAnimator = ObjectAnimator.ofFloat(card, View.ALPHA, 1f, 0.72f, 1f);
        pulseAnimator.setDuration(1100L);
        pulseAnimator.setRepeatCount(ValueAnimator.INFINITE);
        pulseAnimator.start();

        IntentFilter filter = new IntentFilter(RestTimerAlarmService.ACTION_ALARM_STOPPED);
        ContextCompat.registerReceiver(
            this,
            stopReceiver,
            filter,
            ContextCompat.RECEIVER_NOT_EXPORTED
        );
        receiverRegistered = true;
    }

    @Override
    protected void onDestroy() {
        if (pulseAnimator != null) {
            pulseAnimator.cancel();
            pulseAnimator = null;
        }
        if (receiverRegistered) {
            try {
                unregisterReceiver(stopReceiver);
            } catch (IllegalArgumentException ignored) {
                // Ignore
            }
            receiverRegistered = false;
        }
        super.onDestroy();
    }

    private void openWorkoutAndClose(String workoutId, String exerciseId) {
        RestTimerController.dismissFinishedAlarm(this);
        Runnable launch = () -> {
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
            startActivity(openIntent);
            finish();
        };

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            KeyguardManager km = (KeyguardManager) getSystemService(Context.KEYGUARD_SERVICE);
            if (km != null && km.isKeyguardLocked()) {
                km.requestDismissKeyguard(this, new KeyguardManager.KeyguardDismissCallback() {
                    @Override
                    public void onDismissSucceeded() {
                        launch.run();
                    }

                    @Override
                    public void onDismissCancelled() {
                        launch.run();
                    }

                    @Override
                    public void onDismissError() {
                        launch.run();
                    }
                });
                return;
            }
        }
        launch.run();
    }

    private int dp(int value) {
        return Math.round(TypedValue.applyDimension(
            TypedValue.COMPLEX_UNIT_DIP,
            value,
            getResources().getDisplayMetrics()
        ));
    }

    private static String nonNull(String value) {
        return value != null ? value.trim() : "";
    }
}
