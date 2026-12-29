import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  input,
  output,
  signal,
} from '@angular/core';
import {
  type CompactCatalogExercise,
  formatCatalogExerciseTitle,
  getLocalizedCategoryLabel,
  getLocalizedEquipmentLabel,
  getLocalizedTargetLabel,
} from '../../core/models';
import { ExerciseCatalogService } from '../../core/services/exercise-catalog.service';
import { I18nService } from './i18n.service';

@Component({
  selector: 'app-exercise-guide-modal',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (active(); as ex) {
      <div
        class="fixed inset-0 z-[70] flex items-center justify-center bg-black/80 px-3 pt-[calc(env(safe-area-inset-top)+0.75rem)] pb-[calc(env(safe-area-inset-bottom)+0.75rem)] backdrop-blur-md sm:p-4"
        role="dialog"
        aria-modal="true"
        [attr.aria-label]="displayTitle(ex.n)"
        (click)="closed.emit()"
      >
        <div
          class="flex max-h-[88dvh] w-full max-w-md flex-col overflow-hidden rounded-md border border-primary/60 bg-surface-container shadow-[0_0_36px_rgba(6,182,212,0.28)]"
          (click)="$event.stopPropagation()"
        >
          <!-- Header -->
          <header class="flex items-start justify-between gap-2 border-b border-outline-variant/70 px-4 py-3">
            <div class="min-w-0">
              <span class="font-mono text-[10px] font-semibold tracking-wider text-primary uppercase">
                {{ i18n.t('catalog.guideTitle') }} · #{{ ex.id }}
              </span>
              <h2 class="mt-0.5 font-headline text-[17px] leading-snug font-bold text-on-surface">
                {{ displayTitle(ex.n) }}
              </h2>
            </div>
            <button
              type="button"
              (click)="closed.emit()"
              [attr.aria-label]="i18n.t('char.cancel')"
              class="spring-interact inline-flex min-h-10 min-w-10 shrink-0 items-center justify-center rounded-sm border border-outline-variant bg-surface-container-low text-on-surface-variant hover:border-primary hover:text-primary"
            >
              <span class="material-symbols-outlined text-[20px]" aria-hidden="true">close</span>
            </button>
          </header>

          <!-- Scrollable Content -->
          <div class="flex flex-1 flex-col gap-4 overflow-y-auto px-4 py-4">
            <!-- On-demand 180x180 GIF Frame -->
            <div class="flex flex-col items-center gap-1.5">
              <div
                class="relative flex h-[180px] w-[180px] items-center justify-center overflow-hidden rounded-sm border border-primary/50 bg-white p-1 shadow-[0_0_18px_rgba(6,182,212,0.2)]"
              >
                @if (mediaFailed()) {
                  <div class="flex flex-col items-center gap-1 px-3 text-center text-slate-500">
                    <span class="material-symbols-outlined text-[28px]" aria-hidden="true">
                      wifi_off
                    </span>
                    <span class="font-mono text-[10px] uppercase">
                      {{ i18n.t('catalog.gifOffline') }}
                    </span>
                  </div>
                } @else if (gifSrc()) {
                  <img
                    [src]="gifSrc()"
                    [alt]="displayTitle(ex.n)"
                    width="180"
                    height="180"
                    class="max-h-[180px] max-w-[180px] object-contain"
                    (load)="mediaLoading.set(false)"
                    (error)="onMediaError()"
                  />
                  @if (mediaLoading()) {
                    <span class="pointer-events-none absolute inset-0 flex items-center justify-center bg-white/80 font-mono text-[10px] font-bold text-slate-600 uppercase">
                      GIF...
                    </span>
                  }
                }
              </div>

              <a
                href="https://gymvisual.com/"
                target="_blank"
                rel="noopener noreferrer"
                class="font-mono text-[10px] text-on-surface-variant underline-offset-2 hover:text-primary hover:underline"
              >
                © Gym visual — gymvisual.com
              </a>
            </div>

            <!-- Metadata Badges -->
            <div class="flex flex-wrap justify-center gap-1.5">
              <span class="rounded-sm border border-primary/50 bg-primary-container/50 px-2 py-0.5 font-mono text-[10px] font-bold text-primary uppercase">
                {{ targetLabel(ex.t) }}
              </span>
              <span class="rounded-sm border border-secondary/50 bg-secondary-container/40 px-2 py-0.5 font-mono text-[10px] font-bold text-secondary uppercase">
                {{ equipmentLabel(ex.e) }}
              </span>
              <span class="rounded-sm border border-outline-variant bg-surface-container-low px-2 py-0.5 font-mono text-[10px] font-semibold text-on-surface-variant uppercase">
                {{ categoryLabel(ex.c) }}
              </span>
            </div>

            @if (ex.s.length > 0) {
              <div class="flex flex-wrap items-center gap-1.5 rounded-sm border border-outline-variant/60 bg-surface-container-low/70 px-3 py-2">
                <span class="font-mono text-[10px] font-bold text-on-surface-variant uppercase">
                  {{ i18n.t('catalog.secondaryMuscles') }}:
                </span>
                @for (sec of ex.s; track sec) {
                  <span class="font-body text-[11px] text-on-surface">
                    {{ targetLabel(sec) }}@if (!$last) {,}
                  </span>
                }
              </div>
            }

            <!-- Step-by-step Instructions -->
            <section class="flex flex-col gap-2">
              <h3 class="font-mono text-[11px] font-bold tracking-wider text-tertiary uppercase">
                {{ i18n.t('catalog.instructions') }}
              </h3>
              @if (instructions().length > 0) {
                <ol class="flex flex-col gap-2">
                  @for (step of instructions(); track $index; let idx = $index) {
                    <li class="flex items-start gap-2.5 rounded-sm border border-outline-variant/60 bg-surface-container-low/80 px-3 py-2">
                      <span class="mt-0.5 shrink-0 font-mono text-[11px] font-bold text-primary tabular-nums">
                        {{ padStep(idx + 1) }}
                      </span>
                      <span class="font-body text-[13px] leading-relaxed text-on-surface">
                        {{ step }}
                      </span>
                    </li>
                  }
                </ol>
              } @else {
                <p class="font-body text-[12px] text-on-surface-variant">
                  {{ i18n.t('catalog.noInstructions') }}
                </p>
              }
            </section>

            <!-- Smart Variants (same target, different equipment) -->
            @if (smartVariants().length > 0) {
              <section class="flex flex-col gap-2 border-t border-outline-variant/60 pt-3">
                <h3 class="font-mono text-[11px] font-bold tracking-wider text-secondary uppercase">
                  {{ i18n.t('catalog.smartVariants') }}
                </h3>
                <div class="flex flex-wrap gap-1.5">
                  @for (alt of smartVariants(); track alt.id) {
                    <button
                      type="button"
                      (click)="selectPreview(alt)"
                      class="spring-interact flex flex-col items-start rounded-sm border border-outline-variant bg-surface-container-low px-2.5 py-1.5 text-left hover:border-secondary"
                    >
                      <span class="font-body text-[12px] font-bold text-on-surface">
                        {{ displayTitle(alt.n) }}
                      </span>
                      <span class="font-mono text-[9px] text-secondary uppercase">
                        {{ equipmentLabel(alt.e) }}
                      </span>
                    </button>
                  }
                </div>
              </section>
            }
          </div>

          <!-- Footer Actions -->
          <footer class="flex items-center justify-end gap-2 border-t border-outline-variant/70 px-4 py-3">
            @if (canPickVariant()) {
              <button
                type="button"
                (click)="variantPicked.emit(ex)"
                class="spring-interact min-h-11 rounded-sm bg-secondary px-3.5 font-mono text-[11px] font-bold text-on-secondary uppercase"
              >
                {{ i18n.t('catalog.useAsVariant') }}
              </button>
            }
            <button
              type="button"
              (click)="closed.emit()"
              class="spring-interact min-h-11 rounded-sm border border-outline-variant bg-surface-container-low px-3.5 font-mono text-[11px] font-bold text-on-surface uppercase hover:border-primary"
            >
              OK
            </button>
          </footer>
        </div>
      </div>
    }
  `,
})
export class ExerciseGuideModalComponent {
  protected readonly i18n = inject(I18nService);
  private readonly catalogService = inject(ExerciseCatalogService);

  readonly exercise = input.required<CompactCatalogExercise>();
  readonly canPickVariant = input<boolean>(false);

  readonly closed = output<void>();
  readonly variantPicked = output<CompactCatalogExercise>();

  protected readonly active = signal<CompactCatalogExercise | null>(null);
  protected readonly gifSrc = signal('');
  protected readonly mediaLoading = signal(false);
  protected readonly mediaFailed = signal(false);

  protected readonly instructions = computed(() => {
    const ex = this.active();
    if (!ex) {
      return [];
    }
    return this.i18n.lang() === 'en'
      ? ex.en.length > 0
        ? ex.en
        : ex.it
      : ex.it.length > 0
        ? ex.it
        : ex.en;
  });

  protected readonly smartVariants = computed(() => {
    const ex = this.active();
    if (!ex) {
      return [];
    }
    return this.catalogService.suggestVariantsFor(ex, 5);
  });

  private requestToken = 0;

  constructor() {
    effect(() => {
      const incoming = this.exercise();
      this.selectPreview(incoming);
    });
  }

  protected selectPreview(entry: CompactCatalogExercise): void {
    this.active.set(entry);
    this.mediaFailed.set(false);
    const rawUrl = this.catalogService.getGifUrl(entry);
    if (!rawUrl) {
      this.gifSrc.set('');
      this.mediaLoading.set(false);
      this.mediaFailed.set(true);
      return;
    }

    const token = ++this.requestToken;
    this.mediaLoading.set(true);
    void this.catalogService.resolveCachedMediaUrl(rawUrl).then((resolved) => {
      if (token !== this.requestToken) {
        return;
      }
      this.gifSrc.set(resolved);
    });
  }

  protected onMediaError(): void {
    this.mediaLoading.set(false);
    this.mediaFailed.set(true);
  }

  protected displayTitle(name: string): string {
    return formatCatalogExerciseTitle(name);
  }

  protected targetLabel(target: string): string {
    return getLocalizedTargetLabel(target, this.i18n.lang());
  }

  protected categoryLabel(category: string): string {
    return getLocalizedCategoryLabel(category, this.i18n.lang());
  }

  protected equipmentLabel(equipment: string): string {
    return getLocalizedEquipmentLabel(equipment, this.i18n.lang());
  }

  protected padStep(num: number): string {
    return String(num).padStart(2, '0');
  }
}
