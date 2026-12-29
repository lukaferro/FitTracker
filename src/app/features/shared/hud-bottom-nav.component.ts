import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { RouterLink, RouterLinkActive } from '@angular/router';
import { I18nService } from './i18n.service';

@Component({
  selector: 'app-hud-bottom-nav',
  imports: [RouterLink, RouterLinkActive],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <nav
      aria-label="Primary Navigation"
      class="fixed bottom-0 left-1/2 z-30 w-full max-w-md -translate-x-1/2 border-t border-outline-variant/80 bg-surface-container-low/95 px-4 pt-2 pb-[calc(env(safe-area-inset-bottom)+0.5rem)] backdrop-blur-xl"
    >
      <div class="grid grid-cols-3 gap-2">
        <a
          routerLink="/"
          routerLinkActive="bg-primary-container/80 border border-primary/50 text-primary"
          [routerLinkActiveOptions]="{ exact: true }"
          #arcadeRla="routerLinkActive"
          [attr.aria-current]="arcadeRla.isActive ? 'page' : null"
          class="spring-interact flex min-h-12 flex-col items-center justify-center gap-1 rounded-sm text-on-surface-variant hover:text-on-surface"
        >
          <span
            class="material-symbols-outlined text-[18px]"
            [style.font-variation-settings]="arcadeRla.isActive ? fillOn : fillOff"
            aria-hidden="true"
          >
            videogame_asset
          </span>
          <span class="font-mono text-[12px] font-semibold tracking-wider uppercase">
            {{ i18n.t('nav.arcade') }}
          </span>
        </a>

        <a
          routerLink="/stats"
          routerLinkActive="bg-primary-container/80 border border-primary/50 text-primary"
          #statsRla="routerLinkActive"
          [attr.aria-current]="statsRla.isActive ? 'page' : null"
          class="spring-interact flex min-h-12 flex-col items-center justify-center gap-1 rounded-sm text-on-surface-variant hover:text-on-surface"
        >
          <span
            class="material-symbols-outlined text-[18px]"
            [style.font-variation-settings]="statsRla.isActive ? fillOn : fillOff"
            aria-hidden="true"
          >
            smart_toy
          </span>
          <span class="font-mono text-[12px] font-semibold tracking-wider uppercase">
            {{ i18n.t('nav.stats') }}
          </span>
        </a>

        <a
          routerLink="/history"
          routerLinkActive="bg-primary-container/80 border border-primary/50 text-primary"
          #scoresRla="routerLinkActive"
          [attr.aria-current]="scoresRla.isActive ? 'page' : null"
          class="spring-interact flex min-h-12 flex-col items-center justify-center gap-1 rounded-sm text-on-surface-variant hover:text-on-surface"
        >
          <span
            class="material-symbols-outlined text-[18px]"
            [style.font-variation-settings]="scoresRla.isActive ? fillOn : fillOff"
            aria-hidden="true"
          >
            leaderboard
          </span>
          <span class="font-mono text-[12px] font-semibold tracking-wider uppercase">
            {{ i18n.t('nav.scores') }}
          </span>
        </a>
      </div>
    </nav>
  `,
})
export class HudBottomNavComponent {
  protected readonly i18n = inject(I18nService);
  protected readonly fillOn = "'FILL' 1";
  protected readonly fillOff = "'FILL' 0";
}
