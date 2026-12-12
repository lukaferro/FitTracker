package com.lucaferro.fittracker;

import android.animation.Animator;
import android.animation.AnimatorListenerAdapter;
import android.animation.AnimatorSet;
import android.animation.ObjectAnimator;
import android.content.Intent;
import android.os.Bundle;
import android.view.View;
import android.view.animation.AccelerateInterpolator;
import androidx.activity.EdgeToEdge;
import androidx.activity.OnBackPressedCallback;
import androidx.core.graphics.Insets;
import androidx.core.splashscreen.SplashScreen;
import androidx.core.view.ViewCompat;
import androidx.core.view.WindowInsetsCompat;
import com.getcapacitor.BridgeActivity;
import java.util.ArrayList;
import java.util.List;

public class MainActivity extends BridgeActivity {

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        SplashScreen splashScreen = SplashScreen.installSplashScreen(this);
        registerPlugin(AppUpdaterPlugin.class);
        registerPlugin(RestTimerNativePlugin.class);
        super.onCreate(savedInstanceState);
        EdgeToEdge.enable(this);
        View contentView = findViewById(android.R.id.content);
        if (contentView != null) {
            ViewCompat.setOnApplyWindowInsetsListener(contentView, (v, windowInsets) -> {
                Insets imeInsets = windowInsets.getInsets(WindowInsetsCompat.Type.ime());
                v.setPadding(0, 0, 0, imeInsets.bottom);
                return windowInsets;
            });
        }
        handleRestTimerIntent(getIntent(), false);

        splashScreen.setOnExitAnimationListener(splashScreenView -> {
            try {
                View rootView = splashScreenView.getView();
                View iconView = splashScreenView.getIconView();

                List<Animator> glitchAnims = new ArrayList<>();
                glitchAnims.add(ObjectAnimator.ofFloat(
                    rootView,
                    View.TRANSLATION_X,
                    0f, -24f, 28f, -20f, 18f, -12f, 10f, 0f
                ));
                glitchAnims.add(ObjectAnimator.ofFloat(
                    rootView,
                    View.TRANSLATION_Y,
                    0f, 6f, -8f, 5f, -4f, 0f
                ));
                glitchAnims.add(ObjectAnimator.ofFloat(
                    rootView,
                    View.ALPHA,
                    1f, 0.72f, 1f, 0.5f, 0.95f, 0.45f, 1f
                ));
                glitchAnims.add(ObjectAnimator.ofFloat(
                    rootView,
                    View.SCALE_X,
                    1f, 1.06f, 0.96f, 1.04f, 1f
                ));

                if (iconView != null) {
                    glitchAnims.add(ObjectAnimator.ofFloat(
                        iconView,
                        View.TRANSLATION_X,
                        0f, 22f, -26f, 18f, -14f, 0f
                    ));
                }

                AnimatorSet glitchBurst = new AnimatorSet();
                glitchBurst.playTogether(glitchAnims);
                glitchBurst.setDuration(280);

                List<Animator> exitAnims = new ArrayList<>();
                exitAnims.add(ObjectAnimator.ofFloat(rootView, View.ALPHA, 1f, 0f));
                exitAnims.add(ObjectAnimator.ofFloat(rootView, View.SCALE_X, 1f, 0.92f));
                exitAnims.add(ObjectAnimator.ofFloat(rootView, View.SCALE_Y, 1f, 0.92f));

                if (iconView != null) {
                    exitAnims.add(ObjectAnimator.ofFloat(iconView, View.SCALE_X, 1f, 1.15f, 0.52f));
                    exitAnims.add(ObjectAnimator.ofFloat(iconView, View.SCALE_Y, 1f, 1.15f, 0.52f));
                }

                AnimatorSet recedeExit = new AnimatorSet();
                recedeExit.playTogether(exitAnims);
                recedeExit.setDuration(380);
                recedeExit.setInterpolator(new AccelerateInterpolator());

                AnimatorSet fullSequence = new AnimatorSet();
                fullSequence.playSequentially(glitchBurst, recedeExit);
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
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
        handleRestTimerIntent(intent, true);
    }

    private void handleRestTimerIntent(Intent intent, boolean emitEvent) {
        if (intent == null || !RestTimerController.ACTION_OPEN_WORKOUT.equals(intent.getAction())) {
            return;
        }
        String workoutId = intent.getStringExtra(RestTimerController.EXTRA_WORKOUT_ID);
        if (workoutId != null && !workoutId.trim().isEmpty()) {
            String trimmed = workoutId.trim();
            RestTimerStore.setPendingOpenWorkoutId(this, trimmed);
            if (emitEvent) {
                RestTimerNativePlugin.emitOpenWorkout(trimmed);
            }
        }
    }
}
