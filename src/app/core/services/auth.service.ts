import {
  computed,
  DestroyRef,
  inject,
  Injectable,
  signal,
} from '@angular/core';
import { Router } from '@angular/router';
import type { Session, Subscription } from '@supabase/supabase-js';
import { I18nService } from '../../features/shared/i18n.service';
import { AUTH_STORAGE_KEY, SupabaseService } from './supabase.service';

@Injectable({
  providedIn: 'root',
})
export class AuthService {
  private readonly supabase = inject(SupabaseService).client;
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  private readonly i18n = inject(I18nService);

  private initPromise: Promise<void> | null = null;
  private authSubscription: Subscription | null = null;
  private listenersAttached = false;

  readonly session = signal<Session | null>(null);
  readonly user = computed(() => this.session()?.user ?? null);
  readonly isAuthenticated = computed(() => this.session() !== null);
  readonly isOfflineSession = signal<boolean>(false);
  readonly isInitialized = signal<boolean>(false);
  readonly isLoading = signal<boolean>(false);

  initialize(): Promise<void> {
    if (this.initPromise) {
      return this.initPromise;
    }

    this.initPromise = this.performInitialize();
    return this.initPromise;
  }

  async signIn(
    email: string,
    password: string
  ): Promise<{ error: string | null }> {
    const cleanEmail = email.trim();
    if (!cleanEmail || !password) {
      return { error: this.i18n.t('auth.missingFields') };
    }

    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      return { error: this.i18n.t('auth.offlineError') };
    }

    if (!this.supabase?.auth?.signInWithPassword) {
      return { error: this.i18n.t('auth.genericError') };
    }

