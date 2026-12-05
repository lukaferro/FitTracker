import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  OnInit,
  signal,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import { Workout } from '../../core/models';
import { WorkoutService } from '../../core/services/workout.service';
import { HistoryService } from '../history/history.service';
import { SmartImportModalComponent } from '../import/smart-import-modal.component';
import { HudBottomNavComponent } from '../shared/hud-bottom-nav.component';
import { HudHeaderComponent } from '../shared/hud-header.component';
import {
  computePlayerRpgProfile,
  readCharacterStorageState,
} from '../shared/rpg-stats.util';

@Component({
  selector: 'app-stats',
  imports: [
    RouterLink,
    HudHeaderComponent,
    HudBottomNavComponent,
    SmartImportModalComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="relative flex min-h-dvh flex-col justify-between">
      <app-hud-header title="AI COACH" [level]="rpgProfile().level" />

      <main class="relative z-10 flex flex-1 flex-col gap-4 px-4 pb-28">
        <!-- Import Confirmation Toast -->
        @if (importSuccessMessage(); as msg) {
          <div
            class="flex items-center justify-between gap-3 rounded-md border border-tertiary/60 bg-tertiary-container/60 px-4 py-3 text-xs font-bold text-on-tertiary-container"
          >
            <span>{{ msg }}</span>
            <button
              type="button"
              (click)="importSuccessMessage.set(null)"
              class="spring-interact rounded-sm border border-tertiary/50 px-2.5 py-1 font-mono text-[11px] text-tertiary uppercase"
            >
              OK
            </button>
          </div>
        }

        <!-- 1. AI TACTICAL COACH Terminal Box -->
        <article
          class="flex w-full flex-col gap-3 rounded-md border border-primary/60 border-t-on-primary-container/70 bg-surface-container/80 p-4 shadow-[0_0_28px_rgba(6,182,212,0.16)] backdrop-blur-md"
        >
          <header
            class="flex items-center justify-between gap-2 border-b border-outline-variant/70 pb-2.5"
          >
            <div class="flex items-center gap-2">
              <span
                class="h-2.5 w-2.5 rounded-sm bg-tertiary shadow-[0_0_8px_rgba(16,185,129,0.8)]"
                aria-hidden="true"
              ></span>
              <h2 class="font-label text-[12px] text-primary uppercase">
                AI TACTICAL COACH
              </h2>
            </div>
            <span class="font-mono text-[12px] font-semibold text-tertiary uppercase">
              ONLINE
            </span>
          </header>

          <div class="flex flex-col gap-2.5 font-mono">
            <p class="font-mono text-[12px] font-medium text-secondary">
              &gt; DOUBLE-PROGRESSION SCAN:
            </p>
            <p class="font-body text-[14px] leading-5 text-pretty text-on-surface">
              {{ currentTip() }}
            </p>
            <div class="flex items-center justify-between pt-1">
              <span class="font-mono text-[12px] font-semibold text-on-surface-variant tabular-nums">
                READINESS: {{ readinessPct() }}%
              </span>
              <button
                type="button"
                (click)="cycleCoachTip()"
                class="spring-interact min-h-12 rounded-sm border border-primary/50 bg-primary-container px-4 font-label text-[12px] text-on-primary-container uppercase hover:bg-primary hover:text-on-primary"
              >
                NEXT TIP
              </button>
            </div>
          </div>
        </article>

        <!-- 2. '+ LOAD NEW CARTRIDGE' Plan Importer Card -->
        <article
          class="flex w-full flex-col gap-3.5 rounded-md border border-accent-magenta/50 border-t-on-magenta-container/60 bg-surface-container/85 p-4 shadow-[0_12px_32px_rgba(0,0,0,0.55)] backdrop-blur-md"
        >
          <header class="flex flex-col gap-1">
            <span class="font-label text-[12px] text-accent-magenta uppercase">
              + LOAD NEW CARTRIDGE
            </span>
            <h2 class="font-headline text-[18px] leading-6 font-bold text-on-surface">
              Import Training Plan
            </h2>
            <p class="font-body text-[12px] text-on-surface-variant">
              Convert spreadsheets, PDFs, or whiteboard photos into arcade stages.
            </p>
          </header>

          <div class="grid grid-cols-3 gap-2">
            <button
              type="button"
              (click)="openImportModal()"
              class="spring-interact flex min-h-12 flex-col items-center justify-center gap-1 rounded-sm border border-outline-variant/80 bg-surface-container-low p-2.5 text-on-surface hover:border-primary"
            >
              <span
                class="material-symbols-outlined text-[20px] text-primary"
                aria-hidden="true"
              >
                picture_as_pdf
              </span>
              <span class="font-mono text-[12px] font-semibold uppercase">
                PDF
              </span>
            </button>

            <button
              type="button"
              (click)="openImportModal()"
              class="spring-interact flex min-h-12 flex-col items-center justify-center gap-1 rounded-sm border border-outline-variant/80 bg-surface-container-low p-2.5 text-on-surface hover:border-tertiary"
            >
              <span
                class="material-symbols-outlined text-[20px] text-tertiary"
                aria-hidden="true"
              >
                table_view
              </span>
              <span class="font-mono text-[12px] font-semibold uppercase">
                EXCEL
              </span>
            </button>

            <button
              type="button"
              (click)="openImportModal()"
              class="spring-interact flex min-h-12 flex-col items-center justify-center gap-1 rounded-sm border border-outline-variant/80 bg-surface-container-low p-2.5 text-on-surface hover:border-secondary"
            >
              <span
                class="material-symbols-outlined text-[20px] text-secondary"
                aria-hidden="true"
              >
                photo_camera
              </span>
              <span class="font-mono text-[12px] font-semibold uppercase">
                PHOTO
              </span>
            </button>
          </div>
        </article>

        <!-- 3. Quick Access to Character & Gear + Scores -->
        <div class="grid grid-cols-2 items-stretch gap-3">
          <a
            routerLink="/character"
            class="spring-interact flex h-full min-h-12 items-center justify-between gap-2 rounded-md border border-outline-variant/80 bg-surface-container/80 p-3.5 hover:border-primary"
          >
            <div class="flex flex-col">
              <span class="font-mono text-[12px] font-semibold text-primary uppercase">
                LOADOUT
              </span>
              <span class="font-headline text-[15px] font-bold text-on-surface">
                Stats &amp; Gear
              </span>
            </div>
            <span
              class="material-symbols-outlined text-[20px] text-primary"
              aria-hidden="true"
            >
              chevron_right
            </span>
          </a>

          <a
            routerLink="/history"
            class="spring-interact flex h-full min-h-12 items-center justify-between gap-2 rounded-md border border-outline-variant/80 bg-surface-container/80 p-3.5 hover:border-secondary"
          >
            <div class="flex flex-col">
              <span class="font-mono text-[12px] font-semibold text-secondary uppercase">
                RECORDS
              </span>
              <span class="font-headline text-[15px] font-bold text-on-surface">
                High Scores
              </span>
            </div>
            <span
              class="material-symbols-outlined text-[20px] text-secondary"
              aria-hidden="true"
            >
              chevron_right
            </span>
          </a>
        </div>
      </main>

      <app-hud-bottom-nav />

      @if (showImportModal()) {
        <app-smart-import-modal
          (closed)="showImportModal.set(false)"
          (imported)="onWorkoutImported($event)"
        />
      }
    </div>
  `,
})
export class StatsComponent implements OnInit {
  protected readonly workoutService = inject(WorkoutService);
  protected readonly historyService = inject(HistoryService);

  protected readonly showImportModal = signal(false);
  protected readonly importSuccessMessage = signal<string | null>(null);
  protected readonly tipIndex = signal(0);

  protected readonly rpgProfile = computed(() => {
    const storage = readCharacterStorageState();
    return computePlayerRpgProfile(
      this.historyService.sessions(),
      this.workoutService.sessionsLast7Days(),
      storage.bonusStats
    );
  });

  protected readonly readinessPct = computed(() => {
    const recent = this.workoutService.sessionsLast7Days();
    const base = 78 + Math.min(20, recent * 5);
    return Math.min(98, base);
  });

  protected readonly coachTips = computed<string[]>(() => {
    const tips: string[] = [];
    const trends = this.historyService.exerciseTrends();
    const sessions = this.historyService.sessions();
    const weeklyCount = this.workoutService.sessionsLast7Days();
    const workouts = this.workoutService.workouts();

    if (trends.length > 0) {
      const top = trends[0];
      const latest = top.points[top.points.length - 1];
      tips.push(
        `${top.exerciseName} peaked at ${top.personalBestKg} kg (last session: ${latest?.maxWeightKg ?? top.personalBestKg} kg). Complete all target reps across working sets to trigger +2.5 kg double progression.`
      );
    }

    if (sessions.length > 0) {
      const totalVol = this.historyService.totalVolumeKg().toLocaleString('en-US');
      const avgDur = this.historyService.avgDurationMinutes();
      tips.push(
        `Logged ${sessions.length} cleared stages for ${totalVol} kg total volume${avgDur > 0 ? ` (avg ${avgDur} min)` : ''}. Keep rest intervals crisp to maintain neural output.`
      );
    }

    if (workouts.length > 0) {
      const recId = this.workoutService.recommendedWorkoutId();
      const nextWorkout = workouts.find((w) => w.id === recId) ?? workouts[0];
      tips.push(
        `Weekly cadence: ${weeklyCount}/3 missions complete. Next queued stage is "${nextWorkout.name}" (${nextWorkout.exercises.length} exercises).`
      );
    }

    if (tips.length === 0) {
      tips.push(
        'No telemetry archived yet. Clear your first Arcade mission from the Home HUD to unlock live double-progression scans and PR tracking.'
      );
      tips.push(
        'Use Smart Import (+ LOAD NEW CARTRIDGE) to convert PDF, Excel/CSV, or whiteboard photos into playable workout stages.'
      );
    }

    return tips;
  });

  protected readonly currentTip = computed(() => {
    const list = this.coachTips();
    return list[this.tipIndex() % list.length] ?? '';
  });

  ngOnInit(): void {
    void this.workoutService.loadWorkoutsAndHistory();
    void this.historyService.loadHistory();
  }

  protected cycleCoachTip(): void {
    this.tipIndex.update((i) => i + 1);
  }

  protected openImportModal(): void {
    this.showImportModal.set(true);
  }

  protected onWorkoutImported(created: Workout): void {
    this.showImportModal.set(false);
    this.importSuccessMessage.set(
      `Cartridge "${created.name}" salvata su Supabase!`
    );
    void this.workoutService.loadWorkoutsAndHistory();
  }
}
