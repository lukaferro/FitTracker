import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  OnInit,
  signal,
} from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import {
  CATEGORY_COLOR_PALETTE,
  CoachContextPreferences,
  CrowdLevel,
  formatRestTime,
  GymDayPreference,
  ReminderPreferences,
  Weekday,
  WEEKDAY_ORDER,
  Workout,
  WorkoutCategory,
} from '../../core/models';
import { AiCoachService } from '../../core/services/ai-coach.service';
import { ReminderService } from '../../core/services/reminder.service';
import {
  NativePermissionStatus,
  TimerService,
} from '../../core/services/timer.service';
import { UserPreferencesService } from '../../core/services/user-preferences.service';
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
          @let activeBriefing = briefing();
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

              <span
                class="rounded-sm border px-1.5 py-0.5 font-mono text-[10px] font-semibold uppercase"
                [class]="
                  activeBriefing.source === 'gemini'
                    ? 'border-accent-magenta/60 bg-magenta-container text-on-magenta-container'
                    : 'border-tertiary/50 bg-tertiary-container/60 text-tertiary'
                "
              >
                {{
                  activeBriefing.source === 'gemini'
                    ? i18n.t('stats.geminiAi')
                    : i18n.t('stats.localEngine')
                }}
              </span>
            </header>

            <!-- Tactical Briefing -->
            <div class="flex flex-col gap-2.5 font-mono">
              <div class="flex items-center justify-between gap-2">
                <p class="font-mono text-[12px] font-bold text-secondary uppercase">
                  &gt; {{ activeBriefing.headline }}
                </p>
                <span class="font-mono text-[11px] text-primary tabular-nums">
                  {{ i18n.t('stats.volume7d') }}:
                  {{ activeBriefing.volumeTrend.current7dVolumeKg.toLocaleString('en-US') }} kg
                  @if (activeBriefing.volumeTrend.deltaPercent !== null) {
                    ({{ activeBriefing.volumeTrend.deltaPercent >= 0 ? '+' : '' }}{{ activeBriefing.volumeTrend.deltaPercent }}%)
                  }
                </span>
              </div>

              <p class="font-body text-[14px] leading-5 text-pretty text-on-surface">
                {{ currentTip() }}
              </p>

              <!-- Top Muscle Groups Chips -->
              @if (activeBriefing.volumeTrend.topMuscleGroups.length > 0) {
                <div class="flex flex-wrap items-center gap-1.5">
                  <span class="font-mono text-[10px] font-semibold text-on-surface-variant uppercase">
                    {{ i18n.t('stats.topMuscles') }}:
                  </span>
                  @for (m of activeBriefing.volumeTrend.topMuscleGroups; track m.muscleGroup) {
                    <span
                      class="rounded-sm border border-outline-variant bg-surface-container-low px-2 py-0.5 font-mono text-[10px] text-on-surface tabular-nums"
                    >
                      {{ m.muscleGroup }} · {{ m.workingSets }}s
                    </span>
                  }
                </div>
              }

              <!-- Double Progression Targets List -->
              <div class="mt-1 flex flex-col gap-1.5 rounded-sm border border-outline-variant/70 bg-surface-container-low/80 p-2.5">
                <span class="font-mono text-[11px] font-bold text-tertiary uppercase">
                  {{ i18n.t('stats.doubleProgTargets') }} ({{ activeBriefing.doubleProgressionTargets.length }})
                </span>
                @if (activeBriefing.doubleProgressionTargets.length === 0) {
                  <p class="font-body text-[12px] text-on-surface-variant">
                    {{ i18n.t('stats.noTargetsYet') }}
                  </p>
                } @else {
                  @for (target of activeBriefing.doubleProgressionTargets; track target.exerciseId) {
                    <div
                      class="flex items-center justify-between gap-2 rounded-sm border border-tertiary/40 bg-tertiary-container/25 px-2.5 py-1.5"
                    >
                      <div class="min-w-0">
                        <p class="truncate font-headline text-[13px] font-bold text-on-surface">
                          {{ target.exerciseName }}
                        </p>
                        <p class="font-mono text-[10px] text-on-surface-variant tabular-nums">
                          {{ target.targetSets }}×{{ target.targetReps }} · {{ target.muscleGroup }}
                        </p>
                      </div>
                      <span class="shrink-0 font-mono text-[12px] font-bold text-tertiary tabular-nums">
                        {{ target.currentWeightKg }} → {{ target.nextWeightKg }} kg
                      </span>
                    </div>
                  }
                }
              </div>

              <!-- Today's Day Recommendation (#14) -->
              @if (activeBriefing.dayRecommendation; as rec) {
                <div
                  class="flex flex-col gap-2 rounded-sm border p-2.5"
                  [class]="
                    rec.isReorderSuggested
                      ? 'border-primary/60 bg-primary-container/25'
                      : 'border-outline-variant/70 bg-surface-container-low/75'
                  "
                >
                  <div class="flex items-center justify-between gap-2">
                    <span class="font-mono text-[10px] font-bold tracking-wider text-primary uppercase">
                      {{ i18n.t('stats.dayRecTitle') }}
                    </span>
                    <span class="font-mono text-[10px] text-on-surface-variant uppercase">
                      {{ crowdLabel(rec.crowdLevelToday) }}
                    </span>
                  </div>
                  <p class="font-headline text-[14px] font-bold text-on-surface">
                    {{ rec.recommendedWorkoutName }}
                  </p>
                  <p class="font-body text-[12px] text-on-surface-variant">
                    {{
                      i18n.lang() === 'en'
                        ? rec.reasonsEn.join(' ')
                        : rec.reasonsIt.join(' ')
                    }}
                  </p>
                  <button
                    type="button"
                    (click)="startRecommendedWorkout(rec.recommendedWorkoutId, rec.recommendedSplitType)"
                    class="spring-interact mt-0.5 min-h-10 w-full rounded-sm border border-primary/60 bg-primary-container px-3 font-mono text-[11px] font-bold text-primary uppercase hover:bg-primary hover:text-on-primary"
                  >
                    {{ i18n.t('stats.dayRecUseToday') }}
                  </button>
                </div>
              }

              <!-- Actionable Coach Suggestions (Deload / Variant Swap / Reorder #13) -->
              @if (activeBriefing.actionSuggestions.length > 0) {
                <div class="flex flex-col gap-1.5 rounded-sm border border-outline-variant/70 bg-surface-container-low/80 p-2.5">
                  <span class="font-mono text-[11px] font-bold text-accent-magenta uppercase">
                    {{ i18n.t('stats.coachActionsTitle') }} ({{ activeBriefing.actionSuggestions.length }})
                  </span>
                  @for (act of activeBriefing.actionSuggestions; track act.id) {
                    <div class="flex items-start gap-2 rounded-sm border border-outline-variant/60 bg-surface-container/70 px-2.5 py-2">
                      <span
                        class="material-symbols-outlined mt-0.5 shrink-0 text-[16px]"
                        [class]="
                          act.kind === 'deload'
                            ? 'text-secondary'
                            : act.kind === 'variant_swap'
                              ? 'text-accent-magenta'
                              : act.kind === 'exercise_reorder'
                                ? 'text-primary'
                                : 'text-tertiary'
                        "
                        aria-hidden="true"
                      >
                        {{
                          act.kind === 'deload'
                            ? 'trending_down'
                            : act.kind === 'variant_swap'
                              ? 'swap_horiz'
                              : act.kind === 'exercise_reorder'
                                ? 'low_priority'
                                : act.kind === 'day_swap'
                                  ? 'calendar_today'
                                  : 'trending_up'
                        }}
                      </span>
                      <div class="min-w-0 flex-1">
                        <p class="font-headline text-[13px] font-bold text-on-surface">
                          {{ i18n.lang() === 'en' ? act.titleEn : act.titleIt }}
                        </p>
                        <p class="font-body text-[11px] text-on-surface-variant">
                          {{ i18n.lang() === 'en' ? act.detailEn : act.detailIt }}
                        </p>
                      </div>
                    </div>
                  }
                </div>
              }

              <!-- Stalled Exercises Warning -->
              @if (activeBriefing.stalledExercises.length > 0) {
                <div class="flex flex-col gap-1.5 rounded-sm border border-secondary/50 bg-secondary-container/30 p-2.5">
                  <span class="font-mono text-[11px] font-bold text-secondary uppercase">
                    {{ i18n.t('stats.stallAlerts') }}
                  </span>
                  @for (stall of activeBriefing.stalledExercises; track stall.exerciseId) {
                    <p class="font-body text-[12px] text-on-secondary-container">
                      <strong class="font-bold">{{ stall.exerciseName }}:</strong> {{ stall.advice }}
                    </p>
                  }
                </div>
              }

              <div class="flex flex-wrap items-center justify-between gap-2 pt-1">
                <span class="font-mono text-[12px] font-semibold text-on-surface-variant tabular-nums">
                  {{ i18n.t('stats.readiness') }}: {{ activeBriefing.readinessPct }}%
                </span>

                <div class="flex items-center gap-2">
                  <button
                    type="button"
                    (click)="cycleCoachTip()"
                    class="spring-interact min-h-11 rounded-sm border border-outline-variant bg-surface-container-low px-3 font-label text-[11px] text-on-surface uppercase hover:border-primary hover:text-primary"
                  >
                    {{ i18n.t('stats.nextTip') }}
                  </button>

                  <button
                    type="button"
                    [disabled]="aiCoach.isEnhancing()"
                    (click)="regenerateCoachBriefing()"
                    class="spring-interact min-h-11 rounded-sm border border-primary/50 bg-primary-container px-3 font-label text-[11px] text-on-primary-container uppercase hover:bg-primary hover:text-on-primary disabled:opacity-50"
                  >
                    {{
                      aiCoach.isEnhancing()
                        ? i18n.t('stats.analyzing')
                        : i18n.t('stats.askCoach')
                    }}
                  </button>
                </div>
              </div>
            </div>
          </article>
        }

        <!-- 1b. Collapsible Gym & Crowd Profile Card (#14) -->
        <article
          class="flex w-full flex-col gap-3 rounded-md border border-outline-variant/80 border-t-primary/60 bg-surface-container/80 p-4 shadow-[0_12px_32px_rgba(0,0,0,0.55)] backdrop-blur-md"
        >
          <button
            type="button"
            (click)="toggleGymProfile()"
            class="spring-interact flex w-full items-center justify-between gap-2 text-left"
          >
            <div class="min-w-0">
              <h2 class="font-label text-[12px] text-primary uppercase">
                {{ i18n.t('stats.gymProfileTitle') }}
              </h2>
              <p class="mt-0.5 font-body text-[12px] text-on-surface-variant">
                {{ i18n.t('stats.gymProfileDesc') }}
              </p>
            </div>
            <span
              class="material-symbols-outlined shrink-0 text-[20px] text-primary transition-transform"
              [class.rotate-180]="showGymProfile()"
              aria-hidden="true"
            >
              expand_more
            </span>
          </button>

          @if (showGymProfile()) {
            @let draft = coachDraft();
            @let selectedDay = selectedGymDayPref();
            <div class="flex flex-col gap-3 border-t border-outline-variant/60 pt-3">
              <label class="flex flex-col gap-1">
                <span class="font-mono text-[10px] font-semibold text-on-surface-variant uppercase">
                  {{ i18n.t('stats.gymNameLabel') }}
                </span>
                <input
                  type="text"
                  [value]="draft.gymName"
                  (input)="updateGymName($event)"
                  class="min-h-11 rounded-sm border border-outline-variant bg-surface-container-low px-3 font-body text-[13px] font-bold text-on-surface outline-none focus:border-primary"
                />
              </label>

              <label class="flex flex-col gap-1">
                <span class="font-mono text-[10px] font-semibold text-on-surface-variant uppercase">
                  {{ i18n.t('stats.busyNotesLabel') }}
                </span>
                <textarea
                  rows="2"
                  [value]="draft.busyEquipmentNotes"
                  (input)="updateBusyNotes($event)"
                  [placeholder]="i18n.t('stats.busyNotesPlaceholder')"
                  class="w-full rounded-sm border border-outline-variant bg-surface-container-low p-2.5 font-body text-[12px] text-on-surface placeholder-outline outline-none focus:border-primary"
                ></textarea>
              </label>

              <div class="flex flex-col gap-1.5">
                <span class="font-mono text-[10px] font-semibold text-on-surface-variant uppercase">
                  {{ i18n.t('stats.recoveryHoursLabel') }}
                </span>
                <div class="grid grid-cols-4 gap-1.5">
                  @for (hours of recoveryHourOptions; track hours) {
                    <button
                      type="button"
                      (click)="setRecoveryHours(hours)"
                      class="spring-interact min-h-10 rounded-sm border font-mono text-[11px] font-bold"
                      [class]="
                        draft.minRecoveryHoursSameSplit === hours
                          ? 'border-primary bg-primary-container text-primary'
                          : 'border-outline-variant bg-surface-container-low text-on-surface-variant'
                      "
                    >
                      {{ hours }}h
                    </button>
                  }
                </div>
              </div>

              <!-- 7-Day Crowd & Preferred Split Editor -->
              <div class="flex flex-col gap-2">
                <span class="font-mono text-[10px] font-semibold text-on-surface-variant uppercase">
                  {{ i18n.t('stats.weeklyCrowdTitle') }}
                </span>
                <div class="grid grid-cols-7 gap-1">
                  @for (wd of weekdayOrder; track wd) {
                    @let dPref = getDraftDay(wd);
                    <button
                      type="button"
                      (click)="selectedWeekday.set(wd)"
                      class="spring-interact flex min-h-11 flex-col items-center justify-center rounded-sm border px-1 font-mono text-[10px] font-bold uppercase"
                      [class]="
                        selectedWeekday() === wd
                          ? 'border-primary bg-primary-container text-primary'
                          : 'border-outline-variant bg-surface-container-low text-on-surface-variant'
                      "
                    >
                      <span>{{ weekdayShort(wd) }}</span>
                      <span
                        class="mt-0.5 h-1.5 w-1.5 rounded-full"
                        [class]="
                          !dPref.canTrain
                            ? 'bg-outline'
                            : dPref.crowdLevel === 'low'
                              ? 'bg-tertiary'
                              : dPref.crowdLevel === 'medium'
                                ? 'bg-secondary'
                                : 'bg-error'
                        "
                      ></span>
                    </button>
                  }
                </div>

                @if (selectedDay) {
                  <div class="flex flex-col gap-2.5 rounded-sm border border-outline-variant/80 bg-surface-container-low/90 p-3">
                    <div class="flex items-center justify-between gap-2">
                      <span class="font-headline text-[14px] font-bold text-on-surface">
                        {{ weekdayFull(selectedDay.weekday) }}
                      </span>
                      <button
                        type="button"
                        (click)="toggleDayCanTrain(selectedDay.weekday)"
                        class="spring-interact min-h-9 rounded-sm border px-2.5 font-mono text-[10px] font-bold uppercase"
                        [class]="
                          selectedDay.canTrain
                            ? 'border-tertiary/60 bg-tertiary-container/50 text-tertiary'
                            : 'border-outline-variant bg-surface-container text-on-surface-variant'
                        "
                      >
                        {{
                          selectedDay.canTrain
                            ? i18n.t('stats.trainDayOn')
                            : i18n.t('stats.trainDayOff')
                        }}
                      </button>
                    </div>

                    <div class="grid grid-cols-3 gap-1.5">
                      @for (lvl of crowdLevels; track lvl) {
                        <button
                          type="button"
                          (click)="setDayCrowd(selectedDay.weekday, lvl)"
                          class="spring-interact min-h-10 rounded-sm border font-mono text-[10px] font-bold uppercase"
                          [class]="
                            selectedDay.crowdLevel === lvl
                              ? lvl === 'low'
                                ? 'border-tertiary bg-tertiary-container/60 text-tertiary'
                                : lvl === 'medium'
                                  ? 'border-secondary bg-secondary-container/60 text-secondary'
                                  : 'border-error bg-on-error/60 text-error'
                              : 'border-outline-variant bg-surface-container text-on-surface-variant'
                          "
                        >
                          {{ crowdLabel(lvl) }}
                        </button>
                      }
                    </div>

                    <div class="flex flex-col gap-1">
                      <span class="font-mono text-[10px] font-semibold text-on-surface-variant uppercase">
                        {{ i18n.t('stats.preferredSplitLabel') }}
                      </span>
                      <div class="flex flex-wrap gap-1.5">
                        <button
                          type="button"
                          (click)="clearDayPreferredSplits(selectedDay.weekday)"
                          class="spring-interact min-h-9 rounded-sm border px-2.5 font-mono text-[10px] font-bold uppercase"
                          [class]="
                            selectedDay.preferredSplitTypes.length === 0
                              ? 'border-primary bg-primary-container text-primary'
                              : 'border-outline-variant bg-surface-container text-on-surface-variant'
                          "
                        >
                          {{ i18n.t('stats.autoSplit') }}
                        </button>
                        @for (cat of userPreferences.categories(); track cat.id) {
                          @let picked = isDaySplitPreferred(selectedDay, cat.id);
                          <button
                            type="button"
                            (click)="toggleDayPreferredSplit(selectedDay.weekday, cat.id)"
                            class="spring-interact min-h-9 rounded-sm border px-2.5 font-mono text-[10px] font-bold uppercase"
                            [style.border-color]="picked ? cat.colorHex : 'rgba(46,48,56,0.9)'"
                            [style.background-color]="
                              picked ? userPreferences.hexToRgba(cat.colorHex, 0.2) : '#111624'
                            "
                            [style.color]="picked ? cat.colorHex : '#A9ABB4'"
                          >
                            {{ cat.shortLabel }}
                          </button>
                        }
                      </div>
                    </div>
                  </div>
                }
              </div>

              <!-- Learned Habits Summary -->
              @if (draft.learnedWeekdayPatterns.length > 0) {
                <div class="flex flex-col gap-1.5 rounded-sm border border-outline-variant/70 bg-surface-container-low/80 p-2.5">
                  <div class="flex items-center justify-between gap-2">
                    <span class="font-mono text-[10px] font-bold text-secondary uppercase">
                      {{ i18n.t('stats.learnedHabitsTitle') }}
                    </span>
                    <button
                      type="button"
                      (click)="resetCoachHabits()"
                      class="font-mono text-[10px] font-bold text-error uppercase underline-offset-2 hover:underline"
                    >
                      {{ i18n.t('stats.resetHabits') }}
                    </button>
                  </div>
                  <div class="flex flex-wrap gap-1.5">
                    @for (pat of draft.learnedWeekdayPatterns; track pat.splitType + '::' + pat.weekday) {
                      <span class="rounded-sm border border-secondary/40 bg-secondary-container/30 px-2 py-0.5 font-mono text-[10px] text-secondary uppercase">
                        {{ weekdayShort(pat.weekday) }} · {{ pat.splitType }} ({{ pat.count }}x)
                      </span>
                    }
                  </div>
                </div>
              }

              <button
                type="button"
                (click)="saveGymProfile()"
                class="spring-interact min-h-12 w-full rounded-sm bg-primary px-4 font-label text-[12px] font-bold tracking-wider text-on-primary uppercase"
              >
                {{ i18n.t('stats.saveCoachProfile') }}
              </button>
            </div>
          }
        </article>

        <!-- 1c. Collapsible Notifications & Reminders Card (#9) -->
        <article
          class="flex w-full flex-col gap-3 rounded-md border border-outline-variant/80 border-t-tertiary/60 bg-surface-container/80 p-4 shadow-[0_12px_32px_rgba(0,0,0,0.55)] backdrop-blur-md"
        >
          <button
            type="button"
            (click)="toggleRemindersPanel()"
            class="spring-interact flex w-full items-center justify-between gap-2 text-left"
          >
            <div class="min-w-0">
              <h2 class="font-label text-[12px] text-tertiary uppercase">
                {{ i18n.t('stats.remindersTitle') }}
              </h2>
              <p class="mt-0.5 font-body text-[12px] text-on-surface-variant">
                {{ i18n.t('stats.remindersDesc') }}
              </p>
            </div>
            <span
              class="material-symbols-outlined shrink-0 text-[20px] text-tertiary transition-transform"
              [class.rotate-180]="showRemindersPanel()"
              aria-hidden="true"
            >
              expand_more
            </span>
          </button>

          @if (showRemindersPanel()) {
            @let rem = reminderDraft();
            <div class="flex flex-col gap-3 border-t border-outline-variant/60 pt-3">
              <label class="flex cursor-pointer items-center justify-between rounded-sm border border-outline-variant bg-surface-container-low px-3 py-2.5">
                <span class="font-headline text-[13px] font-bold text-on-surface">
                  {{ i18n.t('stats.remindersEnabled') }}
                </span>
                <input
                  type="checkbox"
                  [checked]="rem.enabled"
                  (change)="toggleReminderFlag('enabled', $event)"
                  class="h-5 w-5 accent-emerald-400"
                />
              </label>

              <div class="flex flex-col gap-2" [class.opacity-50]="!rem.enabled">
                <label class="flex cursor-pointer items-center justify-between rounded-sm border border-outline-variant/70 bg-surface-container-low/80 px-3 py-2">
                  <span class="font-body text-[12px] font-bold text-on-surface">
                    {{ i18n.t('stats.remindersWorkout') }}
                  </span>
                  <input
                    type="checkbox"
                    [checked]="rem.workoutReminderEnabled"
                    (change)="toggleReminderFlag('workoutReminderEnabled', $event)"
                    class="h-4 w-4 accent-cyan-400"
                  />
                </label>

                <div class="flex flex-wrap gap-1.5 px-1">
                  @for (wd of weekdayOrder; track wd) {
                    @let activeDay = rem.trainingWeekdays.includes(wd);
                    <button
                      type="button"
                      (click)="toggleReminderWeekday(wd)"
                      class="spring-interact min-h-9 rounded-sm border px-2.5 font-mono text-[10px] font-bold uppercase"
                      [class]="
                        activeDay
                          ? 'border-tertiary bg-tertiary-container/60 text-tertiary'
                          : 'border-outline-variant bg-surface-container-low text-on-surface-variant'
                      "
                    >
                      {{ weekdayShort(wd) }}
                    </button>
                  }
                </div>

                <div class="flex items-center justify-between rounded-sm border border-outline-variant/70 bg-surface-container-low/80 px-3 py-2">
                  <span class="font-mono text-[11px] font-semibold text-on-surface-variant uppercase">
                    {{ i18n.t('stats.remindersTime') }}
                  </span>
                  <input
                    type="time"
                    [value]="formatReminderTime(rem.workoutReminderHour, rem.workoutReminderMinute)"
                    (change)="updateReminderTime($event)"
                    class="rounded-sm border border-outline-variant bg-surface-container px-2 py-1 font-mono text-[12px] text-on-surface outline-none focus:border-primary"
                  />
                </div>

                <label class="flex cursor-pointer items-center justify-between rounded-sm border border-outline-variant/70 bg-surface-container-low/80 px-3 py-2">
                  <span class="font-body text-[12px] font-bold text-on-surface">
                    {{ i18n.t('stats.remindersStreak') }} ({{ rem.streakReminderHour }}:00)
                  </span>
                  <input
                    type="checkbox"
                    [checked]="rem.streakReminderEnabled"
                    (change)="toggleReminderFlag('streakReminderEnabled', $event)"
                    class="h-4 w-4 accent-amber-400"
                  />
                </label>

                <label class="flex cursor-pointer items-center justify-between rounded-sm border border-outline-variant/70 bg-surface-container-low/80 px-3 py-2">
                  <span class="font-body text-[12px] font-bold text-on-surface">
                    {{ i18n.t('stats.remindersMissed') }} ({{ rem.missedWorkoutHour }}:00)
                  </span>
                  <input
                    type="checkbox"
                    [checked]="rem.missedWorkoutReminderEnabled"
                    (change)="toggleReminderFlag('missedWorkoutReminderEnabled', $event)"
                    class="h-4 w-4 accent-cyan-400"
                  />
                </label>

                <p class="px-1 font-mono text-[10px] text-on-surface-variant">
                  {{ i18n.t('stats.remindersAntiSpam') }}
                </p>

                <!-- Next Scheduled Reminder Preview (#9) -->
                <div class="rounded-sm border border-outline-variant/70 bg-surface-container/80 px-3 py-2 font-mono text-[11px] text-on-surface-variant">
                  <span class="font-bold text-tertiary uppercase">{{ i18n.t('stats.remindersNextPreview') }}:</span>
                  {{ nextReminderPreview() }}
                </div>

                <!-- Native Permission Diagnostics (#9 & #1) -->
                @if (permissionStatus(); as perm) {
                  <div class="flex flex-col gap-1.5 rounded-sm border border-outline-variant/70 bg-surface-container/80 p-2.5">
                    <div class="flex items-center justify-between gap-2 font-mono text-[10px]">
                      <span [class]="perm.notificationsGranted ? 'text-tertiary' : 'text-error'">
                        ● {{ i18n.t('stats.permNotifications') }}: {{ perm.notificationsGranted ? 'OK' : 'NO' }}
                      </span>
                      @if (!perm.notificationsGranted) {
                        <button
                          type="button"
                          (click)="requestReminderPermissions()"
                          class="rounded-sm border border-error/50 px-2 py-0.5 font-bold text-error uppercase"
                        >
                          {{ i18n.t('stats.permFix') }}
                        </button>
                      }
                    </div>
                    <div class="flex items-center justify-between gap-2 font-mono text-[10px]">
                      <span [class]="perm.exactAlarmGranted ? 'text-tertiary' : 'text-secondary'">
                        ● {{ i18n.t('stats.permExactAlarm') }}: {{ perm.exactAlarmGranted ? 'OK' : 'NO' }}
                      </span>
                      @if (!perm.exactAlarmGranted) {
                        <button
                          type="button"
                          (click)="openExactAlarmSettings()"
                          class="rounded-sm border border-secondary/50 px-2 py-0.5 font-bold text-secondary uppercase"
                        >
                          {{ i18n.t('stats.permFix') }}
                        </button>
                      }
                    </div>
                    <div class="flex items-center justify-between gap-2 font-mono text-[10px]">
                      <span [class]="perm.promotedNotificationsGranted !== false ? 'text-tertiary' : 'text-secondary'">
                        ● {{ i18n.t('stats.permLiveUpdates') }}: {{ perm.promotedNotificationsGranted !== false ? 'OK' : 'NO' }}
                      </span>
                      @if (perm.promotedNotificationsGranted === false) {
                        <button
                          type="button"
                          (click)="openPromotedNotificationSettings()"
                          class="rounded-sm border border-secondary/50 px-2 py-0.5 font-bold text-secondary uppercase"
                        >
                          {{ i18n.t('stats.permFix') }}
                        </button>
                      }
                    </div>
                    <p class="mt-0.5 font-body text-[10px] leading-snug text-on-surface-variant">
                      {{ i18n.t('stats.permLiveUpdatesHint') }}
                    </p>
                    <div class="flex items-center justify-between gap-2 font-mono text-[10px]">
                      <span [class]="perm.batteryOptimizationIgnored !== false ? 'text-tertiary' : 'text-secondary'">
                        ● {{ i18n.t('stats.permBattery') }}: {{ perm.batteryOptimizationIgnored !== false ? 'OK' : 'NO' }}
                      </span>
                      @if (perm.batteryOptimizationIgnored === false) {
                        <button
                          type="button"
                          (click)="openBatteryOptimizationSettings()"
                          class="rounded-sm border border-secondary/50 px-2 py-0.5 font-bold text-secondary uppercase"
                        >
                          {{ i18n.t('stats.permFix') }}
                        </button>
                      }
                    </div>
                    @if (perm.batteryOptimizationIgnored === false) {
                      <p class="mt-0.5 font-body text-[10px] leading-snug text-on-surface-variant">
                        {{ i18n.t('stats.permBatteryHint') }}
                      </p>
                    }
                  </div>
                }
              </div>

              <div class="flex gap-2">
                <button
                  type="button"
                  (click)="sendTestReminder()"
                  class="spring-interact min-h-12 rounded-sm border border-primary/50 bg-primary-container/40 px-3 font-mono text-[11px] font-bold text-primary uppercase"
                >
                  {{ i18n.t('stats.remindersTestBtn') }}
                </button>
                <button
                  type="button"
                  (click)="saveReminders()"
                  class="spring-interact min-h-12 flex-1 rounded-sm bg-tertiary px-4 font-label text-[12px] font-bold tracking-wider text-on-tertiary uppercase"
                >
                  {{ i18n.t('stats.saveReminders') }}
                </button>
              </div>
            </div>
          }
        </article>

        <!-- 2. Custom Workout Categories & Unique Colors Manager -->
        <article
          class="flex w-full flex-col gap-3 rounded-md border border-outline-variant/80 border-t-secondary/60 bg-surface-container/80 p-4 shadow-[0_12px_32px_rgba(0,0,0,0.55)] backdrop-blur-md"
        >
          <header class="flex items-start justify-between gap-2">
            <div>
              <h2 class="font-label text-[12px] text-secondary uppercase">
                {{ i18n.t('stats.categoriesTitle') }}
              </h2>
              <p class="mt-0.5 font-body text-[12px] text-on-surface-variant">
                {{ i18n.t('stats.categoriesDesc') }}
              </p>
            </div>
            <span
              class="shrink-0 rounded-sm border px-1.5 py-0.5 font-mono text-[10px] font-semibold uppercase"
              [class]="
                userPreferences.cloudSynced()
                  ? 'border-tertiary/50 bg-tertiary-container/50 text-tertiary'
                  : 'border-outline-variant bg-surface-container-low text-on-surface-variant'
              "
            >
              {{
                userPreferences.cloudSynced()
                  ? i18n.t('stats.cloudSynced')
                  : i18n.t('stats.localCache')
              }}
            </span>
          </header>

          <div class="flex flex-wrap gap-2">
            @for (cat of userPreferences.categories(); track cat.id) {
              <div
                class="flex items-center gap-2 rounded-sm border px-2.5 py-1.5"
                [style.border-color]="userPreferences.hexToRgba(cat.colorHex, 0.7)"
                [style.background-color]="userPreferences.hexToRgba(cat.colorHex, 0.14)"
              >
                <button
                  type="button"
                  (click)="startEditCategory(cat)"
                  class="spring-interact flex items-center gap-1.5 font-mono text-[11px] font-bold uppercase"
                  [style.color]="cat.colorHex"
                >
                  <span
                    class="h-2.5 w-2.5 rounded-full"
                    [style.background-color]="cat.colorHex"
                  ></span>
                  <span>{{ cat.label }}</span>
                </button>
                @if (cat.isCustom) {
                  <button
                    type="button"
                    (click)="deleteCategory(cat.id)"
                    [attr.aria-label]="'Delete ' + cat.label"
                    class="text-on-surface-variant hover:text-error"
                  >
                    <span class="material-symbols-outlined text-[14px]" aria-hidden="true">
                      close
                    </span>
                  </button>
                }
              </div>
            }
          </div>

          @if (!showCategoryForm()) {
            <button
              type="button"
              (click)="openNewCategoryForm()"
              class="spring-interact flex min-h-11 w-full items-center justify-center rounded-sm border border-dashed border-secondary/50 bg-surface-container-low/80 font-mono text-[11px] font-semibold tracking-wider text-secondary uppercase hover:border-secondary"
            >
              {{ i18n.t('stats.addCategory') }}
            </button>
          } @else {
            <div
              class="flex flex-col gap-2.5 rounded-sm border border-secondary/50 bg-surface-container-low/95 p-3"
            >
              <label class="flex flex-col gap-1">
                <span class="font-mono text-[10px] font-semibold text-on-surface-variant uppercase">
                  {{ i18n.t('stats.categoryName') }}
                </span>
                <input
                  type="text"
                  [value]="categoryLabelInput()"
                  (input)="onCategoryLabelInput($event)"
                  [placeholder]="i18n.t('stats.categoryPlaceholder')"
                  class="min-h-11 rounded-sm border border-outline-variant bg-surface-container px-3 font-body text-[13px] font-bold text-on-surface outline-none focus:border-primary"
                />
              </label>

              <div class="flex flex-col gap-1">
                <span class="font-mono text-[10px] font-semibold text-on-surface-variant uppercase">
                  {{ i18n.t('stats.categoryColor') }}
                </span>
                <div class="grid grid-cols-8 gap-1.5">
                  @for (hex of colorPalette; track hex) {
                    <button
                      type="button"
                      (click)="categoryColorInput.set(hex)"
                      [attr.aria-label]="'Select color ' + hex"
                      class="spring-interact flex h-9 items-center justify-center rounded-sm border-2"
                      [style.background-color]="hex"
                      [style.border-color]="
                        categoryColorInput() === hex ? '#FFFFFF' : 'transparent'
                      "
                    ></button>
                  }
                </div>
              </div>

              <div class="flex gap-2 pt-1">
                <button
                  type="button"
                  (click)="cancelCategoryForm()"
                  class="spring-interact min-h-11 flex-1 rounded-sm border border-outline-variant bg-surface-container font-label text-[11px] text-on-surface-variant uppercase"
                >
                  {{ i18n.t('char.cancel') }}
                </button>
                <button
                  type="button"
                  [disabled]="!categoryLabelInput().trim()"
                  (click)="saveCategory()"
                  class="spring-interact min-h-11 flex-1 rounded-sm bg-secondary font-label text-[11px] font-bold text-on-secondary uppercase disabled:opacity-50"
                >
                  {{ i18n.t('stats.saveCategory') }}
                </button>
              </div>
            </div>
          }
        </article>

        <!-- 3. '+ LOAD NEW CARTRIDGE' Plan Importer Card -->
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

        <!-- 4. Archived Plans / Plan History -->
        <article
          class="flex w-full flex-col gap-3 rounded-md border border-outline-variant/80 border-t-primary/50 bg-surface-container/80 p-4 shadow-[0_12px_32px_rgba(0,0,0,0.55)] backdrop-blur-md"
        >
          <header class="flex items-center justify-between gap-2">
            <h2 class="font-label text-[12px] text-on-surface uppercase">
              {{ i18n.t('stats.archivedPlansTitle') }}
            </h2>
            <span class="font-mono text-[12px] font-semibold text-primary tabular-nums">
              {{ workoutService.archivedWorkouts().length }}
            </span>
          </header>

          @if (workoutService.archivedWorkouts().length === 0) {
            <p class="font-body text-[12px] text-on-surface-variant">
              {{ i18n.t('stats.archivedPlansEmpty') }}
            </p>
          } @else {
            <div class="flex flex-col gap-2">
              @for (arch of workoutService.archivedWorkouts(); track arch.id) {
                @let expanded = expandedArchivedId() === arch.id;
                @let cat = userPreferences.getCategoryMeta(arch.split_type);

                <div
                  class="overflow-hidden rounded-sm border bg-surface-container-low/85"
                  [style.border-color]="userPreferences.hexToRgba(cat.colorHex, 0.45)"
                >
                  <div class="flex items-center justify-between gap-2 p-3">
                    <button
                      type="button"
                      (click)="toggleArchivedPreview(arch.id)"
                      class="spring-interact flex min-w-0 flex-1 flex-col text-left"
                    >
                      <span
                        class="font-mono text-[11px] font-semibold uppercase"
                        [style.color]="cat.colorHex"
                      >
                        {{ cat.shortLabel }} · {{ arch.exercises.length }} {{ i18n.t('home.exercises') }}
                      </span>
                      <span class="truncate font-headline text-[15px] font-bold text-on-surface">
                        {{ arch.name }}
                      </span>
                    </button>

                    <button
                      type="button"
                      (click)="restorePlan(arch.id)"
                      class="spring-interact min-h-10 shrink-0 rounded-sm border border-primary/50 bg-primary-container px-2.5 font-mono text-[10px] font-bold text-primary uppercase hover:bg-primary hover:text-on-primary"
                    >
                      {{ i18n.t('stats.restorePlan') }}
                    </button>
                  </div>

                  @if (expanded) {
                    <div class="flex flex-col gap-1.5 border-t border-outline-variant/60 bg-surface-container/60 p-3">
                      @for (ex of arch.exercises; track ex.id; let idx = $index) {
                        <div class="flex items-center justify-between gap-2 font-body text-[12px]">
                          <span class="truncate text-on-surface">
                            0{{ idx + 1 }}. {{ ex.name }}
                          </span>
                          <span class="shrink-0 font-mono text-[11px] text-on-surface-variant tabular-nums">
                            {{ ex.target_sets }}×{{ ex.target_reps }} · {{ formatRest(ex.rest_seconds) }}
                          </span>
                        </div>
                      }
                    </div>
                  }
                </div>
              }
            </div>
          }
        </article>

        <!-- 5. Quick Access to Exercise Codex, Character & Gear + Scores -->
        <a
          routerLink="/exercises"
          class="spring-interact flex min-h-14 w-full items-center justify-between gap-3 rounded-md border border-tertiary/50 bg-surface-container/80 p-3.5 hover:border-tertiary"
        >
          <div class="flex min-w-0 items-center gap-3">
            <span
              class="material-symbols-outlined shrink-0 text-[24px] text-tertiary"
              aria-hidden="true"
            >
              menu_book
            </span>
            <div class="min-w-0">
              <span class="block font-mono text-[11px] font-semibold text-tertiary uppercase">
                {{ i18n.t('stats.codex') }}
              </span>
              <span class="block truncate font-body text-[12px] text-on-surface-variant">
                {{ i18n.t('stats.codexSub') }}
              </span>
            </div>
          </div>
          <span
            class="material-symbols-outlined shrink-0 text-[20px] text-tertiary"
            aria-hidden="true"
          >
            chevron_right
          </span>
        </a>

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
  protected readonly userPreferences = inject(UserPreferencesService);
  protected readonly reminderService = inject(ReminderService);
  private readonly timerService = inject(TimerService);
  protected readonly aiCoach = inject(AiCoachService);
  protected readonly i18n = inject(I18nService);
  private readonly router = inject(Router);

  protected readonly colorPalette = CATEGORY_COLOR_PALETTE;
  protected readonly weekdayOrder = WEEKDAY_ORDER;
  protected readonly crowdLevels: readonly CrowdLevel[] = ['low', 'medium', 'high'];
  protected readonly recoveryHourOptions = [24, 36, 48, 72] as const;

  protected readonly showImportModal = signal(false);
  protected readonly importSuccessMessage = signal<string | null>(null);
  protected readonly tipIndex = signal(0);

  protected readonly showGymProfile = signal(false);
  protected readonly selectedWeekday = signal<Weekday>(6);
  protected readonly coachDraft = signal<CoachContextPreferences>(
    this.userPreferences.coachContext()
  );
  protected readonly showRemindersPanel = signal(false);
  protected readonly reminderDraft = signal<ReminderPreferences>(
    this.userPreferences.reminderPreferences()
  );
  protected readonly permissionStatus = signal<NativePermissionStatus | null>(null);
  protected readonly nextReminderPreview = computed<string>(() => {
    const items = this.reminderService.computeUpcomingReminders();
    if (items.length === 0) {
      return this.i18n.t('stats.remindersNoneScheduled');
    }
    const next = [...items].sort((a, b) => a.triggerAtMs - b.triggerAtMs)[0];
    const d = new Date(next.triggerAtMs);
    const locale = this.i18n.lang() === 'en' ? 'en-US' : 'it-IT';
    return d.toLocaleString(locale, {
      weekday: 'short',
      day: 'numeric',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit',
    });
  });
  protected readonly selectedGymDayPref = computed<GymDayPreference | undefined>(() =>
    this.coachDraft().days.find((d) => d.weekday === this.selectedWeekday())
  );

  protected readonly showCategoryForm = signal(false);
  protected readonly editingCategoryId = signal<string | null>(null);
  protected readonly categoryLabelInput = signal('');
  protected readonly categoryColorInput = signal<string>(CATEGORY_COLOR_PALETTE[3]);
  protected readonly expandedArchivedId = signal<string | null>(null);

  protected readonly rpgProfile = computed(() =>
    computePlayerRpgProfile(
      this.historyService.sessions(),
      this.workoutService.sessionsLast7Days()
    )
  );

  protected readonly briefing = computed(() => {
    const lang = this.i18n.lang();
    const enhanced = this.aiCoach.enhancedBriefing();
    if (enhanced && enhanced.lang === lang) {
      return enhanced;
    }
    return this.aiCoach.buildLocalBriefing(
      this.historyService.sessions(),
      this.historyService.exerciseTrends(),
      this.workoutService.workouts(),
      this.workoutService.sessionsLast7Days(),
      lang
    );
  });

  protected readonly currentTip = computed(() => {
    const list = this.briefing().tips;
    if (list.length === 0) {
      return this.briefing().summary;
    }
    return list[this.tipIndex() % list.length] ?? this.briefing().summary;
  });

  ngOnInit(): void {
    void this.userPreferences.loadPreferences();
    void this.workoutService.loadWorkoutsAndHistory();
    void this.historyService.loadHistory();
  }

  protected cycleCoachTip(): void {
    this.tipIndex.update((i) => i + 1);
  }

  protected async regenerateCoachBriefing(): Promise<void> {
    this.tipIndex.set(0);
    await this.aiCoach.generateBriefing({ forceLlm: true });
  }

  protected async startRecommendedWorkout(
    workoutId: string,
    splitType: string
  ): Promise<void> {
    await this.userPreferences.recordSplitChoice(splitType);
    await this.router.navigate(['/workout', workoutId]);
  }

  protected toggleGymProfile(): void {
    const nextOpen = !this.showGymProfile();
    if (nextOpen) {
      this.coachDraft.set(this.userPreferences.coachContext());
    }
    this.showGymProfile.set(nextOpen);
  }

  protected updateGymName(event: Event): void {
    const gymName = (event.target as HTMLInputElement).value;
    this.coachDraft.update((d) => ({ ...d, gymName }));
  }

  protected updateBusyNotes(event: Event): void {
    const busyEquipmentNotes = (event.target as HTMLTextAreaElement).value;
    this.coachDraft.update((d) => ({ ...d, busyEquipmentNotes }));
  }

  protected setRecoveryHours(hours: number): void {
    this.coachDraft.update((d) => ({ ...d, minRecoveryHoursSameSplit: hours }));
  }

  protected getDraftDay(weekday: Weekday): GymDayPreference {
    return (
      this.coachDraft().days.find((d) => d.weekday === weekday) ?? {
        weekday,
        canTrain: weekday !== 0,
        crowdLevel: weekday === 6 || weekday === 0 ? 'low' : 'high',
        preferredSplitTypes: [],
      }
    );
  }

  protected toggleDayCanTrain(weekday: Weekday): void {
    this.updateDraftDay(weekday, (d) => ({ ...d, canTrain: !d.canTrain }));
  }

  protected setDayCrowd(weekday: Weekday, crowdLevel: CrowdLevel): void {
    this.updateDraftDay(weekday, (d) => ({ ...d, crowdLevel }));
  }

  protected clearDayPreferredSplits(weekday: Weekday): void {
    this.updateDraftDay(weekday, (d) => ({ ...d, preferredSplitTypes: [] }));
  }

  protected isDaySplitPreferred(day: GymDayPreference, splitId: string): boolean {
    return day.preferredSplitTypes.includes(splitId.trim().toUpperCase());
  }

  protected toggleDayPreferredSplit(weekday: Weekday, splitId: string): void {
    const key = splitId.trim().toUpperCase();
    this.updateDraftDay(weekday, (d) => {
      const exists = d.preferredSplitTypes.includes(key);
      return {
        ...d,
        preferredSplitTypes: exists
          ? d.preferredSplitTypes.filter((s) => s !== key)
          : [...d.preferredSplitTypes, key],
      };
    });
  }

  protected async saveGymProfile(): Promise<void> {
    await this.userPreferences.saveCoachContext(this.coachDraft());
    this.importSuccessMessage.set(this.i18n.t('stats.coachProfileSaved'));
  }

  protected async resetCoachHabits(): Promise<void> {
    await this.userPreferences.resetLearnedPatterns();
    this.coachDraft.set(this.userPreferences.coachContext());
  }

  protected toggleRemindersPanel(): void {
    const nextOpen = !this.showRemindersPanel();
    if (nextOpen) {
      this.reminderDraft.set(this.userPreferences.reminderPreferences());
      void this.refreshPermissionStatus();
    }
    this.showRemindersPanel.set(nextOpen);
  }

  protected async refreshPermissionStatus(): Promise<void> {
    const status = await this.reminderService.getPermissionStatus();
    if (status) {
      this.permissionStatus.set(status);
    }
  }

  protected async requestReminderPermissions(): Promise<void> {
    await this.timerService.requestNativePermissionsOnStartup();
    await this.refreshPermissionStatus();
  }

  protected async openExactAlarmSettings(): Promise<void> {
    const status = await this.reminderService.openExactAlarmSettings();
    if (status) {
      this.permissionStatus.set(status);
    }
  }

  protected async openPromotedNotificationSettings(): Promise<void> {
    const status = await this.reminderService.openPromotedNotificationSettings();
    if (status) {
      this.permissionStatus.set(status);
    }
  }

  protected async openBatteryOptimizationSettings(): Promise<void> {
    const status = await this.reminderService.openBatteryOptimizationSettings();
    if (status) {
      this.permissionStatus.set(status);
    }
  }

  protected async sendTestReminder(): Promise<void> {
    const ok = await this.reminderService.scheduleTestReminder(5);
    this.importSuccessMessage.set(
      ok
        ? this.i18n.t('stats.remindersTestScheduled')
        : this.i18n.t('stats.remindersNoneScheduled')
    );
  }

  protected toggleReminderFlag(
    field:
      | 'enabled'
      | 'workoutReminderEnabled'
      | 'streakReminderEnabled'
      | 'missedWorkoutReminderEnabled',
    event: Event
  ): void {
    const checked = (event.target as HTMLInputElement).checked;
    this.reminderDraft.update((d) => ({ ...d, [field]: checked }));
    void this.autoSaveReminders(field === 'enabled' && checked);
  }

  protected toggleReminderWeekday(weekday: Weekday): void {
    this.reminderDraft.update((d) => {
      const exists = d.trainingWeekdays.includes(weekday);
      const next = exists
        ? d.trainingWeekdays.filter((w) => w !== weekday)
        : [...d.trainingWeekdays, weekday];
      return { ...d, trainingWeekdays: next.length > 0 ? next : [weekday] };
    });
    void this.autoSaveReminders(false);
  }

  protected formatReminderTime(hour: number, minute: number): string {
    return `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`;
  }

  protected updateReminderTime(event: Event): void {
    const value = (event.target as HTMLInputElement).value;
    const [hStr, mStr] = value.split(':');
    const h = Number.parseInt(hStr, 10);
    const m = Number.parseInt(mStr, 10);
    if (Number.isFinite(h) && h >= 0 && h <= 23 && Number.isFinite(m) && m >= 0 && m <= 59) {
      this.reminderDraft.update((d) => ({
        ...d,
        workoutReminderHour: h,
        workoutReminderMinute: m,
      }));
      void this.autoSaveReminders(false);
    }
  }

  /**
   * Persists reminder preferences and reschedules native alarms immediately on every change (#9),
   * so toggles never get lost waiting for the manual save button.
   */
  private async autoSaveReminders(requestPermissions: boolean): Promise<void> {
    const draft = this.reminderDraft();
    await this.userPreferences.saveReminderPreferences(draft);
    if (requestPermissions) {
      await this.timerService.requestNativePermissionsOnStartup();
    }
    await this.reminderService.syncNativeReminders();
    await this.refreshPermissionStatus();
    this.importSuccessMessage.set(this.i18n.t('stats.remindersSaved'));
  }

  protected async saveReminders(): Promise<void> {
    const draft = this.reminderDraft();
    await this.userPreferences.saveReminderPreferences(draft);
    if (draft.enabled) {
      await this.timerService.requestNativePermissionsOnStartup();
      await this.refreshPermissionStatus();
    }
    await this.reminderService.syncNativeReminders();
    this.importSuccessMessage.set(this.i18n.t('stats.remindersSaved'));
  }

  protected crowdLabel(level: CrowdLevel): string {
    if (level === 'low') {
      return this.i18n.t('stats.crowdLow');
    }
    if (level === 'medium') {
      return this.i18n.t('stats.crowdMedium');
    }
    return this.i18n.t('stats.crowdHigh');
  }

  protected weekdayShort(weekday: Weekday): string {
    const isEn = this.i18n.lang() === 'en';
    const labels: Record<Weekday, string> = isEn
      ? { 0: 'Sun', 1: 'Mon', 2: 'Tue', 3: 'Wed', 4: 'Thu', 5: 'Fri', 6: 'Sat' }
      : { 0: 'Dom', 1: 'Lun', 2: 'Mar', 3: 'Mer', 4: 'Gio', 5: 'Ven', 6: 'Sab' };
    return labels[weekday];
  }

  protected weekdayFull(weekday: Weekday): string {
    const isEn = this.i18n.lang() === 'en';
    const labels: Record<Weekday, string> = isEn
      ? {
          0: 'Sunday',
          1: 'Monday',
          2: 'Tuesday',
          3: 'Wednesday',
          4: 'Thursday',
          5: 'Friday',
          6: 'Saturday',
        }
      : {
          0: 'Domenica',
          1: 'Lunedì',
          2: 'Martedì',
          3: 'Mercoledì',
          4: 'Giovedì',
          5: 'Venerdì',
          6: 'Sabato',
        };
    return labels[weekday];
  }

  private updateDraftDay(
    weekday: Weekday,
    updater: (day: GymDayPreference) => GymDayPreference
  ): void {
    this.coachDraft.update((draft) => ({
      ...draft,
      days: draft.days.map((d) => (d.weekday === weekday ? updater(d) : d)),
    }));
  }

  protected openNewCategoryForm(): void {
    this.editingCategoryId.set(null);
    this.categoryLabelInput.set('');
    this.categoryColorInput.set(CATEGORY_COLOR_PALETTE[3]);
    this.showCategoryForm.set(true);
  }

  protected startEditCategory(cat: WorkoutCategory): void {
    this.editingCategoryId.set(cat.id);
    this.categoryLabelInput.set(cat.label);
    this.categoryColorInput.set(cat.colorHex);
    this.showCategoryForm.set(true);
  }

  protected onCategoryLabelInput(event: Event): void {
    this.categoryLabelInput.set((event.target as HTMLInputElement).value);
  }

  protected async saveCategory(): Promise<void> {
    const label = this.categoryLabelInput().trim();
    if (!label) {
      return;
    }
    await this.userPreferences.upsertCategory(
      label,
      this.categoryColorInput(),
      this.editingCategoryId() ?? undefined
    );
    this.cancelCategoryForm();
  }

  protected async deleteCategory(categoryId: string): Promise<void> {
    await this.userPreferences.deleteCategory(categoryId);
  }

  protected cancelCategoryForm(): void {
    this.editingCategoryId.set(null);
    this.categoryLabelInput.set('');
    this.showCategoryForm.set(false);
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
    void this.workoutService.loadWorkoutsAndHistory(true);
  }

  protected toggleArchivedPreview(workoutId: string): void {
    this.expandedArchivedId.update((curr) =>
      curr === workoutId ? null : workoutId
    );
  }

  protected async restorePlan(workoutId: string): Promise<void> {
    await this.workoutService.restoreArchivedWorkout(workoutId);
    this.importSuccessMessage.set(this.i18n.t('stats.planRestored'));
  }

  protected formatRest(seconds: number): string {
    return formatRestTime(seconds);
  }
}
