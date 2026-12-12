import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  effect,
  inject,
  OnInit,
} from '@angular/core';
import { Router, RouterOutlet } from '@angular/router';
import { Capacitor } from '@capacitor/core';
import { StatusBar, Style } from '@capacitor/status-bar';
import { AppUpdateService } from './core/services/app-update.service';
import { AuthService } from './core/services/auth.service';
import { TimerService } from './core/services/timer.service';
import { UserPreferencesService } from './core/services/user-preferences.service';
import { WorkoutService } from './core/services/workout.service';
import { HistoryService } from './features/history/history.service';
import { AmbientGlitchService } from './features/shared/ambient-glitch.service';

@Component({
  imports: [RouterOutlet],
  selector: 'app-root',
  templateUrl: './app.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class App implements OnInit {
  protected readonly ambientGlitch = inject(AmbientGlitchService);
  protected readonly appUpdate = inject(AppUpdateService);
  private readonly authService = inject(AuthService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly router = inject(Router);
  private readonly timerService = inject(TimerService);
  private readonly userPreferences = inject(UserPreferencesService);
  private readonly workoutService = inject(WorkoutService);
  private readonly historyService = inject(HistoryService);

  private prewarmed = false;

  constructor() {
    effect(() => {
      const session = this.authService.session();
      if (session !== null && !this.prewarmed) {
        this.prewarmed = true;
        void this.userPreferences.loadPreferences();
        void this.workoutService.loadWorkoutsAndHistory();
        void this.historyService.loadHistory();
        void this.timerService.requestNativePermissionsOnStartup();
      }
    });

    effect(() => {
      const initialized = this.authService.isInitialized();
      const session = this.authService.session();
      const pendingWorkoutId = this.timerService.pendingOpenWorkoutId();
      const deferredWorkoutId = this.timerService.deferredOpenWorkoutId();
      const isOnline = this.workoutService.isOnline();

      if (!initialized || session === null) {
        return;
      }

      if (pendingWorkoutId) {
        this.timerService.clearPendingOpenWorkoutId();
        void this.router.navigate(['/workout', pendingWorkoutId]);
        return;
      }

      if (deferredWorkoutId && isOnline) {
        this.timerService.clearDeferredOpenWorkoutId();
        void this.router.navigate(['/workout', deferredWorkoutId]);
      }
    });
  }

  ngOnInit(): void {
    void this.configureNativeStatusBar();
    this.setupKeyboardAutoScroll();
    void this.appUpdate.checkForUpdates(true);
  }

  private setupKeyboardAutoScroll(): void {
    if (typeof window === 'undefined' || typeof document === 'undefined') {
      return;
    }

    let scrollTimeoutId: ReturnType<typeof setTimeout> | null = null;
    const excludedTypes = new Set([
      'checkbox',
      'radio',
      'button',
      'submit',
      'reset',
      'file',
    ]);

    const keepFocusedFieldVisible = (): void => {
      const active = document.activeElement;
      if (
        !(active instanceof HTMLInputElement || active instanceof HTMLTextAreaElement)
      ) {
        return;
      }
      if (
        active instanceof HTMLInputElement &&
        excludedTypes.has((active.type || 'text').toLowerCase())
      ) {
        return;
      }

      const rect = active.getBoundingClientRect();
      const visibleHeight = window.visualViewport?.height ?? window.innerHeight;
      const topMargin = 104;
      const bottomMargin = Math.max(topMargin + 48, visibleHeight - 40);

      if (rect.top < topMargin || rect.bottom > bottomMargin) {
        active.scrollIntoView({
          behavior: 'smooth',
          block: 'center',
          inline: 'nearest',
        });
      }
    };

    const scheduleCheck = (): void => {
      if (scrollTimeoutId !== null) {
        clearTimeout(scrollTimeoutId);
      }
      scrollTimeoutId = setTimeout(() => {
        scrollTimeoutId = null;
        keepFocusedFieldVisible();
      }, 180);
    };

    const onFocusIn = (): void => {
      scheduleCheck();
    };

    const onViewportResize = (): void => {
      keepFocusedFieldVisible();
    };

    document.addEventListener('focusin', onFocusIn, true);
    window.visualViewport?.addEventListener('resize', onViewportResize);

    this.destroyRef.onDestroy(() => {
      if (scrollTimeoutId !== null) {
        clearTimeout(scrollTimeoutId);
      }
      document.removeEventListener('focusin', onFocusIn, true);
      window.visualViewport?.removeEventListener('resize', onViewportResize);
    });
  }

  private async configureNativeStatusBar(): Promise<void> {
    if (!Capacitor.isNativePlatform()) {
      return;
    }

    try {
      await StatusBar.setOverlaysWebView({ overlay: false });
      await StatusBar.setBackgroundColor({ color: '#05070D' });
      await StatusBar.setStyle({ style: Style.Dark });
    } catch {
      // Ignore StatusBar configuration errors on unsupported platforms
    }
  }
}
