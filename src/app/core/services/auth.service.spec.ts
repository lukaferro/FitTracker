import { TestBed } from '@angular/core/testing';
import {
  ActivatedRouteSnapshot,
  provideRouter,
  Router,
  RouterStateSnapshot,
  UrlTree,
} from '@angular/router';
import type { Session } from '@supabase/supabase-js';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { authGuard, guestOnlyGuard } from '../guards/auth.guard';
import { AuthService } from './auth.service';
import { AUTH_STORAGE_KEY, SupabaseService } from './supabase.service';

const OFFLINE_QUEUE_KEY = 'fittracker_offline_queue';

function makeSession(overrides: Partial<Session> = {}): Session {
  const futureEpoch = Math.floor(Date.now() / 1000) + 3600;
  return {
    access_token: 'access-token-123',
    refresh_token: 'refresh-token-456',
    expires_in: 3600,
    expires_at: futureEpoch,
    token_type: 'bearer',
    user: {
      id: 'user-1',
      aud: 'authenticated',
      role: 'authenticated',
      email: 'athlete@fittracker.local',
      app_metadata: {},
      user_metadata: {},
      created_at: '2026-12-01T10:00:00Z',
    },
    ...overrides,
  } as Session;
}

describe('AuthService & auth guards', () => {
  const getSessionMock = vi.fn();
  const signInWithPasswordMock = vi.fn();
  const signOutMock = vi.fn();
  const onAuthStateChangeMock = vi.fn();
  const unsubscribeMock = vi.fn();

  let originalOnLineDescriptor: PropertyDescriptor | undefined;

  function setNavigatorOnline(value: boolean): void {
    Object.defineProperty(navigator, 'onLine', {
      configurable: true,
      get: () => value,
    });
  }

  beforeEach(() => {
    originalOnLineDescriptor = Object.getOwnPropertyDescriptor(
      Navigator.prototype,
      'onLine'
    );
    setNavigatorOnline(true);

    localStorage.removeItem(AUTH_STORAGE_KEY);
    localStorage.removeItem(OFFLINE_QUEUE_KEY);

    getSessionMock.mockReset().mockResolvedValue({
      data: { session: null },
      error: null,
    });
    signInWithPasswordMock.mockReset();
    signOutMock.mockReset().mockResolvedValue({ error: null });
    unsubscribeMock.mockReset();
    onAuthStateChangeMock.mockReset().mockReturnValue({
      data: { subscription: { unsubscribe: unsubscribeMock } },
    });

    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        {
          provide: SupabaseService,
          useValue: {
            client: {
              auth: {
                getSession: getSessionMock,
                signInWithPassword: signInWithPasswordMock,
                signOut: signOutMock,
                onAuthStateChange: onAuthStateChangeMock,
              },
            },
          },
        },
      ],
    });
  });

  afterEach(() => {
    localStorage.removeItem(AUTH_STORAGE_KEY);
    localStorage.removeItem(OFFLINE_QUEUE_KEY);
    delete (navigator as { onLine?: boolean }).onLine;
    if (originalOnLineDescriptor) {
      Object.defineProperty(
        Navigator.prototype,
        'onLine',
        originalOnLineDescriptor
      );
    }
    vi.restoreAllMocks();
  });

  it('signs in with email and password and sets authenticated state', async () => {
    const validSession = makeSession();
    signInWithPasswordMock.mockResolvedValue({
      data: { session: validSession, user: validSession.user },
      error: null,
    });

    const auth = TestBed.inject(AuthService);
    const result = await auth.signIn('  athlete@fittracker.local ', 'secret123');

    expect(result.error).toBeNull();
    expect(signInWithPasswordMock).toHaveBeenCalledWith({
      email: 'athlete@fittracker.local',
      password: 'secret123',
    });
    expect(auth.isAuthenticated()).toBe(true);
    expect(auth.isOfflineSession()).toBe(false);
    expect(auth.user()?.email).toBe('athlete@fittracker.local');
  });

  it('returns an error on invalid credentials and stays unauthenticated', async () => {
    signInWithPasswordMock.mockResolvedValue({
      data: { session: null, user: null },
      error: { message: 'Invalid login credentials' },
    });

    const auth = TestBed.inject(AuthService);
    const result = await auth.signIn('wrong@fittracker.local', 'badpass');

    expect(result.error).toBeTruthy();
    expect(auth.isAuthenticated()).toBe(false);
  });

  it('blocks signIn while offline without calling Supabase', async () => {
    setNavigatorOnline(false);

    const auth = TestBed.inject(AuthService);
    const result = await auth.signIn('athlete@fittracker.local', 'secret123');

    expect(result.error).toBeTruthy();
    expect(signInWithPasswordMock).not.toHaveBeenCalled();
    expect(auth.isAuthenticated()).toBe(false);
  });

  it('clears auth session on signOut while preserving the offline workout queue', async () => {
    const validSession = makeSession();
    localStorage.setItem(AUTH_STORAGE_KEY, JSON.stringify(validSession));
    localStorage.setItem(
      OFFLINE_QUEUE_KEY,
      JSON.stringify([
        {
          kind: 'insert_set',
          tempId: 'local_1',
          payload: {
            session_id: 's-1',
            exercise_id: 'e-1',
            set_number: 1,
            weight_kg: 100,
            reps: 5,
          },
          enqueuedAt: '2026-12-10T10:00:00Z',
        },
      ])
    );

    const auth = TestBed.inject(AuthService);
    const router = TestBed.inject(Router);
    const navigateSpy = vi
      .spyOn(router, 'navigate')
      .mockResolvedValue(true);

    auth.session.set(validSession);
    await auth.signOut();

    expect(auth.session()).toBeNull();
    expect(auth.isAuthenticated()).toBe(false);
    expect(localStorage.getItem(AUTH_STORAGE_KEY)).toBeNull();
    expect(localStorage.getItem(OFFLINE_QUEUE_KEY)).not.toBeNull();
    expect(navigateSpy).toHaveBeenCalledWith(['/login']);
  });

  it('opens the app offline when a persisted session exists even if the access token expired', async () => {
    setNavigatorOnline(false);
    const expiredPersisted = makeSession({
      expires_at: Math.floor(Date.now() / 1000) - 3600,
    });
    localStorage.setItem(AUTH_STORAGE_KEY, JSON.stringify(expiredPersisted));

    const auth = TestBed.inject(AuthService);
    await auth.initialize();

    expect(getSessionMock).not.toHaveBeenCalled();
    expect(auth.isInitialized()).toBe(true);
    expect(auth.isAuthenticated()).toBe(true);
    expect(auth.isOfflineSession()).toBe(true);
    expect(await auth.hasValidSession()).toBe(false);
  });

  it('falls back to persisted session when getSession fails with a retryable network error', async () => {
    const persisted = makeSession({
      expires_at: Math.floor(Date.now() / 1000) - 120,
    });
    localStorage.setItem(AUTH_STORAGE_KEY, JSON.stringify(persisted));
    getSessionMock.mockResolvedValue({
      data: { session: null },
      error: {
        name: 'AuthRetryableFetchError',
        status: 0,
        __isAuthError: true,
        message: 'Failed to fetch',
      },
    });

    const auth = TestBed.inject(AuthService);
    await auth.initialize();

    expect(auth.isAuthenticated()).toBe(true);
    expect(auth.isOfflineSession()).toBe(true);
  });

  it('hasValidSession returns false when expired or missing and true when online and valid', async () => {
    const auth = TestBed.inject(AuthService);

    getSessionMock.mockResolvedValueOnce({
      data: { session: null },
      error: null,
    });
    expect(await auth.hasValidSession()).toBe(false);

    const expired = makeSession({
      expires_at: Math.floor(Date.now() / 1000) - 10,
    });
    getSessionMock.mockResolvedValueOnce({
      data: { session: expired },
      error: null,
    });
    expect(await auth.hasValidSession()).toBe(false);

    const active = makeSession();
    getSessionMock.mockResolvedValueOnce({
      data: { session: active },
      error: null,
    });
    expect(await auth.hasValidSession()).toBe(true);
    expect(auth.session()).toEqual(active);
  });

  it('authGuard redirects unauthenticated users to /login and allows offline persisted sessions', async () => {
    const dummyRoute = {} as ActivatedRouteSnapshot;
    const dummyState = {} as RouterStateSnapshot;

    const unauthResult = await TestBed.runInInjectionContext(() =>
      authGuard(dummyRoute, dummyState)
    );
    expect(unauthResult instanceof UrlTree).toBe(true);
    expect((unauthResult as UrlTree).toString()).toBe('/login');

    TestBed.resetTestingModule();
    setNavigatorOnline(false);
    localStorage.setItem(AUTH_STORAGE_KEY, JSON.stringify(makeSession()));

    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        {
          provide: SupabaseService,
          useValue: {
            client: {
              auth: {
                getSession: getSessionMock,
                signInWithPassword: signInWithPasswordMock,
                signOut: signOutMock,
                onAuthStateChange: onAuthStateChangeMock,
              },
            },
          },
        },
      ],
    });

    const offlineResult = await TestBed.runInInjectionContext(() =>
      authGuard(dummyRoute, dummyState)
    );
    expect(offlineResult).toBe(true);

    const guestResult = await TestBed.runInInjectionContext(() =>
      guestOnlyGuard(dummyRoute, dummyState)
    );
    expect(guestResult instanceof UrlTree).toBe(true);
    expect((guestResult as UrlTree).toString()).toBe('/');
  });
});
