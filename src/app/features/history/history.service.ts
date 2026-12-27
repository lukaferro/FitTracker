import { computed, inject, Injectable, signal } from '@angular/core';
import {
  buildVariantKey,
  Exercise,
  SessionExerciseLog,
  SetLog,
  SplitType,
  Workout,
  WorkoutSession,
} from '../../core/models';
import { SupabaseService } from '../../core/services/supabase.service';
import {
  SESSION_EXERCISE_LOGS_CACHE_KEY,
  SET_ACTUAL_REST_CACHE_KEY,
} from '../../core/services/workout.service';

export interface SessionExerciseSummary {
  exerciseId: string;
  exerciseName: string;
  muscleGroup: string;
  sets: SetLog[];
  maxWeightKg: number;
  totalVolumeKg: number;
  variantName?: string | null;
  exerciseNotes?: string | null;
  executionOrder?: number | null;
}

export interface CompletedSessionDetail {
  session: WorkoutSession;
  workoutName: string;
  splitType: SplitType;
  workingSetsCount: number;
  totalVolumeKg: number;
  exercises: SessionExerciseSummary[];
}

export interface ExerciseTrendPoint {
  dateIso: string;
  label: string;
  maxWeightKg: number;
  volumeKg: number;
}

export interface ExerciseTrendSeries {
  exerciseId: string;
  exerciseName: string;
  muscleGroup: string;
  points: ExerciseTrendPoint[];
  personalBestKg: number;
}

@Injectable({
  providedIn: 'root',
})
export class HistoryService {
  private readonly supabase = inject(SupabaseService).client;

  private hasLoadedOnce = false;
  private lastLoadedAt = 0;
  private inFlightLoad: Promise<void> | null = null;

  readonly sessions = signal<CompletedSessionDetail[]>([]);
  readonly exerciseTrends = signal<ExerciseTrendSeries[]>([]);
  readonly isLoading = signal(false);
  readonly errorMessage = signal<string | null>(null);

  readonly totalSessions = computed(() => this.sessions().length);

  readonly totalVolumeKg = computed(() =>
    Math.round(
      this.sessions().reduce((sum, item) => sum + item.totalVolumeKg, 0)
    )
  );

  readonly avgDurationMinutes = computed(() => {
    const list = this.sessions().filter(
      (s) => (s.session.duration_minutes ?? 0) > 0
    );
    if (list.length === 0) {
      return 0;
    }
    const total = list.reduce(
      (sum, item) => sum + (item.session.duration_minutes ?? 0),
      0
    );
    return Math.round(total / list.length);
  });

