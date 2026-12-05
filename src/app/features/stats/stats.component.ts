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
import { I18nService } from '../shared/i18n.service';
import { computePlayerRpgProfile } from '../shared/rpg-stats.util';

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
      <app-hud-header
        [title]="i18n.t('header.statsTitle')"
        [level]="rpgProfile().level"
      />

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

        @if (historyService.isLoading() && historyService.sessions().length === 0) {
          <div class="arcade-skeleton flex flex-col gap-3 rounded-md p-4">
            <div class="flex items-center justify-between">
              <div class="arcade-skeleton-line h-3.5 w-36 rounded-sm"></div>
              <div class="arcade-skeleton-line h-3.5 w-16 rounded-sm"></div>
            </div>
            <div class="arcade-skeleton-line h-4 w-48 rounded-sm"></div>
            <div class="arcade-skeleton-line h-14 w-full rounded-sm"></div>
            <div class="flex items-center justify-between">
              <div class="arcade-skeleton-line h-4 w-28 rounded-sm"></div>
              <div class="arcade-skeleton-line h-10 w-24 rounded-sm"></div>
            </div>
          </div>
        } @else {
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
                  {{ i18n.t('stats.aiCoach') }}
                </h2>
              </div>
              <span class="font-mono text-[12px] font-semibold text-tertiary uppercase">
                {{ i18n.t('stats.online') }}
              </span>
            </header>

            <div class="flex flex-col gap-2.5 font-mono">
              <p class="font-mono text-[12px] font-medium text-secondary">
                {{ i18n.t('stats.scanPrefix') }}
              </p>
              <p class="font-body text-[14px] leading-5 text-pretty text-on-surface">
                {{ currentTip() }}
              </p>
              <div class="flex items-center justify-between pt-1">
                <span class="font-mono text-[12px] font-semibold text-on-surface-variant tabular-nums">
                  {{ i18n.t('stats.readiness') }}: {{ readinessPct() }}%
                </span>
                <button
                  type="button"
                  (click)="cycleCoachTip()"
                  class="spring-interact min-h-12 rounded-sm border border-primary/50 bg-primary-container px-4 font-label text-[12px] text-on-primary-container uppercase hover:bg-primary hover:text-on-primary"
                >
                  {{ i18n.t('stats.nextTip') }}
                </button>
              </div>
            </div>
          </article>
        }

        <!-- 2. '+ LOAD NEW CARTRIDGE' Plan Importer Card -->
        <article
          class="flex w-full flex-col gap-3.5 rounded-md border border-accent-magenta/50 border-t-on-magenta-container/60 bg-surface-container/85 p-4 shadow-[0_12px_32px_rgba(0,0,0,0.55)] backdrop-blur-md"
        >
          <header class="flex flex-col gap-1">
            <span class="font-label text-[12px] text-accent-magenta uppercase">
              {{ i18n.t('stats.loadCartridge') }}
            </span>
            <h2 class="font-headline text-[18px] leading-6 font-bold text-on-surface">
              {{ i18n.t('stats.importTitle') }}
            </h2>
            <p class="font-body text-[12px] text-on-surface-variant">
              {{ i18n.t('stats.importDesc') }}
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
                {{ i18n.t('stats.photo') }}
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
                {{ i18n.t('stats.loadout') }}
              </span>
              <span class="font-headline text-[15px] font-bold text-on-surface">
                {{ i18n.t('stats.statsGear') }}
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
                {{ i18n.t('stats.records') }}
              </span>
              <span class="font-headline text-[15px] font-bold text-on-surface">
                {{ i18n.t('stats.highScores') }}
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
  protected readonly i18n = inject(I18nService);

  protected readonly showImportModal = signal(false);
  protected readonly importSuccessMessage = signal<string | null>(null);
  protected readonly tipIndex = signal(0);

  protected readonly rpgProfile = computed(() =>
    computePlayerRpgProfile(
      this.historyService.sessions(),
      this.workoutService.sessionsLast7Days()
    )
  );

  protected readonly readinessPct = computed(() => {
    const recent = this.workoutService.sessionsLast7Days();
    const base = 78 + Math.min(20, recent * 5);
    return Math.min(98, base);
  });

  protected readonly coachTips = computed<string[]>(() => {
    const isEn = this.i18n.lang() === 'en';
    const tips: string[] = [];
    const trends = this.historyService.exerciseTrends();
    const sessions = this.historyService.sessions();
    const weeklyCount = this.workoutService.sessionsLast7Days();
    const workouts = this.workoutService.workouts();

    if (trends.length > 0) {
      const top = trends[0];
      const latest = top.points[top.points.length - 1];
      tips.push(
        isEn
          ? `${top.exerciseName} peaked at ${top.personalBestKg} kg (last session: ${latest?.maxWeightKg ?? top.personalBestKg} kg). Complete all target reps across working sets to trigger +2.5 kg double progression.`
          : `${top.exerciseName} ha raggiunto ${top.personalBestKg} kg di massimale (ultima seduta: ${latest?.maxWeightKg ?? top.personalBestKg} kg). Completa tutte le reps target nelle serie di lavoro per sbloccare +2.5 kg.`
      );
    }

    if (sessions.length > 0) {
      const totalVol = this.historyService.totalVolumeKg().toLocaleString('en-US');
      const avgDur = this.historyService.avgDurationMinutes();
      tips.push(
        isEn
          ? `Logged ${sessions.length} cleared stages for ${totalVol} kg total volume${avgDur > 0 ? ` (avg ${avgDur} min)` : ''}. Keep rest intervals crisp to maintain neural output.`
          : `Registrate ${sessions.length} sessioni completate per ${totalVol} kg di volume totale${avgDur > 0 ? ` (media ${avgDur} min)` : ''}. Mantieni recuperi precisi per preservare la spinta neurale.`
      );
    }

    if (workouts.length > 0) {
      const recId = this.workoutService.recommendedWorkoutId();
      const nextWorkout = workouts.find((w) => w.id === recId) ?? workouts[0];
      tips.push(
        isEn
          ? `Weekly cadence: ${weeklyCount}/3 missions complete. Next queued stage is "${nextWorkout.name}" (${nextWorkout.exercises.length} exercises).`
          : `Ritmo settimanale: ${weeklyCount}/3 missioni completate. Prossima scheda consigliata: "${nextWorkout.name}" (${nextWorkout.exercises.length} esercizi).`
      );
    }

    if (tips.length === 0) {
      tips.push(
        isEn
          ? 'No telemetry archived yet. Clear your first Arcade mission from the Home HUD to unlock live double-progression scans and PR tracking.'
          : 'Nessuna telemetria archiviata. Completa la prima missione da Arcade per sbloccare la scansione doppia progressione e i record personali.'
      );
      tips.push(
        isEn
          ? 'Use Smart Import (+ LOAD NEW CARTRIDGE) to convert PDF, Excel/CSV, or whiteboard photos into playable workout stages.'
          : 'Usa Smart Import (+ CARICA NUOVA CARTUCCIA) per convertire PDF, Excel/CSV o foto in nuove schede.'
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
      this.i18n.lang() === 'en'
        ? `Cartridge "${created.name}" saved to Supabase!`
        : `Scheda "${created.name}" salvata su Supabase!`
    );
    void this.workoutService.loadWorkoutsAndHistory();
  }
}
