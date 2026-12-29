import {
  ChangeDetectionStrategy,
  Component,
  inject,
  output,
  signal,
} from '@angular/core';
import { Workout } from '../../core/models';
import { UserPreferencesService } from '../../core/services/user-preferences.service';
import { WorkoutService } from '../../core/services/workout.service';
import { SmartImportModalComponent } from '../import/smart-import-modal.component';
import { AppLang, I18nService } from '../shared/i18n.service';
import { LfLogoComponent } from '../shared/lf-logo.component';
import {
  computeGearBonusLabel,
  GEAR_ICON_CATALOG,
  GearItem,
} from '../shared/rpg-stats.util';

const ONBOARDING_GEAR_PRESETS: ReadonlyArray<{ nameIt: string; nameEn: string; icon: string }> = [
  { nameIt: 'Cintura Pesi', nameEn: 'Lifting Belt', icon: 'shield' },
  { nameIt: 'Fasce Polsi', nameEn: 'Wrist Wraps', icon: 'pan_tool' },
  { nameIt: 'Straps Stacco', nameEn: 'Lifting Straps', icon: 'back_hand' },
  { nameIt: 'Borraccia', nameEn: 'Water Bottle', icon: 'water_drop' },
  { nameIt: 'Cuffie Audio', nameEn: 'Headphones', icon: 'headphones' },
  { nameIt: 'Magnesite', nameEn: 'Liquid Chalk', icon: 'sports_handball' },
];