    this.isLoading.set(true);
    try {
      const { data, error } = await this.supabase.auth.signInWithPassword({
        email: cleanEmail,
        password,
      });

      if (error || !data.session) {
        return { error: this.mapSignInError(error) };
      }

      this.session.set(data.session);
      this.isOfflineSession.set(false);
      this.isInitialized.set(true);
      return { error: null };
    } catch (err) {
      if (this.isRetryableNetworkError(err)) {
        return { error: this.i18n.t('auth.offlineError') };
      }
      return { error: this.i18n.t('auth.genericError') };
    } finally {
      this.isLoading.set(false);
    }
  }

  async signOut(): Promise<void> {
    this.isLoading.set(true);
    try {
      if (this.supabase?.auth?.signOut) {
        const isOnline =
          typeof navigator === 'undefined' ? true : navigator.onLine !== false;
        if (!isOnline) {
          await this.supabase.auth.signOut({ scope: 'local' });
        } else {
          try {
            await this.supabase.auth.signOut();
          } catch {
            await this.supabase.auth.signOut({ scope: 'local' });
          }
        }
      }
    } catch {
      // Ensure local logout still completes even if remote revoke fails
    } finally {
      this.clearPersistedSession();
      this.session.set(null);
      this.isOfflineSession.set(false);
      this.isLoading.set(false);
    }

    if (this.router.url !== '/login') {
      await this.router.navigate(['/login']);
    }
  }

  async hasValidSession(): Promise<boolean> {
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      return false;
    }

    if (!this.supabase?.auth?.getSession) {
      return false;
    }

    try {
      const { data, error } = await this.supabase.auth.getSession();
      if (error || !data.session?.access_token) {
        return false;
      }

      if (this.isTokenExpired(data.session)) {
        return false;
      }

      this.session.set(data.session);
      this.isOfflineSession.set(false);
      return true;
    } catch {
      return false;
    }
  }

  private async performInitialize(): Promise<void> {
    this.attachListeners();
    const stored = this.readPersistedSession();

    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      if (stored) {
        this.session.set(stored);
        this.isOfflineSession.set(this.isTokenExpired(stored));
      } else {
        this.session.set(null);
        this.isOfflineSession.set(false);
      }
      this.isInitialized.set(true);
      return;
    }

    if (!this.supabase?.auth?.getSession) {
      this.session.set(stored);
      this.isOfflineSession.set(stored ? this.isTokenExpired(stored) : false);
      this.isInitialized.set(true);
      return;
    }

    try {
      const { data, error } = await this.supabase.auth.getSession();
      if (!error && data.session) {
        this.session.set(data.session);
        this.isOfflineSession.set(false);
      } else if (error && this.isRetryableNetworkError(error) && stored) {
        this.session.set(stored);
        this.isOfflineSession.set(true);
      } else {
        this.session.set(null);
        this.isOfflineSession.set(false);
      }
    } catch (err) {
      if (stored && this.isRetryableNetworkError(err)) {
        this.session.set(stored);
        this.isOfflineSession.set(true);
      } else if (stored) {
        this.session.set(stored);
        this.isOfflineSession.set(true);
      } else {
        this.session.set(null);
        this.isOfflineSession.set(false);
      }
    } finally {
      this.isInitialized.set(true);
    }
  }

  private attachListeners(): void {
    if (this.listenersAttached) {
      return;
    }
    this.listenersAttached = true;

    if (this.supabase?.auth?.onAuthStateChange) {
      const { data } = this.supabase.auth.onAuthStateChange(
        (event, nextSession) => {
          if (event === 'SIGNED_OUT') {
            this.session.set(null);
            this.isOfflineSession.set(false);
            if (this.router.url !== '/login') {
              void this.router.navigate(['/login']);
            }
            return;
          }

          if (
            (event === 'SIGNED_IN' ||
              event === 'TOKEN_REFRESHED' ||
              event === 'USER_UPDATED') &&
            nextSession
          ) {
            this.session.set(nextSession);
            this.isOfflineSession.set(false);
          }
        }
      );
      this.authSubscription = data.subscription;
    }

    let handleOnline: (() => void) | null = null;
    if (typeof window !== 'undefined') {
      handleOnline = (): void => {
        if (this.isOfflineSession()) {
          void this.refreshSessionIfPossible();
        }
      };
      window.addEventListener('online', handleOnline);
    }

    this.destroyRef.onDestroy(() => {
      this.authSubscription?.unsubscribe();
      this.authSubscription = null;
      if (typeof window !== 'undefined' && handleOnline) {
        window.removeEventListener('online', handleOnline);
      }
    });
  }

  private async refreshSessionIfPossible(): Promise<void> {
    if (!this.supabase?.auth?.getSession) {
      return;
    }
    try {
      const { data, error } = await this.supabase.auth.getSession();
      if (!error && data.session) {
        this.session.set(data.session);
        this.isOfflineSession.set(false);
      } else if (error && !this.isRetryableNetworkError(error)) {
        await this.signOut();
      }
    } catch {
      // Keep offline session when network probe still fails
    }
  }

  private readPersistedSession(): Session | null {
    if (typeof localStorage === 'undefined') {
      return null;
    }

    try {
      const raw = localStorage.getItem(AUTH_STORAGE_KEY);
      if (!raw) {
        return null;
      }
      const parsed = JSON.parse(raw) as unknown;
      if (!parsed || typeof parsed !== 'object') {
        return null;
      }

      const candidate = parsed as Partial<Session>;
      if (
        typeof candidate.access_token === 'string' &&
        candidate.access_token.length > 0 &&
        typeof candidate.refresh_token === 'string' &&
        candidate.refresh_token.length > 0 &&
        candidate.user &&
        typeof candidate.user === 'object' &&
        typeof candidate.user.id === 'string'
      ) {
        return candidate as Session;
      }

      return null;
    } catch {
      return null;
    }
  }

  private clearPersistedSession(): void {
    if (typeof localStorage === 'undefined') {
      return;
    }
    try {
      localStorage.removeItem(AUTH_STORAGE_KEY);
    } catch {
      // Ignore storage removal errors
    }
  }

  private isTokenExpired(session: Session): boolean {
    return (
      typeof session.expires_at === 'number' &&
      session.expires_at * 1000 <= Date.now()
    );
  }

  private isRetryableNetworkError(error: unknown): boolean {
    if (!error || typeof error !== 'object') {
      return false;
    }
    const errObj = error as {
      name?: string;
      status?: number;
      __isAuthError?: boolean;
      message?: string;
    };
    if (errObj.name === 'AuthRetryableFetchError') {
      return true;
    }
    if (errObj.__isAuthError && errObj.status === 0) {
      return true;
    }
    if (error instanceof TypeError) {
      return true;
    }
    const msg = (errObj.message ?? '').toLowerCase();
    return msg.includes('failed to fetch') || msg.includes('network');
  }

  private mapSignInError(error: unknown): string {
    if (this.isRetryableNetworkError(error)) {
      return this.i18n.t('auth.offlineError');
    }
    const msg =
      error && typeof error === 'object' && 'message' in error
        ? String((error as { message?: unknown }).message ?? '').toLowerCase()
        : '';
    if (
      msg.includes('invalid login credentials') ||
      msg.includes('invalid_credentials') ||
      msg.includes('email not confirmed')
    ) {
      return this.i18n.t('auth.invalidCredentials');
    }
    return this.i18n.t('auth.genericError');
  }
}
