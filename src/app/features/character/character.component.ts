import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  OnInit,
  signal,
} from '@angular/core';
import { AppUpdateService } from '../../core/services/app-update.service';
import { AuthService } from '../../core/services/auth.service';
import { UserPreferencesService } from '../../core/services/user-preferences.service';
import { WorkoutService } from '../../core/services/workout.service';
import { HistoryService } from '../history/history.service';
import { HudBottomNavComponent } from '../shared/hud-bottom-nav.component';
import { HudHeaderComponent } from '../shared/hud-header.component';
import { I18nService } from '../shared/i18n.service';
import { ProfileMedalComponent } from '../shared/profile-medal.component';
import {
  computeGearBonusLabel,
  computePlayerRpgProfile,
  DEFAULT_GEAR_CATALOG,
  GEAR_ICON_CATALOG,
  GearItem,
  getLocalizedClassName,
  getLocalizedRankTitle,
} from '../shared/rpg-stats.util';

@Component({
  selector: 'app-character',
  imports: [HudHeaderComponent, HudBottomNavComponent, ProfileMedalComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="relative flex min-h-dvh flex-col justify-between">
      <app-hud-header
        [title]="i18n.t('header.characterTitle')"
        [level]="rpgProfile().level"
        [showCharacterButton]="false"
        [rightBadge]="localizedRank()"
      />

      <main class="relative z-10 flex flex-1 flex-col gap-4 px-4 pb-28">
        @if (historyService.isLoading() && historyService.sessions().length === 0) {
          <div class="arcade-skeleton flex flex-col gap-3 rounded-md p-4">
            <div class="flex items-center gap-3">
              <div class="arcade-skeleton-line h-[74px] w-[74px] rounded-sm"></div>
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
          <!-- 1. Character Identity & Glitched Profile Medal Card -->
          <article
            class="flex w-full flex-col gap-3 rounded-md border border-outline-variant/80 border-t-primary/50 bg-surface-container/80 p-4 shadow-[0_12px_32px_rgba(0,0,0,0.55)] backdrop-blur-md"
          >
            <div class="flex items-center gap-3.5">
              <app-profile-medal
                [level]="rpgProfile().level"
                [rank]="localizedRank()"
              />

              <div class="flex flex-1 flex-col gap-1">
                <div class="flex items-center justify-between gap-2">
                  <h2 class="font-headline text-[18px] font-bold text-on-surface">
                    {{ localizedClass() }}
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

        <!-- 3. Gear & Loadout Customization (Cloud Synced to Supabase + Custom Gear) -->
        <section aria-label="Gear Loadout" class="flex flex-col gap-2">
          <div class="flex items-center justify-between gap-2">
            <h2 class="font-label text-[12px] text-on-surface-variant uppercase">
              {{ i18n.t('char.equippedGear') }}
            </h2>
            <div class="flex items-center gap-2">
              <span
                class="rounded-sm border px-1.5 py-0.5 font-mono text-[10px] font-semibold uppercase"
                [class]="
                  userPreferences.cloudSynced()
                    ? 'border-tertiary/50 bg-tertiary-container/50 text-tertiary'
                    : 'border-outline-variant bg-surface-container-low text-on-surface-variant'
                "
              >
                {{
                  userPreferences.cloudSynced()
                    ? i18n.t('stats.cloudSynced')
                    : i18n.t('stats.localCache')
                }}
              </span>
              <span class="font-mono text-[12px] font-semibold text-primary uppercase tabular-nums">
                {{ equippedCount() }} / {{ allGear().length }} {{ i18n.t('char.slots') }}
              </span>
            </div>
          </div>

          <div class="flex flex-col gap-2">
            @if (allGear().length === 0) {
              <div
                class="rounded-md border border-dashed border-outline-variant/80 bg-surface-container/70 px-4 py-4 text-center font-body text-[12px] text-on-surface-variant"
              >
                {{ i18n.t('char.emptyGear') }}
              </div>
            }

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
                    <span class="truncate font-headline text-[15px] font-bold text-on-surface">
                      {{ item.name }}
                    </span>
                    <span class="truncate font-body text-[12px] text-on-surface-variant">
                      {{ getGearDisplayBonus(item) }}
                    </span>
                  </div>
                </button>

                <div class="flex shrink-0 items-center gap-1.5">
                  <button
                    type="button"
                    (click)="startEditGear(item)"
                    [attr.aria-label]="'Edit ' + item.name"
                    class="spring-interact inline-flex min-h-10 min-w-10 items-center justify-center rounded-sm border border-primary/40 bg-primary-container/40 text-primary hover:border-primary"
                  >
                    <span class="material-symbols-outlined text-[16px]" aria-hidden="true">
                      edit
                    </span>
                  </button>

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

          <!-- Add / Edit Custom Gear Form -->
          @if (!showCustomForm()) {
            <button
              type="button"
              (click)="openNewGearForm()"
              class="spring-interact mt-1 flex min-h-12 w-full items-center justify-center gap-2 rounded-md border border-dashed border-accent-magenta/50 bg-surface-container-low/80 px-4 font-mono text-[12px] font-semibold tracking-wider text-accent-magenta uppercase hover:border-accent-magenta"
            >
              <span>{{ i18n.t('char.addGearBtn') }}</span>
            </button>
          } @else {
            <div
              class="mt-1 flex flex-col gap-3 rounded-md border border-accent-magenta/60 bg-surface-container/90 p-4 backdrop-blur-md"
            >
              <span class="font-label text-[12px] text-accent-magenta uppercase">
                {{ editingGearId() ? i18n.t('char.editGearTitle') : i18n.t('char.customGearTitle') }}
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

              <div class="flex flex-col gap-1 rounded-sm border border-tertiary/40 bg-tertiary-container/30 px-3 py-2">
                <span class="font-mono text-[10px] font-semibold tracking-wider text-tertiary uppercase">
                  {{ i18n.t('char.autoBonusLabel') }}
                </span>
                <span class="font-mono text-[12px] font-bold text-on-surface">
                  {{ previewGearBonus() }}
                </span>
              </div>

              <div class="flex flex-col gap-1">
                <span class="font-mono text-[11px] font-semibold text-on-surface-variant uppercase">
                  {{ i18n.t('char.gearIconLabel') }} ({{ gearIcons.length }})
                </span>
                <div class="grid grid-cols-6 gap-1.5">
                  @for (icon of gearIcons; track icon) {
                    <button
                      type="button"
                      (click)="newGearIcon.set(icon)"
                      class="spring-interact flex min-h-10 items-center justify-center rounded-sm border"
                      [class]="
                        newGearIcon() === icon
                          ? 'border-primary bg-primary-container text-primary'
                          : 'border-outline-variant bg-surface-container-low text-on-surface-variant'
                      "
                    >
                      <span class="material-symbols-outlined text-[19px]" aria-hidden="true">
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
                  (click)="saveCustomGear()"
                  class="spring-interact min-h-12 flex-1 rounded-sm bg-accent-magenta font-label text-[12px] font-bold text-on-accent-magenta uppercase disabled:opacity-50"
                >
                  {{ editingGearId() ? i18n.t('char.saveEdit') : i18n.t('char.addConfirm') }}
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

        <!-- Language Selector (moved from global header) -->
        <section
          class="flex flex-col gap-2.5 rounded-md border border-outline-variant/80 bg-surface-container/80 p-4 backdrop-blur-md"
        >
          <span class="font-mono text-[10px] font-semibold tracking-wider text-on-surface-variant uppercase">
            {{ i18n.t('char.languageTitle') }}
          </span>
          <div class="grid grid-cols-2 gap-2">
            <button
              type="button"
              (click)="selectLanguage('it')"
              class="spring-interact h-11 rounded-sm border font-mono text-[12px] font-bold uppercase"
              [class]="
                i18n.lang() === 'it'
                  ? 'border-primary bg-primary-container/70 text-primary'
                  : 'border-outline-variant bg-surface-container-low text-on-surface-variant'
              "
            >
              Italiano (IT)
            </button>
            <button
              type="button"
              (click)="selectLanguage('en')"
              class="spring-interact h-11 rounded-sm border font-mono text-[12px] font-bold uppercase"
              [class]="
                i18n.lang() === 'en'
                  ? 'border-primary bg-primary-container/70 text-primary'
                  : 'border-outline-variant bg-surface-container-low text-on-surface-variant'
              "
            >
              English (EN)
            </button>
          </div>
        </section>

        <!-- System Build & Manual APK Update Check -->
        <section
          class="flex flex-col gap-2.5 rounded-md border border-outline-variant/80 bg-surface-container/80 p-4 backdrop-blur-md"
        >
          <div class="flex items-center justify-between gap-2">
            <span class="font-mono text-[10px] font-semibold tracking-wider text-on-surface-variant uppercase">
              {{ i18n.t('char.systemBuild') }}
            </span>
            <p class="font-mono text-[13px] font-bold text-on-surface tabular-nums">
              v{{ appUpdate.currentVersion }} (build {{ appUpdate.currentVersionCode }})
            </p>
          </div>

          <button
            type="button"
            [disabled]="appUpdate.isChecking()"
            (click)="appUpdate.checkForUpdates(false)"
            class="spring-interact h-11 w-full rounded-sm border border-primary/50 bg-primary-container/50 px-3 font-mono text-[11px] font-bold tracking-wider whitespace-nowrap text-primary uppercase disabled:opacity-60"
          >
            {{
              appUpdate.isChecking()
                ? i18n.t('char.checkingUpdates')
                : i18n.t('char.checkUpdates')
            }}
          </button>

          <p class="min-h-[18px] font-body text-[12px] text-secondary">
            {{ appUpdate.statusMessage() ?? '' }}
          </p>

          @if (appUpdate.hasUpdate()) {
            <button
              type="button"
              [disabled]="appUpdate.isDownloading()"
              (click)="appUpdate.installUpdate()"
              class="spring-interact h-11 w-full rounded-sm bg-accent-magenta px-4 font-label text-[12px] font-bold tracking-wider whitespace-nowrap text-on-accent-magenta uppercase disabled:opacity-60"
            >
              {{
                appUpdate.isDownloading()
                  ? i18n.t('char.downloadingApk')
                  : i18n.t('char.updateNow')
              }}
            </button>
          }
        </section>

        <!-- Account & Session Logout -->
        <section
          class="flex flex-col gap-2.5 rounded-md border border-outline-variant/80 bg-surface-container/80 p-4 backdrop-blur-md"
        >
          <div class="flex items-center justify-between gap-2">
            <div class="min-w-0">
              <div class="flex items-center gap-2">
                <span class="font-mono text-[10px] font-semibold tracking-wider text-on-surface-variant uppercase">
                  {{ i18n.t('auth.accountTitle') }}
                </span>
                <span
                  class="rounded-sm border px-1.5 py-0.5 font-mono text-[10px] font-semibold uppercase"
                  [class]="
                    authService.isOfflineSession()
                      ? 'border-secondary/50 bg-secondary-container/50 text-secondary'
                      : 'border-tertiary/50 bg-tertiary-container/50 text-tertiary'
                  "
                >
                  {{
                    authService.isOfflineSession()
                      ? i18n.t('auth.sessionOffline')
                      : i18n.t('auth.sessionActive')
                  }}
                </span>
              </div>
              <p class="mt-0.5 truncate font-mono text-[13px] font-bold text-on-surface">
                {{ authService.user()?.email ?? '—' }}
              </p>
            </div>

            <button
              type="button"
              [disabled]="authService.isLoading()"
              (click)="logout()"
              class="spring-interact min-h-11 shrink-0 rounded-sm border border-error/50 bg-on-error/40 px-3.5 font-mono text-[11px] font-bold tracking-wider text-error uppercase hover:border-error disabled:opacity-60"
            >
              {{
                authService.isLoading()
                  ? i18n.t('auth.loggingOut')
                  : i18n.t('auth.logout')
              }}
            </button>
          </div>
        </section>
      </main>

      <app-hud-bottom-nav />
    </div>
  `,
})
export class CharacterComponent implements OnInit {
  protected readonly historyService = inject(HistoryService);
  private readonly workoutService = inject(WorkoutService);
  protected readonly userPreferences = inject(UserPreferencesService);
  protected readonly appUpdate = inject(AppUpdateService);
  protected readonly authService = inject(AuthService);
  protected readonly i18n = inject(I18nService);

  protected readonly gearIcons = GEAR_ICON_CATALOG;
  protected readonly savedBanner = signal(false);

  protected readonly showCustomForm = signal(false);
  protected readonly editingGearId = signal<string | null>(null);
  protected readonly newGearName = signal('');
  protected readonly newGearIcon = signal<string>(GEAR_ICON_CATALOG[0]);

  protected readonly allGear = computed<GearItem[]>(() => [
    ...DEFAULT_GEAR_CATALOG,
    ...this.userPreferences.customGear(),
  ]);

  protected readonly rpgProfile = computed(() =>
    computePlayerRpgProfile(
      this.historyService.sessions(),
      this.workoutService.sessionsLast7Days()
    )
  );

  protected readonly localizedRank = computed(() =>
    getLocalizedRankTitle(this.rpgProfile().level, this.i18n.lang())
  );

  protected readonly localizedClass = computed(() =>
    getLocalizedClassName(this.i18n.lang())
  );

  protected readonly previewGearBonus = computed(() =>
    computeGearBonusLabel(
      this.newGearName() || 'Gear',
      this.newGearIcon(),
      this.rpgProfile().level,
      this.i18n.lang()
    )
  );

  protected readonly equippedCount = computed(
    () => this.userPreferences.equippedGearIds().length
  );

  ngOnInit(): void {
    void this.userPreferences.loadPreferences();
    void this.workoutService.loadWorkoutsAndHistory();
    void this.historyService.loadHistory();
  }

  protected isEquipped(gearId: string): boolean {
    return this.userPreferences.equippedGearIds().includes(gearId);
  }

  protected toggleGear(gearId: string): void {
    this.savedBanner.set(false);
    const currentIds = this.userPreferences.equippedGearIds();
    const exists = currentIds.includes(gearId);
    const nextIds = exists
      ? currentIds.filter((id) => id !== gearId)
      : [...currentIds, gearId];
    void this.userPreferences.saveGearState(
      nextIds,
      this.userPreferences.customGear()
    );
  }

  protected onNameInput(event: Event): void {
    this.newGearName.set((event.target as HTMLInputElement).value);
  }

  protected getGearDisplayBonus(item: GearItem): string {
    return computeGearBonusLabel(
      item.name,
      item.icon,
      this.rpgProfile().level,
      this.i18n.lang()
    );
  }

  protected selectLanguage(lang: 'it' | 'en'): void {
    void this.userPreferences.saveLanguage(lang);
  }

  protected openNewGearForm(): void {
    this.editingGearId.set(null);
    this.newGearName.set('');
    this.newGearIcon.set(GEAR_ICON_CATALOG[0]);
    this.showCustomForm.set(true);
  }

  protected startEditGear(item: GearItem): void {
    this.editingGearId.set(item.id);
    this.newGearName.set(item.name);
    this.newGearIcon.set(item.icon);
    this.showCustomForm.set(true);
  }

  protected saveCustomGear(): void {
    const cleanName = this.newGearName().trim();
    if (!cleanName) {
      return;
    }

    const icon = this.newGearIcon();
    const autoBonus = computeGearBonusLabel(
      cleanName,
      icon,
      this.rpgProfile().level,
      this.i18n.lang()
    );
    const editId = this.editingGearId();

    if (editId) {
      const nextCustom = this.userPreferences.customGear().map((g) =>
        g.id === editId ? { ...g, name: cleanName, icon, bonusLabel: autoBonus } : g
      );
      void this.userPreferences.saveGearState(
        this.userPreferences.equippedGearIds(),
        nextCustom
      );
    } else {
      const newItem: GearItem = {
        id: `custom_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        name: cleanName,
        bonusLabel: autoBonus,
        icon,
        defaultEquipped: true,
        isCustom: true,
      };
      const nextIds = [...this.userPreferences.equippedGearIds(), newItem.id];
      const nextCustom = [...this.userPreferences.customGear(), newItem];
      void this.userPreferences.saveGearState(nextIds, nextCustom);
    }

    this.editingGearId.set(null);
    this.newGearName.set('');
    this.showCustomForm.set(false);
    this.savedBanner.set(true);
    setTimeout(() => this.savedBanner.set(false), 2000);
  }

  protected removeCustomGear(gearId: string): void {
    const nextIds = this.userPreferences
      .equippedGearIds()
      .filter((id) => id !== gearId);
    const nextCustom = this.userPreferences
      .customGear()
      .filter((g) => g.id !== gearId);
    void this.userPreferences.saveGearState(nextIds, nextCustom);
  }

  protected cancelCustomGear(): void {
    this.editingGearId.set(null);
    this.newGearName.set('');
    this.showCustomForm.set(false);
  }

  protected saveLoadout(): void {
    void this.userPreferences.saveGearState(
      this.userPreferences.equippedGearIds(),
      this.userPreferences.customGear()
    );
    this.savedBanner.set(true);
    setTimeout(() => {
      this.savedBanner.set(false);
    }, 2000);
  }

  protected async logout(): Promise<void> {
    await this.authService.signOut();
  }
}
