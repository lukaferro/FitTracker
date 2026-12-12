import { computed, inject, Injectable, signal } from '@angular/core';
import {
  Exercise,
  SetLog,
  SplitType,
  Workout,
  WorkoutSession,
} from '../../core/models';
import { SupabaseService } from '../../core/services/supabase.service';

export interface SessionExerciseSummary {
  exerciseId: string;
  exerciseName: string;
  muscleGroup: string;
  sets: SetLog[];
  maxWeightKg: number;
  totalVolumeKg: number;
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
        rawLogs = (logsData ?? []) as SetLog[];
      }

      const logsBySession = new Map<string, SetLog[]>();
      for (const log of rawLogs) {
        const list = logsBySession.get(log.session_id) ?? [];
        list.push(log);
        logsBySession.set(log.session_id, list);
      }

      const detailedSessions: CompletedSessionDetail[] = [];
      const trendPointsByExercise = new Map<string, ExerciseTrendPoint[]>();

      for (const session of rawSessions) {
        const workout = workoutMap.get(session.workout_id);
        const sessionLogs = logsBySession.get(session.id) ?? [];

        const groupedExercises = new Map<string, SetLog[]>();
        for (const log of sessionLogs) {
          const list = groupedExercises.get(log.exercise_id) ?? [];
          list.push(log);
          groupedExercises.set(log.exercise_id, list);
        }

        const exerciseSummaries: SessionExerciseSummary[] = [];
        let sessionVolume = 0;
        let workingSets = 0;

        for (const [exId, exLogs] of groupedExercises.entries()) {
          const meta = exerciseMap.get(exId);
          const sortedLogs = [...exLogs].sort(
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

          exerciseSummaries.push({
            exerciseId: exId,
            exerciseName: meta?.name ?? 'Esercizio',
            muscleGroup: meta?.muscle_group ?? 'Generale',
            sets: sortedLogs,
            maxWeightKg: maxWeight,
            totalVolumeKg: Math.round(exVolume),
          });

          if (working.length > 0 && session.completed_at) {
            const pointList = trendPointsByExercise.get(exId) ?? [];
            pointList.push({
              dateIso: session.completed_at,
              label: this.formatShortDate(session.completed_at),
              maxWeightKg: maxWeight,
              volumeKg: Math.round(exVolume),
            });
            trendPointsByExercise.set(exId, pointList);
          }
        }

        detailedSessions.push({
          session,
          workoutName: workout?.name ?? 'Allenamento',
          splitType: workout?.split_type ?? 'FULL_BODY',
          workingSetsCount: workingSets,
          totalVolumeKg: Math.round(sessionVolume),
          exercises: exerciseSummaries,
        });
      }

      const trends: ExerciseTrendSeries[] = [];
      for (const [exId, points] of trendPointsByExercise.entries()) {
        const meta = exerciseMap.get(exId);
        const chronological = [...points].sort(
          (a, b) => Date.parse(a.dateIso) - Date.parse(b.dateIso)
        );
        const personalBestKg = chronological.reduce(
          (best, p) => (p.maxWeightKg > best ? p.maxWeightKg : best),
          0
        );
        trends.push({
          exerciseId: exId,
          exerciseName: meta?.name ?? 'Esercizio',
          muscleGroup: meta?.muscle_group ?? 'Generale',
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

  private formatShortDate(iso: string): string {
    return new Date(iso).toLocaleDateString('it-IT', {
      day: 'numeric',
      month: 'short',
    });
  }
}
