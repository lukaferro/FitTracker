import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { APP_VERSION_CODE } from '../version';
import { AppUpdateService } from './app-update.service';

describe('AppUpdateService', () => {
  let service: AppUpdateService;
  const originalFetch = globalThis.fetch;

  beforeEach(() => {
    TestBed.configureTestingModule({});
    service = TestBed.inject(AppUpdateService);
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
    vi.restoreAllMocks();
  });

  it('sets availableUpdate when remote versionCode is higher than local APP_VERSION_CODE', async () => {
    globalThis.fetch = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          version: '1.2.0',
          versionCode: APP_VERSION_CODE + 1,
          apkUrl: 'https://example.supabase.co/storage/v1/object/public/app-releases/app-debug.apk',
          changelog: 'Smart Import Multi-Scheda AI',
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      )
    ) as typeof fetch;

    const hasUpdate = await service.checkForUpdates(true);

    expect(hasUpdate).toBe(true);
    expect(service.hasUpdate()).toBe(true);
    expect(service.availableUpdate()?.version).toBe('1.2.0');
    expect(service.availableUpdate()?.changelog).toBe(
      'Smart Import Multi-Scheda AI'
    );
  });

  it('does not flag update when remote versionCode equals APP_VERSION_CODE', async () => {
    globalThis.fetch = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          version: service.currentVersion,
          versionCode: APP_VERSION_CODE,
          apkUrl: 'https://example.supabase.co/storage/v1/object/public/app-releases/app-debug.apk',
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      )
    ) as typeof fetch;

    const hasUpdate = await service.checkForUpdates(false);

    expect(hasUpdate).toBe(false);
    expect(service.hasUpdate()).toBe(false);
    expect(service.statusMessage()).toContain('App aggiornata');
  });

  it('fails silently offline when silent=true', async () => {
    globalThis.fetch = vi
      .fn()
      .mockRejectedValue(new Error('Network unavailable')) as typeof fetch;

    const hasUpdate = await service.checkForUpdates(true);

    expect(hasUpdate).toBe(false);
    expect(service.hasUpdate()).toBe(false);
    expect(service.statusMessage()).toBeNull();
  });
});
