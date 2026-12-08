import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  OnInit,
  signal,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import {
  CATEGORY_COLOR_PALETTE,
  formatRestTime,
  Workout,
  WorkoutCategory,
} from '../../core/models';
import { UserPreferencesService } from '../../core/services/user-preferences.service';
import { WorkoutService } from '../../core/services/workout.service';
import { HistoryService } from '../history/history.service';
import { SmartImportModalComponent } from '../import/smart-import-modal.component';
import { HudBottomNavComponent } from '../shared/hud-bottom-nav.component';
import { HudHeaderComponent } from '../shared/hud-header.component';
import { I18nService } from '../shared/i18n.service';
import { computePlayerRpgProfile } from '../shared/rpg-stats.util';

@Component({
  selector: 'app-stats',
  imports: [
    RouterLink,
    HudHeaderComponent,
    HudBottomNavComponent,
    SmartImportModalComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="relative flex min-h-dvh flex-col justify-between">
      <app-hud-header
        [title]="i18n.t('header.statsTitle')"
        [level]="rpgProfile().level"
      />

      <main class="relative z-10 flex flex-1 flex-col gap-4 px-4 pb-28">
        <!-- Import Confirmation Toast -->
        @if (importSuccessMessage(); as msg) {
          <div
            class="flex items-center justify-between gap-3 rounded-md border border-tertiary/60 bg-tertiary-container/60 px-4 py-3 text-xs font-bold text-on-tertiary-container"
          >
            <span>{{ msg }}</span>
            <button
              type="button"
              (click)="importSuccessMessage.set(null)"
              class="spring-interact rounded-sm border border-tertiary/50 px-2.5 py-1 font-mono text-[11px] text-tertiary uppercase"
            >
              OK
            </button>
          </div>
        }

        @if (historyService.isLoading() && historyService.sessions().length === 0) {
          <div class="arcade-skeleton flex flex-col gap-3 rounded-md p-4">
            <div class="flex items-center justify-between">
              <div class="arcade-skeleton-line h-3.5 w-36 rounded-sm"></div>
              <div class="arcade-skeleton-line h-3.5 w-16 rounded-sm"></div>
            </div>
            <div class="arcade-skeleton-line h-4 w-48 rounded-sm"></div>
            <div class="arcade-skeleton-line h-14 w-full rounded-sm"></div>
            <div class="flex items-center justify-between">
              <div class="arcade-skeleton-line h-4 w-28 rounded-sm"></div>
              <div class="arcade-skeleton-line h-10 w-24 rounded-sm"></div>
            </div>
          </div>
        } @else {
          <!-- 1. AI TACTICAL COACH Terminal Box -->
          <article
            class="flex w-full flex-col gap-3 rounded-md border border-primary/60 border-t-on-primary-container/70 bg-surface-container/80 p-4 shadow-[0_0_28px_rgba(6,182,212,0.16)] backdrop-blur-md"
          >
            <header
              class="flex items-center justify-between gap-2 border-b border-outline-variant/70 pb-2.5"
            >
              <div class="flex items-center gap-2">
                <span
                  class="h-2.5 w-2.5 rounded-sm bg-tertiary shadow-[0_0_8px_rgba(16,185,129,0.8)]"
                  aria-hidden="true"
                ></span>
                <h2 class="font-label text-[12px] text-primary uppercase">
                  {{ i18n.t('stats.aiCoach') }}
                </h2>
              </div>
              <span class="font-mono text-[12px] font-semibold text-tertiary uppercase">
                {{ i18n.t('stats.online') }}
              </span>
            </header>

            <div class="flex flex-col gap-2.5 font-mono">
              <p class="font-mono text-[12px] font-medium text-secondary">
                {{ i18n.t('stats.scanPrefix') }}
              </p>
              <p class="font-body text-[14px] leading-5 text-pretty text-on-surface">
                {{ currentTip() }}
              </p>
              <div class="flex items-center justify-between pt-1">
                <span class="font-mono text-[12px] font-semibold text-on-surface-variant tabular-nums">
                  {{ i18n.t('stats.readiness') }}: {{ readinessPct() }}%
                </span>
                <button
                  type="button"
                  (click)="cycleCoachTip()"
                  class="spring-interact min-h-12 rounded-sm border border-primary/50 bg-primary-container px-4 font-label text-[12px] text-on-primary-container uppercase hover:bg-primary hover:text-on-primary"
                >
                  {{ i18n.t('stats.nextTip') }}
                </button>
              </div>
            </div>
          </article>
        }

        <!-- 2. Custom Workout Categories & Unique Colors Manager -->
        <article
          class="flex w-full flex-col gap-3 rounded-md border border-outline-variant/80 border-t-secondary/60 bg-surface-container/80 p-4 shadow-[0_12px_32px_rgba(0,0,0,0.55)] backdrop-blur-md"
        >
          <header class="flex items-start justify-between gap-2">
            <div>
              <h2 class="font-label text-[12px] text-secondary uppercase">
                {{ i18n.t('stats.categoriesTitle') }}
              </h2>
              <p class="mt-0.5 font-body text-[12px] text-on-surface-variant">
                {{ i18n.t('stats.categoriesDesc') }}
              </p>
            </div>
            <span
              class="shrink-0 rounded-sm border px-1.5 py-0.5 font-mono text-[10px] font-semibold uppercase"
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
          </header>

          <div class="flex flex-wrap gap-2">
            @for (cat of userPreferences.categories(); track cat.id) {
              <div
                class="flex items-center gap-2 rounded-sm border px-2.5 py-1.5"
                [style.border-color]="userPreferences.hexToRgba(cat.colorHex, 0.7)"
                [style.background-color]="userPreferences.hexToRgba(cat.colorHex, 0.14)"
              >
                <button
                  type="button"
                  (click)="startEditCategory(cat)"
                  class="spring-interact flex items-center gap-1.5 font-mono text-[11px] font-bold uppercase"
                  [style.color]="cat.colorHex"
                >
                  <span
                    class="h-2.5 w-2.5 rounded-full"
                    [style.background-color]="cat.colorHex"
                  ></span>
                  <span>{{ cat.label }}</span>
                </button>
                @if (cat.isCustom) {
                  <button
                    type="button"
                    (click)="deleteCategory(cat.id)"
                    [attr.aria-label]="'Delete ' + cat.label"
                    class="text-on-surface-variant hover:text-error"
                  >
                    <span class="material-symbols-outlined text-[14px]" aria-hidden="true">
                      close
                    </span>
                  </button>
                }
              </div>
            }
          </div>

          @if (!showCategoryForm()) {
            <button
              type="button"
              (click)="openNewCategoryForm()"
              class="spring-interact flex min-h-11 w-full items-center justify-center rounded-sm border border-dashed border-secondary/50 bg-surface-container-low/80 font-mono text-[11px] font-semibold tracking-wider text-secondary uppercase hover:border-secondary"
            >
              {{ i18n.t('stats.addCategory') }}
            </button>
          } @else {
            <div
              class="flex flex-col gap-2.5 rounded-sm border border-secondary/50 bg-surface-container-low/95 p-3"
            >
              <label class="flex flex-col gap-1">
                <span class="font-mono text-[10px] font-semibold text-on-surface-variant uppercase">
                  {{ i18n.t('stats.categoryName') }}
                </span>
                <input
                  type="text"
                  [value]="categoryLabelInput()"
                  (input)="onCategoryLabelInput($event)"
                  [placeholder]="i18n.t('stats.categoryPlaceholder')"
                  class="min-h-11 rounded-sm border border-outline-variant bg-surface-container px-3 font-body text-[13px] font-bold text-on-surface outline-none focus:border-primary"
                />
              </label>

              <div class="flex flex-col gap-1">
                <span class="font-mono text-[10px] font-semibold text-on-surface-variant uppercase">
                  {{ i18n.t('stats.categoryColor') }}
                </span>
                <div class="grid grid-cols-8 gap-1.5">
                  @for (hex of colorPalette; track hex) {
                    <button
                      type="button"
                      (click)="categoryColorInput.set(hex)"
                      [attr.aria-label]="'Select color ' + hex"
                      class="spring-interact flex h-9 items-center justify-center rounded-sm border-2"
                      [style.background-color]="hex"
                      [style.border-color]="
                        categoryColorInput() === hex ? '#FFFFFF' : 'transparent'
                      "
                    ></button>
                  }
                </div>
              </div>

              <div class="flex gap-2 pt-1">
                <button
                  type="button"
                  (click)="cancelCategoryForm()"
                  class="spring-interact min-h-11 flex-1 rounded-sm border border-outline-variant bg-surface-container font-label text-[11px] text-on-surface-variant uppercase"
                >
                  {{ i18n.t('char.cancel') }}
                </button>
                <button
                  type="button"
                  [disabled]="!categoryLabelInput().trim()"
                  (click)="saveCategory()"
                  class="spring-interact min-h-11 flex-1 rounded-sm bg-secondary font-label text-[11px] font-bold text-on-secondary uppercase disabled:opacity-50"
                >
                  {{ i18n.t('stats.saveCategory') }}
                </button>
              </div>
            </div>
          }
        </article>

        <!-- 3. '+ LOAD NEW CARTRIDGE' Plan Importer Card -->
        <article
          class="flex w-full flex-col gap-3.5 rounded-md border border-accent-magenta/50 border-t-on-magenta-container/60 bg-surface-container/85 p-4 shadow-[0_12px_32px_rgba(0,0,0,0.55)] backdrop-blur-md"
        >
          <header class="flex flex-col gap-1">
            <span class="font-label text-[12px] text-accent-magenta uppercase">
              {{ i18n.t('stats.loadCartridge') }}
            </span>
            <h2 class="font-headline text-[18px] leading-6 font-bold text-on-surface">
              {{ i18n.t('stats.importTitle') }}
            </h2>
            <p class="font-body text-[12px] text-on-surface-variant">
              {{ i18n.t('stats.importDesc') }}
            </p>
          </header>

          <div class="grid grid-cols-3 gap-2">
            <button
              type="button"
              (click)="openImportModal()"
              class="spring-interact flex min-h-12 flex-col items-center justify-center gap-1 rounded-sm border border-outline-variant/80 bg-surface-container-low p-2.5 text-on-surface hover:border-primary"
            >
              <span
                class="material-symbols-outlined text-[20px] text-primary"
                aria-hidden="true"
              >
                picture_as_pdf
              </span>
              <span class="font-mono text-[12px] font-semibold uppercase">
                PDF
              </span>
            </button>

            <button
              type="button"
              (click)="openImportModal()"
              class="spring-interact flex min-h-12 flex-col items-center justify-center gap-1 rounded-sm border border-outline-variant/80 bg-surface-container-low p-2.5 text-on-surface hover:border-tertiary"
            >
              <span
                class="material-symbols-outlined text-[20px] text-tertiary"
                aria-hidden="true"
              >
                table_view
              </span>
              <span class="font-mono text-[12px] font-semibold uppercase">
                EXCEL
              </span>
            </button>

            <button
              type="button"
              (click)="openImportModal()"
              class="spring-interact flex min-h-12 flex-col items-center justify-center gap-1 rounded-sm border border-outline-variant/80 bg-surface-container-low p-2.5 text-on-surface hover:border-secondary"
            >
              <span
                class="material-symbols-outlined text-[20px] text-secondary"
                aria-hidden="true"
              >
                photo_camera
              </span>
              <span class="font-mono text-[12px] font-semibold uppercase">
                {{ i18n.t('stats.photo') }}
              </span>
            </button>
          </div>
        </article>

        <!-- 4. Archived Plans / Plan History -->
        <article
          class="flex w-full flex-col gap-3 rounded-md border border-outline-variant/80 border-t-primary/50 bg-surface-container/80 p-4 shadow-[0_12px_32px_rgba(0,0,0,0.55)] backdrop-blur-md"
        >
          <header class="flex items-center justify-between gap-2">
            <h2 class="font-label text-[12px] text-on-surface uppercase">
              {{ i18n.t('stats.archivedPlansTitle') }}
            </h2>
            <span class="font-mono text-[12px] font-semibold text-primary tabular-nums">
              {{ workoutService.archivedWorkouts().length }}
            </span>
          </header>

          @if (workoutService.archivedWorkouts().length === 0) {
            <p class="font-body text-[12px] text-on-surface-variant">
              {{ i18n.t('stats.archivedPlansEmpty') }}
            </p>
          } @else {
            <div class="flex flex-col gap-2">
              @for (arch of workoutService.archivedWorkouts(); track arch.id) {
                @let expanded = expandedArchivedId() === arch.id;
                @let cat = userPreferences.getCategoryMeta(arch.split_type);

                <div
                  class="overflow-hidden rounded-sm border bg-surface-container-low/85"
                  [style.border-color]="userPreferences.hexToRgba(cat.colorHex, 0.45)"
                >
                  <div class="flex items-center justify-between gap-2 p-3">
                    <button
                      type="button"
                      (click)="toggleArchivedPreview(arch.id)"
                      class="spring-interact flex min-w-0 flex-1 flex-col text-left"
                    >
                      <span
                        class="font-mono text-[11px] font-semibold uppercase"
                        [style.color]="cat.colorHex"
                      >
                        {{ cat.shortLabel }} · {{ arch.exercises.length }} {{ i18n.t('home.exercises') }}
                      </span>
                      <span class="truncate font-headline text-[15px] font-bold text-on-surface">
                        {{ arch.name }}
                      </span>
                    </button>

                    <button
                      type="button"
                      (click)="restorePlan(arch.id)"
                      class="spring-interact min-h-10 shrink-0 rounded-sm border border-primary/50 bg-primary-container px-2.5 font-mono text-[10px] font-bold text-primary uppercase hover:bg-primary hover:text-on-primary"
                    >
                      {{ i18n.t('stats.restorePlan') }}
                    </button>
                  </div>

                  @if (expanded) {
                    <div class="flex flex-col gap-1.5 border-t border-outline-variant/60 bg-surface-container/60 p-3">
                      @for (ex of arch.exercises; track ex.id; let idx = $index) {
                        <div class="flex items-center justify-between gap-2 font-body text-[12px]">
                          <span class="truncate text-on-surface">
                            0{{ idx + 1 }}. {{ ex.name }}
                          </span>
                          <span class="shrink-0 font-mono text-[11px] text-on-surface-variant tabular-nums">
                            {{ ex.target_sets }}×{{ ex.target_reps }} · {{ formatRest(ex.rest_seconds) }}
                          </span>
                        </div>
                      }
                    </div>
                  }
                </div>
              }
            </div>
          }
        </article>

        <!-- 5. Quick Access to Character & Gear + Scores -->
        <div class="grid grid-cols-2 items-stretch gap-3">
          <a
            routerLink="/character"
            class="spring-interact flex h-full min-h-12 items-center justify-between gap-2 rounded-md border border-outline-variant/80 bg-surface-container/80 p-3.5 hover:border-primary"
          >
            <div class="flex flex-col">
              <span class="font-mono text-[12px] font-semibold text-primary uppercase">
                {{ i18n.t('stats.loadout') }}
              </span>
              <span class="font-headline text-[15px] font-bold text-on-surface">
                {{ i18n.t('stats.statsGear') }}
              </span>
            </div>
            <span
              class="material-symbols-outlined text-[20px] text-primary"
              aria-hidden="true"
            >
              chevron_right
            </span>
          </a>

          <a
            routerLink="/history"
            class="spring-interact flex h-full min-h-12 items-center justify-between gap-2 rounded-md border border-outline-variant/80 bg-surface-container/80 p-3.5 hover:border-secondary"
          >
            <div class="flex flex-col">
              <span class="font-mono text-[12px] font-semibold text-secondary uppercase">
                {{ i18n.t('stats.records') }}
              </span>
              <span class="font-headline text-[15px] font-bold text-on-surface">
                {{ i18n.t('stats.highScores') }}
              </span>
            </div>
            <span
              class="material-symbols-outlined text-[20px] text-secondary"
              aria-hidden="true"
            >
              chevron_right
            </span>
          </a>
        </div>
      </main>

      <app-hud-bottom-nav />

      @if (showImportModal()) {
        <app-smart-import-modal
          (closed)="showImportModal.set(false)"
          (imported)="onWorkoutImported($event)"
        />
      }
    </div>
  `,
})
export class StatsComponent implements OnInit {
  protected readonly workoutService = inject(WorkoutService);
  protected readonly historyService = inject(HistoryService);
  protected readonly userPreferences = inject(UserPreferencesService);
  protected readonly i18n = inject(I18nService);

  protected readonly colorPalette = CATEGORY_COLOR_PALETTE;
  protected readonly showImportModal = signal(false);
  protected readonly importSuccessMessage = signal<string | null>(null);
  protected readonly tipIndex = signal(0);

  protected readonly showCategoryForm = signal(false);
  protected readonly editingCategoryId = signal<string | null>(null);
  protected readonly categoryLabelInput = signal('');
  protected readonly categoryColorInput = signal<string>(CATEGORY_COLOR_PALETTE[3]);
  protected readonly expandedArchivedId = signal<string | null>(null);

  protected readonly rpgProfile = computed(() =>
    computePlayerRpgProfile(
      this.historyService.sessions(),
      this.workoutService.sessionsLast7Days()
    )
  );

  protected readonly readinessPct = computed(() => {
    const recent = this.workoutService.sessionsLast7Days();
    const base = 78 + Math.min(20, recent * 5);
    return Math.min(98, base);
  });

  protected readonly coachTips = computed<string[]>(() => {
    const isEn = this.i18n.lang() === 'en';
    const tips: string[] = [];
    const trends = this.historyService.exerciseTrends();
    const sessions = this.historyService.sessions();
    const weeklyCount = this.workoutService.sessionsLast7Days();
    const workouts = this.workoutService.workouts();

    if (trends.length > 0) {
      const top = trends[0];
      const latest = top.points[top.points.length - 1];
      tips.push(
        isEn
          ? `${top.exerciseName} peaked at ${top.personalBestKg} kg (last session: ${latest?.maxWeightKg ?? top.personalBestKg} kg). Complete all target reps across working sets to trigger +2.5 kg double progression.`
          : `${top.exerciseName} ha raggiunto ${top.personalBestKg} kg di massimale (ultima seduta: ${latest?.maxWeightKg ?? top.personalBestKg} kg). Completa tutte le reps target nelle serie di lavoro per sbloccare +2.5 kg.`
      );
    }

    if (sessions.length > 0) {
      const totalVol = this.historyService.totalVolumeKg().toLocaleString('en-US');
      const avgDur = this.historyService.avgDurationMinutes();
      tips.push(
        isEn
          ? `Logged ${sessions.length} cleared stages for ${totalVol} kg total volume${avgDur > 0 ? ` (avg ${avgDur} min)` : ''}. Keep rest intervals crisp to maintain neural output.`
          : `Registrate ${sessions.length} sessioni completate per ${totalVol} kg di volume totale${avgDur > 0 ? ` (media ${avgDur} min)` : ''}. Mantieni recuperi precisi per preservare la spinta neurale.`
      );
    }

    if (workouts.length > 0) {
      const recId = this.workoutService.recommendedWorkoutId();
      const nextWorkout = workouts.find((w) => w.id === recId) ?? workouts[0];
      tips.push(
        isEn
          ? `Weekly cadence: ${weeklyCount}/3 missions complete. Next queued stage is "${nextWorkout.name}" (${nextWorkout.exercises.length} exercises).`
          : `Ritmo settimanale: ${weeklyCount}/3 missioni completate. Prossima scheda consigliata: "${nextWorkout.name}" (${nextWorkout.exercises.length} esercizi).`
      );
    }

    if (tips.length === 0) {
      tips.push(
        isEn
          ? 'No telemetry archived yet. Clear your first Arcade mission from the Home HUD to unlock live double-progression scans and PR tracking.'
          : 'Nessuna telemetria archiviata. Completa la prima missione da Arcade per sbloccare la scansione doppia progressione e i record personali.'
      );
      tips.push(
        isEn
          ? 'Use Smart Import (+ LOAD NEW CARTRIDGE) to convert PDF, Excel/CSV, or whiteboard photos into playable workout stages.'
          : 'Usa Smart Import (+ CARICA NUOVA CARTUCCIA) per convertire PDF, Excel/CSV o foto in nuove schede.'
      );
    }

    return tips;
  });

  protected readonly currentTip = computed(() => {
    const list = this.coachTips();
    return list[this.tipIndex() % list.length] ?? '';
  });

  ngOnInit(): void {
    void this.userPreferences.loadPreferences();
    void this.workoutService.loadWorkoutsAndHistory();
    void this.historyService.loadHistory();
  }

  protected cycleCoachTip(): void {
    this.tipIndex.update((i) => i + 1);
  }

  protected openNewCategoryForm(): void {
    this.editingCategoryId.set(null);
    this.categoryLabelInput.set('');
    this.categoryColorInput.set(CATEGORY_COLOR_PALETTE[3]);
    this.showCategoryForm.set(true);
  }

  protected startEditCategory(cat: WorkoutCategory): void {
    this.editingCategoryId.set(cat.id);
    this.categoryLabelInput.set(cat.label);
    this.categoryColorInput.set(cat.colorHex);
    this.showCategoryForm.set(true);
  }

  protected onCategoryLabelInput(event: Event): void {
    this.categoryLabelInput.set((event.target as HTMLInputElement).value);
  }

  protected async saveCategory(): Promise<void> {
    const label = this.categoryLabelInput().trim();
    if (!label) {
      return;
    }
    await this.userPreferences.upsertCategory(
      label,
      this.categoryColorInput(),
      this.editingCategoryId() ?? undefined
    );
    this.cancelCategoryForm();
  }

  protected async deleteCategory(categoryId: string): Promise<void> {
    await this.userPreferences.deleteCategory(categoryId);
  }

  protected cancelCategoryForm(): void {
    this.editingCategoryId.set(null);
    this.categoryLabelInput.set('');
    this.showCategoryForm.set(false);
  }

  protected openImportModal(): void {
    this.showImportModal.set(true);
  }

  protected onWorkoutImported(created: Workout): void {
    this.showImportModal.set(false);
    this.importSuccessMessage.set(
      this.i18n.lang() === 'en'
        ? `Cartridge "${created.name}" saved to Supabase!`
        : `Scheda "${created.name}" salvata su Supabase!`
    );
    void this.workoutService.loadWorkoutsAndHistory();
  }

  protected toggleArchivedPreview(workoutId: string): void {
    this.expandedArchivedId.update((curr) =>
      curr === workoutId ? null : workoutId
    );
  }

  protected async restorePlan(workoutId: string): Promise<void> {
    await this.workoutService.restoreArchivedWorkout(workoutId);
    this.importSuccessMessage.set(this.i18n.t('stats.planRestored'));
  }

  protected formatRest(seconds: number): string {
    return formatRestTime(seconds);
  }
}
