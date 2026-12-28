import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  OnInit,
  signal,
} from '@angular/core';
import {
  type CompactCatalogExercise,
  formatCatalogExerciseTitle,
  getLocalizedEquipmentLabel,
  getLocalizedTargetLabel,
  searchCatalogExercises,
} from '../../core/models';
import { ExerciseCatalogService } from '../../core/services/exercise-catalog.service';
import { WorkoutService } from '../../core/services/workout.service';
import { ExerciseGuideModalComponent } from '../shared/exercise-guide-modal.component';
import { HudBottomNavComponent } from '../shared/hud-bottom-nav.component';
import { HudHeaderComponent } from '../shared/hud-header.component';
import { I18nService } from '../shared/i18n.service';
import { computePlayerRpgProfile } from '../shared/rpg-stats.util';
import { HistoryService } from '../history/history.service';

const PAGE_SIZE = 30;

@Component({
  selector: 'app-exercise-catalog',
  imports: [HudHeaderComponent, HudBottomNavComponent, ExerciseGuideModalComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="relative flex min-h-dvh flex-col justify-between">
      <app-hud-header
        [title]="i18n.t('catalog.title')"
        [level]="rpgProfile().level"
      />

      <main class="relative z-10 flex flex-1 flex-col gap-3 px-4 pb-28">
        <!-- Search & Filters -->
        <section class="flex flex-col gap-2.5 rounded-md border border-outline-variant/80 border-t-primary/60 bg-surface-container/80 p-3.5 shadow-[0_10px_28px_rgba(0,0,0,0.45)] backdrop-blur-md">
          <div class="relative">
            <span
              class="material-symbols-outlined pointer-events-none absolute top-1/2 left-2.5 -translate-y-1/2 text-[18px] text-primary"
              aria-hidden="true"
            >
              search
            </span>
            <input
              type="search"
              [value]="query()"
              (input)="onQueryInput($event)"
              [placeholder]="i18n.t('catalog.searchPlaceholder')"
              class="min-h-11 w-full rounded-sm border border-outline-variant bg-surface-container-low pr-3 pl-9 font-body text-[13px] text-on-surface placeholder-outline outline-none focus:border-primary"
            />
          </div>

          <div class="grid grid-cols-2 gap-2">
            <select
              [value]="selectedTarget()"
              (change)="onTargetChange($event)"
              [attr.aria-label]="i18n.t('catalog.allMuscles')"
              class="min-h-10 w-full rounded-sm border border-outline-variant bg-surface-container-low px-2 font-mono text-[11px] font-semibold text-on-surface outline-none focus:border-primary"
            >
              <option value="">{{ i18n.t('catalog.allMuscles') }}</option>
              @for (opt of targetOptions(); track opt.value) {
                <option [value]="opt.value">{{ opt.label }}</option>
              }
            </select>

            <select
              [value]="selectedEquipment()"
              (change)="onEquipmentChange($event)"
              [attr.aria-label]="i18n.t('catalog.allEquipment')"
              class="min-h-10 w-full rounded-sm border border-outline-variant bg-surface-container-low px-2 font-mono text-[11px] font-semibold text-on-surface outline-none focus:border-primary"
            >
              <option value="">{{ i18n.t('catalog.allEquipment') }}</option>
              @for (opt of equipmentOptions(); track opt.value) {
                <option [value]="opt.value">{{ opt.label }}</option>
              }
            </select>
          </div>

          <div class="flex items-center justify-between font-mono text-[10px] text-on-surface-variant uppercase tabular-nums">
            <span>
              {{ filteredExercises().length }} / {{ catalogService.exercises().length }}
              {{ i18n.t('catalog.results') }}
            </span>
            @if (hasFilters()) {
              <button
                type="button"
                (click)="resetFilters()"
                class="font-bold text-primary hover:underline"
              >
                {{ i18n.t('catalog.reset') }}
              </button>
            }
          </div>
        </section>

        @if (catalogService.isLoading() && !catalogService.isLoaded()) {
          <div class="arcade-skeleton flex flex-col gap-2.5 rounded-md p-4">
            <div class="arcade-skeleton-line h-14 w-full rounded-sm"></div>
            <div class="arcade-skeleton-line h-14 w-full rounded-sm"></div>
            <div class="arcade-skeleton-line h-14 w-full rounded-sm"></div>
          </div>
        } @else if (catalogService.loadError(); as err) {
          <div class="rounded-md border border-error/60 bg-on-error/40 p-4 font-body text-[13px] text-error">
            {{ err }}
          </div>
        } @else if (filteredExercises().length === 0) {
          <div class="rounded-md border border-outline-variant/70 bg-surface-container/70 p-6 text-center font-body text-[13px] text-on-surface-variant">
            {{ i18n.t('catalog.empty') }}
          </div>
        } @else {
          <div class="flex flex-col gap-2">
            @for (ex of visibleExercises(); track ex.id) {
              <button
                type="button"
                (click)="selectedExercise.set(ex)"
                class="spring-interact flex w-full items-center gap-3 rounded-md border border-outline-variant/80 bg-surface-container/80 p-2.5 text-left hover:border-primary"
              >
                <div class="flex h-14 w-14 shrink-0 items-center justify-center overflow-hidden rounded-sm border border-outline-variant/60 bg-white p-0.5">
                  <img
                    [src]="catalogService.getThumbnailUrl(ex)"
                    [alt]="displayTitle(ex.n)"
                    width="180"
                    height="180"
                    loading="lazy"
                    class="h-full w-full object-contain"
                  />
                </div>

                <div class="min-w-0 flex-1">
                  <div class="truncate font-headline text-[14px] font-bold text-on-surface">
                    {{ displayTitle(ex.n) }}
                  </div>
                  <div class="mt-0.5 flex flex-wrap gap-1">
                    <span class="rounded-xs bg-primary-container/60 px-1.5 py-0.5 font-mono text-[9px] font-bold text-primary uppercase">
                      {{ targetLabel(ex.t) }}
                    </span>
                    <span class="rounded-xs bg-secondary-container/50 px-1.5 py-0.5 font-mono text-[9px] font-bold text-secondary uppercase">
                      {{ equipmentLabel(ex.e) }}
                    </span>
                  </div>
                  @if (previewInstruction(ex); as preview) {
                    <p class="mt-0.5 line-clamp-1 font-body text-[11px] text-on-surface-variant">
                      {{ preview }}
                    </p>
                  }
                </div>

                <span class="material-symbols-outlined shrink-0 text-[18px] text-on-surface-variant" aria-hidden="true">
                  chevron_right
                </span>
              </button>
            }
          </div>

          @if (hasMore()) {
            <button
              type="button"
              (click)="showMore()"
              class="spring-interact min-h-11 w-full rounded-sm border border-primary/50 bg-primary-container/40 font-mono text-[11px] font-bold tracking-wider text-primary uppercase"
            >
              {{ i18n.t('catalog.loadMore') }} (+{{ remainingCount() }})
            </button>
          }

          <p class="pt-1 text-center font-mono text-[10px] text-on-surface-variant">
            Dataset MIT (hasaneyldrm/exercises-dataset) · Media
            <a
              href="https://gymvisual.com/"
              target="_blank"
              rel="noopener noreferrer"
              class="underline hover:text-primary"
            >
              © Gym visual — gymvisual.com
            </a>
          </p>
        }
      </main>

      <app-hud-bottom-nav />

      @if (selectedExercise(); as ex) {
        <app-exercise-guide-modal
          [exercise]="ex"
          (closed)="selectedExercise.set(null)"
        />
      }
    </div>
  `,
})
export class ExerciseCatalogComponent implements OnInit {
  protected readonly catalogService = inject(ExerciseCatalogService);
  protected readonly i18n = inject(I18nService);
  private readonly historyService = inject(HistoryService);
  private readonly workoutService = inject(WorkoutService);

  protected readonly query = signal('');
  protected readonly selectedTarget = signal('');
  protected readonly selectedEquipment = signal('');
  protected readonly visibleCount = signal(PAGE_SIZE);
  protected readonly selectedExercise = signal<CompactCatalogExercise | null>(null);

  protected readonly rpgProfile = computed(() =>
    computePlayerRpgProfile(
      this.historyService.sessions(),
      this.workoutService.sessionsLast7Days()
    )
  );

  protected readonly targetOptions = computed(() => {
    const lang = this.i18n.lang();
    const set = new Set<string>();
    for (const ex of this.catalogService.exercises()) {
      if (ex.t) {
        set.add(ex.t);
      }
    }
    return Array.from(set)
      .map((value) => ({ value, label: getLocalizedTargetLabel(value, lang) }))
      .sort((a, b) => a.label.localeCompare(b.label));
  });

  protected readonly equipmentOptions = computed(() => {
    const lang = this.i18n.lang();
    const set = new Set<string>();
    for (const ex of this.catalogService.exercises()) {
      if (ex.e) {
        set.add(ex.e);
      }
    }
    return Array.from(set)
      .map((value) => ({ value, label: getLocalizedEquipmentLabel(value, lang) }))
      .sort((a, b) => a.label.localeCompare(b.label));
  });

  protected readonly hasFilters = computed(
    () =>
      this.query().trim().length > 0 ||
      this.selectedTarget().length > 0 ||
      this.selectedEquipment().length > 0
  );

  protected readonly filteredExercises = computed(() =>
    searchCatalogExercises(this.catalogService.exercises(), {
      query: this.query(),
      target: this.selectedTarget(),
      equipment: this.selectedEquipment(),
    })
  );

  protected readonly visibleExercises = computed(() =>
    this.filteredExercises().slice(0, this.visibleCount())
  );

  protected readonly hasMore = computed(
    () => this.filteredExercises().length > this.visibleCount()
  );

  protected readonly remainingCount = computed(() =>
    Math.min(PAGE_SIZE, this.filteredExercises().length - this.visibleCount())
  );

  ngOnInit(): void {
    void this.catalogService.ensureLoaded();
  }

  protected onQueryInput(event: Event): void {
    this.query.set((event.target as HTMLInputElement).value);
    this.visibleCount.set(PAGE_SIZE);
  }

  protected onTargetChange(event: Event): void {
    this.selectedTarget.set((event.target as HTMLSelectElement).value);
    this.visibleCount.set(PAGE_SIZE);
  }

  protected onEquipmentChange(event: Event): void {
    this.selectedEquipment.set((event.target as HTMLSelectElement).value);
    this.visibleCount.set(PAGE_SIZE);
  }

  protected resetFilters(): void {
    this.query.set('');
    this.selectedTarget.set('');
    this.selectedEquipment.set('');
    this.visibleCount.set(PAGE_SIZE);
  }

  protected showMore(): void {
    this.visibleCount.update((n) => n + PAGE_SIZE);
  }

  protected displayTitle(name: string): string {
    return formatCatalogExerciseTitle(name);
  }

  protected targetLabel(target: string): string {
    return getLocalizedTargetLabel(target, this.i18n.lang());
  }

  protected equipmentLabel(equipment: string): string {
    return getLocalizedEquipmentLabel(equipment, this.i18n.lang());
  }

  protected previewInstruction(ex: CompactCatalogExercise): string {
    const list =
      this.i18n.lang() === 'en'
        ? ex.en.length > 0
          ? ex.en
          : ex.it
        : ex.it.length > 0
          ? ex.it
          : ex.en;
    return list[0] ?? '';
  }
}
