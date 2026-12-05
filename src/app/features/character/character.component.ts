import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  OnInit,
  signal,
} from '@angular/core';
import { WorkoutService } from '../../core/services/workout.service';
import { HistoryService } from '../history/history.service';
import { HudBottomNavComponent } from '../shared/hud-bottom-nav.component';
import { HudHeaderComponent } from '../shared/hud-header.component';
import {
  CharacterStorageState,
  computePlayerRpgProfile,
  DEFAULT_GEAR_CATALOG,
  readCharacterStorageState,
  RpgStatKey,
  writeCharacterStorageState,
} from '../shared/rpg-stats.util';

@Component({
  selector: 'app-character',
  imports: [HudHeaderComponent, HudBottomNavComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="relative flex min-h-dvh flex-col justify-between">
      <app-hud-header
        title="CHARACTER"
        [level]="rpgProfile().level"
        [showCharacterButton]="false"
        [rightBadge]="rpgProfile().rankTitle"
      />

      <main class="relative z-10 flex flex-1 flex-col gap-4 px-4 pb-28">
        <!-- 1. Character Identity & XP Card -->
        <article
          class="flex w-full flex-col gap-3 rounded-md border border-outline-variant/80 border-t-primary/50 bg-surface-container/80 p-4 shadow-[0_12px_32px_rgba(0,0,0,0.55)] backdrop-blur-md"
        >
          <div class="flex items-center gap-3">
            <!-- 8-bit Cyber Helmet Emblem -->
            <div
              class="flex h-16 w-16 shrink-0 items-center justify-center rounded-sm border border-primary/60 bg-primary-container text-primary shadow-[0_0_16px_rgba(6,182,212,0.3)]"
            >
              <svg
                class="h-10 w-10"
                viewBox="0 0 16 16"
                fill="currentColor"
                aria-hidden="true"
              >
                <rect x="4" y="2" width="8" height="2"></rect>
                <rect x="3" y="4" width="10" height="3"></rect>
                <rect x="2" y="7" width="3" height="4"></rect>
                <rect x="11" y="7" width="3" height="4"></rect>
                <rect x="5" y="7" width="6" height="2" fill="#F59E0B"></rect>
                <rect x="4" y="11" width="8" height="3"></rect>
              </svg>
            </div>

            <div class="flex flex-1 flex-col gap-1">
              <div class="flex items-center justify-between gap-2">
                <h2 class="font-headline text-[18px] font-bold text-on-surface">
                  {{ rpgProfile().className }}
                </h2>
                <span class="font-mono text-[12px] font-semibold text-secondary tabular-nums">
                  {{ rpgProfile().xpPercent }}% XP
                </span>
              </div>
              <p class="font-body text-[12px] text-on-surface-variant tabular-nums">
                {{ rpgProfile().xpToNextLevel }} XP to Level {{ rpgProfile().level + 1 }} ·
                {{ rpgProfile().totalSessions }} Stages Cleared
              </p>
              <div
                class="mt-1 h-2.5 w-full overflow-hidden rounded-sm border border-outline-variant/70 bg-surface-container-low"
              >
                <div
                  class="h-full bg-primary shadow-[0_0_8px_rgba(6,182,212,0.7)] transition-[width] duration-300"
                  [style.width.%]="rpgProfile().xpPercent"
                ></div>
              </div>
            </div>
          </div>
        </article>

        <!-- 2. Character RPG Stats Card -->
        <article
          class="flex w-full flex-col gap-3 rounded-md border border-outline-variant/80 border-t-on-surface/25 bg-surface-container/80 p-4 shadow-[0_12px_32px_rgba(0,0,0,0.55)] backdrop-blur-md"
        >
          <header class="flex items-center justify-between gap-2">
            <h2 class="font-label text-[12px] text-on-surface uppercase">
              CHARACTER STATS
            </h2>
            <span
              class="rounded-sm border border-secondary/50 bg-secondary-container px-2 py-0.5 font-mono text-[12px] font-semibold text-on-secondary-container uppercase tabular-nums"
            >
              +{{ rpgProfile().availableSkillPoints }} PTS
            </span>
          </header>

          <div class="flex flex-col gap-3">
            <!-- STR -->
            <div class="flex items-center justify-between gap-2.5">
              <div class="flex flex-1 flex-col gap-1">
                <div class="flex items-center justify-between">
                  <span class="font-mono text-[12px] font-semibold text-primary uppercase">
                    STR · POWER
                  </span>
                  <span class="font-mono text-[16px] font-bold text-on-surface tabular-nums">
                    {{ rpgProfile().stats.str }}
                  </span>
                </div>
                <div class="h-2.5 w-full overflow-hidden rounded-sm border border-outline-variant/70 bg-surface-container-low">
                  <div
                    class="h-full bg-primary shadow-[0_0_8px_rgba(6,182,212,0.7)] transition-[width] duration-200"
                    [style.width.%]="rpgProfile().stats.str"
                  ></div>
                </div>
              </div>
              <button
                type="button"
                (click)="upgradeStat('str')"
                [disabled]="!canUpgrade('str')"
                aria-label="Upgrade Strength"
                class="spring-interact min-h-12 min-w-12 rounded-sm border border-primary/50 bg-surface-container-low font-mono text-[16px] font-bold text-primary hover:bg-primary-container disabled:opacity-40"
              >
                +
              </button>
            </div>

            <!-- END -->
            <div class="flex items-center justify-between gap-2.5">
              <div class="flex flex-1 flex-col gap-1">
                <div class="flex items-center justify-between">
                  <span class="font-mono text-[12px] font-semibold text-secondary uppercase">
                    END · STAMINA
                  </span>
                  <span class="font-mono text-[16px] font-bold text-on-surface tabular-nums">
                    {{ rpgProfile().stats.end }}
                  </span>
                </div>
                <div class="h-2.5 w-full overflow-hidden rounded-sm border border-outline-variant/70 bg-surface-container-low">
                  <div
                    class="h-full bg-secondary shadow-[0_0_8px_rgba(245,158,11,0.7)] transition-[width] duration-200"
                    [style.width.%]="rpgProfile().stats.end"
                  ></div>
                </div>
              </div>
              <button
                type="button"
                (click)="upgradeStat('end')"
                [disabled]="!canUpgrade('end')"
                aria-label="Upgrade Endurance"
                class="spring-interact min-h-12 min-w-12 rounded-sm border border-secondary/50 bg-surface-container-low font-mono text-[16px] font-bold text-secondary hover:bg-secondary-container disabled:opacity-40"
              >
                +
              </button>
            </div>

            <!-- AGI -->
            <div class="flex items-center justify-between gap-2.5">
              <div class="flex flex-1 flex-col gap-1">
                <div class="flex items-center justify-between">
                  <span class="font-mono text-[12px] font-semibold text-accent-magenta uppercase">
                    AGI · TEMPO
                  </span>
                  <span class="font-mono text-[16px] font-bold text-on-surface tabular-nums">
                    {{ rpgProfile().stats.agi }}
                  </span>
                </div>
                <div class="h-2.5 w-full overflow-hidden rounded-sm border border-outline-variant/70 bg-surface-container-low">
                  <div
                    class="h-full bg-accent-magenta shadow-[0_0_8px_rgba(236,72,153,0.7)] transition-[width] duration-200"
                    [style.width.%]="rpgProfile().stats.agi"
                  ></div>
                </div>
              </div>
              <button
                type="button"
                (click)="upgradeStat('agi')"
                [disabled]="!canUpgrade('agi')"
                aria-label="Upgrade Agility"
                class="spring-interact min-h-12 min-w-12 rounded-sm border border-accent-magenta/50 bg-surface-container-low font-mono text-[16px] font-bold text-accent-magenta hover:bg-magenta-container disabled:opacity-40"
              >
                +
              </button>
            </div>

            <!-- VIT -->
            <div class="flex items-center justify-between gap-2.5">
              <div class="flex flex-1 flex-col gap-1">
                <div class="flex items-center justify-between">
                  <span class="font-mono text-[12px] font-semibold text-tertiary uppercase">
                    VIT · STREAK
                  </span>
                  <span class="font-mono text-[16px] font-bold text-on-surface tabular-nums">
                    {{ rpgProfile().stats.vit }}
                  </span>
                </div>
                <div class="h-2.5 w-full overflow-hidden rounded-sm border border-outline-variant/70 bg-surface-container-low">
                  <div
                    class="h-full bg-tertiary shadow-[0_0_8px_rgba(16,185,129,0.7)] transition-[width] duration-200"
                    [style.width.%]="rpgProfile().stats.vit"
                  ></div>
                </div>
              </div>
              <button
                type="button"
                (click)="upgradeStat('vit')"
                [disabled]="!canUpgrade('vit')"
                aria-label="Upgrade Vitality"
                class="spring-interact min-h-12 min-w-12 rounded-sm border border-tertiary/50 bg-surface-container-low font-mono text-[16px] font-bold text-tertiary hover:bg-tertiary-container disabled:opacity-40"
              >
                +
              </button>
            </div>
          </div>
        </article>

        <!-- 3. Gear & Loadout Customization -->
        <section aria-label="Gear Loadout" class="flex flex-col gap-2">
          <div class="flex items-center justify-between">
            <h2 class="font-label text-[12px] text-on-surface-variant uppercase">
              EQUIPPED GEAR
            </h2>
            <span class="font-mono text-[12px] font-semibold text-primary uppercase tabular-nums">
              {{ equippedCount() }} / {{ gearCatalog.length }} SLOTS
            </span>
          </div>

          <div class="flex flex-col gap-2">
            @for (item of gearCatalog; track item.id) {
              @let equipped = isEquipped(item.id);
              <button
                type="button"
                (click)="toggleGear(item.id)"
                [attr.aria-pressed]="equipped"
                class="spring-interact flex min-h-12 w-full items-center justify-between gap-3 rounded-md border p-3 text-left"
                [class]="
                  equipped
                    ? 'border-tertiary/60 bg-tertiary-container/30'
                    : 'border-outline-variant/80 bg-surface-container/80 hover:border-primary/60'
                "
              >
                <div class="flex items-center gap-3">
                  <span
                    class="flex h-11 w-11 shrink-0 items-center justify-center rounded-sm border"
                    [class]="
                      equipped
                        ? 'border-tertiary bg-tertiary-container text-tertiary'
                        : 'border-outline-variant bg-surface-container-low text-on-surface-variant'
                    "
                  >
                    <span class="material-symbols-outlined text-[20px]" aria-hidden="true">
                      {{ item.icon }}
                    </span>
                  </span>
                  <div class="flex flex-col">
                    <span class="font-headline text-[15px] font-bold text-on-surface">
                      {{ item.name }}
                    </span>
                    <span class="font-body text-[12px] text-on-surface-variant">
                      {{ item.bonusLabel }}
                    </span>
                  </div>
                </div>

                <span
                  class="shrink-0 rounded-sm border px-2 py-1 font-mono text-[12px] font-semibold uppercase"
                  [class]="
                    equipped
                      ? 'border-tertiary bg-tertiary-container text-tertiary'
                      : 'border-outline-variant bg-surface-container-low text-on-surface-variant'
                  "
                >
                  {{ equipped ? 'ON' : 'OFF' }}
                </span>
              </button>
            }
          </div>
        </section>

        <!-- Save Loadout CTA -->
        <button
          type="button"
          (click)="saveLoadout()"
          class="spring-interact flex min-h-12 w-full items-center justify-center gap-2 rounded-sm bg-primary px-6 py-3 font-label text-[13px] font-bold tracking-wider text-on-primary uppercase shadow-[0_0_24px_rgba(6,182,212,0.4)] hover:bg-on-primary-container"
        >
          <span
            class="material-symbols-outlined text-[18px]"
            style="font-variation-settings: 'FILL' 1;"
            aria-hidden="true"
          >
            {{ savedBanner() ? 'check_circle' : 'save' }}
          </span>
          <span>{{ savedBanner() ? 'LOADOUT SAVED' : 'SAVE LOADOUT' }}</span>
        </button>
      </main>

      <app-hud-bottom-nav />
    </div>
  `,
})
export class CharacterComponent implements OnInit {
  private readonly historyService = inject(HistoryService);
  private readonly workoutService = inject(WorkoutService);

  protected readonly gearCatalog = DEFAULT_GEAR_CATALOG;
  protected readonly storageState = signal<CharacterStorageState>(
    readCharacterStorageState()
  );
  protected readonly savedBanner = signal(false);

  protected readonly rpgProfile = computed(() =>
    computePlayerRpgProfile(
      this.historyService.sessions(),
      this.workoutService.sessionsLast7Days(),
      this.storageState().bonusStats
    )
  );

  protected readonly equippedCount = computed(
    () => this.storageState().equippedGearIds.length
  );

  ngOnInit(): void {
    void this.workoutService.loadWorkoutsAndHistory();
    void this.historyService.loadHistory();
  }

  protected isEquipped(gearId: string): boolean {
    return this.storageState().equippedGearIds.includes(gearId);
  }

  protected toggleGear(gearId: string): void {
    this.savedBanner.set(false);
    this.storageState.update((curr) => {
      const exists = curr.equippedGearIds.includes(gearId);
      const nextGear = exists
        ? curr.equippedGearIds.filter((id) => id !== gearId)
        : [...curr.equippedGearIds, gearId];
      const next: CharacterStorageState = {
        ...curr,
        equippedGearIds: nextGear,
      };
      writeCharacterStorageState(next);
      return next;
    });
  }

  protected canUpgrade(key: RpgStatKey): boolean {
    const profile = this.rpgProfile();
    return profile.availableSkillPoints > 0 && profile.stats[key] < 99;
  }

  protected upgradeStat(key: RpgStatKey): void {
    if (!this.canUpgrade(key)) {
      return;
    }
    this.savedBanner.set(false);
    this.storageState.update((curr) => {
      const next: CharacterStorageState = {
        ...curr,
        bonusStats: {
          ...curr.bonusStats,
          [key]: (curr.bonusStats[key] ?? 0) + 1,
        },
      };
      writeCharacterStorageState(next);
      return next;
    });
  }

  protected saveLoadout(): void {
    writeCharacterStorageState(this.storageState());
    this.savedBanner.set(true);
    setTimeout(() => {
      this.savedBanner.set(false);
    }, 2000);
  }
}
