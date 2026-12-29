import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  effect,
  inject,
  OnInit,
  signal,
} from '@angular/core';
import {
  NavigationCancel,
  NavigationEnd,
  NavigationError,
  Router,
  RouterOutlet,
} from '@angular/router';
import { Capacitor } from '@capacitor/core';
import { StatusBar, Style } from '@capacitor/status-bar';
import { AppUpdateService } from './core/services/app-update.service';
import { AuthService } from './core/services/auth.service';
import { ReminderService } from './core/services/reminder.service';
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
  protected readonly routeReady = signal(false);
  private readonly authService = inject(AuthService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly router = inject(Router);
  private readonly reminderService = inject(ReminderService);
  private readonly timerService = inject(TimerService);
  private readonly userPreferences = inject(UserPreferencesService);
  private readonly workoutService = inject(WorkoutService);
  private readonly historyService = inject(HistoryService);

  private prewarmed = false;

  constructor() {
    const navSub = this.router.events.subscribe((event) => {
      if (
        event instanceof NavigationEnd ||
        event instanceof NavigationCancel ||
        event instanceof NavigationError
      ) {
        this.routeReady.set(true);
      }
    });
    this.destroyRef.onDestroy(() => navSub.unsubscribe());

    effect(() => {
      const session = this.authService.session();
      if (session !== null && !this.prewarmed) {
        this.prewarmed = true;
        void Promise.allSettled([
          this.userPreferences.loadPreferences(),
          this.workoutService.loadWorkoutsAndHistory(),
          this.historyService.loadHistory(),
        ]).then(() => {
          void this.reminderService.syncNativeReminders();
        });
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
        const focusExerciseId = this.timerService.pendingFocusExerciseId();
        this.timerService.clearPendingOpenWorkoutId();
        void this.router.navigate(['/workout', pendingWorkoutId], {
          queryParams: focusExerciseId
            ? { focusExercise: focusExerciseId }
            : undefined,
        });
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
    if (typeof document !== 'undefined') {
      const onVisibility = (): void => {
        if (!document.hidden && this.authService.session() !== null) {
          void this.reminderService.syncNativeReminders();
        }
      };
      document.addEventListener('visibilitychange', onVisibility);
      this.destroyRef.onDestroy(() => {
        document.removeEventListener('visibilitychange', onVisibility);
      });
    }
  }

  private setupKeyboardAutoScroll(): void {
    if (typeof window === 'undefined' || typeof document === 'undefined') {
      return;
    }

    let scrollTimeoutId: ReturnType<typeof setTimeout> | null = null;
    let blurTimeoutId: ReturnType<typeof setTimeout> | null = null;
    const excludedTypes = new Set([
      'checkbox',
      'radio',
      'button',
      'submit',
      'reset',
      'file',
      'range',
      'color',
      'hidden',
    ]);

    const isEditableField = (
      el: Element | null,
    ): el is HTMLInputElement | HTMLTextAreaElement => {
      if (el instanceof HTMLTextAreaElement) {
        return true;
      }
      if (el instanceof HTMLInputElement) {
        return !excludedTypes.has((el.type || 'text').toLowerCase());
      }
      return false;
    };

    const getVisibleHeight = (): number =>
      window.visualViewport
        ? Math.min(window.innerHeight, window.visualViewport.height)
        : window.innerHeight;

    const findScrollableAncestor = (el: HTMLElement): HTMLElement | null => {
      let current = el.parentElement;
      while (current && current !== document.body) {
        const overflowY = window.getComputedStyle(current).overflowY;
        if (
          (overflowY === 'auto' || overflowY === 'scroll') &&
          current.scrollHeight > current.clientHeight + 4
        ) {
          return current;
        }
        current = current.parentElement;
      }
      return null;
    };

    const isTouchOrNative =
      Capacitor.isNativePlatform() ||
      (typeof window.matchMedia === 'function' &&
        window.matchMedia('(pointer: coarse)').matches);

    let lastViewportHeight = getVisibleHeight();
    let maxViewportHeight = lastViewportHeight;

    const adjustFocusedFieldPosition = (): void => {
      const active = document.activeElement;
      if (!isEditableField(active)) {
        return;
      }

      const vvTop = window.visualViewport?.offsetTop ?? 0;
      const vvHeight = getVisibleHeight();

      const spacerBottom =
        document.querySelector('[data-safe-top-spacer]')?.getBoundingClientRect().bottom ??
        0;
      const stickyHeader = document.querySelector('header.sticky');
      let topObstruction = spacerBottom;
      if (stickyHeader) {
        const hRect = stickyHeader.getBoundingClientRect();
        if (hRect.height > 0 && hRect.bottom <= vvHeight * 0.45) {
          topObstruction = Math.max(spacerBottom, hRect.bottom);
        }
      }

      const scrollContainer = findScrollableAncestor(active);
      let bandTop = topObstruction + 16;
      let bandBottom = vvHeight - 24;
      if (scrollContainer) {
        const cRect = scrollContainer.getBoundingClientRect();
        bandTop = Math.max(topObstruction + 12, cRect.top - vvTop + 12);
        bandBottom = Math.min(vvHeight - 20, cRect.bottom - vvTop - 16);
      }

      const rect = active.getBoundingClientRect();
      const elTop = rect.top - vvTop;
      const elBottom = rect.bottom - vvTop;

      if (bandBottom > bandTop + rect.height && elTop >= bandTop && elBottom <= bandBottom) {
        return;
      }

      let deltaY: number;
      if (bandBottom <= bandTop + rect.height) {
        const targetTopInView =
          topObstruction + Math.max(8, (vvHeight - topObstruction - rect.height) / 2);
        deltaY = elTop - targetTopInView;
      } else if (elTop < bandTop) {
        deltaY = elTop - (bandTop + 12);
      } else {
        deltaY = elBottom - (bandBottom - 16);
      }

      if (scrollContainer) {
        const currentScrollTop = scrollContainer.scrollTop;
        const maxScroll = Math.max(
          0,
          scrollContainer.scrollHeight - scrollContainer.clientHeight,
        );
        const targetScrollTop = Math.max(0, Math.min(maxScroll, currentScrollTop + deltaY));
        if (Math.abs(targetScrollTop - currentScrollTop) >= 8) {
          scrollContainer.scrollTo({ top: targetScrollTop, behavior: 'smooth' });
        }
        return;
      }

      const currentScrollTop = window.scrollY;
      const maxScroll = Math.max(
        0,
        document.documentElement.scrollHeight - window.innerHeight,
      );
      const targetScrollTop = Math.max(0, Math.min(maxScroll, currentScrollTop + deltaY));
      if (Math.abs(targetScrollTop - currentScrollTop) >= 8) {
        window.scrollTo({ top: targetScrollTop, behavior: 'smooth' });
      }
    };

    const cancelPendingScroll = (): void => {
      if (scrollTimeoutId !== null) {
        clearTimeout(scrollTimeoutId);
        scrollTimeoutId = null;
      }
    };

    const scheduleSettledScroll = (): void => {
      cancelPendingScroll();
      scrollTimeoutId = setTimeout(() => {
        scrollTimeoutId = null;
        adjustFocusedFieldPosition();
      }, 280);
    };

    const onFocusIn = (event: FocusEvent): void => {
      const target = event.target instanceof Element ? event.target : document.activeElement;
      if (!isEditableField(target)) {
        return;
      }
      if (blurTimeoutId !== null) {
        clearTimeout(blurTimeoutId);
        blurTimeoutId = null;
      }
      if (isTouchOrNative) {
        document.body.classList.add('keyboard-open');
      }
      scheduleSettledScroll();
    };

    const onFocusOut = (): void => {
      if (blurTimeoutId !== null) {
        clearTimeout(blurTimeoutId);
      }
      blurTimeoutId = setTimeout(() => {
        blurTimeoutId = null;
        if (!isEditableField(document.activeElement)) {
          document.body.classList.remove('keyboard-open');
          cancelPendingScroll();
        }
      }, 120);
    };

    const onViewportResize = (): void => {
      const nextHeight = getVisibleHeight();
      if (nextHeight > maxViewportHeight) {
        maxViewportHeight = nextHeight;
      }

      if (nextHeight >= maxViewportHeight - 80) {
        document.body.classList.remove('keyboard-open');
        cancelPendingScroll();
      } else if (nextHeight < lastViewportHeight - 24 && isEditableField(document.activeElement)) {
        if (isTouchOrNative) {
          document.body.classList.add('keyboard-open');
        }
        scheduleSettledScroll();
      }

      lastViewportHeight = nextHeight;
    };

    const onTouchStart = (): void => {
      cancelPendingScroll();
    };

    document.addEventListener('focusin', onFocusIn, true);
    document.addEventListener('focusout', onFocusOut, true);
    window.visualViewport?.addEventListener('resize', onViewportResize);
    window.addEventListener('touchstart', onTouchStart, { passive: true });

    this.destroyRef.onDestroy(() => {
      cancelPendingScroll();
      if (blurTimeoutId !== null) {
        clearTimeout(blurTimeoutId);
      }
      document.body.classList.remove('keyboard-open');
      document.removeEventListener('focusin', onFocusIn, true);
      document.removeEventListener('focusout', onFocusOut, true);
      window.visualViewport?.removeEventListener('resize', onViewportResize);
      window.removeEventListener('touchstart', onTouchStart);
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
