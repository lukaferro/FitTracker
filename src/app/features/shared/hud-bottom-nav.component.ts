import { ChangeDetectionStrategy, Component } from '@angular/core';
import { RouterLink, RouterLinkActive } from '@angular/router';

@Component({
  selector: 'app-hud-bottom-nav',
  imports: [RouterLink, RouterLinkActive],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <nav
      aria-label="Primary Navigation"
      class="fixed bottom-0 left-1/2 z-30 w-full max-w-md -translate-x-1/2 border-t border-outline-variant/80 bg-surface-container-low/95 px-4 py-2 backdrop-blur-xl"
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
            ARCADE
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
            monitoring
          </span>
          <span class="font-mono text-[12px] font-semibold tracking-wider uppercase">
            STATS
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
            SCORES
          </span>
        </a>
      </div>
    </nav>
  `,
})
export class HudBottomNavComponent {
  protected readonly fillOn = "'FILL' 1";
  protected readonly fillOff = "'FILL' 0";
}
