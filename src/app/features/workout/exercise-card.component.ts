import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  output,
  signal,
} from '@angular/core';
import {
  ActiveSetRow,
  Exercise,
  ExerciseHistorySummary,
  formatRestTime,
} from '../../core/models';
import { I18nService } from '../shared/i18n.service';

export interface SetFieldChangeEvent {
  localId: string;
  weightKg: number | null;
  reps: number | null;
}

@Component({
  selector: 'app-exercise-card',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <article
      class="w-full rounded-md border bg-surface-container/80 p-4 shadow-[0_12px_32px_rgba(0,0,0,0.55)] backdrop-blur-md transition-colors duration-200"
      [class]="
        allTargetSetsDone()
          ? 'border-tertiary/60 border-t-tertiary'
          : waveIndex() % 2 === 0
            ? 'border-outline-variant/80 border-t-accent-magenta/60'
            : 'border-outline-variant/80 border-t-primary/60'
      "
    >
      <!-- Exercise Header -->
      <header class="flex items-start justify-between gap-3">
        <div class="flex min-w-0 flex-col gap-1">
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
            {{ exercise().name }}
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

      <!-- Technical Notes -->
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
        @for (row of sets(); track row.localId) {
          <div
            class="relative grid grid-cols-12 items-center gap-1.5 overflow-hidden rounded-sm border p-1 transition-colors duration-150"
            [class.arcade-row-flash]="row.completed"
            [class]="
              row.completed
                ? 'border-tertiary/50 bg-tertiary-container/35'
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
              class="spring-interact relative col-span-2 flex min-h-12 items-center justify-center rounded-sm font-mono text-[14px] font-bold tabular-nums"
              [class]="
                row.isWarmup
                  ? 'bg-secondary-container/70 text-secondary'
                  : row.completed
                    ? 'text-tertiary'
                    : 'text-on-surface-variant'
              "
            >
              @if (row.isWarmup) {
                W
              } @else {
                {{ paddedSet(row.setNumber) }}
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
        }
      </div>

      <!-- Footer: Quick Add / Remove Set -->
      <div class="mt-3 flex items-center justify-between gap-2">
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

  readonly exercise = input.required<Exercise>();
  readonly sets = input.required<ActiveSetRow[]>();
  readonly history = input<ExerciseHistorySummary | undefined>(undefined);
  readonly waveIndex = input<number>(1);

  readonly fieldChanged = output<SetFieldChangeEvent>();
  readonly setToggled = output<string>();
  readonly warmupToggled = output<string>();
  readonly setAdded = output<string>();
  readonly lastSetRemoved = output<string>();

  protected readonly notesExpanded = signal(false);

  protected readonly paddedWave = computed(() =>
    String(this.waveIndex()).padStart(2, '0')
  );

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

  protected paddedSet(num: number): string {
    return String(num).padStart(2, '0');
  }

  protected formatRest(seconds: number): string {
    return formatRestTime(seconds);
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
}
