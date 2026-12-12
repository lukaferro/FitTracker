import {
  ChangeDetectionStrategy,
  Component,
  effect,
  inject,
  OnInit,
} from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { Capacitor } from '@capacitor/core';
import { StatusBar, Style } from '@capacitor/status-bar';
import { AppUpdateService } from './core/services/app-update.service';
import { AuthService } from './core/services/auth.service';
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
      }
    });
  }

  ngOnInit(): void {
    void this.configureNativeStatusBar();
    void this.appUpdate.checkForUpdates(true);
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
