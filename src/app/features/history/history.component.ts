import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  OnInit,
  signal,
} from '@angular/core';
import { Router } from '@angular/router';
import { SPLIT_META, SplitType } from '../../core/models';
import {
  CompletedSessionDetail,
  ExerciseTrendSeries,
  HistoryService,
} from './history.service';

interface VolumeBarItem {
  id: string;
  label: string;
  volumeKg: number;
  heightPct: number;
  splitType: SplitType;
}

interface ChartNode {
  x: number;
  y: number;
  weight: number;
  label: string;
}

@Component({
  selector: 'app-history',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="relative flex min-h-dvh flex-col pb-12">
      <!-- Living Aurora Spectrum Background -->
      <div
        aria-hidden="true"
        class="aurora-layer pointer-events-none fixed inset-0 -z-10 overflow-hidden"
      >
        <div
          class="blob-1 absolute -top-28 -left-20 h-96 w-96 rounded-full bg-cyan-500/22 blur-[125px]"
        ></div>
        <div
          class="blob-2 absolute top-1/3 -right-24 h-96 w-96 rounded-full bg-violet-600/22 blur-[125px]"
        ></div>
        <div
          class="blob-3 absolute -bottom-28 left-1/4 h-88 w-88 rounded-full bg-amber-500/16 blur-[120px]"
        ></div>
      </div>

      <!-- Sticky Cyber-HUD Header -->
      <header
        class="sticky top-0 z-30 border-b border-white/10 bg-[#060912]/80 px-4 py-3 backdrop-blur-2xl"
      >
        <div class="flex items-center justify-between gap-3">
          <button
            type="button"
            (click)="goHome()"
            aria-label="Torna alla Home"
            class="glass-pill spring-interact flex min-h-[44px] min-w-[44px] items-center justify-center rounded-2xl text-zinc-200 active:scale-[0.93]"
          >
            <svg class="h-5 w-5" viewBox="0 0 20 20" fill="currentColor">
              <path
                fill-rule="evenodd"
                d="M17 10a.75.75 0 0 1-.75.75H5.612l4.158 3.96a.75.75 0 1 1-1.04 1.08l-5.5-5.25a.75.75 0 0 1 0-1.08l5.5-5.25a.75.75 0 1 1 1.04 1.08L5.612 9.25H16.25A.75.75 0 0 1 17 10Z"
                clip-rule="evenodd"
              />
            </svg>
          </button>

          <div class="min-w-0 flex-1">
            <span
              class="font-mono text-[10px] font-black uppercase tracking-widest text-cyan-300"
            >
              Storico // HUD
            </span>
            <h1 class="truncate text-base font-black tracking-tight text-white">
              Telemetria & Progressioni
            </h1>
          </div>

          <button
            type="button"
            (click)="refresh()"
            aria-label="Aggiorna storico"
            class="glass-pill spring-interact flex min-h-[44px] min-w-[44px] items-center justify-center rounded-2xl text-cyan-300 active:scale-[0.93]"
          >
            <svg class="h-4 w-4" viewBox="0 0 20 20" fill="currentColor">
              <path
                fill-rule="evenodd"
                d="M15.312 11.424a5.5 5.5 0 0 1-9.201 2.466l-.312-.311h2.433a.75.75 0 0 0 0-1.5H3.989a.75.75 0 0 0-.75.75v4.242a.75.75 0 0 0 1.5 0v-2.43l.31.31a7 7 0 0 0 11.712-3.138.75.75 0 0 0-1.449-.39Zm1.23-3.723a.75.75 0 0 0 .219-.53V2.929a.75.75 0 0 0-1.5 0V5.36l-.31-.31A7 7 0 0 0 3.239 8.188a.75.75 0 1 0 1.448.389A5.5 5.5 0 0 1 13.89 6.11l.311.31h-2.432a.75.75 0 0 0 0 1.5h4.243a.75.75 0 0 0 .53-.219Z"
                clip-rule="evenodd"
              />
            </svg>
          </button>
        </div>
      </header>

      <main class="flex-1 space-y-4 px-4 pt-4">
        @if (historyService.errorMessage(); as err) {
          <div
            class="hud-card rounded-3xl border-rose-500/40 bg-rose-500/[0.08] p-4 text-sm text-rose-200"
          >
            <p class="font-semibold">{{ err }}</p>
            <button
              type="button"
              (click)="refresh()"
              class="spring-interact mt-3 min-h-[44px] rounded-2xl border border-rose-400/35 bg-rose-500/20 px-4 text-xs font-bold uppercase text-rose-100 active:scale-[0.93]"
            >
              Riprova
            </button>
          </div>
        }

        @if (historyService.isLoading() && historyService.sessions().length === 0) {
          <div class="grid grid-cols-3 gap-2.5">
            @for (i of [1, 2, 3]; track i) {
              <div class="hud-card h-20 animate-pulse rounded-2xl"></div>
            }
          </div>
          <div class="hud-card h-56 animate-pulse rounded-3xl"></div>
          <div class="hud-card h-32 animate-pulse rounded-3xl"></div>
        } @else if (historyService.sessions().length === 0) {
          <!-- Empty HUD State -->
          <div class="hud-card overflow-hidden rounded-[28px] p-6 text-center">
            <div
              aria-hidden="true"
              class="hud-scanlines pointer-events-none absolute inset-0 opacity-45"
            ></div>
            <div class="relative">
              <span
                class="font-mono text-[10px] font-black uppercase tracking-widest text-cyan-300"
              >
                No Mission Logs Yet
              </span>
              <h2 class="mt-2 text-lg font-black text-white">
                Nessun allenamento archiviato
              </h2>
              <p class="mt-1.5 text-xs leading-relaxed text-zinc-400">
                Completa la tua prima seduta dalla Home per sbloccare grafici di
                volume, personal best e storico esercizi.
              </p>
              <button
                type="button"
                (click)="goHome()"
                class="spring-interact mt-5 min-h-[48px] rounded-2xl bg-gradient-to-r from-cyan-400 to-amber-400 px-6 text-xs font-black uppercase tracking-wider text-[#05070D] active:scale-[0.93]"
              >
                Torna alle Schede
              </button>
            </div>
          </div>
        } @else {
          <!-- KPI Bento Row -->
          <section class="grid grid-cols-3 gap-2.5">
            <div class="hud-card rounded-2xl p-3.5">
              <span
                class="block font-mono text-[10px] font-bold uppercase tracking-wider text-cyan-300/80"
              >
                Sedute
              </span>
              <span class="mt-1 block text-xl font-black text-white tabular-nums">
                {{ historyService.totalSessions() }}
              </span>
            </div>

            <div class="hud-card rounded-2xl border-emerald-400/25 p-3.5">
              <span
                class="block font-mono text-[10px] font-bold uppercase tracking-wider text-emerald-300/85"
              >
                Volume Tot
              </span>
              <span
                class="mt-1 block text-xl font-black text-emerald-400 tabular-nums"
              >
                {{ formatCompactKg(historyService.totalVolumeKg()) }}
              </span>
            </div>

            <div class="hud-card rounded-2xl p-3.5">
              <span
                class="block font-mono text-[10px] font-bold uppercase tracking-wider text-amber-300/85"
              >
                Media
              </span>
              <span class="mt-1 block text-xl font-black text-white tabular-nums">
                {{ historyService.avgDurationMinutes() }}m
              </span>
            </div>
          </section>

          <!-- HUD Performance Chart Card -->
          <section class="hud-card overflow-hidden rounded-[26px] p-4">
            <div
              aria-hidden="true"
              class="hud-scanlines pointer-events-none absolute inset-0 opacity-40"
            ></div>

            <div class="relative">
              <!-- Chart Mode Switcher -->
              <div class="flex items-center justify-between gap-2">
                <span
                  class="font-mono text-[10px] font-black uppercase tracking-widest text-zinc-400"
                >
                  Analisi Performance
                </span>

                <div class="glass-pill flex rounded-xl p-1">
                  <button
                    type="button"
                    (click)="chartMode.set('volume')"
                    class="spring-interact rounded-lg px-2.5 py-1 font-mono text-[10px] font-black uppercase tracking-wider active:scale-[0.93]"
                    [style.background-color]="
                      chartMode() === 'volume' ? '#06B6D4' : 'transparent'
                    "
                    [style.color]="
                      chartMode() === 'volume' ? '#05070D' : '#A1A1AA'
                    "
                  >
                    Volume
                  </button>
                  <button
                    type="button"
                    (click)="chartMode.set('progression')"
                    class="spring-interact rounded-lg px-2.5 py-1 font-mono text-[10px] font-black uppercase tracking-wider active:scale-[0.93]"
                    [style.background-color]="
                      chartMode() === 'progression' ? '#F59E0B' : 'transparent'
                    "
                    [style.color]="
                      chartMode() === 'progression' ? '#05070D' : '#A1A1AA'
                    "
                  >
                    Carichi
                  </button>
                </div>
              </div>

              @if (chartMode() === 'volume') {
                <!-- Neon Volume Bar Chart (Last 8 Sessions) -->
                <div class="mt-4">
                  <div class="flex h-40 items-end justify-between gap-2 px-1">
                    @for (bar of volumeBars(); track bar.id) {
                      <div
                        [attr.data-split]="bar.splitType"
                        class="flex h-full flex-1 flex-col items-center justify-end gap-1.5"
                      >
                        <span
                          class="font-mono text-[9px] font-bold text-zinc-300 tabular-nums"
                        >
                          {{ formatCompactKg(bar.volumeKg) }}
                        </span>

                        <div
                          class="relative flex w-full max-w-[30px] flex-1 items-end rounded-t-xl bg-white/[0.04] p-0.5"
                        >
                          <div
                            class="w-full rounded-t-lg transition-[height] duration-500 ease-out"
                            [style.height.%]="bar.heightPct"
                            style="
                              background: linear-gradient(180deg, var(--accent), var(--accent-soft));
                              box-shadow: 0 0 16px -2px var(--accent-glow);
                            "
                          ></div>
                        </div>

                        <span
                          class="font-mono text-[9px] font-semibold text-zinc-400 tabular-nums"
                        >
                          {{ bar.label }}
                        </span>
                      </div>
                    }
                  </div>
                </div>
              } @else {
                <!-- Exercise Load Progression Line Chart -->
                @if (historyService.exerciseTrends().length > 0) {
                  <div class="mt-3 flex gap-1.5 overflow-x-auto pb-1.5">
                    @for (trend of historyService.exerciseTrends(); track trend.exerciseId) {
                      @let isSelected = selectedTrend()?.exerciseId === trend.exerciseId;
                      <button
                        type="button"
                        (click)="selectedExerciseId.set(trend.exerciseId)"
                        class="spring-interact shrink-0 rounded-xl border px-2.5 py-1.5 text-[11px] font-bold active:scale-[0.93]"
                        [style.background-color]="
                          isSelected
                            ? 'rgba(245, 158, 11, 0.2)'
                            : 'rgba(255, 255, 255, 0.04)'
                        "
                        [style.border-color]="
                          isSelected
                            ? 'rgba(245, 158, 11, 0.55)'
                            : 'rgba(255, 255, 255, 0.1)'
                        "
                        [style.color]="isSelected ? '#FCD34D' : '#D4D4D8'"
                      >
                        {{ trend.exerciseName }}
                      </button>
                    }
                  </div>

                  @if (selectedTrend(); as trend) {
                    <div class="mt-3">
                      <div class="mb-2 flex items-center justify-between">
                        <span class="text-xs font-bold text-zinc-200">
                          {{ trend.muscleGroup }}
                        </span>
                        <span
                          class="rounded-lg border border-amber-400/40 bg-amber-500/15 px-2 py-0.5 font-mono text-[10px] font-black text-amber-300 tabular-nums"
                        >
                          PB {{ trend.personalBestKg }} KG
                        </span>
                      </div>

                      <svg
                        viewBox="0 0 320 120"
                        class="h-32 w-full overflow-visible"
                      >
                        <defs>
                          <linearGradient
                            id="hud-line-grad"
                            x1="0"
                            y1="0"
                            x2="1"
                            y2="0"
                          >
                            <stop offset="0%" stop-color="#06B6D4" />
                            <stop offset="100%" stop-color="#F59E0B" />
                          </linearGradient>
                          <linearGradient
                            id="hud-area-grad"
                            x1="0"
                            y1="0"
                            x2="0"
                            y2="1"
                          >
                            <stop
                              offset="0%"
                              stop-color="#06B6D4"
                              stop-opacity="0.32"
                            />
                            <stop
                              offset="100%"
                              stop-color="#06B6D4"
                              stop-opacity="0"
                            />
                          </linearGradient>
                        </defs>

                        <!-- Grid lines -->
                        <line
                          x1="12"
                          y1="20"
                          x2="308"
                          y2="20"
                          stroke="rgba(255,255,255,0.08)"
                          stroke-dasharray="3 4"
                        />
                        <line
                          x1="12"
                          y1="60"
                          x2="308"
                          y2="60"
                          stroke="rgba(255,255,255,0.08)"
                          stroke-dasharray="3 4"
                        />
                        <line
                          x1="12"
                          y1="100"
                          x2="308"
                          y2="100"
                          stroke="rgba(255,255,255,0.08)"
                        />

                        @if (trendAreaPath()) {
                          <path
                            [attr.d]="trendAreaPath()"
                            fill="url(#hud-area-grad)"
                          />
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
                            fill="#F3F4F6"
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
                  <p class="mt-4 text-xs text-zinc-400">
                    Nessun log disponibile per tracciare le progressioni.
                  </p>
                }
              }
            </div>
          </section>

          <!-- Completed Sessions List -->
          <section class="space-y-3">
            <div class="flex items-center justify-between px-1">
              <h2
                class="font-mono text-[10px] font-black uppercase tracking-widest text-zinc-400"
              >
                Registro Sedute ({{ historyService.sessions().length }})
              </h2>
            </div>

            @for (item of historyService.sessions(); track item.session.id) {
              @let expanded = expandedSessionId() === item.session.id;

              <article
                [attr.data-split]="item.splitType"
                class="hud-card overflow-hidden rounded-[24px]"
                [style.border-color]="
                  expanded ? 'var(--accent-border)' : 'rgba(255,255,255,0.1)'
                "
              >
                <button
                  type="button"
                  (click)="toggleSession(item.session.id)"
                  class="spring-interact flex w-full items-center justify-between gap-3 p-4 text-left active:scale-[0.98]"
                >
                  <div class="min-w-0">
                    <div class="flex flex-wrap items-center gap-2">
                      <span
                        class="rounded-lg border px-2 py-0.5 font-mono text-[10px] font-black uppercase tracking-wider"
                        style="
                          background-color: var(--accent-soft);
                          border-color: var(--accent-border);
                          color: var(--accent);
                        "
                      >
                        {{ splitLabel(item.splitType) }}
                      </span>
                      <span
                        class="font-mono text-[11px] font-semibold text-zinc-400 tabular-nums"
                      >
                        {{ formatSessionDate(item.session.completed_at) }}
                      </span>
                    </div>

                    <h3 class="mt-1.5 truncate text-sm font-black text-white">
                      {{ item.workoutName }}
                    </h3>

                    <div
                      class="mt-1 flex items-center gap-3 font-mono text-[11px] text-zinc-400 tabular-nums"
                    >
                      <span>{{ item.workingSetsCount }} serie</span>
                      <span>·</span>
                      <span class="text-emerald-300 font-bold">
                        {{ item.totalVolumeKg }} kg
                      </span>
                      @if (item.session.duration_minutes) {
                        <span>·</span>
                        <span>{{ item.session.duration_minutes }} min</span>
                      }
                    </div>
                  </div>

                  <svg
                    class="h-5 w-5 shrink-0 text-zinc-400 transition-transform duration-200"
                    [class.rotate-180]="expanded"
                    viewBox="0 0 20 20"
                    fill="currentColor"
                  >
                    <path
                      fill-rule="evenodd"
                      d="M5.22 8.22a.75.75 0 0 1 1.06 0L10 11.94l3.72-3.72a.75.75 0 1 1 1.06 1.06l-4.25 4.25a.75.75 0 0 1-1.06 0L5.22 9.28a.75.75 0 0 1 0-1.06Z"
                      clip-rule="evenodd"
                    />
                  </svg>
                </button>

                @if (expanded) {
                  <div
                    class="border-t border-white/8 bg-black/25 px-4 py-3 space-y-2.5"
                  >
                    @if (item.session.notes) {
                      <p
                        class="rounded-xl border border-white/8 bg-white/[0.03] px-3 py-2 text-xs italic text-zinc-300"
                      >
                        "{{ item.session.notes }}"
                      </p>
                    }

                    @for (ex of item.exercises; track ex.exerciseId) {
                      <div
                        class="rounded-xl border border-white/8 bg-white/[0.025] p-2.5"
                      >
                        <div class="flex items-center justify-between gap-2">
                          <span class="text-xs font-bold text-white">
                            {{ ex.exerciseName }}
                          </span>
                          <span
                            class="font-mono text-[10px] font-bold text-cyan-300 tabular-nums"
                          >
                            MAX {{ ex.maxWeightKg }}kg
                          </span>
                        </div>
                        <div class="mt-1.5 flex flex-wrap gap-1.5">
                          @for (s of ex.sets; track s.id) {
                            <span
                              class="rounded-lg border px-2 py-0.5 font-mono text-[11px] font-bold tabular-nums"
                              [class.border-amber-400/30]="s.is_warmup"
                              [class.text-amber-300]="s.is_warmup"
                              [class.border-white/10]="!s.is_warmup"
                              [class.text-zinc-200]="!s.is_warmup"
                            >
                              @if (s.is_warmup) {
                                W:
                              }
                              {{ s.weight_kg }}×{{ s.reps }}
                            </span>
                          }
                        </div>
                      </div>
                    }
                  </div>
                }
              </article>
            }
          </section>
        }
      </main>
    </div>
  `,
})
export class HistoryComponent implements OnInit {
  protected readonly historyService = inject(HistoryService);
  private readonly router = inject(Router);

  protected readonly chartMode = signal<'volume' | 'progression'>('volume');
  protected readonly selectedExerciseId = signal<string | null>(null);
  protected readonly expandedSessionId = signal<string | null>(null);

  protected readonly volumeBars = computed<VolumeBarItem[]>(() => {
    const recent = [...this.historyService.sessions()]
      .slice(0, 8)
      .reverse();
    const maxVol = recent.reduce(
      (max, item) => (item.totalVolumeKg > max ? item.totalVolumeKg : max),
      1
    );

    return recent.map((item) => ({
      id: item.session.id,
      label: this.formatCompactDate(item.session.completed_at),
      volumeKg: item.totalVolumeKg,
      heightPct: Math.max(
        10,
        Math.round((item.totalVolumeKg / maxVol) * 100)
      ),
      splitType: item.splitType,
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
    void this.historyService.loadHistory();
  }

  protected goHome(): void {
    void this.router.navigate(['/']);
  }

  protected refresh(): void {
    void this.historyService.loadHistory();
  }

  protected toggleSession(sessionId: string): void {
    this.expandedSessionId.update((curr) =>
      curr === sessionId ? null : sessionId
    );
  }

  protected splitLabel(split: SplitType): string {
    return SPLIT_META[split].shortLabel;
  }

  protected formatSessionDate(iso: string | null): string {
    if (!iso) {
      return '';
    }
    return new Date(iso).toLocaleDateString('it-IT', {
      weekday: 'short',
      day: 'numeric',
      month: 'short',
    });
  }

  protected formatCompactDate(iso: string | null): string {
    if (!iso) {
      return '';
    }
    return new Date(iso).toLocaleDateString('it-IT', {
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
}
