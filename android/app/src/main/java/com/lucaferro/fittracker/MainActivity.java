package com.lucaferro.fittracker;

import android.animation.Animator;
import android.animation.AnimatorListenerAdapter;
import android.animation.AnimatorSet;
import android.animation.ObjectAnimator;
import android.content.Intent;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.view.View;
import android.view.animation.AccelerateInterpolator;
import androidx.activity.EdgeToEdge;
import androidx.activity.OnBackPressedCallback;
import androidx.core.splashscreen.SplashScreen;
import com.getcapacitor.BridgeActivity;
import java.util.ArrayList;
import java.util.List;

public class MainActivity extends BridgeActivity {

    private volatile boolean keepSplashOnScreen = true;
    private final Handler splashHandler = new Handler(Looper.getMainLooper());

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        SplashScreen splashScreen = SplashScreen.installSplashScreen(this);
        splashScreen.setKeepOnScreenCondition(() -> keepSplashOnScreen);
        splashHandler.postDelayed(() -> keepSplashOnScreen = false, 220L);
        registerPlugin(AppUpdaterPlugin.class);
        registerPlugin(RestTimerNativePlugin.class);
        super.onCreate(savedInstanceState);
        EdgeToEdge.enable(this);
        handleRestTimerIntent(getIntent(), false);

        splashScreen.setOnExitAnimationListener(splashScreenView -> {
            try {
                View rootView = splashScreenView.getView();
                View iconView = splashScreenView.getIconView();

                // Keep rootView 100% opaque during the glitch burst so app UI never bleeds through.
                rootView.setAlpha(1f);
                rootView.setTranslationX(0f);
                rootView.setTranslationY(0f);
                rootView.setScaleX(1f);
                rootView.setScaleY(1f);

                AnimatorSet fullSequence = new AnimatorSet();
                List<Animator> exitAnims = new ArrayList<>();
                exitAnims.add(ObjectAnimator.ofFloat(rootView, View.ALPHA, 1f, 0f));

                if (iconView != null) {
                    List<Animator> glitchAnims = new ArrayList<>();
                    glitchAnims.add(ObjectAnimator.ofFloat(
                        iconView,
                        View.TRANSLATION_X,
                        0f, -22f, 26f, -18f, 16f, -10f, 8f, 0f
                    ));
                    glitchAnims.add(ObjectAnimator.ofFloat(
                        iconView,
                        View.TRANSLATION_Y,
                        0f, 6f, -8f, 5f, -4f, 0f
                    ));
                    glitchAnims.add(ObjectAnimator.ofFloat(
                        iconView,
                        View.ALPHA,
                        1f, 0.72f, 1f, 0.5f, 0.95f, 0.45f, 1f
                    ));
                    glitchAnims.add(ObjectAnimator.ofFloat(
                        iconView,
                        View.SCALE_X,
                        1f, 1.08f, 0.94f, 1.05f, 1f
                    ));

                    AnimatorSet glitchBurst = new AnimatorSet();
                    glitchBurst.playTogether(glitchAnims);
                    glitchBurst.setDuration(280);

                    exitAnims.add(ObjectAnimator.ofFloat(iconView, View.SCALE_X, 1f, 0.72f));
                    exitAnims.add(ObjectAnimator.ofFloat(iconView, View.SCALE_Y, 1f, 0.72f));
                    exitAnims.add(ObjectAnimator.ofFloat(iconView, View.ALPHA, 1f, 0f));

                    AnimatorSet recedeExit = new AnimatorSet();
                    recedeExit.playTogether(exitAnims);
                    recedeExit.setDuration(260);
                    recedeExit.setInterpolator(new AccelerateInterpolator());

                    fullSequence.playSequentially(glitchBurst, recedeExit);
                } else {
                    AnimatorSet recedeExit = new AnimatorSet();
                    recedeExit.playTogether(exitAnims);
                    recedeExit.setDuration(260);
                    recedeExit.setInterpolator(new AccelerateInterpolator());
                    fullSequence.play(recedeExit);
                }

                fullSequence.addListener(new AnimatorListenerAdapter() {
                    @Override
                    public void onAnimationEnd(Animator animation) {
                        splashScreenView.remove();
                    }
                });
                fullSequence.start();
            } catch (Exception ex) {
                splashScreenView.remove();
            }
        });

        getOnBackPressedDispatcher().addCallback(this, new OnBackPressedCallback(true) {
            @Override
            public void handleOnBackPressed() {
                if (getBridge() != null
                        && getBridge().getWebView() != null
                        && getBridge().getWebView().canGoBack()) {
                    getBridge().getWebView().goBack();
                } else {
                    moveTaskToBack(true);
                }
            }
        });
    }

    @Override
    public void onDestroy() {
        splashHandler.removeCallbacksAndMessages(null);
        super.onDestroy();
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
        handleRestTimerIntent(intent, true);
    }

    private void handleRestTimerIntent(Intent intent, boolean emitEvent) {
        if (intent == null || !RestTimerController.ACTION_OPEN_WORKOUT.equals(intent.getAction())) {
            return;
        }
        RestTimerController.onAppForegrounded(this);
        String workoutId = intent.getStringExtra(RestTimerController.EXTRA_WORKOUT_ID);
        String exerciseId = intent.getStringExtra(RestTimerController.EXTRA_EXERCISE_ID);
        if (workoutId != null && !workoutId.trim().isEmpty()) {
            String trimmedWorkout = workoutId.trim();
            String trimmedExercise =
                exerciseId != null && !exerciseId.trim().isEmpty()
                    ? exerciseId.trim()
                    : null;
            RestTimerStore.setPendingOpenTarget(this, trimmedWorkout, trimmedExercise);
            if (emitEvent) {
                RestTimerNativePlugin.emitOpenWorkout(trimmedWorkout, trimmedExercise);
            }
        }
    }
}
