import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  inject,
  output,
  signal,
} from '@angular/core';
import { SPLIT_META, SplitType, Workout } from '../../core/models';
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
      class="fixed inset-0 z-50 flex items-end justify-center bg-black/80 p-2.5 backdrop-blur-md sm:items-center"
    >
      <div
        class="hud-card relative flex max-h-[92dvh] w-full max-w-lg flex-col overflow-hidden rounded-[28px] bg-[#090D16]/95"
      >
        <div
          aria-hidden="true"
          class="hud-scanlines pointer-events-none absolute inset-0 opacity-40"
        ></div>

        <!-- Modal Header -->
        <div
          class="relative flex items-center justify-between gap-3 border-b border-white/10 px-5 py-4"
        >
          <div>
            <span
              class="font-mono text-[10px] font-black uppercase tracking-widest text-cyan-300"
            >
              Smart Import // Parser
            </span>
            <h2 class="mt-0.5 text-lg font-black tracking-tight text-white">
              Nuova Scheda da File / Foto
            </h2>
          </div>

          <button
            type="button"
            (click)="closeModal()"
            aria-label="Chiudi modale"
            class="glass-pill spring-interact flex min-h-[44px] min-w-[44px] items-center justify-center rounded-2xl text-zinc-300 active:scale-[0.93]"
          >
            <svg class="h-5 w-5" viewBox="0 0 20 20" fill="currentColor">
              <path
                d="M6.28 5.22a.75.75 0 0 0-1.06 1.06L8.94 10l-3.72 3.72a.75.75 0 1 0 1.06 1.06L10 11.06l3.72 3.72a.75.75 0 1 0 1.06-1.06L11.06 10l3.72-3.72a.75.75 0 0 0-1.06-1.06L10 8.94 6.28 5.22Z"
              />
            </svg>
          </button>
        </div>

        <!-- Scrollable Body -->
        <div class="relative flex-1 overflow-y-auto px-5 py-4">
          <!-- Upload Buttons (PDF / Excel / CSV + Camera / Photo) -->
          <div class="grid grid-cols-2 gap-2.5">
            <label
              class="spring-interact flex min-h-[54px] cursor-pointer items-center justify-center gap-2 rounded-2xl border border-cyan-400/35 bg-cyan-500/12 px-3 text-center text-xs font-extrabold text-cyan-200 active:scale-[0.93]"
            >
              <svg class="h-4 w-4 shrink-0" viewBox="0 0 20 20" fill="currentColor">
                <path
                  d="M9.25 13.25a.75.75 0 0 0 1.5 0V4.636l2.955 3.129a.75.75 0 0 0 1.09-1.03l-4.25-4.5a.75.75 0 0 0-1.09 0l-4.25 4.5a.75.75 0 1 0 1.09 1.03L9.25 4.636v8.614Z"
                />
                <path
                  d="M3.5 12.75a.75.75 0 0 0-1.5 0v2.5A2.75 2.75 0 0 0 4.75 18h10.5A2.75 2.75 0 0 0 18 15.25v-2.5a.75.75 0 0 0-1.5 0v2.5c0 .69-.56 1.25-1.25 1.25H4.75c-.69 0-1.25-.56-1.25-1.25v-2.5Z"
                />
              </svg>
              <span>PDF / Excel / CSV</span>
              <input
                type="file"
                accept=".pdf,.csv,.tsv,.txt,.xlsx,.xls"
                (change)="onFileSelected($event)"
                class="hidden"
              />
            </label>

            <label
              class="spring-interact flex min-h-[54px] cursor-pointer items-center justify-center gap-2 rounded-2xl border border-amber-400/35 bg-amber-500/12 px-3 text-center text-xs font-extrabold text-amber-200 active:scale-[0.93]"
            >
              <svg class="h-4 w-4 shrink-0" viewBox="0 0 20 20" fill="currentColor">
                <path
                  fill-rule="evenodd"
                  d="M1 8a2 2 0 0 1 2-2h.93a2 2 0 0 0 1.664-.89l.812-1.22A2 2 0 0 1 8.07 3h3.86a2 2 0 0 1 1.664.89l.812 1.22A2 2 0 0 0 16.07 6H17a2 2 0 0 1 2 2v7a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8Zm13.5 3a4.5 4.5 0 1 1-9 0 4.5 4.5 0 0 1 9 0ZM10 14a3 3 0 1 0 0-6 3 3 0 0 0 0 6Z"
                  clip-rule="evenodd"
                />
              </svg>
              <span>Foto Scheda</span>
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
              class="font-mono text-[11px] font-bold uppercase tracking-wider text-cyan-300/85 underline-offset-4 hover:underline"
            >
              {{ showPasteArea() ? '− Nascondi incolla testo' : '+ Oppure incolla testo scheda' }}
            </button>

            @if (showPasteArea()) {
              <div class="mt-2 rounded-2xl border border-white/10 bg-white/[0.03] p-3">
                <textarea
                  rows="3"
                  [value]="pasteText()"
                  (input)="onPasteInput($event)"
                  placeholder="Es:&#10;Panca Inclinata Multipower 4x8-10 120s&#10;Lat Machine Avanti 4x8-12 90s"
                  class="w-full rounded-xl border border-white/10 bg-black/35 p-2.5 text-xs text-white placeholder-zinc-500 outline-none focus:border-cyan-400/60"
                ></textarea>
                <button
                  type="button"
                  (click)="parsePastedText()"
                  class="spring-interact mt-2 min-h-[44px] w-full rounded-xl border border-cyan-400/35 bg-cyan-500/20 text-xs font-black uppercase tracking-wider text-cyan-200 active:scale-[0.93]"
                >
                  Analizza Testo
                </button>
              </div>
            }
          </div>

          <!-- Info Message -->
          @if (infoMessage(); as info) {
            <div
              class="mt-3 rounded-2xl border border-cyan-400/30 bg-cyan-500/10 px-3.5 py-2.5 text-xs leading-relaxed text-cyan-100"
            >
              {{ info }}
            </div>
          }

          <!-- Uploaded Photo Reference Preview -->
          @if (previewImageUrl(); as imgUrl) {
            <div
              class="mt-3 overflow-hidden rounded-2xl border border-white/12 bg-black/40"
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
              <label class="block font-mono text-[10px] font-bold uppercase tracking-wider text-zinc-400">
                Nome Scheda
              </label>
              <input
                type="text"
                [value]="draft().name"
                (input)="updateDraftName($event)"
                placeholder="Es. Upper Body A"
                class="mt-1 min-h-[46px] w-full rounded-xl border border-white/12 bg-white/[0.04] px-3 text-sm font-bold text-white outline-none focus:border-cyan-400/70"
              />
            </div>

            <!-- Split Selector Pills -->
            <div>
              <span class="block font-mono text-[10px] font-bold uppercase tracking-wider text-zinc-400">
                Split Rotazione
              </span>
              <div class="mt-1.5 grid grid-cols-3 gap-2">
                @for (split of splitOptions; track split) {
                  @let selected = draft().split_type === split;
                  <button
                    type="button"
                    [attr.data-split]="split"
                    (click)="setSplitType(split)"
                    class="spring-interact min-h-[44px] rounded-xl border font-mono text-[11px] font-black uppercase tracking-wider active:scale-[0.93]"
                    [style.background-color]="
                      selected ? 'var(--accent)' : 'rgba(255,255,255,0.04)'
                    "
                    [style.border-color]="
                      selected ? 'transparent' : 'var(--accent-border)'
                    "
                    [style.color]="
                      selected ? 'var(--accent-contrast)' : 'var(--accent)'
                    "
                  >
                    {{ splitLabel(split) }}
                  </button>
                }
              </div>
            </div>

            <div>
              <label class="block font-mono text-[10px] font-bold uppercase tracking-wider text-zinc-400">
                Descrizione (opzionale)
              </label>
              <input
                type="text"
                [value]="draft().description"
                (input)="updateDraftDescription($event)"
                placeholder="Es. Focus petto e dorso"
                class="mt-1 min-h-[44px] w-full rounded-xl border border-white/12 bg-white/[0.04] px-3 text-xs font-medium text-zinc-200 outline-none focus:border-cyan-400/70"
              />
            </div>
          </div>

          <!-- Parsed / Editable Exercises -->
          <div class="mt-5">
            <div class="mb-2 flex items-center justify-between">
              <span class="font-mono text-[10px] font-black uppercase tracking-widest text-zinc-400">
                Esercizi ({{ draft().exercises.length }})
              </span>
              <button
                type="button"
                (click)="addExerciseRow()"
                class="spring-interact rounded-xl border border-emerald-400/35 bg-emerald-500/15 px-3 py-1.5 font-mono text-[10px] font-black uppercase tracking-wider text-emerald-300 active:scale-[0.93]"
              >
                + Aggiungi
              </button>
            </div>

            <div class="flex flex-col gap-2.5">
              @for (ex of draft().exercises; track ex.localId; let idx = $index) {
                <div
                  class="rounded-2xl border border-white/10 bg-white/[0.03] p-3"
                >
                  <div class="flex items-center gap-2">
                    <span class="font-mono text-[11px] font-black text-zinc-500 tabular-nums">
                      #{{ idx + 1 }}
                    </span>
                    <input
                      type="text"
                      [value]="ex.name"
                      (input)="updateExerciseField(ex.localId, 'name', $event)"
                      placeholder="Nome esercizio"
                      class="min-h-[42px] flex-1 rounded-xl border border-white/10 bg-black/30 px-2.5 text-xs font-bold text-white outline-none focus:border-cyan-400/60"
                    />
                    @if (draft().exercises.length > 1) {
                      <button
                        type="button"
                        (click)="removeExerciseRow(ex.localId)"
                        aria-label="Elimina esercizio"
                        class="spring-interact flex min-h-[42px] min-w-[42px] items-center justify-center rounded-xl border border-rose-500/30 bg-rose-500/10 text-xs font-bold text-rose-300 active:scale-[0.93]"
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
                      class="col-span-2 min-h-[40px] rounded-xl border border-white/10 bg-black/30 px-2 text-[11px] font-semibold text-zinc-200 outline-none focus:border-cyan-400/60"
                    />
                    <input
                      type="number"
                      inputmode="numeric"
                      min="1"
                      [value]="ex.target_sets"
                      (input)="updateExerciseNumber(ex.localId, 'target_sets', $event)"
                      placeholder="Serie"
                      class="min-h-[40px] rounded-xl border border-white/10 bg-black/30 px-2 text-center text-xs font-bold text-white tabular-nums outline-none focus:border-cyan-400/60"
                    />
                    <input
                      type="text"
                      [value]="ex.target_reps"
                      (input)="updateExerciseField(ex.localId, 'target_reps', $event)"
                      placeholder="Reps"
                      class="min-h-[40px] rounded-xl border border-white/10 bg-black/30 px-2 text-center text-xs font-bold text-white tabular-nums outline-none focus:border-cyan-400/60"
                    />
                  </div>
                </div>
              }
            </div>
          </div>

          @if (errorMessage(); as err) {
            <div
              class="mt-3 rounded-2xl border border-rose-500/40 bg-rose-500/12 px-3.5 py-2.5 text-xs font-semibold text-rose-200"
            >
              {{ err }}
            </div>
          }
        </div>

        <!-- Modal Footer -->
        <div
          class="relative flex gap-2 border-t border-white/10 bg-[#070B12]/90 px-5 py-4"
        >
          <button
            type="button"
            (click)="closeModal()"
            class="glass-pill spring-interact min-h-[50px] rounded-2xl px-4 text-xs font-bold uppercase tracking-wider text-zinc-300 active:scale-[0.93]"
          >
            Annulla
          </button>

          <button
            type="button"
            [disabled]="isSaving()"
            (click)="saveWorkout()"
            class="spring-interact min-h-[50px] flex-1 rounded-2xl bg-gradient-to-r from-emerald-400 to-cyan-400 px-4 text-xs font-black uppercase tracking-wider text-[#05070D] shadow-[0_12px_26px_-6px_rgba(16,185,129,0.65)] active:scale-[0.93] disabled:opacity-60"
          >
            @if (isSaving()) {
              Salvataggio...
            } @else {
              Salva Scheda su Supabase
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

  readonly closed = output<void>();
  readonly imported = output<Workout>();

  protected readonly splitOptions: SplitType[] = ['UPPER', 'LOWER', 'FULL_BODY'];
  protected readonly showPasteArea = signal(false);
  protected readonly pasteText = signal('');
  protected readonly infoMessage = signal<string | null>(null);
  protected readonly errorMessage = signal<string | null>(null);
  protected readonly previewImageUrl = signal<string | null>(null);
  protected readonly isSaving = signal(false);

  protected readonly draft = signal<ImportedWorkoutDraft>({
    name: 'Nuova Scheda',
    description: '',
    split_type: 'UPPER',
    exercises: [this.importService.createEmptyExercise(1)],
  });

  constructor() {
    this.destroyRef.onDestroy(() => this.revokePreviewUrl());
  }

  protected splitLabel(split: SplitType): string {
    return SPLIT_META[split].shortLabel;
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
      const created = await this.importService.saveImportedWorkout(this.draft());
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
