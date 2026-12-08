import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  inject,
  output,
  signal,
} from '@angular/core';
import { SplitType, Workout } from '../../core/models';
import { UserPreferencesService } from '../../core/services/user-preferences.service';
import { I18nService } from '../shared/i18n.service';
import {
  ImportedExerciseDraft,
  ImportedWorkoutDraft,
  PlanImportService,
} from './plan-import.service';

@Component({
  selector: 'app-smart-import-modal',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div
      class="fixed inset-0 z-50 flex items-end justify-center bg-black/80 p-3 backdrop-blur-md sm:items-center"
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
                accept=".pdf,.csv,.tsv,.txt,.xlsx,.xls"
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
                (change)="onFileSelected($event)"
                class="hidden"
              />
            </label>
          </div>

          <!-- Quick Paste Parser -->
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
                  rows="3"
                  [value]="pasteText()"
                  (input)="onPasteInput($event)"
                  placeholder="Es:&#10;Panca Inclinata Multipower 4x8-10 120s&#10;Lat Machine Avanti 4x8-12 90s"
                  class="w-full rounded-sm border border-outline-variant bg-surface-container p-2.5 font-body text-[12px] text-on-surface placeholder-outline outline-none focus:border-primary"
                ></textarea>
                <button
                  type="button"
                  (click)="parsePastedText()"
                  class="spring-interact mt-2 min-h-12 w-full rounded-sm border border-primary/50 bg-primary-container font-label text-[12px] font-bold tracking-wider text-on-primary-container uppercase"
                >
                  {{ i18n.t('import.analyzeText') }}
                </button>
              </div>
            }
          </div>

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

          <!-- Workout Metadata Form -->
          <div class="mt-4 space-y-3">
            <div>
              <label class="block font-mono text-[11px] font-semibold tracking-wider text-on-surface-variant uppercase">
                {{ i18n.t('import.planName') }}
              </label>
              <input
                type="text"
                [value]="draft().name"
                (input)="updateDraftName($event)"
                placeholder="Es. Upper Body A"
                class="mt-1 min-h-12 w-full rounded-sm border border-outline-variant bg-surface-container-low px-3 font-headline text-[14px] font-bold text-on-surface outline-none focus:border-primary"
              />
            </div>

            <!-- Split Selector Pills (Built-in + Custom Categories) -->
            <div>
              <span class="block font-mono text-[11px] font-semibold tracking-wider text-on-surface-variant uppercase">
                {{ i18n.t('import.split') }}
              </span>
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

          <!-- Parsed / Editable Exercises -->
          <div class="mt-5">
            <div class="mb-2 flex items-center justify-between">
              <span class="font-mono text-[11px] font-semibold tracking-wider text-on-surface-variant uppercase">
                {{ i18n.t('import.exercises') }} ({{ draft().exercises.length }})
              </span>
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
            [disabled]="isSaving()"
            (click)="saveWorkout()"
            class="spring-interact min-h-12 flex-1 rounded-sm bg-primary px-4 font-label text-[12px] font-bold tracking-wider text-on-primary uppercase shadow-[0_0_20px_rgba(6,182,212,0.35)] disabled:opacity-60"
          >
            @if (isSaving()) {
              {{ i18n.t('import.saving') }}
            } @else {
              {{ i18n.t('import.saveCartridge') }}
            }
          </button>
        </div>
      </div>
    </div>
  `,
})
export class SmartImportModalComponent {
  private readonly importService = inject(PlanImportService);
  private readonly destroyRef = inject(DestroyRef);
  protected readonly userPreferences = inject(UserPreferencesService);
  protected readonly i18n = inject(I18nService);

  readonly closed = output<void>();
  readonly imported = output<Workout>();

  protected readonly showPasteArea = signal(false);
  protected readonly pasteText = signal('');
  protected readonly infoMessage = signal<string | null>(null);
  protected readonly errorMessage = signal<string | null>(null);
  protected readonly previewImageUrl = signal<string | null>(null);
  protected readonly isSaving = signal(false);
  protected readonly replaceCurrentPlan = signal(true);

  protected readonly draft = signal<ImportedWorkoutDraft>({
    name: 'Nuova Scheda',
    description: '',
    split_type: 'UPPER',
    exercises: [this.importService.createEmptyExercise(1)],
  });

  constructor() {
    this.destroyRef.onDestroy(() => this.revokePreviewUrl());
    void this.userPreferences.loadPreferences();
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

    this.errorMessage.set(null);
    this.revokePreviewUrl();

    try {
      const result = await this.importService.parseUploadedFile(file);
      this.previewImageUrl.set(result.previewImageUrl);
      this.draft.set(result.draft);
      this.infoMessage.set(result.infoMessage);
    } catch (err) {
      this.errorMessage.set(
        err instanceof Error ? err.message : 'Errore nella lettura del file.'
      );
    } finally {
      input.value = '';
    }
  }

  protected onPasteInput(event: Event): void {
    this.pasteText.set((event.target as HTMLTextAreaElement).value);
  }

  protected parsePastedText(): void {
    const raw = this.pasteText().trim();
    if (!raw) {
      return;
    }

    this.errorMessage.set(null);
    const parsed = this.importService.parseTextOrCsv(raw);
    this.draft.set({
      ...parsed,
      exercises:
        parsed.exercises.length > 0
          ? parsed.exercises
          : [this.importService.createEmptyExercise(1)],
    });
    this.infoMessage.set(
      parsed.exercises.length > 0
        ? `Estratti ${parsed.exercises.length} esercizi dal testo incollato.`
        : 'Nessuna riga riconosciuta: verifica il formato (es. "Panca Piana 4x8-10 120s").'
    );
    this.showPasteArea.set(false);
  }

  protected updateDraftName(event: Event): void {
    const name = (event.target as HTMLInputElement).value;
    this.draft.update((d) => ({ ...d, name }));
  }

  protected updateDraftDescription(event: Event): void {
    const description = (event.target as HTMLInputElement).value;
    this.draft.update((d) => ({ ...d, description }));
  }

  protected setSplitType(split: SplitType): void {
    this.draft.update((d) => ({ ...d, split_type: split }));
  }

  protected addExerciseRow(): void {
    this.draft.update((d) => ({
      ...d,
      exercises: [
        ...d.exercises,
        this.importService.createEmptyExercise(d.exercises.length + 1),
      ],
    }));
  }

  protected removeExerciseRow(localId: string): void {
    this.draft.update((d) => ({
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
    this.draft.update((d) => ({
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
    this.draft.update((d) => ({
      ...d,
      exercises: d.exercises.map((ex) =>
        ex.localId === localId ? { ...ex, [field]: value } : ex
      ),
    }));
  }

  protected async saveWorkout(): Promise<void> {
    if (this.isSaving()) {
      return;
    }

    this.isSaving.set(true);
    this.errorMessage.set(null);

    try {
      const created = await this.importService.saveImportedWorkout(this.draft(), {
        replaceCurrentPlan: this.replaceCurrentPlan(),
      });
      this.revokePreviewUrl();
      this.imported.emit(created);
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

  private revokePreviewUrl(): void {
    const current = this.previewImageUrl();
    if (current) {
      URL.revokeObjectURL(current);
      this.previewImageUrl.set(null);
    }
  }
}
