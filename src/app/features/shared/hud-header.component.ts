import { ChangeDetectionStrategy, Component, inject, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { UserPreferencesService } from '../../core/services/user-preferences.service';
import { AmbientGlitchService } from './ambient-glitch.service';
import { I18nService } from './i18n.service';
import { LfLogoComponent } from './lf-logo.component';

@Component({
  selector: 'app-hud-header',
  imports: [RouterLink, LfLogoComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <header
      class="relative z-10 flex items-center justify-between gap-3 px-4 pt-4 pb-3"
    >
      <div class="flex min-w-0 items-center gap-3">
        <app-lf-logo />

        <div class="flex min-w-0 flex-col gap-0.5">
          <span
            class="font-mono text-xs font-semibold tracking-wider text-primary uppercase tabular-nums"
            [class.ambient-glitch-active]="ambientGlitch.isTitleGlitching()"
          >
            {{ subtitle() ?? i18n.t('header.player') + ' · LVL ' + level() }}
          </span>
          <h1
            class="font-display truncate text-[22px] leading-7 font-bold tracking-tight text-on-surface"
          >
            {{ title() }}
          </h1>
        </div>
      </div>

      <div class="flex shrink-0 items-center gap-2">
        <ng-content />

        <!-- Quick IT / EN Language Toggle -->
        <button
          type="button"
          (click)="toggleLanguage()"
          [attr.aria-label]="
            i18n.lang() === 'it' ? 'Switch language to English' : 'Cambia lingua in Italiano'
          "
          class="spring-interact inline-flex min-h-12 min-w-11 items-center justify-center rounded-sm border border-outline-variant/80 bg-surface-container/80 px-2 font-mono text-[12px] font-bold tracking-wider text-primary uppercase backdrop-blur-md hover:border-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
        >
          {{ i18n.lang().toUpperCase() }}
        </button>

        @if (rightBadge(); as badge) {
          <span
            class="rounded-sm border border-accent-magenta/60 bg-magenta-container px-2 py-1 font-mono text-xs font-semibold tracking-wider text-on-magenta-container uppercase"
          >
            {{ badge }}
          </span>
        }

        @if (showCharacterButton()) {
          <a
            routerLink="/character"
            aria-label="Character Stats and Gear customization"
            class="spring-interact inline-flex min-h-12 min-w-12 items-center justify-center rounded-sm border border-outline-variant/80 border-t-primary/40 bg-surface-container/80 text-on-surface backdrop-blur-md hover:border-primary hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
          >
            <span class="material-symbols-outlined text-[20px]" aria-hidden="true">
              sports_esports
            </span>
          </a>
        }
      </div>
    </header>
  `,
})
export class HudHeaderComponent {
  protected readonly i18n = inject(I18nService);
  protected readonly ambientGlitch = inject(AmbientGlitchService);
  private readonly userPreferences = inject(UserPreferencesService);

  readonly title = input.required<string>();
  readonly level = input<number>(1);
  readonly subtitle = input<string | null>(null);
  readonly showCharacterButton = input<boolean>(true);
  readonly rightBadge = input<string | null>(null);

  protected toggleLanguage(): void {
    const next = this.i18n.lang() === 'it' ? 'en' : 'it';
    void this.userPreferences.saveLanguage(next);
  }
}
