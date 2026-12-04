import {
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
  output,
  signal,
} from '@angular/core';
import {
  ActiveSetRow,
  Exercise,
  ExerciseHistorySummary,
} from '../../core/models';

export interface SetFieldChangeEvent {
  localId: string;
  weightKg: number | null;
  reps: number | null;
}

@Component({
  selector: 'app-exercise-card',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section
      class="rounded-2xl border bg-[#1A1D24] p-4 shadow-md accent-transition"
      [style.border-color]="
        allTargetSetsDone()
          ? 'rgba(16, 185, 129, 0.4)'
          : 'rgba(255, 255, 255, 0.08)'
      "
    >
      <!-- Exercise Header -->
      <div class="flex items-start justify-between gap-3">
        <div class="min-w-0">
          <div class="flex flex-wrap items-center gap-2">
            <span
              class="rounded-md border border-white/10 bg-[#222631] px-2 py-0.5 text-[11px] font-semibold uppercase tracking-wide text-zinc-300"
            >
              {{ exercise().muscle_group }}
            </span>

            <span class="text-xs font-medium text-zinc-400 tabular-nums">
              {{ exercise().target_sets }} × {{ exercise().target_reps }} ·
              {{ exercise().rest_seconds }}s rec
            </span>
          </div>

          <h3 class="mt-1.5 text-base font-bold leading-snug text-white">
            {{ exercise().name }}
          </h3>
        </div>

        <!-- Completion Counter Pill -->
        <div
          class="shrink-0 rounded-xl border px-2.5 py-1 text-xs font-bold tabular-nums accent-transition"
          [style.background-color]="
            allTargetSetsDone() ? 'rgba(16, 185, 129, 0.16)' : '#222631'
          "
          [style.border-color]="
            allTargetSetsDone()
              ? 'rgba(16, 185, 129, 0.4)'
              : 'rgba(255, 255, 255, 0.08)'
          "
          [style.color]="allTargetSetsDone() ? '#34D399' : '#D4D4D8'"
        >
          {{ completedWorkingCount() }}/{{ exercise().target_sets }}
        </div>
      </div>

      <!-- Double Progression Badge -->
      @if (history()?.readyToIncreaseWeight) {
        <div
          class="mt-2.5 inline-flex items-center gap-1.5 rounded-xl border border-emerald-500/35 bg-emerald-500/15 px-3 py-1.5 text-xs font-semibold text-emerald-300"
        >
          <svg class="h-4 w-4 shrink-0" viewBox="0 0 20 20" fill="currentColor">
            <path
              fill-rule="evenodd"
              d="M10 17a.75.75 0 0 1-.75-.75V5.612L5.29 9.77a.75.75 0 0 1-1.08-1.04l5.25-5.5a.75.75 0 0 1 1.08 0l5.25 5.5a.75.75 0 1 1-1.08 1.04l-3.96-4.158V16.25A.75.75 0 0 1 10 17Z"
              clip-rule="evenodd"
            />
          </svg>
          <span>Aumenta carico (+2 / +2.5 kg)</span>
        </div>
      }

      <!-- Technical Notes (Toggleable if long, compact preview) -->
      @if (exercise().notes; as notes) {
        <button
          type="button"
          (click)="notesExpanded.set(!notesExpanded())"
          class="mt-2.5 flex w-full items-start gap-2 rounded-xl border border-white/6 bg-[#0F1115]/60 px-3 py-2 text-left text-xs text-zinc-400"
        >
          <svg
            class="mt-0.5 h-3.5 w-3.5 shrink-0 text-zinc-500"
            viewBox="0 0 20 20"
            fill="currentColor"
          >
            <path
              fill-rule="evenodd"
              d="M18 10a8 8 0 1 1-16 0 8 8 0 0 1 16 0Zm-7-4a1 1 0 1 1-2 0 1 1 0 0 1 2 0ZM9 9a.75.75 0 0 0 0 1.5h.253a.25.25 0 0 1 .244.304l-.459 2.066A1.75 1.75 0 0 0 10.747 15H11a.75.75 0 0 0 0-1.5h-.253a.25.25 0 0 1-.244-.304l.459-2.066A1.75 1.75 0 0 0 9.253 9H9Z"
              clip-rule="evenodd"
            />
          </svg>
          <span [class.line-clamp-1]="!notesExpanded()">{{ notes }}</span>
        </button>
      }

      <!-- Table Column Headers -->
      <div
        class="mt-4 grid grid-cols-[44px_64px_1fr_1fr_52px] items-center gap-2 px-1 text-[11px] font-semibold uppercase tracking-wider text-zinc-500"
      >
        <span class="text-center">Set</span>
        <span class="text-center">Prec.</span>
        <span class="text-center">Kg</span>
        <span class="text-center">Reps</span>
        <span class="text-center">Fatto</span>
      </div>

      <!-- Set Rows -->
      <div class="mt-2 flex flex-col gap-2">
        @for (row of sets(); track row.localId) {
          <div
            class="grid grid-cols-[44px_64px_1fr_1fr_52px] items-center gap-2 rounded-xl border px-1 py-1 accent-transition"
            [style.background-color]="
              row.completed ? 'rgba(16, 185, 129, 0.08)' : '#12151B'
            "
            [style.border-color]="
              row.completed
                ? 'rgba(16, 185, 129, 0.35)'
                : 'rgba(255, 255, 255, 0.06)'
            "
          >
            <!-- Set Number / Warmup Toggle -->
            <button
              type="button"
              (click)="warmupToggled.emit(row.localId)"
              title="Tocca per segnare riscaldamento"
              class="flex min-h-[48px] items-center justify-center rounded-lg text-xs font-bold tabular-nums active:scale-95"
              [class.text-amber-400]="row.isWarmup"
              [class.bg-amber-500/10]="row.isWarmup"
              [class.text-zinc-300]="!row.isWarmup"
            >
              @if (row.isWarmup) {
                W
              } @else {
                {{ row.setNumber }}
              }
            </button>

            <!-- Previous Session Reference -->
            <div class="text-center text-xs font-medium text-zinc-400 tabular-nums">
              @if (row.previousWeightKg !== null && row.previousReps !== null) {
                <span>{{ row.previousWeightKg }}×{{ row.previousReps }}</span>
              } @else {
                <span class="text-zinc-600">—</span>
              }
            </div>

            <!-- Weight Input -->
            <input
              type="number"
              inputmode="decimal"
              step="0.5"
              min="0"
              placeholder="0"
              aria-label="Peso in kg"
              [value]="row.weightKg ?? ''"
              (input)="onWeightInput(row, $event)"
              class="min-h-[48px] w-full rounded-xl border border-white/10 bg-[#1A1D24] px-2 text-center text-base font-bold text-white tabular-nums outline-none focus:border-cyan-400/70"
            />

            <!-- Reps Input -->
            <input
              type="number"
              inputmode="numeric"
              min="0"
              placeholder="0"
              aria-label="Ripetizioni"
              [value]="row.reps ?? ''"
              (input)="onRepsInput(row, $event)"
              class="min-h-[48px] w-full rounded-xl border border-white/10 bg-[#1A1D24] px-2 text-center text-base font-bold text-white tabular-nums outline-none focus:border-cyan-400/70"
            />

            <!-- Check / Complete Button -->
            <button
              type="button"
              (click)="setToggled.emit(row.localId)"
              [attr.aria-pressed]="row.completed"
              [attr.aria-label]="
                row.completed ? 'Serie completata' : 'Segna serie completata'
              "
              class="relative flex min-h-[48px] min-w-[48px] items-center justify-center rounded-xl border transition-all duration-150 active:scale-90"
              [style.background-color]="row.completed ? '#10B981' : '#222631'"
              [style.border-color]="
                row.completed ? '#10B981' : 'rgba(255, 255, 255, 0.1)'
              "
              [style.color]="row.completed ? '#0F1115' : '#9CA3AF'"
            >
              <svg
                class="h-5 w-5"
                viewBox="0 0 20 20"
                fill="currentColor"
              >
                <path
                  fill-rule="evenodd"
                  d="M16.704 4.153a.75.75 0 0 1 .143 1.052l-8 10.5a.75.75 0 0 1-1.127.075l-4.5-4.5a.75.75 0 0 1 1.06-1.06l3.894 3.893 7.48-9.817a.75.75 0 0 1 1.05-.143Z"
                  clip-rule="evenodd"
                />
              </svg>

              @if (row.syncStatus === 'pending') {
                <span
                  title="In attesa di sincronizzazione"
                  class="absolute top-1 right-1 h-2 w-2 rounded-full bg-amber-400"
                ></span>
              }
            </button>
          </div>
        }
      </div>

      <!-- Footer: Quick Add Set -->
      <div class="mt-3 flex items-center justify-between gap-2">
        <button
          type="button"
          (click)="setAdded.emit(exercise().id)"
          class="flex min-h-[44px] flex-1 items-center justify-center gap-1.5 rounded-xl border border-dashed border-white/15 bg-white/[0.02] text-xs font-semibold text-zinc-300 active:scale-[0.98]"
        >
          <svg class="h-4 w-4" viewBox="0 0 20 20" fill="currentColor">
            <path
              d="M10.75 4.75a.75.75 0 0 0-1.5 0v4.5h-4.5a.75.75 0 0 0 0 1.5h4.5v4.5a.75.75 0 0 0 1.5 0v-4.5h4.5a.75.75 0 0 0 0-1.5h-4.5v-4.5Z"
            />
          </svg>
          <span>Aggiungi serie</span>
        </button>

        @if (canRemoveExtraSet()) {
          <button
            type="button"
            (click)="lastSetRemoved.emit(exercise().id)"
            aria-label="Rimuovi ultima serie"
            class="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl border border-white/10 bg-[#222631] px-3 text-xs font-semibold text-zinc-400 active:scale-95"
          >
            −
          </button>
        }
      </div>
    </section>
  `,
})
export class ExerciseCardComponent {
  readonly exercise = input.required<Exercise>();
  readonly sets = input.required<ActiveSetRow[]>();
  readonly history = input<ExerciseHistorySummary | undefined>(undefined);

  readonly fieldChanged = output<SetFieldChangeEvent>();
  readonly setToggled = output<string>();
  readonly warmupToggled = output<string>();
  readonly setAdded = output<string>();
  readonly lastSetRemoved = output<string>();

  protected readonly notesExpanded = signal(false);

  protected readonly completedWorkingCount = computed(
    () => this.sets().filter((s) => s.completed && !s.isWarmup).length
  );

  protected readonly allTargetSetsDone = computed(
    () => this.completedWorkingCount() >= this.exercise().target_sets
  );

  protected readonly canRemoveExtraSet = computed(() => {
    const rows = this.sets();
    return rows.length > 1 && !rows[rows.length - 1].completed;
  });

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
}
