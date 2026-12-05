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
import { I18nService } from '../shared/i18n.service';
import {
  CharacterStorageState,
  computePlayerRpgProfile,
  DEFAULT_GEAR_CATALOG,
  GearItem,
  readCharacterStorageState,
  writeCharacterStorageState,
} from '../shared/rpg-stats.util';

const CUSTOM_GEAR_ICONS = [
  'fitness_center',
  'water_drop',
  'shield',
  'sports_handball',
  'bolt',
] as const;

@Component({
  selector: 'app-character',
  imports: [HudHeaderComponent, HudBottomNavComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="relative flex min-h-dvh flex-col justify-between">
      <app-hud-header
        [title]="i18n.t('header.characterTitle')"
        [level]="rpgProfile().level"
        [showCharacterButton]="false"
        [rightBadge]="rpgProfile().rankTitle"
      />

      <main class="relative z-10 flex flex-1 flex-col gap-4 px-4 pb-28">
        @if (historyService.isLoading() && historyService.sessions().length === 0) {
          <div class="arcade-skeleton flex flex-col gap-3 rounded-md p-4">
            <div class="flex items-center gap-3">
              <div class="arcade-skeleton-line h-16 w-16 rounded-sm"></div>
              <div class="flex flex-1 flex-col gap-2">
                <div class="arcade-skeleton-line h-4 w-36 rounded-sm"></div>
                <div class="arcade-skeleton-line h-3 w-44 rounded-sm"></div>
                <div class="arcade-skeleton-line h-2.5 w-full rounded-sm"></div>
              </div>
            </div>
          </div>

          <div class="arcade-skeleton flex flex-col gap-3 rounded-md p-4">
            <div class="arcade-skeleton-line h-3.5 w-40 rounded-sm"></div>
            <div class="arcade-skeleton-line h-3 w-full rounded-sm"></div>
            <div class="arcade-skeleton-line h-3 w-full rounded-sm"></div>
            <div class="arcade-skeleton-line h-3 w-full rounded-sm"></div>
            <div class="arcade-skeleton-line h-3 w-full rounded-sm"></div>
          </div>
        } @else {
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
                  {{ rpgProfile().xpToNextLevel }} {{ i18n.t('char.xpToLevel') }}
                  {{ rpgProfile().level + 1 }} · {{ rpgProfile().totalSessions }}
                  {{ i18n.t('char.stagesCleared') }}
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
                {{ i18n.t('char.statsTitle') }}
              </h2>
              <span
                class="rounded-sm border border-secondary/50 bg-secondary-container px-2 py-0.5 font-mono text-[12px] font-semibold text-on-secondary-container uppercase tabular-nums"
              >
                {{ i18n.t('char.autoSync') }}
              </span>
            </header>

            <div class="flex flex-col gap-3">
              <!-- STR -->
              <div class="flex flex-col gap-1">
                <div class="flex items-center justify-between">
                  <span class="font-mono text-[12px] font-semibold text-primary uppercase">
                    {{ i18n.t('char.str') }}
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

              <!-- END -->
              <div class="flex flex-col gap-1">
                <div class="flex items-center justify-between">
                  <span class="font-mono text-[12px] font-semibold text-secondary uppercase">
                    {{ i18n.t('char.end') }}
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

              <!-- AGI -->
              <div class="flex flex-col gap-1">
                <div class="flex items-center justify-between">
                  <span class="font-mono text-[12px] font-semibold text-accent-magenta uppercase">
                    {{ i18n.t('char.agi') }}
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

              <!-- VIT -->
              <div class="flex flex-col gap-1">
                <div class="flex items-center justify-between">
                  <span class="font-mono text-[12px] font-semibold text-tertiary uppercase">
                    {{ i18n.t('char.vit') }}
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
            </div>
          </article>
        }

        <!-- 3. Gear & Loadout Customization (Presets + Custom Gear) -->
        <section aria-label="Gear Loadout" class="flex flex-col gap-2">
          <div class="flex items-center justify-between">
            <h2 class="font-label text-[12px] text-on-surface-variant uppercase">
              {{ i18n.t('char.equippedGear') }}
            </h2>
            <span class="font-mono text-[12px] font-semibold text-primary uppercase tabular-nums">
              {{ equippedCount() }} / {{ allGear().length }} {{ i18n.t('char.slots') }}
            </span>
          </div>

          <div class="flex flex-col gap-2">
            @for (item of allGear(); track item.id) {
              @let equipped = isEquipped(item.id);
              <div
                class="flex min-h-12 w-full items-center justify-between gap-2 rounded-md border p-2.5 transition-colors"
                [class]="
                  equipped
                    ? 'border-tertiary/60 bg-tertiary-container/30'
                    : 'border-outline-variant/80 bg-surface-container/80 hover:border-primary/60'
                "
              >
                <button
                  type="button"
                  (click)="toggleGear(item.id)"
                  [attr.aria-pressed]="equipped"
                  class="spring-interact flex min-h-11 flex-1 items-center gap-3 text-left"
                >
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
                  <div class="flex min-w-0 flex-col">
                    <div class="flex items-center gap-1.5">
                      <span class="truncate font-headline text-[15px] font-bold text-on-surface">
                        {{ item.name }}
                      </span>
                      @if (item.isCustom) {
                        <span class="rounded-sm border border-accent-magenta/50 bg-magenta-container/60 px-1 font-mono text-[9px] font-bold text-on-magenta-container uppercase">
                          {{ i18n.t('char.customTag') }}
                        </span>
                      }
                    </div>
                    <span class="truncate font-body text-[12px] text-on-surface-variant">
                      {{ item.bonusLabel }}
                    </span>
                  </div>
                </button>

                <div class="flex shrink-0 items-center gap-1.5">
                  @if (item.isCustom) {
                    <button
                      type="button"
                      (click)="removeCustomGear(item.id)"
                      [attr.aria-label]="'Remove ' + item.name"
                      class="spring-interact inline-flex min-h-10 min-w-10 items-center justify-center rounded-sm border border-error/40 bg-on-error/40 text-error hover:border-error"
                    >
                      <span class="material-symbols-outlined text-[16px]" aria-hidden="true">
                        delete
                      </span>
                    </button>
                  }

                  <button
                    type="button"
                    (click)="toggleGear(item.id)"
                    [attr.aria-pressed]="equipped"
                    class="spring-interact shrink-0 rounded-sm border px-2.5 py-1.5 font-mono text-[12px] font-semibold uppercase"
                    [class]="
                      equipped
                        ? 'border-tertiary bg-tertiary-container text-tertiary'
                        : 'border-outline-variant bg-surface-container-low text-on-surface-variant'
                    "
                  >
                    {{ equipped ? i18n.t('char.on') : i18n.t('char.off') }}
                  </button>
                </div>
              </div>
            }
          </div>

          <!-- Add Custom Gear Form / Toggle -->
          @if (!showCustomForm()) {
            <button
              type="button"
              (click)="showCustomForm.set(true)"
              class="spring-interact mt-1 flex min-h-12 w-full items-center justify-center gap-2 rounded-md border border-dashed border-accent-magenta/50 bg-surface-container-low/80 px-4 font-mono text-[12px] font-semibold tracking-wider text-accent-magenta uppercase hover:border-accent-magenta"
            >
              <span>{{ i18n.t('char.addGearBtn') }}</span>
            </button>
          } @else {
            <div
              class="mt-1 flex flex-col gap-3 rounded-md border border-accent-magenta/60 bg-surface-container/90 p-4 backdrop-blur-md"
            >
              <span class="font-label text-[12px] text-accent-magenta uppercase">
                {{ i18n.t('char.customGearTitle') }}
              </span>

              <label class="flex flex-col gap-1">
                <span class="font-mono text-[11px] font-semibold text-on-surface-variant uppercase">
                  {{ i18n.t('char.gearNameLabel') }}
                </span>
                <input
                  type="text"
                  [value]="newGearName()"
                  (input)="onNameInput($event)"
                  [placeholder]="i18n.t('char.gearNamePlaceholder')"
                  class="min-h-11 rounded-sm border border-outline-variant bg-surface-container-low px-3 font-body text-[13px] font-bold text-on-surface outline-none focus:border-primary"
                />
              </label>

              <label class="flex flex-col gap-1">
                <span class="font-mono text-[11px] font-semibold text-on-surface-variant uppercase">
                  {{ i18n.t('char.gearBonusLabel') }}
                </span>
                <input
                  type="text"
                  [value]="newGearBonus()"
                  (input)="onBonusInput($event)"
                  [placeholder]="i18n.t('char.gearBonusPlaceholder')"
                  class="min-h-11 rounded-sm border border-outline-variant bg-surface-container-low px-3 font-body text-[13px] text-on-surface outline-none focus:border-primary"
                />
              </label>

              <div class="flex flex-col gap-1">
                <span class="font-mono text-[11px] font-semibold text-on-surface-variant uppercase">
                  {{ i18n.t('char.gearIconLabel') }}
                </span>
                <div class="grid grid-cols-5 gap-2">
                  @for (icon of gearIcons; track icon) {
                    <button
                      type="button"
                      (click)="newGearIcon.set(icon)"
                      class="spring-interact flex min-h-11 items-center justify-center rounded-sm border"
                      [class]="
                        newGearIcon() === icon
                          ? 'border-primary bg-primary-container text-primary'
                          : 'border-outline-variant bg-surface-container-low text-on-surface-variant'
                      "
                    >
                      <span class="material-symbols-outlined text-[20px]" aria-hidden="true">
                        {{ icon }}
                      </span>
                    </button>
                  }
                </div>
              </div>

              <div class="flex gap-2">
                <button
                  type="button"
                  (click)="cancelCustomGear()"
                  class="spring-interact min-h-12 flex-1 rounded-sm border border-outline-variant bg-surface-container-low font-label text-[12px] text-on-surface-variant uppercase"
                >
                  {{ i18n.t('char.cancel') }}
                </button>
                <button
                  type="button"
                  [disabled]="!newGearName().trim()"
                  (click)="addCustomGear()"
                  class="spring-interact min-h-12 flex-1 rounded-sm bg-accent-magenta font-label text-[12px] font-bold text-on-accent-magenta uppercase disabled:opacity-50"
                >
                  {{ i18n.t('char.addConfirm') }}
                </button>
              </div>
            </div>
          }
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
          <span>
            {{
              savedBanner()
                ? i18n.t('char.loadoutSaved')
                : i18n.t('char.saveLoadout')
            }}
          </span>
        </button>
      </main>

      <app-hud-bottom-nav />
    </div>
  `,
})
export class CharacterComponent implements OnInit {
  protected readonly historyService = inject(HistoryService);
  private readonly workoutService = inject(WorkoutService);
  protected readonly i18n = inject(I18nService);

  protected readonly gearIcons = CUSTOM_GEAR_ICONS;
  protected readonly storageState = signal<CharacterStorageState>(
    readCharacterStorageState()
  );
  protected readonly savedBanner = signal(false);

  protected readonly showCustomForm = signal(false);
  protected readonly newGearName = signal('');
  protected readonly newGearBonus = signal('');
  protected readonly newGearIcon = signal<string>(CUSTOM_GEAR_ICONS[0]);

  protected readonly allGear = computed<GearItem[]>(() => [
    ...DEFAULT_GEAR_CATALOG,
    ...this.storageState().customGear,
  ]);

  protected readonly rpgProfile = computed(() =>
    computePlayerRpgProfile(
      this.historyService.sessions(),
      this.workoutService.sessionsLast7Days()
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

  protected onNameInput(event: Event): void {
    this.newGearName.set((event.target as HTMLInputElement).value);
  }

  protected onBonusInput(event: Event): void {
    this.newGearBonus.set((event.target as HTMLInputElement).value);
  }

  protected addCustomGear(): void {
    const cleanName = this.newGearName().trim();
    if (!cleanName) {
      return;
    }
    const cleanBonus =
      this.newGearBonus().trim() ||
      (this.i18n.lang() === 'en' ? 'Custom Equipment' : 'Equipaggiamento Custom');

    const newItem: GearItem = {
      id: `custom_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      name: cleanName,
      bonusLabel: cleanBonus,
      icon: this.newGearIcon(),
      defaultEquipped: true,
      isCustom: true,
    };

    this.storageState.update((curr) => {
      const next: CharacterStorageState = {
        equippedGearIds: [...curr.equippedGearIds, newItem.id],
        customGear: [...curr.customGear, newItem],
      };
      writeCharacterStorageState(next);
      return next;
    });

    this.newGearName.set('');
    this.newGearBonus.set('');
    this.showCustomForm.set(false);
    this.savedBanner.set(true);
    setTimeout(() => this.savedBanner.set(false), 2000);
  }

  protected removeCustomGear(gearId: string): void {
    this.storageState.update((curr) => {
      const next: CharacterStorageState = {
        equippedGearIds: curr.equippedGearIds.filter((id) => id !== gearId),
        customGear: curr.customGear.filter((g) => g.id !== gearId),
      };
      writeCharacterStorageState(next);
      return next;
    });
  }

  protected cancelCustomGear(): void {
    this.newGearName.set('');
    this.newGearBonus.set('');
    this.showCustomForm.set(false);
  }

  protected saveLoadout(): void {
    writeCharacterStorageState(this.storageState());
    this.savedBanner.set(true);
    setTimeout(() => {
      this.savedBanner.set(false);
    }, 2000);
  }
}
