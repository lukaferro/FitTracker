import { ChangeDetectionStrategy, Component, inject, OnInit } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { Capacitor } from '@capacitor/core';
import { StatusBar, Style } from '@capacitor/status-bar';
import { AmbientGlitchService } from './features/shared/ambient-glitch.service';

@Component({
  imports: [RouterOutlet],
  selector: 'app-root',
  templateUrl: './app.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class App implements OnInit {
  protected readonly ambientGlitch = inject(AmbientGlitchService);

  ngOnInit(): void {
    void this.configureNativeStatusBar();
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
