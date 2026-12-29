import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  OnInit,
  signal,
} from '@angular/core';
import { Router } from '@angular/router';
import {
  detectLegacyUnparsedVariants,
  formatRestTime,
  SplitType,
  Workout,
  WorkoutCategory,
  WorkoutWithExercises,
} from '../../core/models';
import { AiCoachService } from '../../core/services/ai-coach.service';
import { UserPreferencesService } from '../../core/services/user-preferences.service';
import { WorkoutService } from '../../core/services/workout.service';
import { HistoryService } from '../history/history.service';
import { SmartImportModalComponent } from '../import/smart-import-modal.component';
import { OnboardingWizardComponent } from '../onboarding/onboarding-wizard.component';
import { HudBottomNavComponent } from '../shared/hud-bottom-nav.component';
import { HudHeaderComponent } from '../shared/hud-header.component';
import { I18nService } from '../shared/i18n.service';
import {
  VariantMigrationModalComponent,
  VariantMigrationPayload,
} from '../shared/variant-migration-modal.component';

import {
  computePlayerRpgProfile,
  estimateWorkoutXp,
} from '../shared/rpg-stats.util';

const WEEKLY_SESSION_TARGET = 3;
const GHOST_SESSION_THRESHOLD_MS = 4 * 60 * 60 * 1000;
const COACH_BANNER_DISMISSED_KEY = 'fittracker_coach_day_dismissed_v1';

