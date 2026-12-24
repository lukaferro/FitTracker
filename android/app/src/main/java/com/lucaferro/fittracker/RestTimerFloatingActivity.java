package com.lucaferro.fittracker;

import android.app.Activity;
import android.content.Context;
import android.content.Intent;
import android.graphics.Canvas;
import android.graphics.Color;
import android.graphics.Paint;
import android.graphics.Path;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.util.TypedValue;
import android.view.Gravity;
import android.view.View;
import android.widget.Button;
import android.widget.FrameLayout;
import android.widget.ImageView;
import android.widget.LinearLayout;
import android.widget.ProgressBar;
import android.widget.TextView;
import java.util.Locale;

/**
 * Floating B Cyber Edge timer HUD launched when tapping the Samsung One UI
 * status-bar pill / Live Update notification (Issue #6).
 */
public class RestTimerFloatingActivity extends Activity {

    private final Handler handler = new Handler(Looper.getMainLooper());
    private CyberCutCardView cardView;
    private ImageView dumbbellIcon;
    private TextView badgeView;
    private TextView timeView;
    private TextView subtitleView;
    private ProgressBar progressBar;
    private Button pauseResumeBtn;
    private Button add15Btn;
    private Button skipBtn;
    private Button openAppBtn;

    private final Runnable ticker = new Runnable() {
        @Override
        public void run() {
            renderState();
            handler.postDelayed(this, 200L);
        }
    };

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);

        FrameLayout backdrop = new FrameLayout(this);
        backdrop.setBackgroundColor(Color.parseColor("#66000000"));
        backdrop.setOnClickListener(v -> finish());

        int pad = dp(20);
        cardView = new CyberCutCardView(this);
        cardView.setOrientation(LinearLayout.VERTICAL);
        cardView.setGravity(Gravity.CENTER_HORIZONTAL);
        cardView.setPadding(pad, pad, pad, pad);
        cardView.setClickable(true);
        cardView.setFocusable(true);

        // Header chip
        LinearLayout headerRow = new LinearLayout(this);
        headerRow.setOrientation(LinearLayout.HORIZONTAL);
        headerRow.setGravity(Gravity.CENTER);
        dumbbellIcon = new ImageView(this);
        dumbbellIcon.setImageResource(R.drawable.ic_stat_dumbbell);
        LinearLayout.LayoutParams iconLp = new LinearLayout.LayoutParams(dp(18), dp(18));
        iconLp.rightMargin = dp(8);
        headerRow.addView(dumbbellIcon, iconLp);

        badgeView = new TextView(this);
        badgeView.setTypeface(Typeface.MONOSPACE, Typeface.BOLD);
        badgeView.setTextSize(TypedValue.COMPLEX_UNIT_SP, 12);
        badgeView.setLetterSpacing(0.12f);
        headerRow.addView(badgeView);
        cardView.addView(headerRow);

        // Countdown
        timeView = new TextView(this);
        timeView.setTextColor(Color.parseColor("#E1E2EC"));
        timeView.setTypeface(Typeface.MONOSPACE, Typeface.BOLD);
        timeView.setTextSize(TypedValue.COMPLEX_UNIT_SP, 44);
        timeView.setFontFeatureSettings("tnum");
        LinearLayout.LayoutParams timeLp = new LinearLayout.LayoutParams(
            LinearLayout.LayoutParams.WRAP_CONTENT,
            LinearLayout.LayoutParams.WRAP_CONTENT
        );
        timeLp.topMargin = dp(6);
        timeLp.bottomMargin = dp(2);
        cardView.addView(timeView, timeLp);

        // Subtitle (exercise + set info)
        subtitleView = new TextView(this);
        subtitleView.setTextColor(Color.parseColor("#A9ABB4"));
        subtitleView.setTextSize(TypedValue.COMPLEX_UNIT_SP, 13);
        subtitleView.setGravity(Gravity.CENTER);
        LinearLayout.LayoutParams subLp = new LinearLayout.LayoutParams(
            LinearLayout.LayoutParams.MATCH_PARENT,
            LinearLayout.LayoutParams.WRAP_CONTENT
        );
        subLp.bottomMargin = dp(14);
        cardView.addView(subtitleView, subLp);

        // Progress bar
        progressBar = new ProgressBar(this, null, android.R.attr.progressBarStyleHorizontal);
        progressBar.setMax(1000);
        LinearLayout.LayoutParams pbLp = new LinearLayout.LayoutParams(
            LinearLayout.LayoutParams.MATCH_PARENT,
            dp(6)
        );
        pbLp.bottomMargin = dp(18);
        cardView.addView(progressBar, pbLp);

        // Command buttons row
        LinearLayout btnRow = new LinearLayout(this);
        btnRow.setOrientation(LinearLayout.HORIZONTAL);
        btnRow.setGravity(Gravity.CENTER);

        pauseResumeBtn = buildActionButton("#0B0E17", "#22D3EE");
        add15Btn = buildActionButton("#0B0E17", "#E1E2EC");
        skipBtn = buildActionButton("#22D3EE", "#05070D");

        LinearLayout.LayoutParams b1 = new LinearLayout.LayoutParams(0, dp(46), 1f);
        b1.rightMargin = dp(8);
        LinearLayout.LayoutParams b2 = new LinearLayout.LayoutParams(0, dp(46), 1f);
        b2.rightMargin = dp(8);
        LinearLayout.LayoutParams b3 = new LinearLayout.LayoutParams(0, dp(46), 1f);

        btnRow.addView(pauseResumeBtn, b1);
        btnRow.addView(add15Btn, b2);
        btnRow.addView(skipBtn, b3);
        cardView.addView(btnRow, new LinearLayout.LayoutParams(
            LinearLayout.LayoutParams.MATCH_PARENT,
            LinearLayout.LayoutParams.WRAP_CONTENT
        ));

        openAppBtn = new Button(this);
        openAppBtn.setText("APRI ALLENAMENTO");
        openAppBtn.setTextColor(Color.parseColor("#E1E2EC"));
        openAppBtn.setTypeface(Typeface.MONOSPACE, Typeface.BOLD);
        openAppBtn.setTextSize(TypedValue.COMPLEX_UNIT_SP, 11);
        GradientDrawable openBg = new GradientDrawable();
        openBg.setColor(Color.parseColor("#111624"));
        openBg.setStroke(dp(1), Color.parseColor("#2E3038"));
        openBg.setCornerRadius(dp(4));
        openAppBtn.setBackground(openBg);
        LinearLayout.LayoutParams openLp = new LinearLayout.LayoutParams(
            LinearLayout.LayoutParams.MATCH_PARENT,
            dp(42)
        );
        openLp.topMargin = dp(10);
        cardView.addView(openAppBtn, openLp);

        FrameLayout.LayoutParams cardLp = new FrameLayout.LayoutParams(
            FrameLayout.LayoutParams.MATCH_PARENT,
            FrameLayout.LayoutParams.WRAP_CONTENT,
            Gravity.CENTER
        );
        int marginH = dp(24);
        cardLp.setMargins(marginH, 0, marginH, 0);
        backdrop.addView(cardView, cardLp);

        setContentView(backdrop);

        pauseResumeBtn.setOnClickListener(v -> {
            RestTimerStore.State s = RestTimerStore.loadNormalizedState(this);
            if (!s.active) {
                finish();
                return;
            }
            if (s.paused) {
                RestTimerController.resume(this);
            } else {
                RestTimerController.pause(this);
            }
            renderState();
        });

        add15Btn.setOnClickListener(v -> {
            RestTimerController.addSeconds(this, 15);
            renderState();
        });

        skipBtn.setOnClickListener(v -> {
            RestTimerController.cancel(this, true);
            finish();
        });

        openAppBtn.setOnClickListener(v -> {
            RestTimerStore.State s = RestTimerStore.loadNormalizedState(this);
            Intent openIntent = new Intent(this, MainActivity.class);
            openIntent.setAction(RestTimerController.ACTION_OPEN_WORKOUT);
            openIntent.addFlags(
                Intent.FLAG_ACTIVITY_NEW_TASK
                    | Intent.FLAG_ACTIVITY_SINGLE_TOP
                    | Intent.FLAG_ACTIVITY_CLEAR_TOP
            );
            if (s.workoutId != null && !s.workoutId.trim().isEmpty()) {
                openIntent.putExtra(RestTimerController.EXTRA_WORKOUT_ID, s.workoutId.trim());
            }
            if (s.exerciseId != null && !s.exerciseId.trim().isEmpty()) {
                openIntent.putExtra(RestTimerController.EXTRA_EXERCISE_ID, s.exerciseId.trim());
            }
            startActivity(openIntent);
            finish();
        });
    }

    @Override
    protected void onResume() {
        super.onResume();
        renderState();
        handler.postDelayed(ticker, 200L);
    }

    @Override
    protected void onPause() {
        handler.removeCallbacks(ticker);
        super.onPause();
    }

    private void renderState() {
        RestTimerStore.State s = RestTimerStore.loadNormalizedState(this);
        if (!s.active) {
            badgeView.setText("TERMINATO");
            timeView.setText("00:00");
            subtitleView.setText(s.labelFinishedBody);
            applyAccent(Color.parseColor("#22C55E"));
            progressBar.setProgress(1000);
            pauseResumeBtn.setEnabled(false);
            add15Btn.setEnabled(false);
            skipBtn.setText("CHIUDI");
            return;
        }

        int remainingSecs = s.paused
            ? s.remainingSeconds
            : (int) Math.max(0L, (s.endsAt - System.currentTimeMillis() + 999L) / 1000L);
        int totalSecs = Math.max(1, s.totalSeconds);
        int elapsedMs = s.paused
            ? Math.max(0, (totalSecs - remainingSecs) * 1000)
            : (int) Math.max(0L, totalSecs * 1000L - Math.max(0L, s.endsAt - System.currentTimeMillis()));
        int progress = Math.max(0, Math.min(1000, Math.round((elapsedMs / (float) (totalSecs * 1000)) * 1000f)));

        boolean urgentOrPaused = s.paused || remainingSecs <= 10;
        int accent = urgentOrPaused ? Color.parseColor("#F59E0B") : Color.parseColor("#22D3EE");

        applyAccent(accent);
        badgeView.setText(s.paused ? s.labelPausedPrefix.toUpperCase(Locale.getDefault()) : "RECUPERO");
        timeView.setText(formatTime(remainingSecs));

        String title = s.exerciseName != null && !s.exerciseName.trim().isEmpty()
            ? s.exerciseName.trim()
            : s.labelFallbackTitle;
        String sub = s.setInfo != null && !s.setInfo.trim().isEmpty()
            ? title + " · " + s.setInfo.trim()
            : title;
        subtitleView.setText(sub);
        progressBar.setProgress(progress);

        pauseResumeBtn.setEnabled(true);
        add15Btn.setEnabled(true);
        pauseResumeBtn.setText(s.paused ? s.labelResume.toUpperCase(Locale.getDefault()) : s.labelPause.toUpperCase(Locale.getDefault()));
        add15Btn.setText(s.labelAdd15);
        skipBtn.setText(s.labelSkip.toUpperCase(Locale.getDefault()));
    }

    private void applyAccent(int color) {
        cardView.setBorderColor(color);
        dumbbellIcon.setColorFilter(color);
        badgeView.setTextColor(color);
        progressBar.setProgressTintList(android.content.res.ColorStateList.valueOf(color));
        progressBar.setProgressBackgroundTintList(android.content.res.ColorStateList.valueOf(Color.parseColor("#191F32")));

        GradientDrawable skipBg = new GradientDrawable();
        skipBg.setColor(color);
        skipBg.setCornerRadius(dp(4));
        skipBtn.setBackground(skipBg);

        GradientDrawable pauseBg = new GradientDrawable();
        pauseBg.setColor(Color.parseColor("#0B0E17"));
        pauseBg.setStroke(dp(1), color);
        pauseBg.setCornerRadius(dp(4));
        pauseResumeBtn.setBackground(pauseBg);
        pauseResumeBtn.setTextColor(color);
    }

    private Button buildActionButton(String bgHex, String textHex) {
        Button btn = new Button(this);
        btn.setTextColor(Color.parseColor(textHex));
        btn.setTypeface(Typeface.MONOSPACE, Typeface.BOLD);
        btn.setTextSize(TypedValue.COMPLEX_UNIT_SP, 11);
        btn.setAllCaps(true);
        GradientDrawable bg = new GradientDrawable();
        bg.setColor(Color.parseColor(bgHex));
        bg.setStroke(dp(1), Color.parseColor("#2E3038"));
        bg.setCornerRadius(dp(4));
        btn.setBackground(bg);
        return btn;
    }

    private static String formatTime(int totalSeconds) {
        int clamped = Math.max(0, totalSeconds);
        return String.format(Locale.US, "%02d:%02d", clamped / 60, clamped % 60);
    }

    private int dp(int value) {
        return Math.round(TypedValue.applyDimension(
            TypedValue.COMPLEX_UNIT_DIP,
            value,
            getResources().getDisplayMetrics()
        ));
    }

    /**
     * Custom cut-corner B Cyber Edge graphite card with glowing border.
     */
    private static final class CyberCutCardView extends LinearLayout {
        private final Paint fillPaint = new Paint(Paint.ANTI_ALIAS_FLAG);
        private final Paint borderPaint = new Paint(Paint.ANTI_ALIAS_FLAG);
        private final Path path = new Path();
        private final float cutPx;
        private final float strokePx;

        CyberCutCardView(Context context) {
            super(context);
            setWillNotDraw(false);
            cutPx = TypedValue.applyDimension(
                TypedValue.COMPLEX_UNIT_DIP,
                14f,
                context.getResources().getDisplayMetrics()
            );
            strokePx = TypedValue.applyDimension(
                TypedValue.COMPLEX_UNIT_DIP,
                1.6f,
                context.getResources().getDisplayMetrics()
            );
            fillPaint.setStyle(Paint.Style.FILL);
            fillPaint.setColor(Color.parseColor("#F205070D"));
            borderPaint.setStyle(Paint.Style.STROKE);
            borderPaint.setStrokeWidth(strokePx);
            borderPaint.setColor(Color.parseColor("#22D3EE"));
        }

        void setBorderColor(int color) {
            borderPaint.setColor(color);
            invalidate();
        }

        @Override
        protected void onDraw(Canvas canvas) {
            float w = getWidth();
            float h = getHeight();
            float inset = strokePx / 2f;
            path.reset();
            path.moveTo(inset + cutPx, inset);
            path.lineTo(w - inset, inset);
            path.lineTo(w - inset, h - inset - cutPx);
            path.lineTo(w - inset - cutPx, h - inset);
            path.lineTo(inset, h - inset);
            path.lineTo(inset, inset + cutPx);
            path.close();

            canvas.drawPath(path, fillPaint);
            canvas.drawPath(path, borderPaint);
            super.onDraw(canvas);
        }
    }
}
