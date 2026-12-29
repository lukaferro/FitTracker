import { ChangeDetectionStrategy, Component, inject, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { AmbientGlitchService } from './ambient-glitch.service';
import { I18nService } from './i18n.service';
import { LevelEmblemComponent } from './level-emblem.component';
import { LfLogoComponent } from './lf-logo.component';

@Component({
  selector: 'app-hud-header',
  imports: [RouterLink, LfLogoComponent, LevelEmblemComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <header
      class="relative z-10 flex items-center justify-between gap-2 px-3.5 pt-4 pb-3"
    >
      <div class="flex min-w-0 items-center gap-2.5">
        <app-lf-logo />

        <div class="flex min-w-0 flex-col gap-0.5">
          <span
            class="flex min-w-0 items-center gap-1.5 font-mono text-[11px] font-semibold tracking-wider text-primary uppercase tabular-nums sm:text-xs"
            [class.ambient-glitch-active]="ambientGlitch.isTitleGlitching()"
          >
            <app-level-emblem
              class="h-[22px] w-[22px] shrink-0"
              [level]="level()"
            />
            <span class="truncate">{{ subtitle() ?? i18n.t('header.player') + ' · LVL ' + level() }}</span>
          </span>
          <h1
            class="truncate font-display text-[17px] leading-6 font-bold tracking-tight text-on-surface sm:text-[22px]"
          >
            {{ title() }}
          </h1>
        </div>
      </div>

      <div class="flex shrink-0 items-center gap-1.5 sm:gap-2">
        <ng-content />

        @if (rightBadge(); as badge) {
          <span
            class="rounded-sm border border-accent-magenta/60 bg-magenta-container px-1.5 py-0.5 font-mono text-[10px] font-semibold tracking-wider whitespace-nowrap text-on-magenta-container uppercase sm:px-2 sm:py-1 sm:text-xs"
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

  readonly title = input.required<string>();
  readonly level = input<number>(1);
  readonly subtitle = input<string | null>(null);
  readonly showCharacterButton = input<boolean>(true);
  readonly rightBadge = input<string | null>(null);
}