@Component({
  selector: 'app-home',
  imports: [
    HudHeaderComponent,
    HudBottomNavComponent,
    SmartImportModalComponent,
    OnboardingWizardComponent,
    VariantMigrationModalComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="relative flex min-h-dvh flex-col justify-between">
      <app-hud-header
        [title]="i18n.t('header.homeTitle')"
        [level]="rpgProfile().level"
      >
        @if (!workoutService.isOnline() || workoutService.pendingSyncCount() > 0) {
          <span
            class="inline-flex items-center gap-1.5 rounded-sm border border-secondary/50 bg-secondary-container/70 px-2 py-1 font-mono text-[11px] font-semibold tracking-wider text-on-secondary-container uppercase tabular-nums"
          >
            <span
              class="h-1.5 w-1.5 rounded-full bg-secondary animate-pulse"
            ></span>
            @if (!workoutService.isOnline()) {
              {{ i18n.t('home.offline') }}
            } @else {
              {{ i18n.t('home.sync') }} {{ workoutService.pendingSyncCount() }}
            }
          </span>
        }
      </app-hud-header>

      <main class="relative z-10 flex flex-1 flex-col gap-4 px-4 pb-28">
        <!-- Import Success Toast -->
        @if (importSuccessMessage(); as msg) {
          <div
            class="flex items-center justify-between gap-3 rounded-md border border-tertiary/60 bg-tertiary-container/60 px-4 py-3 text-xs font-bold text-on-tertiary-container backdrop-blur-md"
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

        <!-- Legacy Inline Variants Migration Banner (#16) -->
        @if (showVariantMigrationBanner()) {
          <section
            class="flex flex-col gap-2.5 rounded-md border border-secondary/60 bg-secondary-container/20 p-3.5 shadow-[0_0_24px_rgba(245,158,11,0.18)] backdrop-blur-md"
          >
            <div class="flex items-start gap-2">
              <span class="material-symbols-outlined mt-0.5 shrink-0 text-[18px] text-secondary" aria-hidden="true">
                alt_route
              </span>
              <div class="min-w-0 flex-1">
                <span class="font-label text-[11px] tracking-wider text-secondary uppercase">
                  {{ i18n.t('migration.bannerTitle') }} ({{ legacyVariantCandidates().length }})
                </span>
                <p class="mt-0.5 font-body text-[12px] leading-snug text-on-surface-variant">
                  {{ i18n.t('migration.bannerDesc') }}
                </p>
              </div>
            </div>
            <div class="flex gap-2">
              <button
                type="button"
                (click)="showVariantMigrationModal.set(true)"
                class="spring-interact min-h-10 flex-1 rounded-sm bg-secondary px-3 font-mono text-[11px] font-bold text-on-secondary uppercase"
              >
                {{ i18n.t('migration.reviewBtn') }}
              </button>
              <button
                type="button"
                (click)="variantMigrationDismissed.set(true)"
                class="spring-interact min-h-10 rounded-sm border border-outline-variant bg-surface-container-low px-3 font-mono text-[11px] font-semibold text-on-surface-variant uppercase"
              >
                {{ i18n.t('migration.laterBtn') }}
              </button>
            </div>
          </section>
        }

        <!-- Ghost Session Alert (> 4 hours open) OR Active Mission Resume Banner -->
        @if (activeWorkout(); as inProgress) {
          @if (isGhostSession()) {
            <section
              class="flex flex-col gap-3 rounded-md border border-secondary bg-surface-container/90 p-4 shadow-[0_0_24px_rgba(245,158,11,0.22)] backdrop-blur-md"
            >
              <div class="flex items-start gap-2.5">
                <span
                  class="material-symbols-outlined mt-0.5 shrink-0 text-[20px] text-secondary"
                  aria-hidden="true"
                >
                  schedule
                </span>
                <div class="min-w-0 flex-1">
                  <span class="font-label text-[11px] tracking-wider text-secondary uppercase">
                    {{ i18n.t('home.ghostTitle') }}
                  </span>
                  <p class="mt-0.5 truncate font-headline text-[16px] font-bold text-on-surface">
                    {{ inProgress.name }} · {{ ghostElapsedLabel() }}
                  </p>
                  <p class="mt-0.5 font-body text-[12px] text-on-surface-variant">
                    {{ i18n.t('home.ghostDesc') }}
                  </p>
                </div>
              </div>

              <div class="grid grid-cols-3 gap-2">
                <button
                  type="button"
                  [disabled]="ghostActionBusy()"
                  (click)="completeGhostSession()"
                  class="spring-interact min-h-11 rounded-sm bg-tertiary px-2 font-mono text-[11px] font-bold text-on-tertiary uppercase disabled:opacity-50"
                >
                  {{ i18n.t('home.ghostComplete') }}
                </button>
                <button
                  type="button"
                  [disabled]="ghostActionBusy()"
                  (click)="resetGhostSessionTimer(inProgress.id)"
                  class="spring-interact min-h-11 rounded-sm border border-primary/60 bg-primary-container px-2 font-mono text-[11px] font-bold text-primary uppercase disabled:opacity-50"
                >
                  {{ i18n.t('home.ghostReset') }}
                </button>
                <button
                  type="button"
                  [disabled]="ghostActionBusy()"
                  (click)="discardGhostSession()"
                  class="spring-interact min-h-11 rounded-sm border border-error/60 bg-on-error/60 px-2 font-mono text-[11px] font-bold text-error uppercase disabled:opacity-50"
                >
                  {{ i18n.t('home.ghostDiscard') }}
                </button>
              </div>
            </section>
          } @else {
            <section
              class="flex items-center justify-between gap-3 rounded-md border bg-surface-container/85 p-3.5 backdrop-blur-md"
              [style.border-color]="categoryBorder(inProgress.split_type)"
              [style.box-shadow]="categoryGlow(inProgress.split_type)"
            >
              <div class="min-w-0">
                <div class="flex items-center gap-2">
                  <span
                    class="h-2 w-2 rounded-full animate-pulse"
                    [style.background-color]="categoryColor(inProgress.split_type)"
                  ></span>
                  <span
                    class="font-label text-[11px] tracking-wider uppercase"
                    [style.color]="categoryColor(inProgress.split_type)"
                  >
                    {{ i18n.t('home.activeMission') }}
                  </span>
                </div>
                <p class="mt-0.5 truncate font-headline text-[16px] font-bold text-on-surface">
                  {{ inProgress.name }}
                </p>
                <p class="font-mono text-[12px] text-on-surface-variant tabular-nums">
                  {{ i18n.t('home.started') }}
                  {{ formatSessionTime(workoutService.activeSession()?.started_at) }}
                </p>
              </div>

              <button
                type="button"
                (click)="openWorkout(inProgress.id)"
                class="spring-interact min-h-12 shrink-0 rounded-sm px-4 font-label text-[12px] font-bold tracking-wider text-on-primary uppercase"
                [style.background-color]="categoryColor(inProgress.split_type)"
              >
                {{ i18n.t('home.resume') }}
              </button>
            </section>
          }
        }

        <!-- Error Banner -->
        @if (workoutService.errorMessage(); as error) {
          <div
            class="rounded-md border border-error/50 bg-surface-container/85 p-4 text-sm text-on-surface backdrop-blur-md"
          >
            <p class="font-bold text-error">{{ error }}</p>
            <button
              type="button"
              (click)="reload()"
              class="spring-interact mt-3 min-h-12 rounded-sm border border-error/50 bg-on-error/60 px-4 font-label text-xs font-bold tracking-wider text-error uppercase"
            >
              {{ i18n.t('home.retry') }}
            </button>
          </div>
        }

        <!-- Arcade Wireframe Shimmer Skeleton Loaders -->
        @if (workoutService.isLoading() && workoutService.workouts().length === 0) {
          <div class="flex flex-col gap-4" aria-label="Loading workouts">
            <div class="arcade-skeleton flex flex-col gap-3 rounded-md p-4">
              <div class="flex items-center justify-between">
                <div class="arcade-skeleton-line h-3.5 w-28 rounded-sm"></div>
                <div class="arcade-skeleton-line h-4 w-20 rounded-sm"></div>
              </div>
              <div class="grid grid-cols-10 gap-1">
                @for (idx of segmentIndices; track idx) {
                  <div class="arcade-skeleton-line h-5 rounded-sm"></div>
                }
              </div>
              <div class="flex justify-between pt-1">
                <div class="arcade-skeleton-line h-4 w-24 rounded-sm"></div>
                <div class="arcade-skeleton-line h-4 w-24 rounded-sm"></div>
              </div>
            </div>

            <div class="arcade-skeleton flex flex-col gap-4 rounded-md p-5">
              <div class="flex items-start justify-between">
                <div class="flex flex-col gap-2">
                  <div class="arcade-skeleton-line h-3 w-36 rounded-sm"></div>
                  <div class="arcade-skeleton-line h-5 w-44 rounded-sm"></div>
                </div>
                <div class="arcade-skeleton-line h-6 w-16 rounded-sm"></div>
              </div>
              <div class="grid grid-cols-3 gap-2">
                <div class="arcade-skeleton-line h-16 rounded-sm"></div>
                <div class="arcade-skeleton-line h-16 rounded-sm"></div>
                <div class="arcade-skeleton-line h-16 rounded-sm"></div>
              </div>
              <div class="arcade-skeleton-line h-12 w-full rounded-sm"></div>
            </div>

            <div class="grid grid-cols-2 gap-3">
              <div class="arcade-skeleton h-28 rounded-md p-4"></div>
              <div class="arcade-skeleton h-28 rounded-md p-4"></div>
            </div>
          </div>
        } @else {
          <!-- 1. Segmented Retro Health-Bar for Weekly Progress -->
          <article
            class="flex w-full flex-col gap-3 rounded-md border border-outline-variant/80 border-t-on-surface/25 bg-surface-container/80 p-4 shadow-[0_12px_32px_rgba(0,0,0,0.55)] backdrop-blur-md"
          >
            <header class="flex items-center justify-between gap-2">
              <div class="flex items-center gap-2">
                <span
                  class="h-3 w-3 rounded-sm bg-primary shadow-[0_0_8px_rgba(6,182,212,0.8)]"
                  aria-hidden="true"
                ></span>
                <h2 class="font-label text-[12px] tracking-wider text-on-surface uppercase">
                  {{ i18n.t('home.weeklyHp') }}
                </h2>
              </div>
              <span class="font-mono text-[16px] font-bold text-primary tabular-nums">
                {{ weeklyPercent() }}% · {{ workoutService.sessionsLast7Days() }}/{{ weeklyTarget }}
              </span>
            </header>

            <!-- 10-Segment Retro Arcade Health Bar -->
            <div
              class="grid grid-cols-10 gap-1 rounded-sm border border-outline-variant/80 bg-surface-container-low p-1"
              role="img"
              [attr.aria-label]="
                'Weekly progress ' + weeklyPercent() + ' percent, ' + filledSegmentsCount() + ' of 10 segments filled'
              "
            >
              @for (idx of segmentIndices; track idx) {
                @let filled = idx < filledSegmentsCount();
                @let isAmberTier = idx >= 6;
                <div
                  class="h-5 rounded-sm transition-colors duration-200"
                  [class]="
                    filled
                      ? isAmberTier
                        ? 'bg-secondary shadow-[0_0_8px_rgba(245,158,11,0.65)]'
                        : 'bg-primary shadow-[0_0_8px_rgba(6,182,212,0.65)]'
                      : 'border border-outline-variant/60 bg-surface-container-high'
                  "
                ></div>
              }
            </div>

            <div class="grid grid-cols-2 gap-2 border-t border-outline-variant/60 pt-2">
              <div class="flex flex-col">
                <span class="font-mono text-[12px] font-semibold tracking-wider text-on-surface-variant uppercase">
                  {{ i18n.t('home.volume') }}
                </span>
                <span class="font-mono text-[16px] font-bold text-on-surface tabular-nums">
                  {{ formatNumber(weeklyVolumeKg()) }} kg
                </span>
              </div>
              <div class="flex flex-col text-right">
                <span class="font-mono text-[12px] font-semibold tracking-wider text-on-surface-variant uppercase">
                  {{ i18n.t('home.highScore') }}
                </span>
                <span class="font-mono text-[16px] font-bold text-secondary tabular-nums">
                  +{{ formatNumber(rpgProfile().totalXp) }} XP
                </span>
              </div>
            </div>
          </article>

          <!-- AI Coach Day-Reorder Proposal Banner (confirmation-first, never auto-switches) (#14) -->
          @if (showCoachDayBanner() && todayRecommendation(); as rec) {
            <section
              class="flex flex-col gap-2.5 rounded-md border border-primary/60 bg-primary-container/25 p-3.5 shadow-[0_0_24px_rgba(6,182,212,0.18)] backdrop-blur-md"
            >
              <div class="flex items-start justify-between gap-2">
                <div class="min-w-0">
                  <div class="flex items-center gap-1.5">
                    <span class="h-2 w-2 rounded-sm bg-primary shadow-[0_0_8px_#06B6D4]"></span>
                    <span class="font-label text-[11px] tracking-wider text-primary uppercase">
                      {{ i18n.t('home.coachSuggestionTitle') }}
                    </span>
                  </div>
                  <p class="mt-1 font-headline text-[15px] font-bold text-on-surface">
                    {{ rec.recommendedWorkoutName }}
                    <span class="font-mono text-[11px] font-normal text-on-surface-variant">
                      ({{ i18n.t('home.coachKeepRotation') }}: {{ rec.baseRotationWorkoutName }})
                    </span>
                  </p>
                  <p class="mt-0.5 font-body text-[12px] text-on-surface-variant">
                    {{
                      i18n.lang() === 'en'
                        ? rec.reasonsEn.join(' ')
                        : rec.reasonsIt.join(' ')
                    }}
                  </p>
                </div>
              </div>

              <div class="flex flex-wrap gap-2">
                <button
                  type="button"
                  (click)="acceptCoachRecommendation(rec.recommendedWorkoutId, rec.recommendedSplitType)"
                  class="spring-interact min-h-11 flex-1 rounded-sm bg-primary px-3 font-mono text-[11px] font-bold text-on-primary uppercase"
                >
                  {{ i18n.t('home.coachAcceptToday') }}
                </button>
                <button
                  type="button"
                  (click)="showSplitSwitcher.set(true); dismissCoachSuggestion()"
                  class="spring-interact min-h-11 rounded-sm border border-outline-variant bg-surface-container-low px-3 font-mono text-[11px] font-bold text-on-surface uppercase hover:border-primary"
                >
                  {{ i18n.t('home.coachChooseOther') }}
                </button>
                <button
                  type="button"
                  (click)="dismissCoachSuggestion()"
                  class="spring-interact min-h-11 rounded-sm border border-outline-variant/70 bg-surface-container-low px-3 font-mono text-[11px] font-semibold text-on-surface-variant uppercase"
                >
                  {{ i18n.t('home.coachDismiss') }}
                </button>
              </div>
            </section>
          }

          <!-- 2. Bold 'INSERT COIN / START MISSION' Hero Card + Daily Split Switcher + Cartridge Preview -->
          @if (activeHeroWorkout(); as hero) {
            @let heroInProgress = workoutService.activeSession()?.workout_id === hero.id;
            @let heroCat = getCategoryMeta(hero.split_type);
            <article
              class="relative flex w-full flex-col gap-4 overflow-hidden rounded-md border bg-surface-container/85 p-5 backdrop-blur-md"
              [style.border-color]="categoryBorder(hero.split_type)"
              [style.box-shadow]="categoryGlow(hero.split_type)"
            >
              <!-- Top arcade cabinet accent bar in category color -->
              <div
                class="absolute top-0 right-0 left-0 h-1"
                [style.background-color]="heroCat.colorHex"
                [style.box-shadow]="'0 0 12px ' + heroCat.colorHex"
                aria-hidden="true"
              ></div>

              <header class="flex flex-col gap-3">
                <div class="flex items-center justify-between gap-2">
                  <span
                    class="min-w-0 truncate font-label text-[11px] tracking-wider whitespace-nowrap uppercase sm:text-[12px]"
                    [style.color]="heroCat.colorHex"
                  >
                    {{ i18n.t('home.insertCoin') }} · {{ heroCat.shortLabel }}
                  </span>
                  <span
                    class="shrink-0 rounded-sm border border-accent-magenta/60 bg-magenta-container px-2 py-0.5 font-mono text-[11px] font-semibold whitespace-nowrap text-on-magenta-container uppercase tabular-nums sm:text-[12px]"
                  >
                    +{{ estimateXp(hero) }} XP
                  </span>
                </div>

                <div class="min-w-0">
                  <h2 class="font-headline text-[18px] leading-6 font-bold text-on-surface">
                    {{ hero.name }}
                  </h2>
                  <p class="mt-0.5 font-body text-[12px] text-on-surface-variant">
                    {{ hero.exercises.length }} {{ i18n.t('home.exercises') }}
                    @if (getUniqueMuscleGroups(hero).length > 0) {
                      · {{ getUniqueMuscleGroups(hero).slice(0, 3).join(', ') }}
                    }
                  </p>
                </div>

                <div
                  class="grid gap-2"
                  [class]="workoutService.workouts().length > 1 ? 'grid-cols-2' : 'grid-cols-1'"
                >
                  <button
                    type="button"
                    (click)="openPreview(hero)"
                    class="spring-interact inline-flex min-h-10 items-center justify-center gap-1.5 rounded-sm border border-outline-variant bg-surface-container-low px-2.5 py-1.5 font-mono text-[10px] font-semibold tracking-wider whitespace-nowrap text-on-surface uppercase hover:border-primary hover:text-primary"
                  >
                    <span class="material-symbols-outlined text-[15px]" aria-hidden="true">
                      visibility
                    </span>
                    <span>{{ i18n.t('home.previewBtn') }}</span>
                  </button>

                  @if (workoutService.workouts().length > 1) {
                    <button
                      type="button"
                      (click)="showSplitSwitcher.set(!showSplitSwitcher())"
                      class="spring-interact inline-flex min-h-10 items-center justify-center gap-1.5 rounded-sm border border-outline-variant bg-surface-container-low px-2.5 py-1.5 font-mono text-[10px] font-semibold tracking-wider whitespace-nowrap text-primary uppercase hover:border-primary"
                    >
                      <span class="material-symbols-outlined text-[15px]" aria-hidden="true">
                        swap_horiz
                      </span>
                      <span>
                        {{
                          showSplitSwitcher()
                            ? i18n.t('home.closeSwitcher')
                            : i18n.t('home.switchSplit')
                        }}
                      </span>
                    </button>
                  }
                </div>
              </header>

              <!-- Flexible Daily Split Switcher Drawer -->
              @if (showSplitSwitcher()) {
                <div
                  class="flex flex-col gap-2 rounded-sm border border-primary/40 bg-surface-container-low/95 p-3"
                >
                  <div class="flex items-center justify-between gap-2">
                    <span class="font-mono text-[11px] font-semibold text-on-surface-variant">
                      {{ i18n.t('home.chooseSplitHint') }}
                    </span>
                    @if (selectedWorkoutId() !== null) {
                      <button
                        type="button"
                        (click)="resetSplitSelection()"
                        class="spring-interact rounded-sm border border-secondary/50 bg-secondary-container/60 px-2 py-0.5 font-mono text-[10px] font-bold text-secondary uppercase"
                      >
                        {{ i18n.t('home.autoRecommended') }}
                      </button>
                    }
                  </div>

                  <div class="flex flex-wrap gap-1.5">
                    @for (w of workoutService.workouts(); track w.id) {
                      @let isChosen = hero.id === w.id;
                      @let isRec = workoutService.recommendedWorkoutId() === w.id;
                      @let cat = getCategoryMeta(w.split_type);
                      <button
                        type="button"
                        (click)="selectSplit(w.id)"
                        class="spring-interact flex min-h-10 items-center gap-1.5 rounded-sm border px-2.5 py-1.5 font-mono text-[11px] font-bold uppercase"
                        [style.border-color]="isChosen ? cat.colorHex : 'rgba(46,48,56,0.9)'"
                        [style.background-color]="
                          isChosen ? userPreferences.hexToRgba(cat.colorHex, 0.18) : '#111624'
                        "
                        [style.color]="isChosen ? cat.colorHex : '#A9ABB4'"
                      >
                        <span
                          class="h-2 w-2 rounded-full"
                          [style.background-color]="cat.colorHex"
                        ></span>
                        <span>{{ cat.shortLabel }}</span>
                        <span class="font-body text-[11px] font-normal text-on-surface normal-case">
                          · {{ w.name }}
                        </span>
                        @if (isRec) {
                          <span class="rounded-sm bg-secondary-container px-1 text-[9px] text-secondary">
                            {{ i18n.t('home.recommended') }}
                          </span>
                        }
                      </button>
                    }
                  </div>
                </div>
              }

              <!-- Mission Exercise Preview (First 3 Exercises) -->
              @if (hero.exercises.length > 0) {
                <div class="grid grid-cols-3 gap-2">
                  @for (ex of hero.exercises.slice(0, 3); track ex.id; let i = $index) {
                    <div
                      class="flex flex-col gap-1 rounded-sm border border-outline-variant/80 bg-surface-container-low/90 p-2"
                    >
                      <span
                        class="font-mono text-[12px] font-semibold uppercase tabular-nums"
                        [style.color]="heroCat.colorHex"
                      >
                        0{{ i + 1 }}
                      </span>
                      <span class="line-clamp-1 font-body text-[12px] font-bold text-on-surface">
                        {{ ex.name }}
                      </span>
                      <span class="font-mono text-[11px] font-medium text-on-surface-variant tabular-nums">
                        {{ ex.target_sets }} × {{ ex.target_reps }}
                      </span>
                    </div>
                  }
                </div>
              }

              <footer>
                <button
                  type="button"
                  (click)="openWorkout(hero.id)"
                  class="spring-interact flex min-h-12 w-full items-center justify-center gap-2 rounded-sm px-6 py-3 font-label text-[13px] font-bold tracking-wider text-on-primary uppercase focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                  [style.background-color]="heroCat.colorHex"
                  [style.box-shadow]="'0 0 24px ' + userPreferences.hexToRgba(heroCat.colorHex, 0.42)"
                >
                  <span
                    class="material-symbols-outlined text-[18px]"
                    style="font-variation-settings: 'FILL' 1;"
                    aria-hidden="true"
                  >
                    play_arrow
                  </span>
                  <span>
                    {{
                      heroInProgress
                        ? i18n.t('home.resumeMission')
                        : i18n.t('home.startMission')
                    }}
                  </span>
                </button>
              </footer>
            </article>
          } @else {
            <!-- Empty Workouts State -->
            <article
              class="flex flex-col items-center gap-3 rounded-md border border-outline-variant/80 bg-surface-container/80 p-6 text-center backdrop-blur-md"
            >
              <span class="font-label text-[12px] text-secondary uppercase">
                {{ i18n.t('home.noCartridges') }}
              </span>
              <p class="font-body text-[14px] text-on-surface-variant">
                {{ i18n.t('home.noCartridgesDesc') }}
              </p>
              <button
                type="button"
                (click)="showImportModal.set(true)"
                class="spring-interact min-h-12 rounded-sm bg-primary px-6 font-label text-[13px] font-bold tracking-wider text-on-primary uppercase"
              >
                {{ i18n.t('home.loadCartridge') }}
              </button>
            </article>
          }

          <!-- 3. Compact Arcade Cartridge Tiles Below -->
          @if (otherWorkouts().length > 0) {
            <section aria-label="Arcade Cartridges" class="flex flex-col gap-2">
              <div class="flex items-center justify-between">
                <h2 class="font-label text-[12px] tracking-wider text-on-surface-variant uppercase">
                  {{ i18n.t('home.selectCartridge') }}
                </h2>
                <span class="font-mono text-[12px] font-semibold text-accent-magenta uppercase">
                  {{ otherWorkouts().length + 1 }}P {{ i18n.t('home.ready') }}
                </span>
              </div>

              <div class="grid grid-cols-2 items-stretch gap-3">
                @for (workout of otherWorkouts(); track workout.id; let idx = $index) {
                  @let isInProgress = workoutService.activeSession()?.workout_id === workout.id;
                  @let cat = getCategoryMeta(workout.split_type);
                  <article
                    class="relative flex h-full flex-col justify-between gap-2.5 overflow-hidden rounded-md border bg-surface-container/80 p-3.5 backdrop-blur-md"
                    [style.border-color]="userPreferences.hexToRgba(cat.colorHex, 0.45)"
                    [style.border-top-color]="cat.colorHex"
                  >
                    <div class="flex w-full items-center justify-between gap-1.5">
                      <span
                        class="truncate font-mono text-[11px] font-semibold uppercase"
                        [style.color]="cat.colorHex"
                      >
                        {{
                          isInProgress
                            ? i18n.t('home.live')
                            : cat.shortLabel
                        }}
                      </span>
                      <button
                        type="button"
                        (click)="openPreview(workout)"
                        [attr.aria-label]="i18n.t('home.previewBtn') + ' ' + workout.name"
                        class="spring-interact inline-flex min-h-8 min-w-8 items-center justify-center rounded-sm border border-outline-variant/80 bg-surface-container-low text-on-surface-variant hover:border-primary hover:text-primary"
                      >
                        <span class="material-symbols-outlined text-[15px]" aria-hidden="true">
                          visibility
                        </span>
                      </button>
                    </div>

                    <button
                      type="button"
                      (click)="openWorkout(workout.id)"
                      class="spring-interact flex flex-1 flex-col justify-between gap-2 text-left"
                    >
                      <div class="flex flex-col gap-1">
                        <h3 class="line-clamp-2 font-headline text-[15px] leading-5 font-bold text-on-surface">
                          {{ workout.name }}
                        </h3>
                        <p class="line-clamp-1 font-body text-[12px] text-on-surface-variant">
                          {{ workout.exercises.length }} ex ·
                          {{ getUniqueMuscleGroups(workout).slice(0, 2).join(' & ') || cat.label }}
                        </p>
                      </div>
                      <span
                        class="font-mono text-[11px] font-semibold tabular-nums"
                        [style.color]="cat.colorHex"
                      >
                        +{{ estimateXp(workout) }} XP
                      </span>
                    </button>
                  </article>
                }
              </div>
            </section>
          }

          <!-- Quick Smart Import Trigger + Rotation Telemetry -->
          <div class="flex items-center justify-between gap-3 rounded-md border border-outline-variant/70 bg-surface-container-low/80 px-3.5 py-2.5">
            <div class="min-w-0">
              <span class="block font-mono text-[11px] font-semibold tracking-wider text-primary uppercase">
                {{ i18n.t('home.rotationSync') }}
              </span>
              <p class="truncate font-body text-[12px] text-on-surface-variant">
                {{ lastSessionLabel() }}
              </p>
            </div>
            <button
              type="button"
              (click)="showImportModal.set(true)"
              class="spring-interact min-h-10 shrink-0 rounded-sm border border-accent-magenta/50 bg-magenta-container/60 px-3 font-mono text-[11px] font-semibold tracking-wider text-on-magenta-container uppercase hover:border-accent-magenta"
            >
              {{ i18n.t('home.importBtn') }}
            </button>
          </div>
        }
      </main>

      <app-hud-bottom-nav />

      <!-- Cartridge Preview Detailed Sheet Modal -->
      @if (previewWorkout(); as preview) {
        @let previewCat = getCategoryMeta(preview.split_type);
        <div
          class="fixed inset-0 z-[60] flex items-end justify-center bg-black/80 px-3 pt-[calc(env(safe-area-inset-top)+0.75rem)] pb-[calc(env(safe-area-inset-bottom)+0.75rem)] backdrop-blur-md sm:items-center"
        >
          <article
            role="dialog"
            aria-labelledby="cartridge-preview-title"
            class="flex max-h-[88dvh] w-full max-w-md flex-col overflow-hidden rounded-md border bg-surface-container/95 shadow-[0_0_36px_rgba(6,182,212,0.24)]"
            [style.border-color]="previewCat.colorHex"
          >
            <header class="flex items-start justify-between gap-3 border-b border-outline-variant/80 px-4 py-3.5">
              <div class="min-w-0">
                <div class="flex items-center gap-2">
                  <span class="font-label text-[11px] uppercase" [style.color]="previewCat.colorHex">
                    {{ i18n.t('home.previewTitle') }}
                  </span>
                  <span
                    class="rounded-sm border px-1.5 py-0.5 font-mono text-[10px] font-bold uppercase"
                    [style.border-color]="previewCat.colorHex"
                    [style.color]="previewCat.colorHex"
                    [style.background-color]="userPreferences.hexToRgba(previewCat.colorHex, 0.14)"
                  >
                    {{ previewCat.shortLabel }}
                  </span>
                </div>
                <h2
                  id="cartridge-preview-title"
                  class="mt-1 truncate font-headline text-[18px] font-bold text-on-surface"
                >
                  {{ preview.name }}
                </h2>
                @if (preview.description) {
                  <p class="mt-0.5 font-body text-[12px] text-on-surface-variant">
                    {{ preview.description }}
                  </p>
                }
              </div>

              <button
                type="button"
                (click)="closePreview()"
                [attr.aria-label]="i18n.t('home.closePreview')"
                class="spring-interact inline-flex min-h-11 min-w-11 items-center justify-center rounded-sm border border-outline-variant bg-surface-container-low text-on-surface"
              >
                <span class="material-symbols-outlined text-[20px]" aria-hidden="true">
                  close
                </span>
              </button>
            </header>

            <div class="flex flex-1 flex-col gap-2 overflow-y-auto px-4 py-3.5">
              @for (ex of preview.exercises; track ex.id; let idx = $index) {
                <div
                  class="flex flex-col gap-1 rounded-sm border border-outline-variant/80 bg-surface-container-low/90 p-3"
                >
                  <div class="flex items-start justify-between gap-2">
                    <div class="min-w-0">
                      <span
                        class="font-mono text-[11px] font-semibold uppercase"
                        [style.color]="previewCat.colorHex"
                      >
                        0{{ idx + 1 }} · {{ ex.muscle_group }}
                      </span>
                      <h3 class="font-headline text-[15px] font-bold text-on-surface">
                        {{ ex.name }}
                      </h3>
                      @if (ex.variants && ex.variants.length > 0) {
                        <p class="mt-0.5 font-mono text-[10px] text-secondary">
                          Alt: {{ ex.variants.join(' / ') }}
                        </p>
                      }
                    </div>

                    <div class="flex shrink-0 flex-col items-end">
                      <span class="font-mono text-[13px] font-bold text-on-surface tabular-nums">
                        {{ ex.target_sets }} × {{ ex.target_reps }}
                      </span>
                      <span class="font-mono text-[10px] text-secondary tabular-nums">
                        {{ i18n.t('home.previewRest') }} {{ formatRest(ex.rest_seconds) }}
                      </span>
                    </div>
                  </div>
                  @if (ex.notes) {
                    <p class="font-body text-[12px] text-on-surface-variant">
                      {{ ex.notes }}
                    </p>
                  }
                </div>
              }
            </div>

            <footer class="flex gap-2 border-t border-outline-variant/80 bg-surface-container-low/95 px-4 py-3">
              <button
                type="button"
                (click)="closePreview()"
                class="spring-interact min-h-12 rounded-sm border border-outline-variant bg-surface-container px-4 font-label text-[12px] text-on-surface-variant uppercase"
              >
                {{ i18n.t('home.closePreview') }}
              </button>
              <button
                type="button"
                (click)="startFromPreview(preview.id)"
                class="spring-interact min-h-12 flex-1 rounded-sm px-4 font-label text-[12px] font-bold tracking-wider text-on-primary uppercase"
                [style.background-color]="previewCat.colorHex"
              >
                {{ i18n.t('home.startMission') }}
              </button>
            </footer>
          </article>
        </div>
      }

      @if (showImportModal()) {
        <app-smart-import-modal
          (closed)="showImportModal.set(false)"
          (imported)="onWorkoutImported($event)"
        />
      }

      @if (showOnboarding()) {
        <app-onboarding-wizard (completed)="onOnboardingCompleted()" />
      }

      @if (showVariantMigrationModal()) {
        <app-variant-migration-modal
          [candidates]="legacyVariantCandidates()"
          [isSaving]="isMigratingVariants()"
          (closed)="showVariantMigrationModal.set(false)"
          (confirmed)="applyVariantMigration($event)"
        />
      }
    </div>
  `,
})
export class HomeComponent implements OnInit {
  protected readonly workoutService = inject(WorkoutService);
  protected readonly historyService = inject(HistoryService);
  protected readonly userPreferences = inject(UserPreferencesService);
  protected readonly aiCoach = inject(AiCoachService);
  protected readonly i18n = inject(I18nService);
  private readonly router = inject(Router);

  protected readonly weeklyTarget = WEEKLY_SESSION_TARGET;
  protected readonly segmentIndices = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9];

  protected readonly showImportModal = signal(false);
  protected readonly showVariantMigrationModal = signal(false);
  protected readonly variantMigrationDismissed = signal(false);
  protected readonly isMigratingVariants = signal(false);
  protected readonly importSuccessMessage = signal<string | null>(null);

  protected readonly legacyVariantCandidates = computed(() =>
    detectLegacyUnparsedVariants(this.workoutService.workouts())
  );

  protected readonly showVariantMigrationBanner = computed(
    () =>
      !this.variantMigrationDismissed() &&
      this.legacyVariantCandidates().length > 0
  );
  protected readonly selectedWorkoutId = this.workoutService.selectedWorkoutId;
  protected readonly showSplitSwitcher = signal(false);
  protected readonly coachSuggestionDismissed = signal(
    typeof sessionStorage !== 'undefined' &&
      sessionStorage.getItem(COACH_BANNER_DISMISSED_KEY) === '1'
  );
  protected readonly previewWorkout = signal<WorkoutWithExercises | null>(null);
  protected readonly ghostActionBusy = signal(false);

  protected readonly todayRecommendation = computed(() =>
    this.aiCoach.getTodayRecommendation()
  );

  protected readonly showCoachDayBanner = computed(() => {
    if (this.coachSuggestionDismissed() || this.selectedWorkoutId() !== null) {
      return false;
    }
    const rec = this.todayRecommendation();
    if (!rec || !rec.isReorderSuggested) {
      return false;
    }
    const currentHeroId = this.activeHeroWorkout()?.id ?? null;
    return currentHeroId !== rec.recommendedWorkoutId;
  });

  protected readonly showOnboarding = computed<boolean>(
    () =>
      !this.workoutService.isLoading() &&
      this.userPreferences.hasLoadedPreferences() &&
      !this.userPreferences.onboardingCompleted() &&
      this.workoutService.workouts().length === 0 &&
      this.workoutService.archivedWorkouts().length === 0
  );

  protected readonly rpgProfile = computed(() =>
    computePlayerRpgProfile(
      this.historyService.sessions(),
      this.workoutService.sessionsLast7Days()
    )
  );

  protected readonly weeklyPercent = computed(() => {
    const ratio = Math.min(
      1,
      this.workoutService.sessionsLast7Days() / WEEKLY_SESSION_TARGET
    );
    return Math.round(ratio * 100);
  });

  protected readonly filledSegmentsCount = computed(() =>
    Math.min(10, Math.round((this.weeklyPercent() / 100) * 10))
  );

  protected readonly weeklyVolumeKg = computed(() => {
    const sevenDaysAgo = Date.now() - 7 * 24 * 60 * 60 * 1000;
    const recentVol = this.historyService
      .sessions()
      .filter((s) => {
        if (!s.session.completed_at) {
          return false;
        }
        const ts = Date.parse(s.session.completed_at);
        return Number.isFinite(ts) && ts >= sevenDaysAgo;
      })
      .reduce((sum, s) => sum + s.totalVolumeKg, 0);

    return recentVol > 0 ? Math.round(recentVol) : this.rpgProfile().totalVolumeKg;
  });

  protected readonly recommendedWorkout =
    computed<WorkoutWithExercises | null>(() => {
      const all = this.workoutService.workouts();
      if (all.length === 0) {
        return null;
      }
      const recId = this.workoutService.recommendedWorkoutId();
      return all.find((w) => w.id === recId) ?? all[0];
    });

  protected readonly activeHeroWorkout = this.workoutService.activeHeroWorkout;

  protected readonly otherWorkouts = computed<WorkoutWithExercises[]>(() => {
    const hero = this.activeHeroWorkout();
    if (!hero) {
      return [];
    }
    return this.workoutService.workouts().filter((w) => w.id !== hero.id);
  });

  protected readonly activeWorkout = computed<WorkoutWithExercises | null>(() => {
    const session = this.workoutService.activeSession();
    if (!session || session.completed_at) {
      return null;
    }
    return (
      this.workoutService.workouts().find((w) => w.id === session.workout_id) ??
      null
    );
  });

  protected readonly isGhostSession = computed<boolean>(() => {
    const session = this.workoutService.activeSession();
    if (!session || session.completed_at) {
      return false;
    }
    const startedMs = Date.parse(session.started_at);
    if (!Number.isFinite(startedMs)) {
      return false;
    }
    return Date.now() - startedMs > GHOST_SESSION_THRESHOLD_MS;
  });

  protected readonly ghostElapsedLabel = computed<string>(() => {
    const session = this.workoutService.activeSession();
    if (!session) {
      return '';
    }
    const startedMs = Date.parse(session.started_at);
    if (!Number.isFinite(startedMs)) {
      return '';
    }
    const totalHours = Math.max(4, Math.floor((Date.now() - startedMs) / 3_600_000));
    return `${totalHours}h+`;
  });

  protected readonly lastSessionLabel = computed<string>(() => {
    const last = this.workoutService.lastCompletedSession();
    if (!last?.completed_at) {
      return this.i18n.t('home.firstMission');
    }
    const workout = this.workoutService
      .workouts()
      .find((w) => w.id === last.workout_id);
    const date = new Date(last.completed_at);
    const locale = this.i18n.lang() === 'en' ? 'en-US' : 'it-IT';
    const formatted = date.toLocaleDateString(locale, {
      day: 'numeric',
      month: 'short',
    });
    return workout
      ? `${this.i18n.t('home.lastPrefix')}: ${this.getCategoryMeta(workout.split_type).shortLabel} (${formatted})`
      : `${this.i18n.t('home.lastSessionPrefix')}: ${formatted}`;
  });

  ngOnInit(): void {
    void this.userPreferences.loadPreferences();
    void this.workoutService.loadWorkoutsAndHistory();
    void this.historyService.loadHistory();
  }

  protected reload(): void {
    void this.userPreferences.loadPreferences(true);
    void this.workoutService.loadWorkoutsAndHistory(true);
    void this.historyService.loadHistory(true);
  }

  protected selectSplit(workoutId: string): void {
    this.workoutService.setSelectedWorkoutId(workoutId);
    this.showSplitSwitcher.set(false);
  }

  protected dismissCoachSuggestion(): void {
    this.coachSuggestionDismissed.set(true);
    if (typeof sessionStorage !== 'undefined') {
      try {
        sessionStorage.setItem(COACH_BANNER_DISMISSED_KEY, '1');
      } catch {
        // Ignore storage errors
      }
    }
  }

  protected acceptCoachRecommendation(
    workoutId: string,
    splitType: string
  ): void {
    this.workoutService.setSelectedWorkoutId(workoutId);
    this.dismissCoachSuggestion();
    void this.userPreferences.recordSplitChoice(splitType);
  }

  protected resetSplitSelection(): void {
    this.workoutService.clearSelectedWorkoutId();
    this.showSplitSwitcher.set(false);
  }

  protected openPreview(workout: WorkoutWithExercises): void {
    this.previewWorkout.set(workout);
  }

  protected closePreview(): void {
    this.previewWorkout.set(null);
  }

  protected startFromPreview(workoutId: string): void {
    this.previewWorkout.set(null);
    this.openWorkout(workoutId);
  }

  protected openWorkout(workoutId: string): void {
    if (this.selectedWorkoutId() === workoutId) {
      const chosen = this.workoutService
        .workouts()
        .find((w) => w.id === workoutId);
      if (chosen) {
        void this.userPreferences.recordSplitChoice(chosen.split_type);
      }
    }
    void this.router.navigate(['/workout', workoutId]);
  }

  protected async completeGhostSession(): Promise<void> {
    if (this.ghostActionBusy()) {
      return;
    }
    this.ghostActionBusy.set(true);
    try {
      await this.workoutService.resolveGhostSessions('complete');
      await this.historyService.loadHistory(true);
    } finally {
      this.ghostActionBusy.set(false);
    }
  }

  protected async resetGhostSessionTimer(workoutId: string): Promise<void> {
    const session = this.workoutService.activeSession();
    if (!session || this.ghostActionBusy()) {
      return;
    }
    this.ghostActionBusy.set(true);
    try {
      await this.workoutService.resetActiveSessionTimer(session.id);
      this.openWorkout(workoutId);
    } finally {
      this.ghostActionBusy.set(false);
    }
  }

  protected async discardGhostSession(): Promise<void> {
    if (this.ghostActionBusy()) {
      return;
    }
    this.ghostActionBusy.set(true);
    try {
      await this.workoutService.resolveGhostSessions('discard');
    } finally {
      this.ghostActionBusy.set(false);
    }
  }

  protected onWorkoutImported(created: Workout): void {
    this.showImportModal.set(false);
    this.importSuccessMessage.set(
      this.i18n.lang() === 'en'
        ? `Cartridge "${created.name}" saved to Supabase!`
        : `Scheda "${created.name}" salvata su Supabase!`
    );
    void this.userPreferences.completeOnboarding();
    void this.workoutService.loadWorkoutsAndHistory(true);
  }

  protected onOnboardingCompleted(): void {
    void this.workoutService.loadWorkoutsAndHistory(true);
  }

  protected async applyVariantMigration(
    payload: VariantMigrationPayload[]
  ): Promise<void> {
    this.isMigratingVariants.set(true);
    try {
      await this.workoutService.migrateExerciseVariants(payload);
      this.showVariantMigrationModal.set(false);
      this.importSuccessMessage.set(this.i18n.t('migration.doneToast'));
    } finally {
      this.isMigratingVariants.set(false);
    }
  }

  protected getCategoryMeta(split: SplitType): WorkoutCategory {
    return this.userPreferences.getCategoryMeta(split);
  }

  protected categoryColor(split: SplitType): string {
    return this.getCategoryMeta(split).colorHex;
  }

  protected categoryBorder(split: SplitType): string {
    return this.userPreferences.hexToRgba(this.categoryColor(split), 0.55);
  }

  protected categoryGlow(split: SplitType): string {
    return `0 0 28px ${this.userPreferences.hexToRgba(this.categoryColor(split), 0.18)}`;
  }

  protected estimateXp(workout: WorkoutWithExercises): number {
    return estimateWorkoutXp(workout);
  }

  protected getUniqueMuscleGroups(workout: WorkoutWithExercises): string[] {
    const seen = new Set<string>();
    for (const ex of workout.exercises) {
      if (ex.muscle_group) {
        seen.add(ex.muscle_group);
      }
    }
    return Array.from(seen);
  }

  protected formatSessionTime(isoDate?: string): string {
    if (!isoDate) {
      return '';
    }
    const locale = this.i18n.lang() === 'en' ? 'en-US' : 'it-IT';
    return new Date(isoDate).toLocaleTimeString(locale, {
      hour: '2-digit',
      minute: '2-digit',
    });
  }

  protected formatNumber(value: number): string {
    return value.toLocaleString('en-US');
  }

  protected formatRest(seconds: number): string {
    return formatRestTime(seconds);
  }
}
