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
  getExerciseVariants,
  LegacyVariantMigrationCandidate,
} from '../../core/models';
import { I18nService } from './i18n.service';

export interface VariantMigrationPayload {
  exerciseId: string;
  primaryName: string;
  variants: string[];
}

interface EditableMigrationItem {
  exerciseId: string;
  workoutName: string;
  originalName: string;
  primaryName: string;
  variants: string[];
  selected: boolean;
}

@Component({
  selector: 'app-variant-migration-modal',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div
      class="fixed inset-0 z-[60] flex items-end justify-center bg-black/80 px-3 pt-[calc(env(safe-area-inset-top)+0.75rem)] pb-[calc(env(safe-area-inset-bottom)+0.75rem)] backdrop-blur-md sm:items-center"
    >
      <div
        role="dialog"
        aria-labelledby="variant-migration-title"
        class="flex max-h-[90dvh] w-full max-w-md flex-col overflow-hidden rounded-md border border-secondary/60 bg-surface-container/95 shadow-[0_0_36px_rgba(245,158,11,0.24)]"
      >
        <!-- Header -->
        <header
          class="flex items-start justify-between gap-3 border-b border-outline-variant/80 px-4 py-3.5"
        >
          <div class="min-w-0">
            <span class="font-mono text-[11px] font-semibold tracking-wider text-secondary uppercase">
              {{ i18n.t('migration.badge') }}
            </span>
            <h2
              id="variant-migration-title"
              class="mt-0.5 font-headline text-[18px] font-bold text-on-surface"
            >
              {{ i18n.t('migration.title') }}
            </h2>
            <p class="mt-1 font-body text-[12px] leading-snug text-on-surface-variant">
              {{ i18n.t('migration.desc') }}
            </p>
          </div>
          <button
            type="button"
            (click)="closed.emit()"
            [attr.aria-label]="i18n.t('import.cancel')"
            class="spring-interact inline-flex min-h-11 min-w-11 shrink-0 items-center justify-center rounded-sm border border-outline-variant bg-surface-container-low text-on-surface"
          >
            <span class="material-symbols-outlined text-[20px]" aria-hidden="true">
              close
            </span>
          </button>
        </header>

        <!-- Scrollable List -->
        <div class="flex flex-1 flex-col gap-3 overflow-y-auto px-4 py-4">
          @for (item of items(); track item.exerciseId) {
            <article
              class="flex flex-col gap-2.5 rounded-sm border p-3 transition-colors"
              [class]="
                item.selected
                  ? 'border-secondary/60 bg-surface-container-low/95'
                  : 'border-outline-variant/60 bg-surface-container-low/50 opacity-65'
              "
            >
              <div class="flex items-start gap-2">
                <button
                  type="button"
                  (click)="toggleSelected(item.exerciseId)"
                  [attr.aria-pressed]="item.selected"
                  class="spring-interact mt-0.5 flex min-h-9 min-w-9 shrink-0 items-center justify-center rounded-sm border"
                  [class]="
                    item.selected
                      ? 'border-secondary bg-secondary text-on-secondary'
                      : 'border-outline-variant bg-surface-container text-on-surface-variant'
                  "
                >
                  <span class="material-symbols-outlined text-[18px]" aria-hidden="true">
                    {{ item.selected ? 'check' : 'add' }}
                  </span>
                </button>
                <div class="min-w-0 flex-1">
                  <span class="font-mono text-[10px] font-semibold tracking-wider text-primary uppercase">
                    {{ item.workoutName }}
                  </span>
                  <p class="font-body text-[11px] break-words text-on-surface-variant">
                    {{ i18n.t('migration.originalLabel') }}: {{ item.originalName }}
                  </p>
                </div>
              </div>

              <!-- Primary Exercise Name -->
              <label class="flex flex-col gap-1">
                <span class="font-mono text-[10px] font-semibold tracking-wider text-tertiary uppercase">
                  {{ i18n.t('migration.primaryLabel') }}
                </span>
                <input
                  type="text"
                  [value]="item.primaryName"
                  (input)="updatePrimary(item.exerciseId, $event)"
                  class="min-h-10 w-full rounded-sm border border-tertiary/50 bg-surface-container px-2.5 font-body text-[13px] font-bold text-on-surface outline-none focus:border-tertiary"
                />
              </label>

              <!-- Variant Rows with Swap to Primary -->
              <div class="flex flex-col gap-1.5">
                <div class="flex items-center justify-between">
                  <span class="font-mono text-[10px] font-semibold tracking-wider text-secondary uppercase">
                    {{ i18n.t('import.variantsLabel') }} ({{ item.variants.length }})
                  </span>
                  <button
                    type="button"
                    (click)="addVariant(item.exerciseId)"
                    class="spring-interact rounded-sm border border-primary/40 bg-primary-container/40 px-2 py-0.5 font-mono text-[10px] font-bold text-primary uppercase"
                  >
                    {{ i18n.t('import.addVariant') }}
                  </button>
                </div>

                @for (variant of item.variants; track $index; let vIdx = $index) {
                  <div class="flex items-center gap-1.5">
                    <button
                      type="button"
                      (click)="swapWithPrimary(item.exerciseId, vIdx)"
                      [title]="i18n.t('import.swapPrimary')"
                      [attr.aria-label]="i18n.t('import.swapPrimary')"
                      class="spring-interact flex min-h-9 min-w-9 shrink-0 items-center justify-center rounded-sm border border-tertiary/50 bg-tertiary-container/40 font-mono text-[13px] font-bold text-tertiary"
                    >
                      ⇄
                    </button>
                    <input
                      type="text"
                      [value]="variant"
                      (input)="updateVariant(item.exerciseId, vIdx, $event)"
                      class="min-h-9 flex-1 rounded-sm border border-outline-variant/80 bg-surface-container px-2 font-body text-[12px] text-on-surface outline-none focus:border-secondary"
                    />
                    <button
                      type="button"
                      (click)="removeVariant(item.exerciseId, vIdx)"
                      aria-label="Rimuovi variante"
                      class="spring-interact flex min-h-9 min-w-9 shrink-0 items-center justify-center rounded-sm border border-error/40 bg-on-error/40 font-mono text-[10px] font-bold text-error"
                    >
                      ✕
                    </button>
                  </div>
                }
              </div>
            </article>
          }
        </div>

        <!-- Footer -->
        <footer
          class="flex gap-2 border-t border-outline-variant/80 bg-surface-container-low/95 px-4 py-3.5"
        >
          <button
            type="button"
            (click)="closed.emit()"
            class="spring-interact min-h-12 rounded-sm border border-outline-variant bg-surface-container px-4 font-label text-[12px] font-bold text-on-surface-variant uppercase"
          >
            {{ i18n.t('import.cancel') }}
          </button>
          <button
            type="button"
            [disabled]="selectedValidCount() === 0 || isSaving()"
            (click)="confirmMigration()"
            class="spring-interact min-h-12 flex-1 rounded-sm bg-secondary px-4 font-label text-[12px] font-bold tracking-wider text-on-secondary uppercase disabled:opacity-60"
          >
            {{ i18n.t('migration.confirmBtn') }} ({{ selectedValidCount() }})
          </button>
        </footer>
      </div>
    </div>
  `,
})
export class VariantMigrationModalComponent {
  protected readonly i18n = inject(I18nService);

  readonly candidates = input.required<LegacyVariantMigrationCandidate[]>();
  readonly isSaving = input<boolean>(false);

  readonly closed = output<void>();
  readonly confirmed = output<VariantMigrationPayload[]>();

  protected readonly items = signal<EditableMigrationItem[]>([]);

  protected readonly selectedValidCount = computed(
    () =>
      this.items().filter(
        (i) =>
          i.selected &&
          i.primaryName.trim().length > 0 &&
          getExerciseVariants(i.primaryName, i.variants).length > 0
      ).length
  );

  constructor() {
    effect(() => {
      const list = this.candidates();
      this.items.set(
        list.map((c) => ({
          exerciseId: c.exerciseId,
          workoutName: c.workoutName,
          originalName: c.originalName,
          primaryName: c.primaryName,
          variants: [...c.variants],
          selected: true,
        }))
      );
    });
  }

  protected toggleSelected(exerciseId: string): void {
    this.items.update((list) =>
      list.map((i) =>
        i.exerciseId === exerciseId ? { ...i, selected: !i.selected } : i
      )
    );
  }

  protected updatePrimary(exerciseId: string, event: Event): void {
    const primaryName = (event.target as HTMLInputElement).value;
    this.items.update((list) =>
      list.map((i) => (i.exerciseId === exerciseId ? { ...i, primaryName } : i))
    );
  }

  protected updateVariant(
    exerciseId: string,
    variantIndex: number,
    event: Event
  ): void {
    const value = (event.target as HTMLInputElement).value;
    this.items.update((list) =>
      list.map((i) =>
        i.exerciseId === exerciseId
          ? {
              ...i,
              variants: i.variants.map((v, idx) =>
                idx === variantIndex ? value : v
              ),
            }
          : i
      )
    );
  }

  protected addVariant(exerciseId: string): void {
    this.items.update((list) =>
      list.map((i) =>
        i.exerciseId === exerciseId ? { ...i, variants: [...i.variants, ''] } : i
      )
    );
  }

  protected removeVariant(exerciseId: string, variantIndex: number): void {
    this.items.update((list) =>
      list.map((i) =>
        i.exerciseId === exerciseId
          ? {
              ...i,
              variants: i.variants.filter((_, idx) => idx !== variantIndex),
            }
          : i
      )
    );
  }

  protected swapWithPrimary(exerciseId: string, variantIndex: number): void {
    this.items.update((list) =>
      list.map((i) => {
        if (i.exerciseId !== exerciseId) {
          return i;
        }
        const chosen = i.variants[variantIndex]?.trim();
        if (!chosen) {
          return i;
        }
        const nextVariants = i.variants.map((v, idx) =>
          idx === variantIndex ? i.primaryName : v
        );
        return {
          ...i,
          primaryName: chosen,
          variants: nextVariants,
        };
      })
    );
  }

  protected confirmMigration(): void {
    const payload: VariantMigrationPayload[] = this.items()
      .filter((i) => i.selected)
      .map((i) => ({
        exerciseId: i.exerciseId,
        primaryName: i.primaryName.trim().replace(/\s+/g, ' '),
        variants: getExerciseVariants(i.primaryName, i.variants),
      }))
      .filter((i) => i.primaryName.length > 0 && i.variants.length > 0);

    if (payload.length > 0) {
      this.confirmed.emit(payload);
    }
  }
}
