import {
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  effect,
  ElementRef,
  inject,
  input,
  output,
  signal,
} from '@angular/core';
import {
  ActiveSetRow,
  CapturedRestInfo,
  CompactCatalogExercise,
  Exercise,
  ExerciseHistorySummary,
  formatCatalogExerciseTitle,
  formatRestTime,
  normalizeVariantName,
  parseExerciseVariants,
  SetRestorationMeta,
} from '../../core/models';
import { ExerciseCatalogService } from '../../core/services/exercise-catalog.service';
import { I18nService } from '../shared/i18n.service';

export interface SetFieldChangeEvent {
  localId: string;
  weightKg: number | null;
  reps: number | null;
}

export interface AdHocVariantEvent {
  name: string;
  saveToPlan: boolean;
}

export interface RenameVariantEvent {
  oldName: string;
  newName: string;
}

export interface LegacyVariantMigrationEvent {
  exerciseId: string;
  primaryName: string;
  variants: string[];
}

export interface ExerciseGuideRequestEvent {
  exercise: Exercise;
  catalogEntry: CompactCatalogExercise;
}

@Component({
  selector: 'app-exercise-card',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <article
      class="relative w-full rounded-md border bg-surface-container/80 p-4 shadow-[0_12px_32px_rgba(0,0,0,0.55)] backdrop-blur-md transition-colors duration-200"
      [class.exercise-clear-burst]="isCelebrating()"
      [class]="
        allTargetSetsDone()
          ? 'border-tertiary/60 border-t-tertiary'
          : waveIndex() % 2 === 0
            ? 'border-outline-variant/80 border-t-accent-magenta/60'
            : 'border-outline-variant/80 border-t-primary/60'
      "
    >
      <!-- Non-blocking Exercise Completion Celebration Badge (#2) -->
      @if (isCelebrating()) {
        <div
          aria-live="polite"
          class="wave-clear-badge pointer-events-none absolute top-3 left-1/2 z-20 inline-flex items-center gap-1.5 rounded-sm border border-tertiary bg-surface-container/95 px-3 py-1 font-label text-[11px] font-bold tracking-wider text-tertiary uppercase shadow-[0_0_24px_rgba(16,185,129,0.65)]"
        >
          <span class="material-symbols-outlined text-[15px]" aria-hidden="true">
            star
          </span>
          <span>{{ i18n.t('workout.waveClear') }} · +{{ waveXp() }} XP</span>
        </div>
      }

      <!-- Exercise Header -->
      <header class="flex items-start justify-between gap-2">
        <div class="flex min-w-0 flex-1 flex-col gap-1">
          <span
            class="font-mono text-[12px] font-semibold tracking-wider uppercase"
            [class]="
              allTargetSetsDone()
                ? 'text-tertiary'
                : waveIndex() % 2 === 0
                  ? 'text-accent-magenta'
                  : 'text-primary'
            "
          >
            {{ i18n.t('workout.wave') }} {{ paddedWave() }} · {{ exercise().muscle_group }}
          </span>
          <h2 class="font-headline text-[18px] leading-6 font-bold text-on-surface">
            {{ activeDisplayName() }}
          </h2>
        </div>

        <div class="flex shrink-0 flex-col items-end gap-1">
          <span
            class="rounded-sm border px-2 py-0.5 font-mono text-[12px] font-semibold uppercase tabular-nums"
            [class]="
              allTargetSetsDone()
                ? 'border-tertiary bg-tertiary-container text-tertiary'
                : 'border-outline-variant bg-surface-container-high text-on-surface-variant'
            "
          >
            {{ completedWorkingCount() }}/{{ exercise().target_sets }} ·
            {{ exercise().target_reps }}
          </span>
          <span class="font-mono text-[10px] font-medium text-on-surface-variant tabular-nums">
            {{ i18n.t('workout.rest') }} {{ formatRest(exercise().rest_seconds) }}
          </span>
        </div>
      </header>

      <!-- Action Strip: Reorder (#13) & Exercise Note Toggle (#7) -->
      <div class="mt-2.5 flex items-center justify-between gap-2">
        <div class="flex items-center gap-1">
          <button
            type="button"
            [disabled]="!canMoveUp()"
            (click)="moveUp.emit()"
            [attr.aria-label]="i18n.t('workout.moveUp')"
            class="spring-interact inline-flex min-h-10 min-w-10 items-center justify-center rounded-sm border border-outline-variant/80 bg-surface-container-low/80 text-on-surface-variant hover:border-primary hover:text-primary disabled:opacity-35"
          >
            <span class="material-symbols-outlined text-[18px]" aria-hidden="true">
              arrow_upward
            </span>
          </button>
          <button
            type="button"
            [disabled]="!canMoveDown()"
            (click)="moveDown.emit()"
            [attr.aria-label]="i18n.t('workout.moveDown')"
            class="spring-interact inline-flex min-h-10 min-w-10 items-center justify-center rounded-sm border border-outline-variant/80 bg-surface-container-low/80 text-on-surface-variant hover:border-primary hover:text-primary disabled:opacity-35"
          >
            <span class="material-symbols-outlined text-[18px]" aria-hidden="true">
              arrow_downward
            </span>
          </button>
        </div>

        <div class="flex items-center gap-1.5">
          @if (allVariantOptions().length === 0) {
            <button
              type="button"
              data-testid="variant-add-inline"
              (click)="toggleAdHocVariantForm()"
              class="spring-interact inline-flex min-h-10 items-center gap-1 rounded-sm border border-dashed border-primary/50 bg-surface-container-low/70 px-2.5 font-mono text-[10px] font-semibold text-primary uppercase hover:border-primary"
            >
              <span>{{ i18n.t('workout.addVariant') }}</span>
            </button>
          }

          @if (matchedCatalogEntry()) {
            <button
              type="button"
              data-testid="exercise-guide-btn"
              (click)="openGuide()"
              class="spring-interact inline-flex min-h-10 items-center gap-1 rounded-sm border border-tertiary/50 bg-tertiary-container/30 px-2.5 font-mono text-[10px] font-semibold text-tertiary uppercase hover:border-tertiary"
            >
              <span class="material-symbols-outlined text-[15px]" aria-hidden="true">
                menu_book
              </span>
              <span>{{ i18n.t('workout.guideBtn') }}</span>
            </button>
          }

          <button
            type="button"
            (click)="noteEditorOpen.set(!noteEditorOpen())"
            [attr.aria-expanded]="noteEditorOpen()"
            class="spring-interact inline-flex min-h-10 items-center gap-1.5 rounded-sm border px-3 font-mono text-[11px] font-semibold uppercase"
            [class]="
              noteEditorOpen() || hasSessionNote()
                ? 'border-secondary/60 bg-secondary-container/40 text-secondary'
                : 'border-outline-variant/80 bg-surface-container-low/80 text-on-surface-variant hover:border-primary hover:text-primary'
            "
          >
            <span class="material-symbols-outlined text-[15px]" aria-hidden="true">
              edit_note
            </span>
            <span>{{ i18n.t('workout.exerciseNoteBtn') }}</span>
            @if (hasSessionNote()) {
              <span class="h-1.5 w-1.5 rounded-full bg-secondary"></span>
            }
          </button>
        </div>
      </div>

      <!-- Variant Select Dropdown & Quick Ad-Hoc Variant Form (#4, #12, #21) -->
      @if (allVariantOptions().length > 0 || showAdHocVariantForm() || (legacyParsedVariants().variants.length > 0 && !showInlineMigration()) || showInlineMigration()) {
        <div class="mt-2.5 flex flex-col gap-2">
          @if (allVariantOptions().length > 0) {
            <div data-variant-dropdown-root class="relative flex flex-col gap-1">
              <button
                type="button"
                data-testid="variant-select-trigger"
                (click)="toggleVariantDropdown()"
                [attr.aria-expanded]="variantDropdownOpen()"
                aria-haspopup="listbox"
                [attr.aria-label]="i18n.t('workout.selectVariantAria')"
                class="spring-interact flex min-h-11 w-full items-center justify-between gap-2 rounded-sm border px-3 py-2 text-left transition-colors"
                [class]="
                  activeNormalizedVariant() !== null
                    ? 'border-secondary/70 bg-secondary-container/30 text-secondary'
                    : 'border-outline-variant/90 bg-surface-container-low/90 text-on-surface hover:border-primary'
                "
              >
                <div class="flex min-w-0 flex-1 items-center gap-2">
                  <span class="material-symbols-outlined shrink-0 text-[16px]" aria-hidden="true">
                    swap_horiz
                  </span>
                  <span class="shrink-0 rounded-xs border border-current/35 px-1.5 py-0.5 font-mono text-[10px] font-bold tracking-wider uppercase">
                    {{ i18n.t('workout.variantLabel') }} · {{ allVariantOptions().length + 1 }}
                  </span>
                  <span class="truncate font-body text-[13px] font-bold text-on-surface">
                    {{ activeDisplayName() }}
                  </span>
                </div>
                <span
                  class="material-symbols-outlined shrink-0 text-[20px] transition-transform duration-150"
                  [class.rotate-180]="variantDropdownOpen()"
                  aria-hidden="true"
                >
                  expand_more
                </span>
              </button>

              @if (variantDropdownOpen()) {
                <div
                  role="listbox"
                  data-testid="variant-select-menu"
                  class="flex max-h-60 flex-col divide-y divide-outline-variant/50 overflow-y-auto rounded-sm border border-primary/50 bg-surface-container-high/98 shadow-[0_12px_28px_rgba(0,0,0,0.65)]"
                >
                  <!-- Primary / Base Option -->
                  <button
                    type="button"
                    role="option"
                    data-testid="variant-option-primary"
                    [attr.aria-selected]="activeNormalizedVariant() === null"
                    (click)="chooseVariantFromDropdown(null)"
                    class="flex min-h-11 w-full items-center justify-between gap-2 px-3 py-2 text-left font-body text-[13px] transition-colors"
                    [class]="
                      activeNormalizedVariant() === null
                        ? 'bg-primary-container/55 font-bold text-primary'
                        : 'text-on-surface hover:bg-surface-container'
                    "
                  >
                    <div class="flex min-w-0 items-center gap-2">
                      <span class="truncate">{{ exercise().name }}</span>
                      <span class="shrink-0 rounded-xs border border-primary/40 bg-primary-container/40 px-1.5 py-0.5 font-mono text-[9px] font-bold text-primary uppercase">
                        {{ i18n.t('workout.variantBaseTag') }}
                      </span>
                    </div>
                    @if (activeNormalizedVariant() === null) {
                      <span class="material-symbols-outlined shrink-0 text-[18px] text-primary" aria-hidden="true">
                        check
                      </span>
                    }
                  </button>

                  <!-- Alternative Variants -->
                  @for (variant of allVariantOptions(); track variant) {
                    @let isSelected = isVariantSelected(variant);
                    @if (editingVariantName() === variant) {
                      <div
                        data-testid="variant-rename-row"
                        class="flex items-center gap-1.5 bg-surface-container px-2 py-1.5"
                        (click)="$event.stopPropagation()"
                      >
                        <input
                          type="text"
                          data-testid="variant-rename-input"
                          [value]="editVariantDraft()"
                          (input)="onEditVariantInput($event)"
                          (keydown.enter)="confirmRenameVariant(variant)"
                          (keydown.escape)="cancelRenameVariant()"
                          class="min-h-9 min-w-0 flex-1 rounded-sm border border-primary/70 bg-surface-container-low px-2 font-body text-[12px] text-on-surface outline-none focus:border-primary"
                        />
                        <button
                          type="button"
                          data-testid="variant-rename-save"
                          [disabled]="!editVariantDraft().trim()"
                          (click)="confirmRenameVariant(variant)"
                          [attr.aria-label]="i18n.t('workout.saveVariantBtn')"
                          class="inline-flex min-h-9 min-w-9 shrink-0 items-center justify-center rounded-sm bg-tertiary text-[#05070D] disabled:opacity-40"
                        >
                          <span class="material-symbols-outlined text-[16px]" aria-hidden="true">
                            check
                          </span>
                        </button>
                        <button
                          type="button"
                          data-testid="variant-rename-cancel"
                          (click)="cancelRenameVariant()"
                          [attr.aria-label]="i18n.t('char.cancel')"
                          class="inline-flex min-h-9 min-w-9 shrink-0 items-center justify-center rounded-sm border border-outline-variant bg-surface-container-low text-on-surface-variant"
                        >
                          <span class="material-symbols-outlined text-[16px]" aria-hidden="true">
                            close
                          </span>
                        </button>
                      </div>
                    } @else if (confirmingDeleteVariant() === variant) {
                      <div
                        data-testid="variant-delete-confirm-row"
                        class="flex items-center justify-between gap-2 bg-on-error/30 px-2.5 py-2"
                        (click)="$event.stopPropagation()"
                      >
                        <span class="truncate font-body text-[12px] font-semibold text-error">
                          {{ i18n.t('workout.deleteVariantConfirm') }} "{{ variant }}"?
                        </span>
                        <div class="flex shrink-0 items-center gap-1">
                          <button
                            type="button"
                            data-testid="variant-delete-cancel"
                            (click)="cancelDeleteVariant()"
                            class="min-h-8 rounded-sm border border-outline-variant bg-surface-container px-2 font-mono text-[10px] font-bold text-on-surface-variant uppercase"
                          >
                            {{ i18n.t('char.cancel') }}
                          </button>
                          <button
                            type="button"
                            data-testid="variant-delete-confirm"
                            (click)="confirmDeleteVariant(variant)"
                            class="min-h-8 rounded-sm bg-error px-2 font-mono text-[10px] font-bold text-white uppercase"
                          >
                            {{ i18n.t('workout.deleteVariantConfirm') }}
                          </button>
                        </div>
                      </div>
                    } @else {
                      <div
                        class="flex min-h-11 w-full items-center transition-colors"
                        [class]="
                          isSelected
                            ? 'bg-secondary-container/55 text-secondary'
                            : 'text-on-surface hover:bg-surface-container'
                        "
                      >
                        <button
                          type="button"
                          role="option"
                          data-testid="variant-option-item"
                          [attr.aria-selected]="isSelected"
                          (click)="chooseVariantFromDropdown(variant)"
                          class="flex min-h-11 min-w-0 flex-1 items-center justify-between gap-2 py-2 pr-1.5 pl-3 text-left font-body text-[13px]"
                          [class.font-bold]="isSelected"
                        >
                          <span class="truncate">{{ variant }}</span>
                          @if (isSelected) {
                            <span class="material-symbols-outlined shrink-0 text-[18px] text-secondary" aria-hidden="true">
                              check
                            </span>
                          }
                        </button>
                        <button
                          type="button"
                          data-testid="variant-edit-btn"
                          (click)="startRenameVariant(variant, $event)"
                          [attr.aria-label]="i18n.t('workout.renameVariantAria')"
                          class="inline-flex min-h-10 min-w-10 shrink-0 items-center justify-center text-on-surface-variant hover:text-primary"
                        >
                          <span class="material-symbols-outlined text-[16px]" aria-hidden="true">
                            edit
                          </span>
                        </button>
                        <button
                          type="button"
                          data-testid="variant-delete-btn"
                          (click)="requestDeleteVariant(variant, $event)"
                          [attr.aria-label]="i18n.t('workout.deleteVariantAria')"
                          class="inline-flex min-h-10 min-w-10 shrink-0 items-center justify-center pr-1 text-on-surface-variant hover:text-error"
                        >
                          <span class="material-symbols-outlined text-[16px]" aria-hidden="true">
                            delete
                          </span>
                        </button>
                      </div>
                    }
                  }

                  <!-- Quick Add Ad-Hoc Variant Action inside Dropdown -->
                  <button
                    type="button"
                    data-testid="variant-option-add"
                    (click)="openAdHocFromDropdown()"
                    class="flex min-h-11 w-full items-center gap-2 bg-surface-container-low/90 px-3 py-2 text-left font-mono text-[11px] font-bold text-primary uppercase hover:bg-primary-container/30"
                  >
                    <span class="material-symbols-outlined shrink-0 text-[16px]" aria-hidden="true">
                      add
                    </span>
                    <span>{{ i18n.t('workout.addVariant').replace('+ ', '') }}</span>
                  </button>
                </div>
              }
            </div>
          }

          @if (legacyParsedVariants().variants.length > 0 && !showInlineMigration()) {
            <button
              type="button"
              (click)="openInlineMigration()"
              class="spring-interact min-h-9 self-start rounded-sm border border-secondary/60 bg-secondary-container/35 px-2.5 font-mono text-[10px] font-bold text-secondary uppercase"
            >
              {{ i18n.t('migration.inlineChip') }} → {{ i18n.t('migration.splitNowBtn') }}
            </button>
          }

        @if (showInlineMigration()) {
          <div class="flex flex-col gap-2 rounded-sm border border-secondary/60 bg-secondary-container/20 p-2.5">
            <span class="font-mono text-[10px] font-bold tracking-wider text-secondary uppercase">
              {{ i18n.t('migration.title') }}
            </span>
            <p class="font-body text-[11px] text-on-surface-variant">
              {{ i18n.t('migration.desc') }}
            </p>
            <input
              type="text"
              [value]="inlinePrimaryName()"
              (input)="onInlinePrimaryInput($event)"
              class="min-h-9 w-full rounded-sm border border-tertiary/50 bg-surface-container px-2 font-body text-[12px] font-bold text-on-surface outline-none focus:border-tertiary"
            />
            <div class="flex flex-col gap-1">
              @for (v of inlineVariants(); track $index; let vIdx = $index) {
                <div class="flex items-center gap-1.5">
                  <button
                    type="button"
                    (click)="swapInlinePrimary(vIdx)"
                    [title]="i18n.t('import.swapPrimary')"
                    class="spring-interact flex min-h-8 min-w-8 shrink-0 items-center justify-center rounded-sm border border-tertiary/50 bg-tertiary-container/40 font-mono text-[12px] font-bold text-tertiary"
                  >
                    ⇄
                  </button>
                  <span class="flex-1 truncate font-body text-[12px] text-on-surface">{{ v }}</span>
                </div>
              }
            </div>
            <div class="flex justify-end gap-1.5">
              <button
                type="button"
                (click)="showInlineMigration.set(false)"
                class="spring-interact min-h-9 rounded-sm border border-outline-variant bg-surface-container px-2.5 font-mono text-[10px] font-bold text-on-surface-variant uppercase"
              >
                {{ i18n.t('char.cancel') }}
              </button>
              <button
                type="button"
                (click)="confirmInlineMigration()"
                class="spring-interact min-h-9 rounded-sm bg-secondary px-3 font-mono text-[10px] font-bold text-on-secondary uppercase"
              >
                {{ i18n.t('migration.confirmBtn') }}
              </button>
            </div>
          </div>
        }

        @if (showAdHocVariantForm()) {
          <div
            class="flex flex-col gap-2 rounded-sm border border-primary/40 bg-surface-container-low/95 p-2.5"
          >
            <input
              type="text"
              [value]="adHocVariantInput()"
              (input)="onAdHocInput($event)"
              [placeholder]="i18n.t('workout.variantPlaceholder')"
              class="min-h-11 w-full rounded-sm border border-outline-variant bg-surface-container px-2.5 font-body text-[13px] text-on-surface placeholder-outline outline-none focus:border-primary"
            />
            @if (suggestedCatalogVariants().length > 0) {
              <div class="flex flex-wrap items-center gap-1">
                <span class="font-mono text-[9px] font-semibold text-on-surface-variant uppercase">
                  {{ i18n.t('workout.suggestedVariants') }}:
                </span>
                @for (sug of suggestedCatalogVariants(); track sug.id) {
                  <button
                    type="button"
                    (click)="adHocVariantInput.set(formatCatalogTitle(sug.n))"
                    class="rounded-xs border border-secondary/40 bg-secondary-container/25 px-1.5 py-0.5 font-body text-[10px] text-secondary hover:border-secondary"
                  >
                    {{ formatCatalogTitle(sug.n) }}
                  </button>
                }
              </div>
            }
            <div class="flex items-center justify-end gap-1.5">
              <button
                type="button"
                (click)="cancelAdHocVariant()"
                class="spring-interact min-h-9 rounded-sm border border-outline-variant bg-surface-container px-2.5 font-mono text-[10px] font-bold text-on-surface-variant uppercase"
              >
                {{ i18n.t('char.cancel') }}
              </button>
              <button
                type="button"
                [disabled]="!adHocVariantInput().trim()"
                (click)="submitAdHocVariant()"
                class="spring-interact min-h-9 rounded-sm bg-primary px-3 font-mono text-[10px] font-bold text-on-primary uppercase disabled:opacity-50"
              >
                {{ i18n.t('workout.applyVariant') }}
              </button>
            </div>
          </div>
        }
        </div>
      }

      <!-- Level Up / Double Progression Neon Badge -->
      @if (history()?.readyToIncreaseWeight) {
        <div
          class="levelup-badge mt-3 inline-flex items-center gap-1.5 rounded-sm border bg-tertiary-container/60 px-2.5 py-1 font-mono text-[11px] font-bold tracking-wider text-tertiary uppercase"
        >
          <span class="material-symbols-outlined text-[15px]" aria-hidden="true">
            upgrade
          </span>
          <span>{{ i18n.t('workout.lvlUp') }}</span>
        </div>
      }

      <!-- Technical Plan Notes -->
      @if (exercise().notes; as notes) {
        <button
          type="button"
          (click)="notesExpanded.set(!notesExpanded())"
          class="spring-interact mt-3 flex w-full items-start gap-2 rounded-sm border border-outline-variant/70 bg-surface-container-low/80 px-3 py-2 text-left text-[12px] text-on-surface-variant"
        >
          <span
            class="material-symbols-outlined mt-0.5 shrink-0 text-[15px] text-primary"
            aria-hidden="true"
          >
            info
          </span>
          <span [class.line-clamp-1]="!notesExpanded()">{{ notes }}</span>
        </button>
      }

      <!-- Previous Session Exercise Note Callout (#7) -->
      @if (history()?.lastExerciseNote; as prevNote) {
        <div
          class="mt-2 flex items-start gap-2 rounded-sm border border-secondary/35 bg-secondary-container/20 px-3 py-1.5 text-[12px] text-on-secondary-container"
        >
          <span class="material-symbols-outlined mt-0.5 shrink-0 text-[14px] text-secondary" aria-hidden="true">
            history_edu
          </span>
          <span class="line-clamp-2">
            <strong class="font-mono text-[10px] tracking-wider uppercase">{{ i18n.t('workout.lastNotePrefix') }}:</strong>
            {{ prevNote }}
          </span>
        </div>
      }

      <!-- Current Session Per-Exercise Note Editor (#7) -->
      @if (noteEditorOpen()) {
        <div class="mt-2 rounded-sm border border-secondary/45 bg-surface-container-low/95 p-2.5">
          <textarea
            rows="2"
            [value]="sessionNote()"
            (input)="onSessionNoteInput($event)"
            [placeholder]="i18n.t('workout.exerciseNotePlaceholder')"
            class="w-full rounded-sm border border-outline-variant bg-surface-container p-2 font-body text-[13px] text-on-surface placeholder-outline outline-none focus:border-secondary"
          ></textarea>
        </div>
      }

      <!-- Set Restoration & Warm-up Provenance Banner (#17) -->
      @if (restorationBannerText(); as bannerText) {
        <div
          class="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-sm border px-3 py-2"
          [class]="
            restorationMeta()?.hasWarmupFromHistory
              ? 'border-secondary/50 bg-secondary-container/25 text-secondary'
              : 'border-primary/45 bg-primary-container/20 text-primary'
          "
        >
          <div class="flex min-w-0 flex-1 basis-48 items-start gap-1.5">
            <span class="material-symbols-outlined mt-0.5 shrink-0 text-[15px]" aria-hidden="true">
              {{ restorationMeta()?.hasWarmupFromHistory ? 'local_fire_department' : 'history' }}
            </span>
            <span class="font-body text-[12px] leading-snug break-words whitespace-normal">
              {{ bannerText }}
            </span>
          </div>
          @if (restorationMeta()?.differsFromPlan) {
            <button
              type="button"
              (click)="resetToPlanSets.emit()"
              class="spring-interact shrink-0 rounded-sm border border-current px-2 py-1 font-mono text-[10px] font-bold uppercase"
            >
              {{ i18n.t('workout.resetPlanSetsPrefix') }} {{ exercise().target_sets }} {{ i18n.t('workout.resetPlanSetsSuffix') }}
            </button>
          }
        </div>
      }

      <!-- Table Column Headers -->
      <div
        class="mt-4 grid grid-cols-12 items-center gap-1.5 px-1 font-mono text-[11px] font-semibold tracking-wider text-on-surface-variant uppercase"
      >
        <span class="col-span-2">{{ i18n.t('workout.set') }}</span>
        <span class="col-span-2 text-center">{{ i18n.t('workout.prev') }}</span>
        <span class="col-span-3 text-center">{{ i18n.t('workout.kg') }}</span>
        <span class="col-span-3 text-center">{{ i18n.t('workout.reps') }}</span>
        <span class="col-span-2 text-right">{{ i18n.t('workout.ok') }}</span>
      </div>

      <!-- Set Rows -->
      <div class="mt-2 flex flex-col gap-2">
        @for (row of sets(); track row.localId; let rowIdx = $index) {
          <div class="flex flex-col gap-1">
            <div
              class="relative grid grid-cols-12 items-center gap-1.5 overflow-hidden rounded-sm border p-1 transition-colors duration-150"
              [class.arcade-row-flash]="row.completed"
              [class]="
                row.completed
                  ? 'border-tertiary/50 bg-tertiary-container/35'
                  : row.isWarmup
                    ? 'border-secondary/45 bg-secondary-container/15'
                    : 'border-outline-variant/60 bg-surface-container-low/50'
              "
            >
              <!-- Arcade Laser Wave Sweep on Completion -->
              @if (row.completed) {
                <span
                  aria-hidden="true"
                  class="laser-wave-sweep pointer-events-none absolute inset-0"
                ></span>
              }

              <!-- Set Number / Warmup Toggle -->
              <button
                type="button"
                (click)="warmupToggled.emit(row.localId)"
                title="Tocca per segnare riscaldamento"
                class="spring-interact relative col-span-2 flex min-h-12 flex-col items-center justify-center rounded-sm font-mono text-[14px] leading-none font-bold tabular-nums"
                [class]="
                  row.isWarmup
                    ? 'bg-secondary-container/70 text-secondary'
                    : row.completed
                      ? 'text-tertiary'
                      : 'text-on-surface-variant'
                "
              >
                @if (row.isWarmup) {
                  <span>W</span>
                  <span class="mt-0.5 text-[9px] font-semibold tracking-wider uppercase">
                    {{ i18n.t('workout.warmupTag') }}
                  </span>
                } @else {
                  {{ workingSetLabel(rowIdx) }}
                }
              </button>

              <!-- Previous Session Reference -->
              <div
                class="relative col-span-2 text-center font-mono text-[11px] font-medium text-on-surface-variant tabular-nums"
              >
                @if (row.previousWeightKg !== null && row.previousReps !== null) {
                  <span>{{ row.previousWeightKg }}×{{ row.previousReps }}</span>
                } @else {
                  <span class="text-outline">—</span>
                }
                @if (row.completed && row.actualRestSeconds && row.actualRestSeconds > 0) {
                  <div class="mt-0.5 text-[9px] font-semibold text-tertiary tabular-nums">
                    ⏱{{ formatRestSeconds(row.actualRestSeconds) }}
                  </div>
                }
              </div>

              <!-- Weight Input -->
              <div class="relative col-span-3">
                <input
                  type="number"
                  inputmode="decimal"
                  step="0.5"
                  min="0"
                  placeholder="0"
                  [attr.aria-label]="'Set ' + row.setNumber + ' weight in kg'"
                  [value]="row.weightKg ?? ''"
                  (input)="onWeightInput(row, $event)"
                  class="min-h-12 w-full rounded-sm border bg-surface-container-low/95 px-1.5 text-center font-mono text-[16px] font-bold text-on-surface tabular-nums focus:border-primary focus:ring-1 focus:ring-primary focus:outline-none"
                  [class]="
                    row.completed
                      ? 'border-tertiary/40'
                      : 'border-outline-variant/80'
                  "
                />
              </div>

              <!-- Reps Input -->
              <div class="relative col-span-3">
                <input
                  type="number"
                  inputmode="numeric"
                  min="0"
                  placeholder="0"
                  [attr.aria-label]="'Set ' + row.setNumber + ' reps'"
                  [value]="row.reps ?? ''"
                  (input)="onRepsInput(row, $event)"
                  class="min-h-12 w-full rounded-sm border bg-surface-container-low/95 px-1.5 text-center font-mono text-[16px] font-bold text-on-surface tabular-nums focus:border-primary focus:ring-1 focus:ring-primary focus:outline-none"
                  [class]="
                    row.completed
                      ? 'border-tertiary/40'
                      : 'border-outline-variant/80'
                  "
                />
              </div>

              <!-- 8-bit Pixel-Art Emerald Checkmark Toggle -->
              <div class="relative col-span-2 flex justify-end">
                <button
                  type="button"
                  (click)="setToggled.emit(row.localId)"
                  [attr.aria-pressed]="row.completed"
                  [attr.aria-label]="
                    row.completed ? 'Serie completata' : 'Segna serie completata'
                  "
                  class="spring-interact relative inline-flex min-h-12 min-w-12 items-center justify-center rounded-sm border"
                  [class]="
                    row.completed
                      ? 'border-tertiary bg-tertiary-container text-tertiary shadow-[0_0_16px_rgba(16,185,129,0.5)]'
                      : 'border-outline bg-surface-container-low text-on-surface-variant hover:border-tertiary hover:text-tertiary'
                  "
                >
                  <svg
                    class="h-6 w-6"
                    viewBox="0 0 16 16"
                    fill="currentColor"
                    aria-hidden="true"
                  >
                    <rect x="2" y="8" width="2" height="2"></rect>
                    <rect x="4" y="10" width="2" height="2"></rect>
                    <rect x="6" y="10" width="2" height="2"></rect>
                    <rect x="8" y="8" width="2" height="2"></rect>
                    <rect x="10" y="6" width="2" height="2"></rect>
                    <rect x="12" y="4" width="2" height="2"></rect>
                  </svg>

                  @if (row.syncStatus === 'pending') {
                    <span
                      title="In attesa di sincronizzazione"
                      class="absolute top-1 right-1 h-2 w-2 rounded-full bg-secondary shadow-[0_0_8px_#F59E0B]"
                    ></span>
                  }
                </button>
              </div>
            </div>

            <!-- Next-Set Rule-Based Suggestion Hint (#3) -->
            @if (!row.completed && row.suggestion; as sug) {
              <div
                class="flex flex-wrap items-start justify-between gap-2 rounded-sm border px-2.5 py-2"
                [class]="
                  sug.action === 'increase_weight'
                    ? 'border-tertiary/50 bg-tertiary-container/25 text-tertiary'
                    : sug.action === 'reduce_weight'
                      ? 'border-secondary/50 bg-secondary-container/25 text-secondary'
                      : 'border-primary/40 bg-primary-container/20 text-primary'
                "
              >
                <div class="flex min-w-0 flex-1 basis-48 items-start gap-1.5">
                  <span class="material-symbols-outlined mt-0.5 shrink-0 text-[15px]" aria-hidden="true">
                    {{
                      sug.action === 'increase_weight'
                        ? 'trending_up'
                        : sug.action === 'reduce_weight'
                          ? 'trending_down'
                          : 'tips_and_updates'
                    }}
                  </span>
                  <span class="font-body text-[12px] leading-snug break-words whitespace-normal">
                    <strong class="font-mono text-[10px] uppercase">{{ i18n.t('workout.nextSuggestion') }} {{ sug.weightKg }}×{{ sug.reps }}:</strong>
                    {{ i18n.lang() === 'en' ? sug.reasonEn : sug.reasonIt }}
                  </span>
                </div>

                @if (row.weightKg !== sug.weightKg || row.reps !== sug.reps) {
                  <button
                    type="button"
                    (click)="suggestionApplied.emit(row.localId)"
                    class="spring-interact shrink-0 self-center rounded-sm border border-current px-2.5 py-1 font-mono text-[10px] font-bold uppercase min-h-8"
                  >
                    {{ i18n.t('workout.applySuggestion') }}
                  </button>
                }
              </div>
            }
          </div>
        }
      </div>

      <!-- Footer: Quick Add / Add Warm-up / Remove Set -->
      <div class="mt-3 flex items-center justify-between gap-2">
        <button
          type="button"
          (click)="addWarmupSet.emit(exercise().id)"
          class="spring-interact flex min-h-12 items-center justify-center gap-1 rounded-sm border border-dashed border-secondary/50 bg-secondary-container/15 px-3 font-mono text-[11px] font-semibold tracking-wider text-secondary uppercase hover:border-secondary"
        >
          <span>{{ i18n.t('workout.addWarmup') }}</span>
        </button>

        <button
          type="button"
          (click)="setAdded.emit(exercise().id)"
          class="spring-interact flex min-h-12 flex-1 items-center justify-center gap-1.5 rounded-sm border border-dashed border-outline-variant bg-surface-container-low/70 font-mono text-[12px] font-semibold tracking-wider text-on-surface uppercase hover:border-primary hover:text-primary"
        >
          <span class="material-symbols-outlined text-[16px]" aria-hidden="true">
            add
          </span>
          <span>{{ i18n.t('workout.addSet') }}</span>
        </button>

        @if (canRemoveExtraSet()) {
          <button
            type="button"
            (click)="lastSetRemoved.emit(exercise().id)"
            aria-label="Rimuovi ultima serie"
            class="spring-interact flex min-h-12 min-w-12 items-center justify-center rounded-sm border border-outline-variant bg-surface-container-low font-mono text-[16px] font-bold text-on-surface-variant hover:border-error hover:text-error"
          >
            −
          </button>
        }
      </div>
    </article>
  `,
})
export class ExerciseCardComponent {
  protected readonly i18n = inject(I18nService);
  private readonly catalogService = inject(ExerciseCatalogService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly elementRef = inject(ElementRef<HTMLElement>);

  readonly exercise = input.required<Exercise>();
  readonly sets = input.required<ActiveSetRow[]>();
  readonly history = input<ExerciseHistorySummary | undefined>(undefined);
  readonly waveIndex = input<number>(1);
  readonly selectedVariant = input<string | null>(null);
  readonly availableVariants = input<string[]>([]);
  readonly sessionNote = input<string>('');
  readonly canMoveUp = input<boolean>(false);
  readonly canMoveDown = input<boolean>(false);
  readonly completionPulse = input<number>(0);
  readonly restorationMeta = input<SetRestorationMeta | undefined>(undefined);
  readonly capturedRest = input<CapturedRestInfo | null>(null);

  readonly fieldChanged = output<SetFieldChangeEvent>();
  readonly setToggled = output<string>();
  readonly warmupToggled = output<string>();
  readonly setAdded = output<string>();
  readonly addWarmupSet = output<string>();
  readonly resetToPlanSets = output<void>();
  readonly lastSetRemoved = output<string>();
  readonly variantSelected = output<string | null>();
  readonly adHocVariantAdded = output<AdHocVariantEvent>();
  readonly variantRenamed = output<RenameVariantEvent>();
  readonly variantDeleted = output<string>();
  readonly legacyVariantsMigrated = output<LegacyVariantMigrationEvent>();
  readonly sessionNoteChanged = output<string>();
  readonly moveUp = output<void>();
  readonly moveDown = output<void>();
  readonly suggestionApplied = output<string>();
  readonly guideRequested = output<ExerciseGuideRequestEvent>();

  protected readonly notesExpanded = signal(false);
  protected readonly noteEditorOpen = signal(false);
  protected readonly showAdHocVariantForm = signal(false);
  protected readonly variantDropdownOpen = signal(false);
  protected readonly adHocVariantInput = signal('');
  protected readonly editingVariantName = signal<string | null>(null);
  protected readonly editVariantDraft = signal('');
  protected readonly confirmingDeleteVariant = signal<string | null>(null);
  protected readonly showInlineMigration = signal(false);
  protected readonly inlinePrimaryName = signal('');
  protected readonly inlineVariants = signal<string[]>([]);
  protected readonly isCelebrating = signal(false);

  protected readonly matchedCatalogEntry = computed<CompactCatalogExercise | null>(() => {
    if (!this.catalogService.isLoaded()) {
      return null;
    }
    return (
      this.catalogService.matchByName(this.activeDisplayName())?.exercise ??
      this.catalogService.matchByName(this.exercise().name)?.exercise ??
      null
    );
  });

  protected readonly suggestedCatalogVariants = computed<CompactCatalogExercise[]>(() => {
    const match = this.matchedCatalogEntry();
    return match ? this.catalogService.suggestVariantsFor(match, 4) : [];
  });

  protected readonly legacyParsedVariants = computed(() =>
    parseExerciseVariants(this.exercise().name)
  );

  protected readonly restorationBannerText = computed<string | null>(() => {
    const meta = this.restorationMeta();
    if (!meta || meta.source !== 'history') {
      return null;
    }
    const isEn = this.i18n.lang() === 'en';
    if (meta.hasWarmupFromHistory) {
      return isEn
        ? `Restored from last session: ${meta.restoredWarmupCount} warm-up (W) + ${meta.restoredWorkingCount} working sets (plan: ${meta.planTargetSets} sets)`
        : `Ripristinato dall'ultima volta: ${meta.restoredWarmupCount} riscaldamento (W) + ${meta.restoredWorkingCount} serie allenamento (scheda: ${meta.planTargetSets} serie)`;
    }
    if (meta.differsFromPlan) {
      return isEn
        ? `Last session history: ${meta.restoredWorkingCount} working sets (plan: ${meta.planTargetSets})`
        : `Storico ultima volta: ${meta.restoredWorkingCount} serie allenamento (scheda: ${meta.planTargetSets})`;
    }
    return null;
  });

  private lastSeenPulse = 0;
  private celebrateTimeout: ReturnType<typeof setTimeout> | null = null;

  protected readonly paddedWave = computed(() =>
    String(this.waveIndex()).padStart(2, '0')
  );

  protected readonly activeNormalizedVariant = computed(() =>
    normalizeVariantName(this.exercise().name, this.selectedVariant())
  );

  protected readonly activeDisplayName = computed(
    () => this.activeNormalizedVariant() ?? this.exercise().name
  );

  protected readonly allVariantOptions = computed(() => {
    const primaryLower = this.exercise().name.trim().toLowerCase();
    const seen = new Set<string>([primaryLower]);
    const list: string[] = [];
    for (const raw of this.availableVariants()) {
      const cleaned = raw.trim().replace(/\s+/g, ' ');
      if (!cleaned) {
        continue;
      }
      const key = cleaned.toLowerCase();
      if (seen.has(key)) {
        continue;
      }
      seen.add(key);
      list.push(cleaned);
    }
    return list;
  });

  protected readonly hasSessionNote = computed(
    () => this.sessionNote().trim().length > 0
  );

  protected readonly completedWorkingCount = computed(
    () => this.sets().filter((s) => s.completed && !s.isWarmup).length
  );

  protected readonly allTargetSetsDone = computed(
    () => this.completedWorkingCount() >= this.exercise().target_sets
  );

  protected readonly waveXp = computed(() =>
    Math.max(15, this.exercise().target_sets * 10)
  );

  protected readonly canRemoveExtraSet = computed(() => {
    const rows = this.sets();
    return rows.length > 1 && !rows[rows.length - 1].completed;
  });

  constructor() {
    let onDocClick: ((event: MouseEvent) => void) | null = null;
    if (typeof document !== 'undefined') {
      onDocClick = (event: MouseEvent) => {
        if (!this.variantDropdownOpen()) {
          return;
        }
        const root = (
          this.elementRef.nativeElement as HTMLElement
        ).querySelector('[data-variant-dropdown-root]');
        if (root && event.target instanceof Node && !root.contains(event.target)) {
          this.variantDropdownOpen.set(false);
        }
      };
      document.addEventListener('click', onDocClick, true);
    }

    this.destroyRef.onDestroy(() => {
      if (this.celebrateTimeout !== null) {
        clearTimeout(this.celebrateTimeout);
      }
      if (onDocClick && typeof document !== 'undefined') {
        document.removeEventListener('click', onDocClick, true);
      }
    });

    effect(() => {
      const pulse = this.completionPulse();
      if (pulse > 0 && pulse !== this.lastSeenPulse) {
        this.lastSeenPulse = pulse;
        this.triggerCelebration();
      }
    });
  }

  protected paddedSet(num: number): string {
    return String(num).padStart(2, '0');
  }

  protected workingSetLabel(rowIdx: number): string {
    const rows = this.sets();
    let count = 0;
    for (let i = 0; i <= rowIdx && i < rows.length; i += 1) {
      if (!rows[i].isWarmup) {
        count += 1;
      }
    }
    return String(Math.max(1, count)).padStart(2, '0');
  }

  protected openInlineMigration(): void {
    const parsed = this.legacyParsedVariants();
    if (parsed.variants.length === 0) {
      return;
    }
    this.inlinePrimaryName.set(parsed.primaryName);
    this.inlineVariants.set([...parsed.variants]);
    this.showInlineMigration.set(true);
  }

  protected onInlinePrimaryInput(event: Event): void {
    this.inlinePrimaryName.set((event.target as HTMLInputElement).value);
  }

  protected swapInlinePrimary(idx: number): void {
    const list = this.inlineVariants();
    const chosen = list[idx]?.trim();
    if (!chosen) {
      return;
    }
    const prevPrimary = this.inlinePrimaryName().trim();
    this.inlinePrimaryName.set(chosen);
    this.inlineVariants.set(list.map((v, i) => (i === idx ? prevPrimary : v)));
  }

  protected confirmInlineMigration(): void {
    const primaryName = this.inlinePrimaryName().trim().replace(/\s+/g, ' ');
    const variants = this.inlineVariants()
      .map((v) => v.trim().replace(/\s+/g, ' '))
      .filter((v) => v.length > 0 && v.toLowerCase() !== primaryName.toLowerCase());
    if (!primaryName || variants.length === 0) {
      return;
    }
    this.legacyVariantsMigrated.emit({
      exerciseId: this.exercise().id,
      primaryName,
      variants,
    });
    this.showInlineMigration.set(false);
  }

  protected formatRest(seconds: number): string {
    return formatRestTime(seconds);
  }

  protected isVariantSelected(variant: string): boolean {
    const active = this.activeNormalizedVariant();
    return active !== null && active.toLowerCase() === variant.trim().toLowerCase();
  }

  protected toggleVariantDropdown(): void {
    this.variantDropdownOpen.update((open) => {
      const next = !open;
      if (!next) {
        this.resetVariantEditState();
      }
      return next;
    });
  }

  protected chooseVariantFromDropdown(variant: string | null): void {
    this.resetVariantEditState();
    this.variantDropdownOpen.set(false);
    this.selectVariant(variant);
  }

  protected openAdHocFromDropdown(): void {
    this.resetVariantEditState();
    this.variantDropdownOpen.set(false);
    this.showAdHocVariantForm.set(true);
  }

  protected startRenameVariant(variant: string, event: Event): void {
    event.stopPropagation();
    this.confirmingDeleteVariant.set(null);
    this.editingVariantName.set(variant);
    this.editVariantDraft.set(variant);
  }

  protected onEditVariantInput(event: Event): void {
    this.editVariantDraft.set((event.target as HTMLInputElement).value);
  }

  protected cancelRenameVariant(): void {
    this.editingVariantName.set(null);
    this.editVariantDraft.set('');
  }

  protected confirmRenameVariant(oldName: string): void {
    const newName = this.editVariantDraft().trim().replace(/\s+/g, ' ');
    if (!newName) {
      return;
    }
    this.cancelRenameVariant();
    if (newName === oldName) {
      return;
    }
    this.variantRenamed.emit({ oldName, newName });
  }

  protected requestDeleteVariant(variant: string, event: Event): void {
    event.stopPropagation();
    this.cancelRenameVariant();
    this.confirmingDeleteVariant.set(variant);
  }

  protected cancelDeleteVariant(): void {
    this.confirmingDeleteVariant.set(null);
  }

  protected confirmDeleteVariant(variant: string): void {
    this.confirmingDeleteVariant.set(null);
    this.variantDeleted.emit(variant);
  }

  private resetVariantEditState(): void {
    this.editingVariantName.set(null);
    this.editVariantDraft.set('');
    this.confirmingDeleteVariant.set(null);
  }

  protected selectVariant(variant: string | null): void {
    this.variantSelected.emit(variant);
  }

  protected toggleAdHocVariantForm(): void {
    this.showAdHocVariantForm.update((open) => !open);
  }

  protected onAdHocInput(event: Event): void {
    this.adHocVariantInput.set((event.target as HTMLInputElement).value);
  }

  protected cancelAdHocVariant(): void {
    this.adHocVariantInput.set('');
    this.showAdHocVariantForm.set(false);
  }

  protected submitAdHocVariant(): void {
    const name = this.adHocVariantInput().trim().replace(/\s+/g, ' ');
    if (!name) {
      return;
    }
    this.adHocVariantAdded.emit({
      name,
      saveToPlan: true,
    });
    this.cancelAdHocVariant();
  }

  protected onSessionNoteInput(event: Event): void {
    this.sessionNoteChanged.emit((event.target as HTMLTextAreaElement).value);
  }

  protected onWeightInput(row: ActiveSetRow, event: Event): void {
    const raw = (event.target as HTMLInputElement).value.trim();
    const parsed = raw === '' ? null : Number.parseFloat(raw);
    const weightKg =
      parsed !== null && Number.isFinite(parsed) && parsed >= 0 ? parsed : null;
    this.fieldChanged.emit({
      localId: row.localId,
      weightKg,
      reps: row.reps,
    });
  }

  protected onRepsInput(row: ActiveSetRow, event: Event): void {
    const raw = (event.target as HTMLInputElement).value.trim();
    const parsed = raw === '' ? null : Number.parseInt(raw, 10);
    const reps =
      parsed !== null && Number.isFinite(parsed) && parsed >= 0 ? parsed : null;
    this.fieldChanged.emit({
      localId: row.localId,
      weightKg: row.weightKg,
      reps,
    });
  }

  private triggerCelebration(): void {
    if (this.celebrateTimeout !== null) {
      clearTimeout(this.celebrateTimeout);
    }
    this.isCelebrating.set(true);
    if (
      typeof navigator !== 'undefined' &&
      typeof navigator.vibrate === 'function'
    ) {
      try {
        navigator.vibrate([35, 45, 70]);
      } catch {
        // Ignore vibration permission errors
      }
    }
    this.celebrateTimeout = setTimeout(() => {
      this.isCelebrating.set(false);
      this.celebrateTimeout = null;
    }, 1150);
  }

  protected formatRestSeconds(seconds: number): string {
    const clamped = Math.max(0, Math.round(seconds));
    const mins = Math.floor(clamped / 60);
    const rem = clamped % 60;
    return `${String(mins).padStart(2, '0')}:${String(rem).padStart(2, '0')}`;
  }

  protected formatCatalogTitle(name: string): string {
    return formatCatalogExerciseTitle(name);
  }

  protected openGuide(): void {
    const match = this.matchedCatalogEntry();
    if (!match) {
      return;
    }
    this.guideRequested.emit({
      exercise: this.exercise(),
      catalogEntry: match,
    });
  }
}
