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

@Component({
  selector: 'app-onboarding-wizard',
  imports: [LfLogoComponent, SmartImportModalComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div
      class="arcade-grid-bg fixed inset-0 z-40 flex flex-col overflow-y-auto bg-surface/98 px-4 py-6 backdrop-blur-xl"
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
                : i18n.t('onboarding.step2Label')
            }}
          </span>
        </header>

        <!-- Step Progress Bar -->
        <div class="grid grid-cols-2 gap-2" aria-hidden="true">
          <div class="h-1.5 rounded-sm bg-primary shadow-[0_0_8px_rgba(6,182,212,0.8)]"></div>
          <div
            class="h-1.5 rounded-sm transition-colors duration-200"
            [class]="
              step() === 2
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
                  (click)="step.set(1)"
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

  protected readonly step = signal<1 | 2>(1);
  protected readonly showImportModal = signal(false);
  protected readonly isCompleting = signal(false);

  protected chooseLanguage(lang: AppLang): void {
    void this.userPreferences.saveLanguage(lang);
  }

  protected async onPlanImported(_created: Workout): Promise<void> {
    this.showImportModal.set(false);
    this.isCompleting.set(true);
    try {
      await this.userPreferences.completeOnboarding();
      await this.workoutService.loadWorkoutsAndHistory();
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