  async loadHistory(force = false): Promise<void> {
    if (!force && this.hasLoadedOnce && Date.now() - this.lastLoadedAt < 15000) {
      return;
    }

    if (this.inFlightLoad && !force) {
      return this.inFlightLoad;
    }

    const run = async (): Promise<void> => {
      if (!this.hasLoadedOnce) {
        this.isLoading.set(true);
      }
      this.errorMessage.set(null);

      try {
      const [sessionsRes, workoutsRes, exercisesRes] = await Promise.all([
        this.supabase
          .from('workout_sessions')
          .select('*')
          .not('completed_at', 'is', null)
          .order('completed_at', { ascending: false })
          .limit(50),
        this.supabase.from('workouts').select('*'),
        this.supabase.from('exercises').select('*'),
      ]);

      if (sessionsRes.error) {
        throw sessionsRes.error;
      }
      if (workoutsRes.error) {
        throw workoutsRes.error;
      }
      if (exercisesRes.error) {
        throw exercisesRes.error;
      }

      const rawSessions = (sessionsRes.data ?? []) as WorkoutSession[];
      const rawWorkouts = (workoutsRes.data ?? []) as Workout[];
      const rawExercises = (exercisesRes.data ?? []) as Exercise[];

      const workoutMap = new Map<string, Workout>(
        rawWorkouts.map((w) => [w.id, w])
      );
      const exerciseMap = new Map<string, Exercise>(
        rawExercises.map((e) => [e.id, e])
      );

      let rawLogs: SetLog[] = [];
      let rawExerciseMetaLogs: SessionExerciseLog[] = [];
      if (rawSessions.length > 0) {
        const sessionIds = rawSessions.map((s) => s.id);
        const { data: logsData, error: logsError } = await this.supabase
          .from('set_logs')
          .select('*')
          .in('session_id', sessionIds)
          .order('set_number', { ascending: true });

        if (logsError) {
          throw logsError;
        }
        rawLogs = this.mergeCachedActualRest((logsData ?? []) as SetLog[]);

        rawExerciseMetaLogs = await this.fetchSessionExerciseMetaLogs(sessionIds);
      }

      const logsBySession = new Map<string, SetLog[]>();
      for (const log of rawLogs) {
        const list = logsBySession.get(log.session_id) ?? [];
        list.push(log);
        logsBySession.set(log.session_id, list);
      }

      const metaBySessionExercise = new Map<string, SessionExerciseLog>();
      for (const meta of rawExerciseMetaLogs) {
        metaBySessionExercise.set(`${meta.session_id}::${meta.exercise_id}`, meta);
      }

      const detailedSessions: CompletedSessionDetail[] = [];
      const trendPointsByKey = new Map<
        string,
        {
          exerciseId: string;
          exerciseName: string;
          muscleGroup: string;
          points: ExerciseTrendPoint[];
        }
      >();

      for (const session of rawSessions) {
        const workout = workoutMap.get(session.workout_id);
        const sessionLogs = logsBySession.get(session.id) ?? [];

        const groupedExercises = new Map<
          string,
          { exerciseId: string; variantName: string | null; logs: SetLog[] }
        >();
        for (const log of sessionLogs) {
          const variantName = log.variant_name?.trim()
            ? log.variant_name.trim()
            : null;
          const groupKey = buildVariantKey(log.exercise_id, variantName);
          const existing = groupedExercises.get(groupKey);
          if (existing) {
            existing.logs.push(log);
          } else {
            groupedExercises.set(groupKey, {
              exerciseId: log.exercise_id,
              variantName,
              logs: [log],
            });
          }
        }

        const exerciseSummariesWithSort: Array<{
          summary: SessionExerciseSummary;
          sortOrder: number;
          earliestTs: number;
        }> = [];
        let sessionVolume = 0;
        let workingSets = 0;

        for (const [groupKey, group] of groupedExercises.entries()) {
          const meta = exerciseMap.get(group.exerciseId);
          const sessionMeta = metaBySessionExercise.get(
            `${session.id}::${group.exerciseId}`
          );
          const sortedLogs = [...group.logs].sort(
            (a, b) => a.set_number - b.set_number
          );
          const working = sortedLogs.filter((l) => !l.is_warmup);
          const exVolume = working.reduce(
            (sum, l) => sum + l.weight_kg * l.reps,
            0
          );
          const maxWeight = working.reduce(
            (max, l) => (l.weight_kg > max ? l.weight_kg : max),
            0
          );

          workingSets += working.length;
          sessionVolume += exVolume;

          const minSetOrder = sortedLogs.reduce<number | null>((min, l) => {
            if (typeof l.execution_order !== 'number') {
              return min;
            }
            return min === null ? l.execution_order : Math.min(min, l.execution_order);
          }, null);
          const executionOrder = sessionMeta?.execution_order ?? minSetOrder ?? null;
          const earliestTs = sortedLogs.reduce((min, l) => {
            const ts = Date.parse(l.completed_at);
            return Number.isFinite(ts) ? Math.min(min, ts) : min;
          }, Infinity);

          const displayName = group.variantName
            ? group.variantName
            : meta?.name ?? 'Esercizio';

          exerciseSummariesWithSort.push({
            summary: {
              exerciseId: group.exerciseId,
              exerciseName: displayName,
              muscleGroup: meta?.muscle_group ?? 'Generale',
              sets: sortedLogs,
              maxWeightKg: maxWeight,
              totalVolumeKg: Math.round(exVolume),
              variantName: group.variantName,
              exerciseNotes: sessionMeta?.notes ?? null,
              executionOrder,
            },
            sortOrder: executionOrder ?? Number.MAX_SAFE_INTEGER,
            earliestTs,
          });

          if (working.length > 0 && session.completed_at) {
            let trendEntry = trendPointsByKey.get(groupKey);
            if (!trendEntry) {
              trendEntry = {
                exerciseId: groupKey,
                exerciseName: group.variantName
                  ? `${meta?.name ?? 'Esercizio'} · ${group.variantName}`
                  : meta?.name ?? 'Esercizio',
                muscleGroup: meta?.muscle_group ?? 'Generale',
                points: [],
              };
              trendPointsByKey.set(groupKey, trendEntry);
            }
            trendEntry.points.push({
              dateIso: session.completed_at,
              label: this.formatShortDate(session.completed_at),
              maxWeightKg: maxWeight,
              volumeKg: Math.round(exVolume),
            });
          }
        }

        exerciseSummariesWithSort.sort((a, b) => {
          if (a.sortOrder !== b.sortOrder) {
            return a.sortOrder - b.sortOrder;
          }
          return a.earliestTs - b.earliestTs;
        });

        detailedSessions.push({
          session,
          workoutName: workout?.name ?? 'Allenamento',
          splitType: workout?.split_type ?? 'FULL_BODY',
          workingSetsCount: workingSets,
          totalVolumeKg: Math.round(sessionVolume),
          exercises: exerciseSummariesWithSort.map((item) => item.summary),
        });
      }

      const trends: ExerciseTrendSeries[] = [];
      for (const entry of trendPointsByKey.values()) {
        const chronological = [...entry.points].sort(
          (a, b) => Date.parse(a.dateIso) - Date.parse(b.dateIso)
        );
        const personalBestKg = chronological.reduce(
          (best, p) => (p.maxWeightKg > best ? p.maxWeightKg : best),
          0
        );
        trends.push({
          exerciseId: entry.exerciseId,
          exerciseName: entry.exerciseName,
          muscleGroup: entry.muscleGroup,
          points: chronological,
          personalBestKg,
        });
      }

      trends.sort((a, b) => b.points.length - a.points.length);

      this.sessions.set(detailedSessions);
      this.exerciseTrends.set(trends);
      this.hasLoadedOnce = true;
      this.lastLoadedAt = Date.now();
    } catch (err) {
      this.errorMessage.set(
        err instanceof Error
          ? err.message
          : 'Errore nel caricamento dello storico.'
      );
    } finally {
      this.isLoading.set(false);
      this.inFlightLoad = null;
    }
    };

    this.inFlightLoad = run();
    return this.inFlightLoad;
  }

