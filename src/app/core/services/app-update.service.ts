import { computed, Injectable, signal } from '@angular/core';
import { Capacitor, registerPlugin } from '@capacitor/core';
import { environment } from '../../../environments/environment';
import { APP_VERSION, APP_VERSION_CODE } from '../version';

export interface RemoteVersionManifest {
  version: string;
  versionCode: number;
  apkUrl: string;
  changelog?: string;
  publishedAt?: string;
}

interface AppUpdaterNativePlugin {
  downloadAndInstall(options: { url: string }): Promise<{
    started: boolean;
    needsPermission?: boolean;
  }>;
}

const AppUpdater = registerPlugin<AppUpdaterNativePlugin>('AppUpdater');

@Injectable({
  providedIn: 'root',
})
export class AppUpdateService {
  readonly currentVersion = APP_VERSION;
  readonly currentVersionCode = APP_VERSION_CODE;

  readonly availableUpdate = signal<RemoteVersionManifest | null>(null);
  readonly isChecking = signal(false);
  readonly isDownloading = signal(false);
  readonly dismissed = signal(false);
  readonly statusMessage = signal<string | null>(null);

  readonly hasUpdate = computed(() => this.availableUpdate() !== null);

  private readonly manifestUrl = `${environment.supabaseUrl}/storage/v1/object/public/app-releases/version.json`;

  async checkForUpdates(silent = true): Promise<boolean> {
    if (this.isChecking()) {
      return this.hasUpdate();
    }

    this.isChecking.set(true);
    if (!silent) {
      this.statusMessage.set(null);
    }

    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 5000);

    try {
      const response = await fetch(`${this.manifestUrl}?t=${Date.now()}`, {
        method: 'GET',
        cache: 'no-store',
        signal: controller.signal,
      });

      if (!response.ok) {
        if (!silent) {
          this.statusMessage.set(
            `Nessun aggiornamento pubblicato (HTTP ${response.status}).`
          );
        }
        return false;
      }

      const manifest = (await response.json()) as Partial<RemoteVersionManifest>;
      const remoteCode = Number(manifest.versionCode);
      const apkUrl =
        typeof manifest.apkUrl === 'string' && manifest.apkUrl.trim().length > 0
          ? manifest.apkUrl.trim()
          : `${environment.supabaseUrl}/storage/v1/object/public/app-releases/app-debug.apk`;

      if (Number.isFinite(remoteCode) && remoteCode > this.currentVersionCode) {
        const version =
          typeof manifest.version === 'string' && manifest.version.trim()
            ? manifest.version.trim()
            : String(remoteCode);
        this.availableUpdate.set({
          version,
          versionCode: remoteCode,
          apkUrl,
          changelog:
            typeof manifest.changelog === 'string'
              ? manifest.changelog.trim()
              : undefined,
          publishedAt:
            typeof manifest.publishedAt === 'string'
              ? manifest.publishedAt
              : undefined,
        });
        this.dismissed.set(false);
        this.statusMessage.set(
          `Nuova versione v${version} (build ${remoteCode}) disponibile!`
        );
        return true;
      }

      this.availableUpdate.set(null);
      if (!silent) {
        this.statusMessage.set(
          `App aggiornata: v${this.currentVersion} (build ${this.currentVersionCode}).`
        );
      }
      return false;
    } catch {
      if (!silent) {
        this.statusMessage.set(
          'Impossibile verificare aggiornamenti (offline o server non raggiungibile).'
        );
      }
      return false;
    } finally {
      clearTimeout(timeoutId);
      this.isChecking.set(false);
    }
  }

  async installUpdate(): Promise<void> {
    const update = this.availableUpdate();
    if (!update || this.isDownloading()) {
      return;
    }

    if (Capacitor.isNativePlatform() && Capacitor.getPlatform() === 'android') {
      this.isDownloading.set(true);
      this.statusMessage.set('Download APK in corso...');
      try {
        const res = await AppUpdater.downloadAndInstall({ url: update.apkUrl });
        if (res.needsPermission) {
          this.statusMessage.set(
            'Consenti installazione app da questa origine e premi di nuovo Aggiorna Ora.'
          );
        } else if (res.started) {
          this.statusMessage.set('Installer Android avviato.');
        }
      } catch (err) {
        this.statusMessage.set(
          err instanceof Error
            ? `Errore download APK: ${err.message}`
            : 'Errore download APK.'
        );
      } finally {
        this.isDownloading.set(false);
      }
      return;
    }

    if (typeof window !== 'undefined') {
      window.open(update.apkUrl, '_blank', 'noopener');
    }
  }

  dismissBanner(): void {
    this.dismissed.set(true);
  }
}
