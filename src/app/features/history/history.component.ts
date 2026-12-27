import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  OnInit,
  signal,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import { SplitType } from '../../core/models';
import { UserPreferencesService } from '../../core/services/user-preferences.service';
import { WorkoutService } from '../../core/services/workout.service';
import { HudBottomNavComponent } from '../shared/hud-bottom-nav.component';
import { HudHeaderComponent } from '../shared/hud-header.component';
import { I18nService } from '../shared/i18n.service';
import {
  computePlayerRpgProfile,
  computeSessionXp,
} from '../shared/rpg-stats.util';
import {
  ExerciseTrendSeries,
  HistoryService,
} from './history.service';

interface VolumeBarItem {
  id: string;
  label: string;
  volumeKg: number;
  segments: number;
  colorHex: string;
}

interface ChartNode {
  x: number;
  y: number;
  weight: number;
  label: string;
}

@Component({
  selector: 'app-history',
  imports: [RouterLink, HudHeaderComponent, HudBottomNavComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="relative flex min-h-dvh flex-col justify-between">
      <app-hud-header
        [title]="i18n.t('header.scoresTitle')"
        [level]="rpgProfile().level"
      >
        <button
          type="button"
          (click)="refresh()"
          aria-label="Aggiorna storico"
          class="spring-interact inline-flex min-h-12 min-w-12 items-center justify-center rounded-sm border border-outline-variant/80 bg-surface-container/80 text-primary backdrop-blur-md hover:border-primary"
        >
          <span class="material-symbols-outlined text-[20px]" aria-hidden="true">
            refresh
          </span>
        </button>
      </app-hud-header>

      <main class="relative z-10 flex flex-1 flex-col gap-4 px-4 pb-28">
        @if (historyService.errorMessage(); as err) {
          <div
            class="rounded-md border border-error/50 bg-surface-container/85 p-4 text-sm text-on-surface"
          >
            <p class="font-bold text-error">{{ err }}</p>
            <button
              type="button"
              (click)="refresh()"
              class="spring-interact mt-3 min-h-12 rounded-sm border border-error/50 bg-on-error/60 px-4 font-label text-xs text-error uppercase"
            >
              {{ i18n.t('home.retry') }}
            </button>
          </div>
        }

        @if (historyService.isLoading() && historyService.sessions().length === 0) {
          <div class="flex flex-col gap-4" aria-label="Loading scores">
            <div class="arcade-skeleton flex flex-col gap-2.5 rounded-md p-4">
              <div class="flex justify-between">
                <div class="arcade-skeleton-line h-3.5 w-32 rounded-sm"></div>
                <div class="arcade-skeleton-line h-5 w-16 rounded-sm"></div>
              </div>
              <div class="arcade-skeleton-line h-10 w-full rounded-sm"></div>
              <div class="arcade-skeleton-line h-10 w-full rounded-sm"></div>
              <div class="arcade-skeleton-line h-10 w-full rounded-sm"></div>
            </div>
            <div class="arcade-skeleton flex flex-col gap-3 rounded-md p-4">
              <div class="arcade-skeleton-line h-4 w-36 rounded-sm"></div>
              <div class="arcade-skeleton-line h-28 w-full rounded-sm"></div>
            </div>
            <div class="arcade-skeleton h-20 rounded-md p-4"></div>
          </div>
        } @else if (historyService.sessions().length === 0) {
          <!-- Empty HUD State -->
          <article
            class="flex flex-col items-center gap-3 rounded-md border border-outline-variant/80 bg-surface-container/80 p-6 text-center backdrop-blur-md"
          >
            <span class="font-mono text-[12px] font-semibold text-primary uppercase">
              {{ i18n.t('history.noLogs') }}
            </span>
            <h2 class="font-headline text-[18px] font-bold text-on-surface">
              {{ i18n.t('history.emptyTitle') }}
            </h2>
            <p class="font-body text-[13px] text-on-surface-variant">
              {{ i18n.t('history.emptyDesc') }}
            </p>
            <a
              routerLink="/"
              class="spring-interact mt-2 inline-flex min-h-12 items-center justify-center rounded-sm bg-primary px-6 font-label text-[13px] font-bold tracking-wider text-on-primary uppercase"
            >
              {{ i18n.t('history.goArcade') }}
            </a>
          </article>
        } @else {
          <!-- Category Filter Pills (Cross-App Color Synced) -->
          <div class="flex gap-1.5 overflow-x-auto pb-0.5">
            <button
              type="button"
              (click)="selectedCategoryFilter.set(null)"
              class="spring-interact shrink-0 rounded-sm border px-3 py-1.5 font-mono text-[11px] font-bold uppercase"
              [class]="
                selectedCategoryFilter() === null
                  ? 'border-primary bg-primary-container text-primary'
                  : 'border-outline-variant bg-surface-container-low text-on-surface-variant'
              "
            >
              {{ i18n.t('history.allCategories') }}
            </button>

            @for (cat of userPreferences.categories(); track cat.id) {
              @let active = selectedCategoryFilter() === cat.id;
              <button
                type="button"
                (click)="selectedCategoryFilter.set(cat.id)"
                class="spring-interact flex shrink-0 items-center gap-1.5 rounded-sm border px-3 py-1.5 font-mono text-[11px] font-bold uppercase"
                [style.border-color]="active ? cat.colorHex : 'rgba(46,48,56,0.9)'"
                [style.background-color]="
                  active ? userPreferences.hexToRgba(cat.colorHex, 0.18) : '#0B0E17'
                "
                [style.color]="active ? cat.colorHex : '#A9ABB4'"
              >
                <span
                  class="h-2 w-2 rounded-full"
                  [style.background-color]="cat.colorHex"
                ></span>
                <span>{{ cat.shortLabel }}</span>
              </button>
            }
          </div>

          <!-- 1. Retro PR Leaderboard -->
          @if (prLeaderboard().length > 0) {
            <article
              class="flex w-full flex-col gap-3 rounded-md border border-secondary/50 border-t-on-secondary-container/60 bg-surface-container/80 p-4 shadow-[0_12px_32px_rgba(0,0,0,0.55)] backdrop-blur-md"
            >
              <header class="flex items-center justify-between gap-2">
                <h2 class="font-label text-[12px] text-secondary uppercase">
                  {{ i18n.t('history.prLeaderboard') }}
                </h2>
                <span
                  class="rounded-sm border border-secondary/50 bg-secondary-container px-2 py-0.5 font-mono text-[12px] font-semibold text-on-secondary-container uppercase"
                >
                  {{ i18n.t('history.allTime') }}
                </span>
              </header>

              <div class="flex flex-col gap-2">
                @for (entry of prLeaderboard(); track entry.exerciseId; let i = $index) {
                  <div
                    class="flex items-center justify-between rounded-sm border border-outline-variant/70 bg-surface-container-low/90 p-2.5"
                  >
                    <div class="flex min-w-0 items-center gap-2.5">
                      <span class="font-mono text-[12px] font-semibold text-secondary tabular-nums">
                        0{{ i + 1 }}
                      </span>
                      <span class="truncate font-headline text-[15px] font-bold text-on-surface">
                        {{ entry.exerciseName }}
                      </span>
                    </div>
                    <span
                      class="shrink-0 font-mono text-[15px] font-bold tabular-nums"
                      [class]="
                        i === 2
                          ? 'text-accent-magenta'
                          : i === 3
                            ? 'text-tertiary'
                            : 'text-primary'
                      "
                    >
                      {{ entry.personalBestKg }} kg
                    </span>
                  </div>
                }
              </div>
            </article>
          }

          <!-- 2. Segmented Neon Bar Chart & Load Progression -->
          <article
            class="flex w-full flex-col gap-3 rounded-md border border-outline-variant/80 border-t-primary/50 bg-surface-container/80 p-4 shadow-[0_12px_32px_rgba(0,0,0,0.55)] backdrop-blur-md"
          >
            <header class="flex items-center justify-between gap-2">
              <div class="flex flex-col">
                <h2 class="font-label text-[12px] text-on-surface uppercase">
                  {{
                    chartMode() === 'volume'
                      ? i18n.t('history.totalVolume')
                      : i18n.t('history.loadTrend')
                  }}
                </h2>
                <span class="font-mono text-[15px] font-bold text-primary tabular-nums">
                  {{ formatNumber(filteredTotalVolumeKg()) }} kg ·
                  {{ filteredSessions().length }} {{ i18n.t('history.stages') }}
                </span>
              </div>

              <div
                class="flex rounded-sm border border-outline-variant/80 bg-surface-container-low p-0.5"
              >
                <button
                  type="button"
                  (click)="chartMode.set('volume')"
                  class="spring-interact rounded-sm px-2.5 py-1.5 font-mono text-[11px] font-semibold uppercase"
                  [class]="
                    chartMode() === 'volume'
                      ? 'bg-primary text-on-primary'
                      : 'text-on-surface-variant'
                  "
                >
                  {{ i18n.t('history.volumeTab') }}
                </button>
                <button
                  type="button"
                  (click)="chartMode.set('progression')"
                  class="spring-interact rounded-sm px-2.5 py-1.5 font-mono text-[11px] font-semibold uppercase"
                  [class]="
                    chartMode() === 'progression'
                      ? 'bg-secondary text-on-secondary'
                      : 'text-on-surface-variant'
                  "
                >
                  {{ i18n.t('history.loadsTab') }}
                </button>
              </div>
            </header>

            @if (chartMode() === 'volume') {
              <div
                class="grid grid-cols-7 items-end gap-2 pt-2"
                role="img"
                aria-label="Recent sessions training volume segmented bar chart"
              >
                @for (bar of volumeBars(); track bar.id) {
                  <div class="flex flex-col items-center gap-1">
                    <span class="font-mono text-[10px] font-semibold text-on-surface-variant tabular-nums">
                      {{ formatCompactKg(bar.volumeKg) }}
                    </span>
                    <div class="flex h-24 w-full flex-col-reverse justify-start gap-1">
                      @for (seg of segmentRange(bar.segments); track seg) {
                        <div
                          class="h-3 rounded-sm"
                          [style.background-color]="bar.colorHex"
                          [style.box-shadow]="'0 0 6px ' + userPreferences.hexToRgba(bar.colorHex, 0.6)"
                        ></div>
                      }
                    </div>
                    <span class="font-mono text-[11px] text-on-surface-variant tabular-nums">
                      {{ bar.label }}
                    </span>
                  </div>
                }
              </div>
            } @else {
              @if (historyService.exerciseTrends().length > 0) {
                <div class="flex gap-1.5 overflow-x-auto pb-1">
                  @for (trend of historyService.exerciseTrends(); track trend.exerciseId) {
                    @let isSelected = selectedTrend()?.exerciseId === trend.exerciseId;
                    <button
                      type="button"
                      (click)="selectedExerciseId.set(trend.exerciseId)"
                      class="spring-interact shrink-0 rounded-sm border px-2.5 py-1.5 font-mono text-[11px] font-semibold"
                      [class]="
                        isSelected
                          ? 'border-secondary bg-secondary-container text-on-secondary-container'
                          : 'border-outline-variant bg-surface-container-low text-on-surface-variant'
                      "
                    >
                      {{ trend.exerciseName }}
                    </button>
                  }
                </div>

                @if (selectedTrend(); as trend) {
                  <div class="mt-1">
                    <div class="mb-2 flex items-center justify-between">
                      <span class="font-body text-[12px] font-bold text-on-surface">
                        {{ trend.muscleGroup }}
                      </span>
                      <span
                        class="rounded-sm border border-secondary/50 bg-secondary-container px-2 py-0.5 font-mono text-[11px] font-semibold text-on-secondary-container tabular-nums"
                      >
                        PB {{ trend.personalBestKg }} KG
                      </span>
                    </div>

                    <svg viewBox="0 0 320 120" class="h-32 w-full overflow-visible">
                      <defs>
                        <linearGradient id="hud-line-grad" x1="0" y1="0" x2="1" y2="0">
                          <stop offset="0%" stop-color="#06B6D4" />
                          <stop offset="100%" stop-color="#F59E0B" />
                        </linearGradient>
                        <linearGradient id="hud-area-grad" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="0%" stop-color="#06B6D4" stop-opacity="0.32" />
                          <stop offset="100%" stop-color="#06B6D4" stop-opacity="0" />
                        </linearGradient>
                      </defs>

                      <line x1="12" y1="20" x2="308" y2="20" stroke="rgba(255,255,255,0.08)" stroke-dasharray="3 4" />
                      <line x1="12" y1="60" x2="308" y2="60" stroke="rgba(255,255,255,0.08)" stroke-dasharray="3 4" />
                      <line x1="12" y1="100" x2="308" y2="100" stroke="rgba(255,255,255,0.08)" />

                      @if (trendAreaPath()) {
                        <path [attr.d]="trendAreaPath()" fill="url(#hud-area-grad)" />
                      }

                      @if (trendLinePath()) {
                        <path
                          [attr.d]="trendLinePath()"
                          fill="none"
                          stroke="url(#hud-line-grad)"
                          stroke-width="3"
                          stroke-linecap="round"
                          stroke-linejoin="round"
                          style="filter: drop-shadow(0 0 8px rgba(6,182,212,0.7))"
                        />
                      }

                      @for (node of trendNodes(); track $index) {
                        <circle
                          [attr.cx]="node.x"
                          [attr.cy]="node.y"
                          r="4.5"
                          fill="#05070D"
                          stroke="#F59E0B"
                          stroke-width="2.5"
                        />
                        <text
                          [attr.x]="node.x"
                          [attr.y]="node.y - 9"
                          text-anchor="middle"
                          fill="#E1E2EC"
                          font-size="9"
                          font-weight="700"
                        >
                          {{ node.weight }}
                        </text>
                      }
                    </svg>
                  </div>
                }
              } @else {
                <p class="font-body text-[12px] text-on-surface-variant">
                  {{ i18n.t('history.noTrends') }}
                </p>
              }
            }
          </article>

          <!-- 3. Completed Workout Stages Log -->
          <section aria-label="Completed Stages" class="flex flex-col gap-2">
            <h2 class="font-label text-[12px] text-on-surface-variant uppercase">
              {{ i18n.t('history.stageLog') }} ({{ filteredSessions().length }})
            </h2>

            <div class="flex flex-col gap-2">
              @for (item of filteredSessions(); track item.session.id; let idx = $index) {
                @let expanded = expandedSessionId() === item.session.id;
                @let stageXp = sessionXp(item.workingSetsCount, item.totalVolumeKg);
                @let cat = categoryMeta(item.splitType);

                <article
                  class="overflow-hidden rounded-md border bg-surface-container/80 backdrop-blur-md"
                  [style.border-color]="
                    expanded || idx === 0
                      ? userPreferences.hexToRgba(cat.colorHex, 0.7)
                      : userPreferences.hexToRgba(cat.colorHex, 0.32)
                  "
                >
                  <button
                    type="button"
                    (click)="toggleSession(item.session.id)"
                    class="spring-interact flex min-h-12 w-full items-center justify-between gap-3 p-3 text-left"
                  >
                    <div class="flex min-w-0 flex-col gap-0.5">
                      <span
                        class="font-mono text-[12px] font-semibold uppercase"
                        [style.color]="cat.colorHex"
                      >
                        {{ cat.shortLabel }} · {{ i18n.t('history.cleared') }}
                      </span>
                      <span class="truncate font-headline text-[15px] font-bold text-on-surface">
                        {{ item.workoutName }}
                      </span>
                      <span class="font-body text-[12px] text-on-surface-variant tabular-nums">
                        {{ formatSessionDate(item.session.completed_at) }} ·
                        {{ formatNumber(item.totalVolumeKg) }} kg
                        @if (item.session.duration_minutes) {
                          · {{ item.session.duration_minutes }}m
                        }
                      </span>
                    </div>

                    <div class="flex shrink-0 items-center gap-2">
                      <span
                        class="rounded-sm border px-2 py-1 font-mono text-[12px] font-semibold uppercase tabular-nums"
                        [style.border-color]="userPreferences.hexToRgba(cat.colorHex, 0.6)"
                        [style.background-color]="userPreferences.hexToRgba(cat.colorHex, 0.14)"
                        [style.color]="cat.colorHex"
                      >
                        +{{ stageXp }} XP
                      </span>
                      <span
                        class="material-symbols-outlined text-[18px] text-on-surface-variant transition-transform duration-200"
                        [class.rotate-180]="expanded"
                        aria-hidden="true"
                      >
                        expand_more
                      </span>
                    </div>
                  </button>

                  @if (expanded) {
                    <div
                      class="flex flex-col gap-2 border-t border-outline-variant/60 bg-surface-container-low/80 p-3"
                    >
                      @if (item.session.notes) {
                        <p
                          class="rounded-sm border border-outline-variant/60 bg-surface-container p-2 font-body text-[12px] italic text-on-surface-variant"
                        >
                          "{{ item.session.notes }}"
                        </p>
                      }

                      @for (ex of item.exercises; track ex.exerciseId + '::' + (ex.variantName ?? ''); let exIdx = $index) {
                        <div
                          class="rounded-sm border border-outline-variant/60 bg-surface-container/60 p-2.5"
                        >
                          <div class="flex items-center justify-between gap-2">
                            <div class="flex min-w-0 items-center gap-1.5">
                              <span class="shrink-0 font-mono text-[10px] font-semibold text-on-surface-variant tabular-nums">
                                #{{ (exIdx + 1).toString().padStart(2, '0') }}
                              </span>
                              <span class="truncate font-headline text-[13px] font-bold text-on-surface">
                                {{ ex.exerciseName }}
                              </span>
                              @if (ex.variantName) {
                                <span
                                  class="shrink-0 rounded-sm border border-secondary/45 bg-secondary-container/40 px-1.5 py-0.5 font-mono text-[9px] font-bold text-secondary uppercase"
                                >
                                  {{ i18n.t('history.variantBadge') }}
                                </span>
                              }
                            </div>
                            <span class="shrink-0 font-mono text-[11px] font-semibold text-primary tabular-nums">
                              MAX {{ ex.maxWeightKg }} kg
                            </span>
                          </div>
                          @if (ex.exerciseNotes) {
                            <p class="mt-1 rounded-sm border border-secondary/25 bg-secondary-container/15 px-2 py-1 font-body text-[11px] italic text-on-secondary-container">
                              {{ i18n.t('history.exerciseNoteLabel') }}: {{ ex.exerciseNotes }}
                            </p>
                          }
                          <div class="mt-1.5 flex flex-wrap gap-1.5">
                            @for (s of ex.sets; track s.id) {
                              <span
                                class="rounded-sm border px-2 py-0.5 font-mono text-[11px] font-semibold tabular-nums"
                                [class]="
                                  s.is_warmup
                                    ? 'border-secondary/40 text-secondary'
                                    : 'border-outline-variant text-on-surface'
                                "
                              >
                                @if (s.is_warmup) {
                                  W:
                                }
                                {{ s.weight_kg }}×{{ s.reps }}
                                @if (s.actual_rest_seconds && s.actual_rest_seconds > 0) {
                                  <span class="ml-1 text-tertiary">· ⏱{{ formatRest(s.actual_rest_seconds) }}</span>
                                }
                              </span>
                            }
                          </div>
                        </div>
                      }
                    </div>
                  }
                </article>
              }
            </div>
          </section>
        }
      </main>

      <app-hud-bottom-nav />
    </div>
  `,
})
export class HistoryComponent implements OnInit {
  protected readonly historyService = inject(HistoryService);
  protected readonly workoutService = inject(WorkoutService);
  protected readonly userPreferences = inject(UserPreferencesService);
  protected readonly i18n = inject(I18nService);

  protected readonly chartMode = signal<'volume' | 'progression'>('volume');
  protected readonly selectedExerciseId = signal<string | null>(null);
  protected readonly expandedSessionId = signal<string | null>(null);
  protected readonly selectedCategoryFilter = signal<string | null>(null);

  protected readonly rpgProfile = computed(() =>
    computePlayerRpgProfile(
      this.historyService.sessions(),
      this.workoutService.sessionsLast7Days()
    )
  );

  protected readonly filteredSessions = computed(() => {
    const filter = this.selectedCategoryFilter();
    const all = this.historyService.sessions();
    if (!filter) {
      return all;
    }
    return all.filter(
      (s) => s.splitType.toUpperCase() === filter.toUpperCase()
    );
  });

  protected readonly filteredTotalVolumeKg = computed(() =>
    Math.round(
      this.filteredSessions().reduce((sum, s) => sum + s.totalVolumeKg, 0)
    )
  );

  protected readonly prLeaderboard = computed<ExerciseTrendSeries[]>(() =>
    [...this.historyService.exerciseTrends()]
      .filter((t) => t.personalBestKg > 0)
      .sort((a, b) => b.personalBestKg - a.personalBestKg)
      .slice(0, 5)
  );

  protected readonly volumeBars = computed<VolumeBarItem[]>(() => {
    const recent = [...this.filteredSessions()]
      .slice(0, 7)
      .reverse();
    const maxVol = recent.reduce(
      (max, item) => (item.totalVolumeKg > max ? item.totalVolumeKg : max),
      1
    );

    return recent.map((item) => ({
      id: item.session.id,
      label: this.formatCompactDate(item.session.completed_at),
      volumeKg: item.totalVolumeKg,
      segments: Math.max(
        1,
        Math.min(6, Math.round((item.totalVolumeKg / maxVol) * 6))
      ),
      colorHex: this.categoryMeta(item.splitType).colorHex,
    }));
  });

  protected readonly selectedTrend = computed<ExerciseTrendSeries | null>(() => {
    const trends = this.historyService.exerciseTrends();
    if (trends.length === 0) {
      return null;
    }
    const chosenId = this.selectedExerciseId();
    return trends.find((t) => t.exerciseId === chosenId) ?? trends[0];
  });

  protected readonly trendNodes = computed<ChartNode[]>(() => {
    const trend = this.selectedTrend();
    if (!trend || trend.points.length === 0) {
      return [];
    }

    const points = trend.points.slice(-8);
    const weights = points.map((p) => p.maxWeightKg);
    const minW = Math.min(...weights);
    const maxW = Math.max(...weights);
    const span = Math.max(1, maxW - minW);

    const startX = 20;
    const endX = 300;
    const stepX =
      points.length > 1 ? (endX - startX) / (points.length - 1) : 0;

    return points.map((p, idx) => {
      const x = points.length === 1 ? 160 : startX + idx * stepX;
      const ratio = (p.maxWeightKg - minW) / span;
      const y = maxW === minW ? 58 : 94 - ratio * 66;
      return {
        x: Math.round(x),
        y: Math.round(y),
        weight: p.maxWeightKg,
        label: p.label,
      };
    });
  });

  protected readonly trendLinePath = computed<string>(() => {
    const nodes = this.trendNodes();
    if (nodes.length < 2) {
      return '';
    }
    return nodes
      .map((n, idx) => `${idx === 0 ? 'M' : 'L'} ${n.x} ${n.y}`)
      .join(' ');
  });

  protected readonly trendAreaPath = computed<string>(() => {
    const nodes = this.trendNodes();
    if (nodes.length < 2) {
      return '';
    }
    const line = this.trendLinePath();
    const first = nodes[0];
    const last = nodes[nodes.length - 1];
    return `${line} L ${last.x} 104 L ${first.x} 104 Z`;
  });

  ngOnInit(): void {
    void this.userPreferences.loadPreferences();
    void this.workoutService.loadWorkoutsAndHistory();
    void this.historyService.loadHistory();
  }

  protected refresh(): void {
    void this.userPreferences.loadPreferences(true);
    void this.historyService.loadHistory();
  }

  protected toggleSession(sessionId: string): void {
    this.expandedSessionId.update((curr) =>
      curr === sessionId ? null : sessionId
    );
  }

  protected categoryMeta(split: SplitType) {
    return this.userPreferences.getCategoryMeta(split);
  }

  protected sessionXp(workingSets: number, volumeKg: number): number {
    return computeSessionXp(workingSets, volumeKg);
  }

  protected segmentRange(count: number): number[] {
    return Array.from({ length: count }, (_, idx) => idx);
  }

  protected formatSessionDate(iso: string | null): string {
    if (!iso) {
      return '';
    }
    const locale = this.i18n.lang() === 'en' ? 'en-US' : 'it-IT';
    return new Date(iso).toLocaleDateString(locale, {
      day: 'numeric',
      month: 'short',
    });
  }

  protected formatCompactDate(iso: string | null): string {
    if (!iso) {
      return '';
    }
    const locale = this.i18n.lang() === 'en' ? 'en-US' : 'it-IT';
    return new Date(iso).toLocaleDateString(locale, {
      day: 'numeric',
      month: 'numeric',
    });
  }

  protected formatCompactKg(kg: number): string {
    if (kg >= 1000) {
      return `${(kg / 1000).toFixed(1)}t`;
    }
    return `${kg}`;
  }

  protected formatNumber(value: number): string {
    return value.toLocaleString('en-US');
  }

  protected formatRest(seconds: number): string {
    const clamped = Math.max(0, Math.round(seconds));
    const mins = Math.floor(clamped / 60);
    const rem = clamped % 60;
    return `${String(mins).padStart(2, '0')}:${String(rem).padStart(2, '0')}`;
  }
}
