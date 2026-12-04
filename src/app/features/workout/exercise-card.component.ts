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
      class="hud-card spring-interact overflow-hidden rounded-[26px] p-4"
      [style.border-color]="
        allTargetSetsDone()
          ? 'rgba(16, 185, 129, 0.58)'
          : 'rgba(255, 255, 255, 0.11)'
      "
      [style.box-shadow]="
        allTargetSetsDone()
          ? 'inset 0 1px 0 0 rgba(255, 255, 255, 0.22), 0 0 0 1px rgba(6, 182, 212, 0.25), 0 18px 44px -12px rgba(16, 185, 129, 0.45)'
          : 'inset 0 1px 0 0 rgba(255, 255, 255, 0.18), 0 18px 42px -16px rgba(0, 0, 0, 0.8)'
      "
    >
      <!-- Directional Top Spotlight -->
      <div
        aria-hidden="true"
        class="pointer-events-none absolute inset-0"
        [style.background]="
          allTargetSetsDone()
            ? 'radial-gradient(110% 60% at 50% 0%, rgba(16, 185, 129, 0.22) 0%, transparent 65%)'
            : 'radial-gradient(110% 60% at 50% 0%, var(--accent-soft) 0%, transparent 65%)'
        "
      ></div>

      <!-- Cyber Corner Tick -->
      <span
        aria-hidden="true"
        class="pointer-events-none absolute top-2.5 left-2.5 h-2 w-2 border-t border-l opacity-50"
        [style.border-color]="allTargetSetsDone() ? '#34D399' : 'var(--accent)'"
      ></span>

      <!-- Exercise Header -->
      <div class="relative flex items-start justify-between gap-3">
        <div class="min-w-0">
          <div class="flex flex-wrap items-center gap-2">
            <span
              class="rounded-lg border border-white/12 bg-white/[0.06] px-2 py-0.5 font-mono text-[10px] font-bold uppercase tracking-wider text-cyan-200 backdrop-blur-md"
            >
              {{ exercise().muscle_group }}
            </span>

            <span
              class="font-mono text-[11px] font-semibold text-zinc-400 tabular-nums"
            >
              {{ exercise().target_sets }}×{{ exercise().target_reps }} ·
              {{ exercise().rest_seconds }}S
            </span>
          </div>

          <h3
            class="mt-1.5 text-base font-black leading-snug tracking-tight text-white"
          >
            {{ exercise().name }}
          </h3>
        </div>

        <!-- Completion Counter Pill -->
        <div
          class="shrink-0 rounded-xl border px-2.5 py-1 font-mono text-xs font-black tabular-nums accent-transition"
          [style.background-color]="
            allTargetSetsDone()
              ? 'rgba(16, 185, 129, 0.2)'
              : 'rgba(255, 255, 255, 0.05)'
          "
          [style.border-color]="
            allTargetSetsDone()
              ? 'rgba(52, 211, 153, 0.55)'
              : 'rgba(255, 255, 255, 0.12)'
          "
          [style.color]="allTargetSetsDone() ? '#6EE7B7' : '#E4E4E7'"
        >
          {{ completedWorkingCount() }}/{{ exercise().target_sets }}
        </div>
      </div>

      <!-- Level Up / Double Progression Neon Badge -->
      @if (history()?.readyToIncreaseWeight) {
        <div
          class="levelup-badge relative mt-2.5 inline-flex items-center gap-1.5 rounded-xl border bg-gradient-to-r from-emerald-500/20 via-cyan-500/15 to-emerald-500/20 px-3 py-1.5 font-mono text-[11px] font-black uppercase tracking-wider text-emerald-300"
        >
          <svg
            class="h-4 w-4 shrink-0 text-cyan-300 drop-shadow-[0_0_6px_#22D3EE]"
            viewBox="0 0 20 20"
            fill="currentColor"
          >
            <path
              fill-rule="evenodd"
              d="M10 17a.75.75 0 0 1-.75-.75V5.612L5.29 9.77a.75.75 0 0 1-1.08-1.04l5.25-5.5a.75.75 0 0 1 1.08 0l5.25 5.5a.75.75 0 1 1-1.08 1.04l-3.96-4.158V16.25A.75.75 0 0 1 10 17Z"
              clip-rule="evenodd"
            />
          </svg>
          <span>LVL UP · +2 / +2.5 KG</span>
        </div>
      }

      <!-- Technical Notes -->
      @if (exercise().notes; as notes) {
        <button
          type="button"
          (click)="notesExpanded.set(!notesExpanded())"
          class="spring-interact relative mt-2.5 flex w-full items-start gap-2 rounded-2xl border border-white/10 bg-black/30 px-3 py-2 text-left text-xs text-zinc-300/85 active:scale-[0.93]"
        >
          <svg
            class="mt-0.5 h-3.5 w-3.5 shrink-0 text-cyan-400/80"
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
        class="relative mt-4 grid grid-cols-[44px_62px_1fr_1fr_52px] items-center gap-2 px-1 font-mono text-[10px] font-bold uppercase tracking-widest text-zinc-500"
      >
        <span class="text-center">Set</span>
        <span class="text-center">Prec.</span>
        <span class="text-center">Kg</span>
        <span class="text-center">Reps</span>
        <span class="text-center">Hit</span>
      </div>

      <!-- Power-Up Set Rows -->
      <div class="relative mt-2 flex flex-col gap-2">
        @for (row of sets(); track row.localId) {
          <div
            class="relative grid grid-cols-[44px_62px_1fr_1fr_52px] items-center gap-2 overflow-hidden rounded-2xl border px-1.5 py-1.5 accent-transition"
            [class.arcade-row-flash]="row.completed"
            [style.background-color]="
              row.completed
                ? 'rgba(16, 185, 129, 0.13)'
                : 'rgba(255, 255, 255, 0.03)'
            "
            [style.border-color]="
              row.completed
                ? 'rgba(52, 211, 153, 0.48)'
                : 'rgba(255, 255, 255, 0.09)'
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
              class="spring-interact relative flex min-h-[48px] items-center justify-center rounded-xl font-mono text-xs font-black tabular-nums active:scale-[0.93]"
              [class.text-amber-300]="row.isWarmup"
              [class.bg-amber-500/20]="row.isWarmup"
              [class.text-zinc-300]="!row.isWarmup"
            >
              @if (row.isWarmup) {
                W
              } @else {
                {{ row.setNumber }}
              }
            </button>

            <!-- Previous Session Reference -->
            <div
              class="relative text-center text-xs font-semibold text-zinc-400 tabular-nums"
            >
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
              class="relative min-h-[48px] w-full rounded-xl border border-white/12 bg-white/[0.04] px-2 text-center text-base font-black text-white tabular-nums backdrop-blur-md outline-none transition-[border-color,box-shadow] duration-200 focus:border-[var(--accent)] focus:shadow-[0_0_16px_-2px_var(--accent-glow)]"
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
              class="relative min-h-[48px] w-full rounded-xl border border-white/12 bg-white/[0.04] px-2 text-center text-base font-black text-white tabular-nums backdrop-blur-md outline-none transition-[border-color,box-shadow] duration-200 focus:border-[var(--accent)] focus:shadow-[0_0_16px_-2px_var(--accent-glow)]"
            />

            <!-- Power-Up Check Button with Glowing SVG Stroke -->
            <button
              type="button"
              (click)="setToggled.emit(row.localId)"
              [attr.aria-pressed]="row.completed"
              [attr.aria-label]="
                row.completed ? 'Serie completata' : 'Segna serie completata'
              "
              class="spring-interact relative flex min-h-[48px] min-w-[48px] items-center justify-center rounded-xl border active:scale-[0.93]"
              [style.background]="
                row.completed
                  ? 'linear-gradient(135deg, #10B981, #06B6D4)'
                  : 'rgba(255, 255, 255, 0.05)'
              "
              [style.border-color]="
                row.completed ? '#6EE7B7' : 'rgba(255, 255, 255, 0.14)'
              "
              [style.box-shadow]="
                row.completed
                  ? '0 0 24px 0 rgba(16, 185, 129, 0.75), 0 0 12px rgba(6, 182, 212, 0.55)'
                  : 'inset 0 1px 0 0 rgba(255, 255, 255, 0.12)'
              "
            >
              @if (row.completed) {
                <svg
                  class="check-stroke-glow h-5 w-5 text-[#05070D]"
                  viewBox="0 0 20 20"
                  fill="none"
                  stroke="currentColor"
                  stroke-width="2.8"
                  stroke-linecap="round"
                  stroke-linejoin="round"
                >
                  <path
                    class="check-stroke-animate"
                    d="M4.5 10.5l3.5 3.5L15.5 6.5"
                  />
                </svg>
              } @else {
                <svg
                  class="h-5 w-5 text-zinc-400"
                  viewBox="0 0 20 20"
                  fill="none"
                  stroke="currentColor"
                  stroke-width="2"
                  stroke-linecap="round"
                  stroke-linejoin="round"
                >
                  <path d="M4.5 10.5l3.5 3.5L15.5 6.5" />
                </svg>
              }

              @if (row.syncStatus === 'pending') {
                <span
                  title="In attesa di sincronizzazione"
                  class="absolute top-1 right-1 h-2 w-2 rounded-full bg-amber-400 shadow-[0_0_8px_#F59E0B]"
                ></span>
              }
            </button>
          </div>
        }
      </div>

      <!-- Footer: Quick Add / Remove Set -->
      <div class="relative mt-3 flex items-center justify-between gap-2">
        <button
          type="button"
          (click)="setAdded.emit(exercise().id)"
          class="spring-interact flex min-h-[44px] flex-1 items-center justify-center gap-1.5 rounded-2xl border border-dashed border-white/18 bg-white/[0.03] font-mono text-xs font-bold uppercase tracking-wider text-zinc-200 active:scale-[0.93]"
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
            class="spring-interact flex min-h-[44px] min-w-[44px] items-center justify-center rounded-2xl border border-white/12 bg-white/[0.05] px-3 text-sm font-black text-zinc-300 active:scale-[0.93]"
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
