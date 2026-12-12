import {
  ChangeDetectionStrategy,
  Component,
  inject,
  signal,
} from '@angular/core';
import { Router } from '@angular/router';
import { AuthService } from '../../core/services/auth.service';
import { I18nService } from '../shared/i18n.service';
import { LfLogoComponent } from '../shared/lf-logo.component';

@Component({
  selector: 'app-login',
  imports: [LfLogoComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="relative flex min-h-[calc(100dvh-env(safe-area-inset-top))] flex-col justify-center px-4 py-4">
      <div class="mb-4 flex items-center justify-between">
        <div class="flex items-center gap-3">
          <app-lf-logo />
          <div>
            <span class="font-mono text-[11px] font-semibold tracking-wider text-primary uppercase">
              {{ i18n.t('auth.badge') }}
            </span>
            <h1 class="font-display text-[24px] leading-tight font-bold tracking-tight text-on-surface">
              {{ i18n.t('auth.title') }}
            </h1>
          </div>
        </div>

        <button
          type="button"
          (click)="i18n.toggleLang()"
          [attr.aria-label]="
            i18n.lang() === 'it' ? 'Switch language to English' : 'Cambia lingua in Italiano'
          "
          class="spring-interact inline-flex min-h-11 min-w-11 items-center justify-center rounded-sm border border-outline-variant/80 bg-surface-container/80 px-2.5 font-mono text-[12px] font-bold tracking-wider text-primary uppercase backdrop-blur-md hover:border-primary"
        >
          {{ i18n.lang().toUpperCase() }}
        </button>
      </div>

      <section
        class="flex flex-col gap-4 rounded-md border border-primary/50 border-t-on-primary-container/70 bg-surface-container/90 p-5 shadow-[0_0_32px_rgba(6,182,212,0.18)] backdrop-blur-md"
      >
        <p class="font-body text-[13px] leading-relaxed text-on-surface-variant">
          {{ i18n.t('auth.subtitle') }}
        </p>

        <form (submit)="onSubmit($event)" class="flex flex-col gap-3.5" novalidate>
          <label class="flex flex-col gap-1.5">
            <span class="font-mono text-[11px] font-semibold tracking-wider text-on-surface-variant uppercase">
              {{ i18n.t('auth.emailLabel') }}
            </span>
            <input
              type="email"
              name="email"
              autocomplete="email"
              required
              [value]="email()"
              (input)="onEmailInput($event)"
              [placeholder]="i18n.t('auth.emailPlaceholder')"
              class="min-h-12 rounded-sm border border-outline-variant bg-surface-container-low px-3 font-body text-[14px] text-on-surface outline-none focus:border-primary"
            />
          </label>

          <label class="flex flex-col gap-1.5">
            <span class="font-mono text-[11px] font-semibold tracking-wider text-on-surface-variant uppercase">
              {{ i18n.t('auth.passwordLabel') }}
            </span>
            <input
              type="password"
              name="password"
              autocomplete="current-password"
              required
              [value]="password()"
              (input)="onPasswordInput($event)"
              [placeholder]="i18n.t('auth.passwordPlaceholder')"
              class="min-h-12 rounded-sm border border-outline-variant bg-surface-container-low px-3 font-body text-[14px] text-on-surface outline-none focus:border-primary"
            />
          </label>

          @if (errorMessage(); as err) {
            <div
              role="alert"
              class="rounded-sm border border-error/50 bg-on-error/60 px-3 py-2.5 font-body text-[12px] font-semibold text-error"
            >
              {{ err }}
            </div>
          }

          <button
            type="submit"
            [disabled]="authService.isLoading()"
            class="spring-interact mt-1 min-h-12 w-full rounded-sm bg-primary px-4 font-label text-[13px] font-bold tracking-wider text-on-primary uppercase shadow-[0_0_20px_rgba(6,182,212,0.35)] disabled:opacity-60"
          >
            {{
              authService.isLoading()
                ? i18n.t('auth.signingIn')
                : i18n.t('auth.signIn')
            }}
          </button>
        </form>
      </section>
    </div>
  `,
})
export class LoginComponent {
  protected readonly authService = inject(AuthService);
  protected readonly i18n = inject(I18nService);
  private readonly router = inject(Router);

  protected readonly email = signal('');
  protected readonly password = signal('');
  protected readonly errorMessage = signal<string | null>(null);

  protected onEmailInput(event: Event): void {
    this.email.set((event.target as HTMLInputElement).value);
  }

  protected onPasswordInput(event: Event): void {
    this.password.set((event.target as HTMLInputElement).value);
  }

  protected async onSubmit(event: Event): Promise<void> {
    event.preventDefault();
    if (this.authService.isLoading()) {
      return;
    }

    this.errorMessage.set(null);
    const { error } = await this.authService.signIn(
      this.email(),
      this.password()
    );

    if (error) {
      this.errorMessage.set(error);
      return;
    }

    await this.router.navigate(['/']);
  }
}