  private async fetchSessionExerciseMetaLogs(
    sessionIds: string[]
  ): Promise<SessionExerciseLog[]> {
    const merged = new Map<string, SessionExerciseLog>();
    const sessionSet = new Set(sessionIds);

    if (typeof localStorage !== 'undefined') {
      try {
        const raw = localStorage.getItem(SESSION_EXERCISE_LOGS_CACHE_KEY);
        if (raw) {
          const parsed = JSON.parse(raw) as Record<string, SessionExerciseLog>;
          for (const entry of Object.values(parsed)) {
            if (sessionSet.has(entry.session_id)) {
              merged.set(`${entry.session_id}::${entry.exercise_id}`, entry);
            }
          }
        }
      } catch {
        // Ignore cache read errors
      }
    }

    try {
      const { data, error } = await this.supabase
        .from('session_exercise_logs')
        .select('*')
        .in('session_id', sessionIds);

      if (!error && Array.isArray(data)) {
        for (const row of data as SessionExerciseLog[]) {
          const key = `${row.session_id}::${row.exercise_id}`;
          const existing = merged.get(key);
          if (!existing) {
            merged.set(key, row);
          } else {
            const dbTs = Date.parse(row.updated_at ?? '') || 0;
            const localTs = Date.parse(existing.updated_at ?? '') || 0;
            if (dbTs >= localTs) {
              merged.set(key, row);
            }
          }
        }
      }
    } catch {
      // Gracefully ignore missing table errors before migration is run
    }

    return Array.from(merged.values());
  }

  private mergeCachedActualRest(logs: SetLog[]): SetLog[] {
    if (typeof localStorage === 'undefined' || logs.length === 0) {
      return logs;
    }
    try {
      const raw = localStorage.getItem(SET_ACTUAL_REST_CACHE_KEY);
      if (!raw) {
        return logs;
      }
      const cache = JSON.parse(raw) as Record<string, number>;
      return logs.map((log) => {
        if (typeof log.actual_rest_seconds === 'number' && log.actual_rest_seconds > 0) {
          return log;
        }
        const cached = cache[log.id];
        return typeof cached === 'number' && cached > 0
          ? { ...log, actual_rest_seconds: cached }
          : log;
      });
    } catch {
      return logs;
    }
  }

  private formatShortDate(iso: string): string {
    return new Date(iso).toLocaleDateString('it-IT', {
      day: 'numeric',
      month: 'short',
    });
  }
}