@Component({
  selector: 'app-onboarding-wizard',
  imports: [LfLogoComponent, SmartImportModalComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div
      class="arcade-grid-bg fixed inset-0 z-[60] flex flex-col overflow-y-auto bg-surface/98 px-4 pt-[calc(env(safe-area-inset-top)+1.25rem)] pb-[calc(env(safe-area-inset-bottom)+1.5rem)] backdrop-blur-xl"
    >
      <div class="mx-auto flex w-full max-w-md flex-1 flex-col justify-between gap-6">
        <!-- Top Brand Header -->
        <header class="flex items-center justify-between gap-3 pt-2">
          <div class="flex items-center gap-3">
            <app-lf-logo />
            <div class="flex flex-col">
              <span class="font-mono text-[11px] font-semibold tracking-wider text-primary uppercase">
                {{ i18n.t('onboarding.badge') }}
              </span>
              <h1 class="font-display text-[22px] leading-7 font-bold text-on-surface">
                FITTRACKER
              </h1>
            </div>
          </div>

          <span
            class="rounded-sm border border-secondary/60 bg-secondary-container px-2.5 py-1 font-mono text-[11px] font-bold text-secondary uppercase tabular-nums"
          >
            {{
              step() === 1
                ? i18n.t('onboarding.step1Label')
                : step() === 2
                  ? i18n.t('onboarding.gearStepLabel')
                  : i18n.t('onboarding.step2Label')
            }}
          </span>
        </header>

        <!-- Step Progress Bar -->
        <div class="grid grid-cols-3 gap-2" aria-hidden="true">
          <div class="h-1.5 rounded-sm bg-primary shadow-[0_0_8px_rgba(6,182,212,0.8)]"></div>
          <div
            class="h-1.5 rounded-sm transition-colors duration-200"
            [class]="
              step() >= 2
                ? 'bg-tertiary shadow-[0_0_8px_rgba(16,185,129,0.8)]'
                : 'border border-outline-variant bg-surface-container-high'
            "
          ></div>
          <div
            class="h-1.5 rounded-sm transition-colors duration-200"
            [class]="
              step() === 3
                ? 'bg-secondary shadow-[0_0_8px_rgba(245,158,11,0.8)]'
                : 'border border-outline-variant bg-surface-container-high'
            "
          ></div>
        </div>

        <!-- Step Card -->
        @if (step() === 1) {
          <article
            class="flex flex-1 flex-col justify-center gap-6 rounded-md border border-primary/50 border-t-on-primary-container/70 bg-surface-container/90 p-5 shadow-[0_0_32px_rgba(6,182,212,0.18)]"
          >
            <div class="flex flex-col gap-1.5">
              <span class="font-label text-[12px] text-primary uppercase">
                {{ i18n.t('onboarding.step1Label') }}
              </span>
              <h2 class="font-headline text-[22px] font-bold text-on-surface">
                {{ i18n.t('onboarding.step1Title') }}
              </h2>
              <p class="font-body text-[14px] text-on-surface-variant">
                {{ i18n.t('onboarding.step1Desc') }}
              </p>
            </div>

            <div class="grid grid-cols-2 gap-3">
              <button
                type="button"
                (click)="chooseLanguage('it')"
                class="spring-interact flex min-h-24 flex-col items-center justify-center gap-2 rounded-md border p-4"
                [class]="
                  i18n.lang() === 'it'
                    ? 'border-primary bg-primary-container/70 text-primary shadow-[0_0_18px_rgba(6,182,212,0.3)]'
                    : 'border-outline-variant bg-surface-container-low text-on-surface-variant hover:border-primary/60'
                "
              >
                <span class="font-display text-[22px] font-bold">IT</span>
                <span class="font-mono text-[12px] font-semibold uppercase">
                  Italiano
                </span>
              </button>

              <button
                type="button"
                (click)="chooseLanguage('en')"
                class="spring-interact flex min-h-24 flex-col items-center justify-center gap-2 rounded-md border p-4"
                [class]="
                  i18n.lang() === 'en'
                    ? 'border-primary bg-primary-container/70 text-primary shadow-[0_0_18px_rgba(6,182,212,0.3)]'
                    : 'border-outline-variant bg-surface-container-low text-on-surface-variant hover:border-primary/60'
                "
              >
                <span class="font-display text-[22px] font-bold">EN</span>
                <span class="font-mono text-[12px] font-semibold uppercase">
                  English
                </span>
              </button>
            </div>

            <button
              type="button"
              (click)="step.set(2)"
              class="spring-interact flex min-h-12 w-full items-center justify-center gap-2 rounded-sm bg-primary px-6 py-3 font-label text-[13px] font-bold tracking-wider text-on-primary uppercase shadow-[0_0_24px_rgba(6,182,212,0.4)] hover:bg-on-primary-container"
            >
              <span>{{ i18n.t('onboarding.continue') }}</span>
              <span class="material-symbols-outlined text-[18px]" aria-hidden="true">
                arrow_forward
              </span>
            </button>
          </article>
        } @else if (step() === 2) {
          <article
            class="flex flex-1 flex-col justify-between gap-4 rounded-md border border-tertiary/50 bg-surface-container/90 p-5 shadow-[0_0_32px_rgba(16,185,129,0.16)]"
          >
            <div class="flex flex-col gap-1.5">
              <span class="font-label text-[12px] text-tertiary uppercase">
                {{ i18n.t('onboarding.gearStepLabel') }}
              </span>
              <h2 class="font-headline text-[20px] font-bold text-on-surface">
                {{ i18n.t('onboarding.gearStepTitle') }}
              </h2>
              <p class="font-body text-[13px] text-on-surface-variant">
                {{ i18n.t('onboarding.gearStepDesc') }}
              </p>
            </div>

            <!-- Quick Presets -->
            <div class="grid grid-cols-2 gap-2">
              @for (preset of gearPresets; track preset.icon) {
                @let label = i18n.lang() === 'en' ? preset.nameEn : preset.nameIt;
                @let selected = hasGearNamed(label);
                <button
                  type="button"
                  (click)="togglePresetGear(label, preset.icon)"
                  class="spring-interact flex min-h-11 items-center gap-2 rounded-sm border px-2.5 py-2 text-left font-body text-[12px] font-bold"
                  [class]="
                    selected
                      ? 'border-tertiary bg-tertiary-container/60 text-tertiary'
                      : 'border-outline-variant bg-surface-container-low text-on-surface'
                  "
                >
                  <span class="material-symbols-outlined text-[18px]" aria-hidden="true">
                    {{ preset.icon }}
                  </span>
                  <span class="truncate">{{ label }}</span>
                </button>
              }
            </div>

            <!-- Custom Gear Mini-Form with All Icons -->
            <div class="flex flex-col gap-2 rounded-sm border border-outline-variant/80 bg-surface-container-low/80 p-3">
              <div class="flex gap-2">
                <input
                  type="text"
                  [value]="customGearName()"
                  (input)="onCustomGearInput($event)"
                  [placeholder]="i18n.t('char.gearNamePlaceholder')"
                  class="min-h-10 flex-1 rounded-sm border border-outline-variant bg-surface-container px-2.5 font-body text-[12px] font-bold text-on-surface outline-none focus:border-primary"
                />
                <button
                  type="button"
                  [disabled]="!customGearName().trim()"
                  (click)="addOnboardingCustomGear()"
                  class="spring-interact min-h-10 rounded-sm bg-accent-magenta px-3 font-mono text-[11px] font-bold text-on-accent-magenta uppercase disabled:opacity-50"
                >
                  {{ i18n.t('char.addConfirm') }}
                </button>
              </div>
              <div class="grid grid-cols-8 gap-1">
                @for (icon of gearIcons; track icon) {
                  <button
                    type="button"
                    (click)="customGearIcon.set(icon)"
                    class="flex min-h-8 items-center justify-center rounded-sm border"
                    [class]="
                      customGearIcon() === icon
                        ? 'border-primary bg-primary-container text-primary'
                        : 'border-outline-variant bg-surface-container text-on-surface-variant'
                    "
                  >
                    <span class="material-symbols-outlined text-[16px]" aria-hidden="true">
                      {{ icon }}
                    </span>
                  </button>
                }
              </div>
            </div>

            <div class="flex gap-2">
              <button
                type="button"
                (click)="step.set(1)"
                class="spring-interact min-h-12 rounded-sm border border-outline-variant bg-surface-container-low px-4 font-label text-[12px] text-on-surface-variant uppercase"
              >
                {{ i18n.t('onboarding.back') }}
              </button>
              <button
                type="button"
                (click)="step.set(3)"
                class="spring-interact flex min-h-12 flex-1 items-center justify-center gap-2 rounded-sm bg-primary px-6 py-3 font-label text-[13px] font-bold tracking-wider text-on-primary uppercase shadow-[0_0_24px_rgba(6,182,212,0.4)]"
              >
                <span>{{ i18n.t('onboarding.continue') }}</span>
                <span class="material-symbols-outlined text-[18px]" aria-hidden="true">
                  arrow_forward
                </span>
              </button>
            </div>
          </article>
        } @else {
          <article
            class="flex flex-1 flex-col justify-center gap-6 rounded-md border border-secondary/60 border-t-on-secondary-container/70 bg-surface-container/90 p-5 shadow-[0_0_32px_rgba(245,158,11,0.16)]"
          >
            <div class="flex flex-col gap-1.5">
              <span class="font-label text-[12px] text-secondary uppercase">
                {{ i18n.t('onboarding.step2Label') }}
              </span>
              <h2 class="font-headline text-[22px] font-bold text-on-surface">
                {{ i18n.t('onboarding.step2Title') }}
              </h2>
              <p class="font-body text-[14px] leading-relaxed text-on-surface-variant">
                {{ i18n.t('onboarding.step2Desc') }}
              </p>
            </div>

            <div class="flex flex-col gap-3">
              <button
                type="button"
                (click)="showImportModal.set(true)"
                class="spring-interact flex min-h-14 w-full items-center justify-center gap-2 rounded-sm bg-primary px-5 py-3 font-label text-[13px] font-bold tracking-wider text-on-primary uppercase shadow-[0_0_24px_rgba(6,182,212,0.4)] hover:bg-on-primary-container"
              >
                <span class="material-symbols-outlined text-[20px]" aria-hidden="true">
                  upload_file
                </span>
                <span>{{ i18n.t('onboarding.loadPlan') }}</span>
              </button>

              <div class="flex gap-2">
                <button
                  type="button"
                  (click)="step.set(2)"
                  class="spring-interact min-h-12 rounded-sm border border-outline-variant bg-surface-container-low px-4 font-label text-[12px] text-on-surface-variant uppercase"
                >
                  {{ i18n.t('onboarding.back') }}
                </button>

                <button
                  type="button"
                  [disabled]="isCompleting()"
                  (click)="skipOnboarding()"
                  class="spring-interact min-h-12 flex-1 rounded-sm border border-outline-variant bg-surface-container-low px-4 font-mono text-[12px] font-semibold text-on-surface uppercase hover:border-secondary hover:text-secondary disabled:opacity-50"
                >
                  {{ i18n.t('onboarding.skipForNow') }}
                </button>
              </div>
            </div>
          </article>
        }

        <footer class="pb-2 text-center font-mono text-[11px] text-on-surface-variant uppercase">
          AEGIS ARCADE HUD · READY FOR LAUNCH
        </footer>
      </div>

      @if (showImportModal()) {
        <app-smart-import-modal
          (closed)="showImportModal.set(false)"
          (imported)="onPlanImported($event)"
        />
      }
    </div>
  `,
})
export class OnboardingWizardComponent {
  protected readonly i18n = inject(I18nService);
  private readonly userPreferences = inject(UserPreferencesService);
  private readonly workoutService = inject(WorkoutService);

  readonly completed = output<void>();

  protected readonly step = signal<1 | 2 | 3>(1);
  protected readonly showImportModal = signal(false);
  protected readonly isCompleting = signal(false);

  protected readonly gearPresets = ONBOARDING_GEAR_PRESETS;
  protected readonly gearIcons = GEAR_ICON_CATALOG;
  protected readonly customGearName = signal('');
  protected readonly customGearIcon = signal<string>(GEAR_ICON_CATALOG[0]);

  protected chooseLanguage(lang: AppLang): void {
    void this.userPreferences.saveLanguage(lang);
  }

  protected hasGearNamed(label: string): boolean {
    const target = label.trim().toLowerCase();
    return this.userPreferences
      .customGear()
      .some((g) => g.name.trim().toLowerCase() === target);
  }

  protected togglePresetGear(label: string, icon: string): void {
    const target = label.trim().toLowerCase();
    const existing = this.userPreferences
      .customGear()
      .find((g) => g.name.trim().toLowerCase() === target);

    if (existing) {
      const nextCustom = this.userPreferences
        .customGear()
        .filter((g) => g.id !== existing.id);
      const nextIds = this.userPreferences
        .equippedGearIds()
        .filter((id) => id !== existing.id);
      void this.userPreferences.saveGearState(nextIds, nextCustom);
      return;
    }

    const newItem: GearItem = {
      id: `custom_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      name: label,
      bonusLabel: computeGearBonusLabel(label, icon, 1, this.i18n.lang()),
      icon,
      defaultEquipped: true,
      isCustom: true,
    };
    const nextCustom = [...this.userPreferences.customGear(), newItem];
    const nextIds = [...this.userPreferences.equippedGearIds(), newItem.id];
    void this.userPreferences.saveGearState(nextIds, nextCustom);
  }

  protected onCustomGearInput(event: Event): void {
    this.customGearName.set((event.target as HTMLInputElement).value);
  }

  protected addOnboardingCustomGear(): void {
    const cleanName = this.customGearName().trim();
    if (!cleanName) {
      return;
    }
    const icon = this.customGearIcon();
    const newItem: GearItem = {
      id: `custom_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      name: cleanName,
      bonusLabel: computeGearBonusLabel(cleanName, icon, 1, this.i18n.lang()),
      icon,
      defaultEquipped: true,
      isCustom: true,
    };
    const nextCustom = [...this.userPreferences.customGear(), newItem];
    const nextIds = [...this.userPreferences.equippedGearIds(), newItem.id];
    void this.userPreferences.saveGearState(nextIds, nextCustom);
    this.customGearName.set('');
  }

  protected async onPlanImported(_created: Workout): Promise<void> {
    this.showImportModal.set(false);
    this.isCompleting.set(true);
    try {
      await this.userPreferences.completeOnboarding();
      await this.workoutService.loadWorkoutsAndHistory(true);
      this.completed.emit();
    } finally {
      this.isCompleting.set(false);
    }
  }

  protected async skipOnboarding(): Promise<void> {
    if (this.isCompleting()) {
      return;
    }
    this.isCompleting.set(true);
    try {
      await this.userPreferences.completeOnboarding();
      this.completed.emit();
    } finally {
      this.isCompleting.set(false);
    }
  }
}
