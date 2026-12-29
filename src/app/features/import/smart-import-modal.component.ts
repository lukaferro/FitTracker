import {
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  inject,
  output,
  signal,
} from '@angular/core';
import {
  CATEGORY_COLOR_PALETTE,
  type CompactCatalogExercise,
  formatCatalogExerciseTitle,
  getExerciseVariants,
  parseExerciseVariants,
  SplitType,
  Workout,
} from '../../core/models';
import { ExerciseCatalogService } from '../../core/services/exercise-catalog.service';
import { UserPreferencesService } from '../../core/services/user-preferences.service';
import { ExerciseGuideModalComponent } from '../shared/exercise-guide-modal.component';
import { I18nService } from '../shared/i18n.service';
import {
  ImportedExerciseDraft,
  ImportedWorkoutDraft,
  PlanImportService,
} from './plan-import.service';

interface SelectableWorkoutDraft extends ImportedWorkoutDraft {
  localId: string;
  selected: boolean;
}

@Component({
  selector: 'app-smart-import-modal',
  imports: [ExerciseGuideModalComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div
      class="fixed inset-0 z-[60] flex items-end justify-center bg-black/80 px-3 pt-[calc(env(safe-area-inset-top)+0.75rem)] pb-[calc(env(safe-area-inset-bottom)+0.75rem)] backdrop-blur-md sm:items-center"
    >
      <div
        role="dialog"
        aria-labelledby="smart-import-title"
        class="relative flex max-h-[92dvh] w-full max-w-md flex-col overflow-hidden rounded-md border border-primary/50 border-t-on-primary-container/70 bg-surface-container/95 shadow-[0_0_36px_rgba(6,182,212,0.22)]"
      >
        <!-- Modal Header -->
        <div
          class="flex items-center justify-between gap-3 border-b border-outline-variant/80 px-4 py-3.5"
        >
          <div>
            <span class="font-mono text-[11px] font-semibold tracking-wider text-accent-magenta uppercase">
              {{ i18n.t('stats.loadCartridge') }}
            </span>
            <h2
              id="smart-import-title"
              class="mt-0.5 font-headline text-[18px] font-bold text-on-surface"
            >
              {{ i18n.t('import.modalTitle') }}
            </h2>
          </div>

          <button
            type="button"
            (click)="closeModal()"
            aria-label="Chiudi modale"
            class="spring-interact inline-flex min-h-12 min-w-12 items-center justify-center rounded-sm border border-outline-variant bg-surface-container-low text-on-surface hover:border-primary hover:text-primary"
          >
            <span class="material-symbols-outlined text-[20px]" aria-hidden="true">
              close
            </span>
          </button>
        </div>

        <!-- Scrollable Body -->
        <div class="flex-1 overflow-y-auto px-4 py-4">
          <!-- Upload Buttons (PDF / Excel / CSV + Camera / Photo) -->
          <div class="grid grid-cols-2 gap-2.5">
            <label
              class="spring-interact flex min-h-12 cursor-pointer items-center justify-center gap-2 rounded-sm border border-primary/50 bg-primary-container/50 px-3 text-center font-mono text-[12px] font-semibold text-on-primary-container uppercase"
            >
              <span class="material-symbols-outlined text-[18px]" aria-hidden="true">
                upload_file
              </span>
              <span>PDF / Excel / CSV</span>
              <input
                type="file"
                [disabled]="isAnalyzing()"
                (change)="onFileSelected($event)"
                class="hidden"
              />
            </label>

            <label
              class="spring-interact flex min-h-12 cursor-pointer items-center justify-center gap-2 rounded-sm border border-secondary/50 bg-secondary-container/50 px-3 text-center font-mono text-[12px] font-semibold text-on-secondary-container uppercase"
            >
              <span class="material-symbols-outlined text-[18px]" aria-hidden="true">
                photo_camera
              </span>
              <span>{{ i18n.t('import.photoBtn') }}</span>
              <input
                type="file"
                accept="image/*"
                capture="environment"
                [disabled]="isAnalyzing()"
                (change)="onFileSelected($event)"
                class="hidden"
              />
            </label>
          </div>

          <!-- Quick Paste Parser (Google Sheets / Excel / Multi-day text) -->
          <div class="mt-3">
            <button
              type="button"
              (click)="showPasteArea.set(!showPasteArea())"
              class="font-mono text-[11px] font-semibold tracking-wider text-primary uppercase underline-offset-4 hover:underline"
            >
              {{ showPasteArea() ? i18n.t('import.hidePaste') : i18n.t('import.showPaste') }}
            </button>

            @if (showPasteArea()) {
              <div class="mt-2 rounded-sm border border-outline-variant bg-surface-container-low p-3">
                <textarea
                  rows="4"
                  [value]="pasteText()"
                  (input)="onPasteInput($event)"
                  placeholder="Incolla da Google Fogli, Excel o testo (anche multi-giorno):&#10;Upper A&#10;Panca Piana 4x8-10 120s&#10;Lower B&#10;Squat 4x6-8 150s"
                  class="w-full rounded-sm border border-outline-variant bg-surface-container p-2.5 font-body text-[12px] text-on-surface placeholder-outline outline-none focus:border-primary"
                ></textarea>
                <button
                  type="button"
                  [disabled]="isAnalyzing()"
                  (click)="parsePastedText()"
                  class="spring-interact mt-2 min-h-12 w-full rounded-sm border border-primary/50 bg-primary-container font-label text-[12px] font-bold tracking-wider text-on-primary-container uppercase disabled:opacity-60"
                >
                  {{ isAnalyzing() ? 'ANALISI AI IN CORSO...' : i18n.t('import.analyzeText') }}
                </button>
              </div>
            }
          </div>

          <!-- Analyzing Spinner / Status -->
          @if (isAnalyzing()) {
            <div
              class="mt-3 flex items-center gap-2.5 rounded-sm border border-primary/50 bg-primary-container/40 px-3 py-2.5 font-mono text-[11px] font-semibold tracking-wider text-primary uppercase"
            >
              <span class="h-2.5 w-2.5 animate-ping rounded-full bg-primary"></span>
              <span>AI TACTICAL PARSER // ANALISI SPLIT...</span>
            </div>
          }

          <!-- Info Message -->
          @if (infoMessage(); as info) {
            <div
              class="mt-3 rounded-sm border border-primary/40 bg-primary-container/40 px-3 py-2.5 font-body text-[12px] leading-relaxed text-on-primary-container"
            >
              {{ info }}
            </div>
          }

          <!-- Uploaded Photo Reference Preview -->
          @if (previewImageUrl(); as imgUrl) {
            <div
              class="mt-3 overflow-hidden rounded-sm border border-outline-variant bg-surface-container-low"
            >
              <img
                [src]="imgUrl"
                alt="Anteprima scheda cartacea"
                class="max-h-48 w-full object-contain"
              />
            </div>
          }

          <!-- Manual & Parsed Multi-Workout Cartridge Deck -->
          <div class="mt-4 rounded-sm border border-secondary/40 bg-surface-container-low/90 p-3">
            <div class="mb-2 flex items-center justify-between gap-2">
              <span class="font-mono text-[11px] font-semibold tracking-wider text-secondary uppercase">
                CARTUCCE ({{ selectedCount() }}/{{ drafts().length }})
              </span>
              <button
                type="button"
                (click)="addNewDraft()"
                class="spring-interact rounded-sm border border-primary/50 bg-primary-container/60 px-2.5 py-1 font-mono text-[10px] font-bold tracking-wider text-primary uppercase"
              >
                + NUOVA SCHEDA
              </button>
            </div>

            <div class="flex flex-col gap-1.5">
              @for (item of drafts(); track item.localId; let idx = $index) {
                @let isEditing = idx === activeDraftIndex();
                @let itemCat = userPreferences.getCategoryMeta(item.split_type);
                <div
                  class="flex items-center gap-2 rounded-sm border px-2 py-1.5 transition-colors"
                  [class]="
                    isEditing
                      ? 'border-primary bg-primary-container/50'
                      : 'border-outline-variant/80 bg-surface-container'
                  "
                >
                  <button
                    type="button"
                    (click)="toggleDraftSelected(item.localId)"
                    [attr.aria-label]="'Seleziona ' + item.name"
                    class="spring-interact flex min-h-9 min-w-9 items-center justify-center rounded-sm border"
                    [class]="
                      item.selected
                        ? 'border-primary bg-primary text-on-primary'
                        : 'border-outline-variant bg-surface-container-low text-on-surface-variant'
                    "
                  >
                    <span class="material-symbols-outlined text-[18px]" aria-hidden="true">
                      {{ item.selected ? 'check' : 'add' }}
                    </span>
                  </button>

                  <button
                    type="button"
                    (click)="selectActiveDraft(idx)"
                    class="flex min-w-0 flex-1 items-center justify-between gap-2 text-left"
                  >
                    <div class="min-w-0">
                      <div class="truncate font-headline text-[13px] font-bold text-on-surface">
                        {{ item.name || ('Scheda ' + (idx + 1)) }}
                      </div>
                      <div class="mt-0.5 flex items-center gap-1.5 font-mono text-[10px] uppercase tabular-nums">
                        <span
                          class="rounded-sm px-1.5 py-0.5 font-bold"
                          [style.background-color]="userPreferences.hexToRgba(itemCat.colorHex, 0.2)"
                          [style.color]="itemCat.colorHex"
                        >
                          {{ itemCat.shortLabel }}
                        </span>
                        <span class="text-on-surface-variant">
                          {{ item.exercises.length }} {{ i18n.lang() === 'it' ? 'ES' : 'EX' }}
                        </span>
                      </div>
                    </div>
                    @if (isEditing) {
                      <span class="shrink-0 rounded-sm bg-primary/20 px-1.5 py-0.5 font-mono text-[10px] font-bold text-primary uppercase">
                        {{ i18n.lang() === 'it' ? 'MODIFICA' : 'EDIT' }}
                      </span>
                    }
                  </button>

                  @if (drafts().length > 1) {
                    <button
                      type="button"
                      (click)="removeDraft(item.localId)"
                      aria-label="Rimuovi scheda"
                      class="spring-interact flex min-h-9 min-w-9 items-center justify-center rounded-sm border border-error/40 bg-on-error/40 font-mono text-[11px] font-bold text-error"
                    >
                      ✕
                    </button>
                  }
                </div>
              }
            </div>
          </div>

          <!-- Active Workout Metadata Form -->
          <div class="mt-4 space-y-3">
            <div>
              <label class="block font-mono text-[11px] font-semibold tracking-wider text-on-surface-variant uppercase">
                {{ i18n.t('import.planName') }}
                @if (drafts().length > 1) {
                  <span class="text-primary"> (#{{ activeDraftIndex() + 1 }})</span>
                }
              </label>
              <input
                type="text"
                [value]="draft().name"
                (input)="updateDraftName($event)"
                placeholder="Es. Upper Body A"
                class="mt-1 min-h-12 w-full rounded-sm border border-outline-variant bg-surface-container-low px-3 font-headline text-[14px] font-bold text-on-surface outline-none focus:border-primary"
              />
            </div>

            <!-- Split Selector Pills (Built-in + Custom Categories + Inline Creator) -->
            <div>
              <div class="flex items-center justify-between gap-2">
                <span class="block font-mono text-[11px] font-semibold tracking-wider text-on-surface-variant uppercase">
                  {{ i18n.t('import.split') }}
                </span>
                <button
                  type="button"
                  (click)="showNewCategoryForm.set(!showNewCategoryForm())"
                  class="font-mono text-[10px] font-bold tracking-wider text-accent-magenta uppercase underline-offset-4 hover:underline"
                >
                  {{ showNewCategoryForm() ? 'CHIUDI' : '+ CATEGORIA' }}
                </button>
              </div>
              <div class="mt-1.5 flex flex-wrap gap-2">
                @for (cat of userPreferences.categories(); track cat.id) {
                  @let selected = draft().split_type === cat.id;
                  <button
                    type="button"
                    (click)="setSplitType(cat.id)"
                    class="spring-interact min-h-11 rounded-sm border px-3 font-mono text-[11px] font-bold tracking-wider uppercase"
                    [style.background-color]="
                      selected ? cat.colorHex : 'rgba(11, 14, 23, 0.9)'
                    "
                    [style.border-color]="
                      selected ? 'transparent' : userPreferences.hexToRgba(cat.colorHex, 0.55)
                    "
                    [style.color]="selected ? '#05070D' : cat.colorHex"
                  >
                    {{ cat.shortLabel }}
                  </button>
                }
              </div>

              @if (showNewCategoryForm()) {
                <div class="mt-2 flex flex-col gap-2 rounded-sm border border-accent-magenta/40 bg-surface-container-low p-2.5">
                  <input
                    type="text"
                    [value]="newCategoryLabel()"
                    (input)="onNewCategoryInput($event)"
                    placeholder="Es. Braccia, Spalle, Cardio..."
                    class="min-h-10 w-full rounded-sm border border-outline-variant bg-surface-container px-2.5 font-body text-[12px] font-bold text-on-surface outline-none focus:border-primary"
                  />
                  <div class="flex items-center justify-between gap-2">
                    <div class="flex flex-wrap gap-1.5">
                      @for (hex of colorPalette; track hex) {
                        <button
                          type="button"
                          (click)="newCategoryColor.set(hex)"
                          [attr.aria-label]="'Colore ' + hex"
                          class="h-6 w-6 rounded-full border-2 transition-transform"
                          [style.background-color]="hex"
                          [style.border-color]="newCategoryColor() === hex ? '#FFFFFF' : 'transparent'"
                          [class.scale-110]="newCategoryColor() === hex"
                        ></button>
                      }
                    </div>
                    <button
                      type="button"
                      [disabled]="!newCategoryLabel().trim()"
                      (click)="createInlineCategory()"
                      class="spring-interact min-h-9 rounded-sm bg-accent-magenta px-3 font-mono text-[11px] font-bold text-on-accent-magenta uppercase disabled:opacity-50"
                    >
                      AGGIUNGI
                    </button>
                  </div>
                </div>
              }
            </div>

            <div>
              <label class="block font-mono text-[11px] font-semibold tracking-wider text-on-surface-variant uppercase">
                {{ i18n.t('import.description') }}
              </label>
              <input
                type="text"
                [value]="draft().description"
                (input)="updateDraftDescription($event)"
                placeholder="Es. Focus petto e dorso"
                class="mt-1 min-h-12 w-full rounded-sm border border-outline-variant bg-surface-container-low px-3 font-body text-[13px] text-on-surface outline-none focus:border-primary"
              />
            </div>

            <!-- Replace vs Append Plan Mode -->
            <div>
              <span class="block font-mono text-[11px] font-semibold tracking-wider text-on-surface-variant uppercase">
                {{ i18n.t('import.modeLabel') }}
              </span>
              <div class="mt-1.5 flex flex-col gap-1.5">
                <button
                  type="button"
                  (click)="replaceCurrentPlan.set(true)"
                  class="spring-interact flex min-h-11 items-center gap-2.5 rounded-sm border px-3 py-2 text-left font-body text-[12px] font-bold"
                  [class]="
                    replaceCurrentPlan()
                      ? 'border-primary bg-primary-container/70 text-primary'
                      : 'border-outline-variant bg-surface-container-low text-on-surface-variant'
                  "
                >
                  <span class="material-symbols-outlined text-[18px]" aria-hidden="true">
                    {{ replaceCurrentPlan() ? 'radio_button_checked' : 'radio_button_unchecked' }}
                  </span>
                  <span>{{ i18n.t('import.replaceCurrent') }}</span>
                </button>

                <button
                  type="button"
                  (click)="replaceCurrentPlan.set(false)"
                  class="spring-interact flex min-h-11 items-center gap-2.5 rounded-sm border px-3 py-2 text-left font-body text-[12px] font-bold"
                  [class]="
                    !replaceCurrentPlan()
                      ? 'border-secondary bg-secondary-container/60 text-secondary'
                      : 'border-outline-variant bg-surface-container-low text-on-surface-variant'
                  "
                >
                  <span class="material-symbols-outlined text-[18px]" aria-hidden="true">
                    {{ !replaceCurrentPlan() ? 'radio_button_checked' : 'radio_button_unchecked' }}
                  </span>
                  <span>{{ i18n.t('import.appendCurrent') }}</span>
                </button>
              </div>
            </div>
          </div>

          <!-- Parsed / Editable Exercises for Active Draft -->
          <div class="mt-5">
            <div class="mb-2 flex items-center justify-between">
              <div class="flex flex-wrap items-center gap-2">
                <span class="font-mono text-[11px] font-semibold tracking-wider text-on-surface-variant uppercase">
                  {{ i18n.t('import.exercises') }} ({{ draft().exercises.length }})
                </span>
                @if (recognizedVariantsCount() > 0) {
                  <span class="rounded-sm border border-secondary/50 bg-secondary-container/40 px-2 py-0.5 font-mono text-[10px] font-bold text-secondary uppercase">
                    {{ recognizedVariantsCount() }} {{ i18n.t('import.variantsDetected') }}
                  </span>
                }
              </div>
              <button
                type="button"
                (click)="addExerciseRow()"
                class="spring-interact rounded-sm border border-tertiary/50 bg-tertiary-container/60 px-3 py-1.5 font-mono text-[11px] font-bold tracking-wider text-tertiary uppercase"
              >
                {{ i18n.t('import.addExercise') }}
              </button>
            </div>

            <div class="flex flex-col gap-2.5">
              @for (ex of draft().exercises; track ex.localId; let idx = $index) {
                <div
                  class="rounded-sm border border-outline-variant/80 bg-surface-container-low/90 p-3"
                >
                  <div class="flex items-center gap-2">
                    <span class="font-mono text-[12px] font-semibold text-primary tabular-nums">
                      #{{ idx + 1 }}
                    </span>
                    <input
                      type="text"
                      [value]="ex.name"
                      (input)="updateExerciseField(ex.localId, 'name', $event)"
                      placeholder="Nome esercizio"
                      class="min-h-11 flex-1 rounded-sm border border-outline-variant bg-surface-container px-2.5 font-body text-[13px] font-bold text-on-surface outline-none focus:border-primary"
                    />
                    @if (draft().exercises.length > 1) {
                      <button
                        type="button"
                        (click)="removeExerciseRow(ex.localId)"
                        aria-label="Elimina esercizio"
                        class="spring-interact flex min-h-11 min-w-11 items-center justify-center rounded-sm border border-error/40 bg-on-error/40 font-mono text-xs font-bold text-error"
                      >
                        ✕
                      </button>
                    }
                  </div>

                  @if (resolveCatalogMatch(ex); as catMatch) {
                    <button
                      type="button"
                      (click)="previewGuideExercise.set(catMatch)"
                      class="mt-1.5 inline-flex items-center gap-1 rounded-xs border border-tertiary/40 bg-tertiary-container/25 px-2 py-0.5 font-mono text-[10px] font-semibold text-tertiary hover:border-tertiary"
                    >
                      <span class="material-symbols-outlined text-[13px]" aria-hidden="true">
                        menu_book
                      </span>
                      <span>{{ i18n.t('import.catalogMatched') }}: {{ formatCatalogTitle(catMatch.n) }}</span>
                    </button>
                  }

                  <div class="mt-2 grid grid-cols-4 gap-1.5">
                    <input
                      type="text"
                      [value]="ex.muscle_group"
                      (input)="updateExerciseField(ex.localId, 'muscle_group', $event)"
                      placeholder="Gruppo"
                      class="col-span-2 min-h-10 rounded-sm border border-outline-variant bg-surface-container px-2 font-body text-[12px] text-on-surface outline-none focus:border-primary"
                    />
                    <input
                      type="number"
                      inputmode="numeric"
                      min="1"
                      [value]="ex.target_sets"
                      (input)="updateExerciseNumber(ex.localId, 'target_sets', $event)"
                      placeholder="Serie"
                      class="min-h-10 rounded-sm border border-outline-variant bg-surface-container px-2 text-center font-mono text-[12px] font-bold text-on-surface tabular-nums outline-none focus:border-primary"
                    />
                    <input
                      type="text"
                      [value]="ex.target_reps"
                      (input)="updateExerciseField(ex.localId, 'target_reps', $event)"
                      placeholder="Reps"
                      class="min-h-10 rounded-sm border border-outline-variant bg-surface-container px-2 text-center font-mono text-[12px] font-bold text-on-surface tabular-nums outline-none focus:border-primary"
                    />
                  </div>

                  <!-- Recognized / Editable Variants (#5) -->
                  <div class="mt-2.5 flex flex-col gap-1.5 border-t border-outline-variant/50 pt-2">
                    <div class="flex items-center justify-between gap-2">
                      <span class="font-mono text-[10px] font-semibold tracking-wider text-on-surface-variant uppercase">
                        {{ i18n.t('import.variantsLabel') }} ({{ ex.variants.length }})
                      </span>
                      <div class="flex items-center gap-1.5">
                        @if (canSplitNameIntoVariants(ex.name)) {
                          <button
                            type="button"
                            (click)="splitExerciseName(ex.localId)"
                            class="spring-interact rounded-sm border border-secondary/50 bg-secondary-container/50 px-2 py-0.5 font-mono text-[10px] font-bold text-secondary uppercase"
                          >
                            Dividi
                          </button>
                        }
                        <button
                          type="button"
                          (click)="addVariantToExercise(ex.localId)"
                          class="spring-interact rounded-sm border border-primary/40 bg-primary-container/40 px-2 py-0.5 font-mono text-[10px] font-bold text-primary uppercase"
                        >
                          {{ i18n.t('import.addVariant') }}
                        </button>
                      </div>
                    </div>

                    @if (ex.variants.length > 0) {
                      <div class="flex flex-col gap-1.5">
                        @for (variant of ex.variants; track $index; let vIdx = $index) {
                          <div class="flex items-center gap-1.5">
                            <button
                              type="button"
                              (click)="swapVariantWithPrimary(ex.localId, vIdx)"
                              [title]="i18n.t('import.swapPrimary')"
                              [attr.aria-label]="i18n.t('import.swapPrimary')"
                              class="spring-interact flex min-h-9 min-w-9 shrink-0 items-center justify-center rounded-sm border border-tertiary/50 bg-tertiary-container/40 font-mono text-[13px] font-bold text-tertiary"
                            >
                              ⇄
                            </button>
                            <input
                              type="text"
                              [value]="variant"
                              (input)="updateVariantInExercise(ex.localId, vIdx, $event)"
                              [placeholder]="i18n.t('import.variantPlaceholder')"
                              class="min-h-9 flex-1 rounded-sm border border-outline-variant/80 bg-surface-container px-2 font-body text-[12px] text-on-surface outline-none focus:border-primary"
                            />
                            <button
                              type="button"
                              (click)="removeVariantFromExercise(ex.localId, vIdx)"
                              aria-label="Rimuovi variante"
                              class="spring-interact flex min-h-9 min-w-9 items-center justify-center rounded-sm border border-error/40 bg-on-error/40 font-mono text-[10px] font-bold text-error"
                            >
                              ✕
                            </button>
                          </div>
                        }
                      </div>
                    }
                  </div>
                </div>
              }
            </div>
          </div>

          @if (errorMessage(); as err) {
            <div
              class="mt-3 rounded-sm border border-error/50 bg-on-error/60 px-3 py-2.5 font-body text-[12px] font-semibold text-error"
            >
              {{ err }}
            </div>
          }
        </div>

        <!-- Modal Footer -->
        <div
          class="flex gap-2 border-t border-outline-variant/80 bg-surface-container-low/95 px-4 py-3.5"
        >
          <button
            type="button"
            (click)="closeModal()"
            class="spring-interact min-h-12 rounded-sm border border-outline-variant bg-surface-container px-4 font-label text-[12px] font-bold text-on-surface-variant uppercase"
          >
            {{ i18n.t('import.cancel') }}
          </button>

          <button
            type="button"
            [disabled]="isSaving() || isAnalyzing() || selectedCount() === 0"
            (click)="saveWorkout()"
            class="spring-interact min-h-12 flex-1 rounded-sm bg-primary px-4 font-label text-[12px] font-bold tracking-wider text-on-primary uppercase shadow-[0_0_20px_rgba(6,182,212,0.35)] disabled:opacity-60"
          >
            @if (isSaving()) {
              {{ i18n.t('import.saving') }}
            } @else if (selectedCount() > 1) {
              SALVA {{ selectedCount() }} CARTUCCE
            } @else {
              {{ i18n.t('import.saveCartridge') }}
            }
          </button>
        </div>
      </div>
    </div>

    @if (previewGuideExercise(); as guideEx) {
      <app-exercise-guide-modal
        [exercise]="guideEx"
        (closed)="previewGuideExercise.set(null)"
      />
    }
  `,
})
export class SmartImportModalComponent {
  private readonly importService = inject(PlanImportService);
  private readonly catalogService = inject(ExerciseCatalogService);
  private readonly destroyRef = inject(DestroyRef);
  protected readonly userPreferences = inject(UserPreferencesService);
  protected readonly i18n = inject(I18nService);

  readonly closed = output<void>();
  readonly imported = output<Workout>();

  protected readonly previewGuideExercise = signal<CompactCatalogExercise | null>(null);

  protected readonly showPasteArea = signal(false);
  protected readonly pasteText = signal('');
  protected readonly infoMessage = signal<string | null>(null);
  protected readonly errorMessage = signal<string | null>(null);
  protected readonly previewImageUrl = signal<string | null>(null);
  protected readonly isAnalyzing = signal(false);
  protected readonly isSaving = signal(false);
  protected readonly replaceCurrentPlan = signal(true);

  protected readonly colorPalette = CATEGORY_COLOR_PALETTE;
  protected readonly showNewCategoryForm = signal(false);
  protected readonly newCategoryLabel = signal('');
  protected readonly newCategoryColor = signal<string>(CATEGORY_COLOR_PALETTE[0]);

  protected readonly drafts = signal<SelectableWorkoutDraft[]>([
    {
      localId: 'init_draft_0',
      selected: true,
      name: 'Nuova Scheda',
      description: '',
      split_type: 'UPPER',
      exercises: [this.importService.createEmptyExercise(1)],
    },
  ]);

  protected readonly activeDraftIndex = signal(0);

  protected readonly draft = computed<SelectableWorkoutDraft>(() => {
    const list = this.drafts();
    const idx = Math.min(Math.max(0, this.activeDraftIndex()), list.length - 1);
    return list[idx];
  });

  protected readonly selectedCount = computed(
    () => this.drafts().filter((d) => d.selected).length
  );

  protected readonly recognizedVariantsCount = computed(() =>
    this.draft().exercises.reduce(
      (sum, ex) => sum + ex.variants.filter((v) => v.trim().length > 0).length,
      0
    )
  );

  constructor() {
    this.destroyRef.onDestroy(() => this.revokePreviewUrl());
    void this.userPreferences.loadPreferences();
    void this.catalogService.ensureLoaded();
  }

  protected closeModal(): void {
    this.revokePreviewUrl();
    this.closed.emit();
  }

  protected async onFileSelected(event: Event): Promise<void> {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    if (!file) {
      return;
    }

    const lowerName = file.name.toLowerCase();
    const isSupportedDoc = /\.(pdf|xlsx|xls|csv|tsv|txt)$/.test(lowerName);
    const isSupportedImage = file.type.startsWith('image/');
    if (!isSupportedDoc && !isSupportedImage) {
      this.errorMessage.set(
        "Formato non supportato. Seleziona un file PDF, Excel (.xlsx/.xls), CSV, TXT o un'immagine."
      );
      input.value = '';
      return;
    }

    this.errorMessage.set(null);
    this.isAnalyzing.set(true);
    this.revokePreviewUrl();

    try {
      const result = await this.importService.parseUploadedFile(file);
      this.previewImageUrl.set(result.previewImageUrl);
      await this.applyParsedDrafts(result.drafts);
      this.infoMessage.set(result.infoMessage);
    } catch (err) {
      this.errorMessage.set(
        err instanceof Error ? err.message : 'Errore nella lettura del file.'
      );
    } finally {
      this.isAnalyzing.set(false);
      input.value = '';
    }
  }

  protected onPasteInput(event: Event): void {
    this.pasteText.set((event.target as HTMLTextAreaElement).value);
  }

  protected resolveCatalogMatch(
    ex: ImportedExerciseDraft
  ): CompactCatalogExercise | null {
    if (!this.catalogService.isLoaded()) {
      return null;
    }
    if (ex.catalogExerciseId) {
      const byId = this.catalogService.getById(ex.catalogExerciseId);
      if (byId) {
        return byId;
      }
    }
    return ex.name.trim()
      ? this.catalogService.matchByName(ex.name)?.exercise ?? null
      : null;
  }

  protected formatCatalogTitle(name: string): string {
    return formatCatalogExerciseTitle(name);
  }

  protected async parsePastedText(): Promise<void> {
    const raw = this.pasteText().trim();
    if (!raw || this.isAnalyzing()) {
      return;
    }

    this.errorMessage.set(null);
    this.isAnalyzing.set(true);

    try {
      const parsed = await this.importService.parseMultiWorkoutWithAi(raw);
      await this.applyParsedDrafts(parsed.drafts);
      this.infoMessage.set(parsed.infoMessage);
      this.showPasteArea.set(false);
    } catch (err) {
      this.errorMessage.set(
        err instanceof Error ? err.message : 'Errore durante analisi del testo.'
      );
    } finally {
      this.isAnalyzing.set(false);
    }
  }

  protected selectActiveDraft(index: number): void {
    this.activeDraftIndex.set(index);
  }

  protected addNewDraft(): void {
    const nextIdx = this.drafts().length + 1;
    const defaultSplits: SplitType[] = ['UPPER', 'LOWER', 'FULL_BODY'];
    const suggestedSplit = defaultSplits[(nextIdx - 1) % defaultSplits.length];
    const newDraft: SelectableWorkoutDraft = {
      localId: `manual_${Date.now()}_${nextIdx}`,
      selected: true,
      name: `Scheda ${nextIdx}`,
      description: '',
      split_type: suggestedSplit,
      exercises: [this.importService.createEmptyExercise(1)],
    };
    this.drafts.update((list) => [...list, newDraft]);
    this.activeDraftIndex.set(this.drafts().length - 1);
  }

  protected removeDraft(localId: string): void {
    if (this.drafts().length <= 1) {
      return;
    }
    this.drafts.update((list) => list.filter((d) => d.localId !== localId));
    this.activeDraftIndex.update((idx) =>
      Math.min(idx, Math.max(0, this.drafts().length - 1))
    );
  }

  protected onNewCategoryInput(event: Event): void {
    this.newCategoryLabel.set((event.target as HTMLInputElement).value);
  }

  protected async createInlineCategory(): Promise<void> {
    const label = this.newCategoryLabel().trim();
    if (!label) {
      return;
    }
    const created = await this.userPreferences.upsertCategory(
      label,
      this.newCategoryColor()
    );
    if (created) {
      this.setSplitType(created.id);
    }
    this.newCategoryLabel.set('');
    this.showNewCategoryForm.set(false);
  }

  protected toggleDraftSelected(localId: string): void {
    this.drafts.update((list) =>
      list.map((d) =>
        d.localId === localId ? { ...d, selected: !d.selected } : d
      )
    );
  }

  protected updateDraftName(event: Event): void {
    const name = (event.target as HTMLInputElement).value;
    this.updateActiveDraft((d) => ({ ...d, name }));
  }

  protected updateDraftDescription(event: Event): void {
    const description = (event.target as HTMLInputElement).value;
    this.updateActiveDraft((d) => ({ ...d, description }));
  }

  protected setSplitType(split: SplitType): void {
    this.updateActiveDraft((d) => ({ ...d, split_type: split }));
  }

  protected addExerciseRow(): void {
    this.updateActiveDraft((d) => ({
      ...d,
      exercises: [
        ...d.exercises,
        this.importService.createEmptyExercise(d.exercises.length + 1),
      ],
    }));
  }

  protected removeExerciseRow(localId: string): void {
    this.updateActiveDraft((d) => ({
      ...d,
      exercises: d.exercises.filter((ex) => ex.localId !== localId),
    }));
  }

  protected updateExerciseField(
    localId: string,
    field: 'name' | 'muscle_group' | 'target_reps',
    event: Event
  ): void {
    const value = (event.target as HTMLInputElement).value;
    this.updateActiveDraft((d) => ({
      ...d,
      exercises: d.exercises.map((ex) => {
        if (ex.localId !== localId) {
          return ex;
        }
        const next: ImportedExerciseDraft = { ...ex, [field]: value };
        if (field === 'name' && (!ex.muscle_group || ex.muscle_group === 'Generale')) {
          next.muscle_group = this.importService.inferMuscleGroup(value);
        }
        return next;
      }),
    }));
  }

  protected updateExerciseNumber(
    localId: string,
    field: 'target_sets' | 'rest_seconds',
    event: Event
  ): void {
    const parsed = Number.parseInt((event.target as HTMLInputElement).value, 10);
    const value = Number.isFinite(parsed) && parsed > 0 ? parsed : 1;
    this.updateActiveDraft((d) => ({
      ...d,
      exercises: d.exercises.map((ex) =>
        ex.localId === localId ? { ...ex, [field]: value } : ex
      ),
    }));
  }

  protected canSplitNameIntoVariants(name: string): boolean {
    return parseExerciseVariants(name).variants.length > 0;
  }

  protected splitExerciseName(localId: string): void {
    this.updateActiveDraft((d) => ({
      ...d,
      exercises: d.exercises.map((ex) => {
        if (ex.localId !== localId) {
          return ex;
        }
        const parsed = parseExerciseVariants(ex.name);
        if (parsed.variants.length === 0) {
          return ex;
        }
        return {
          ...ex,
          name: parsed.primaryName,
          muscle_group:
            !ex.muscle_group || ex.muscle_group === 'Generale'
              ? this.importService.inferMuscleGroup(parsed.primaryName)
              : ex.muscle_group,
          variants: getExerciseVariants(parsed.primaryName, [
            ...ex.variants,
            ...parsed.variants,
          ]),
        };
      }),
    }));
  }

  protected addVariantToExercise(localId: string): void {
    this.updateActiveDraft((d) => ({
      ...d,
      exercises: d.exercises.map((ex) =>
        ex.localId === localId
          ? { ...ex, variants: [...ex.variants, ''] }
          : ex
      ),
    }));
  }

  protected updateVariantInExercise(
    localId: string,
    variantIndex: number,
    event: Event
  ): void {
    const value = (event.target as HTMLInputElement).value;
    this.updateActiveDraft((d) => ({
      ...d,
      exercises: d.exercises.map((ex) => {
        if (ex.localId !== localId) {
          return ex;
        }
        const nextVariants = ex.variants.map((v, i) =>
          i === variantIndex ? value : v
        );
        return { ...ex, variants: nextVariants };
      }),
    }));
  }

  protected removeVariantFromExercise(
    localId: string,
    variantIndex: number
  ): void {
    this.updateActiveDraft((d) => ({
      ...d,
      exercises: d.exercises.map((ex) =>
        ex.localId === localId
          ? { ...ex, variants: ex.variants.filter((_, i) => i !== variantIndex) }
          : ex
      ),
    }));
  }

  protected swapVariantWithPrimary(
    localId: string,
    variantIndex: number
  ): void {
    this.updateActiveDraft((d) => ({
      ...d,
      exercises: d.exercises.map((ex) => {
        if (ex.localId !== localId) {
          return ex;
        }
        const chosen = ex.variants[variantIndex]?.trim();
        if (!chosen) {
          return ex;
        }
        const nextVariants = ex.variants.map((v, i) =>
          i === variantIndex ? ex.name : v
        );
        return {
          ...ex,
          name: chosen,
          variants: nextVariants,
        };
      }),
    }));
  }

  protected async saveWorkout(): Promise<void> {
    if (this.isSaving() || this.isAnalyzing()) {
      return;
    }

    const selectedDrafts = this.drafts().filter((d) => d.selected);
    if (selectedDrafts.length === 0) {
      this.errorMessage.set('Seleziona almeno una scheda da salvare.');
      return;
    }

    this.isSaving.set(true);
    this.errorMessage.set(null);

    try {
      const created = await this.importService.saveImportedWorkouts(
        selectedDrafts,
        {
          replaceCurrentPlan: this.replaceCurrentPlan(),
        }
      );
      this.revokePreviewUrl();
      this.imported.emit(created[0]);
    } catch (err) {
      this.errorMessage.set(
        err instanceof Error
          ? err.message
          : 'Errore durante il salvataggio su Supabase.'
      );
    } finally {
      this.isSaving.set(false);
    }
  }

  private async applyParsedDrafts(
    rawDrafts: ImportedWorkoutDraft[]
  ): Promise<void> {
    await this.userPreferences.loadPreferences();

    const selectable: SelectableWorkoutDraft[] = [];
    for (let idx = 0; idx < rawDrafts.length; idx += 1) {
      const d = rawDrafts[idx];
      let resolvedSplit: SplitType = d.split_type;
      const customLabel = d.suggestedCategoryLabel?.trim();
      if (customLabel) {
        const ensured = await this.userPreferences.ensureCategory(customLabel);
        resolvedSplit = ensured.id;
      }

      selectable.push({
        ...d,
        split_type: resolvedSplit,
        localId: d.localId ?? `sel_${Date.now()}_${idx}`,
        selected: true,
        exercises:
          d.exercises.length > 0
            ? d.exercises.map((ex) => ({ ...ex, variants: ex.variants ?? [] }))
            : [this.importService.createEmptyExercise(1)],
      });
    }

    this.drafts.set(
      selectable.length > 0
        ? selectable
        : [
            {
              localId: `sel_${Date.now()}_0`,
              selected: true,
              name: 'Nuova Scheda',
              description: '',
              split_type: 'UPPER',
              exercises: [this.importService.createEmptyExercise(1)],
            },
          ]
    );
    this.activeDraftIndex.set(0);
  }

  private updateActiveDraft(
    updater: (draft: SelectableWorkoutDraft) => SelectableWorkoutDraft
  ): void {
    const idx = this.activeDraftIndex();
    this.drafts.update((list) =>
      list.map((item, i) => (i === idx ? updater(item) : item))
    );
  }

  private revokePreviewUrl(): void {
    const current = this.previewImageUrl();
    if (current) {
      URL.revokeObjectURL(current);
      this.previewImageUrl.set(null);
    }
  }
}
