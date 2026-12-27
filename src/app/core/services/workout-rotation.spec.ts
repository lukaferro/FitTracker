import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { WorkoutWithExercises } from '../models';
import { AuthService } from './auth.service';
import { SupabaseService } from './supabase.service';
import { SELECTED_WORKOUT_STORAGE_KEY, WorkoutService } from './workout.service';

function makeWorkout(id: string, name: string, orderIndex: number): WorkoutWithExercises {
  return {
    id,
    name,
    description: null,
    split_type: 'UPPER',
    order_index: orderIndex,
    is_active: true,
    created_at: '2026-12-01T10:00:00Z',
    exercises: [],
  };
}

describe('WorkoutService continuous rotation (#15)', () => {
  function setupService(): WorkoutService {
    TestBed.configureTestingModule({
      providers: [
        { provide: SupabaseService, useValue: { client: { from: vi.fn() } } },
        {
          provide: AuthService,
          useValue: {
            session: signal(null),
            isOfflineSession: signal(false),
            hasValidSession: vi.fn().mockResolvedValue(false),
          },
        },
      ],
    });
    return TestBed.inject(WorkoutService);
  }

  it('recommends Day 3 next week when only 2 of 3 days were done without weekly reset', () => {
    const service = setupService();
    service.workouts.set([
      makeWorkout('d1', 'Giorno 1 (Upper)', 1),
      makeWorkout('d2', 'Giorno 2 (Lower)', 2),
      makeWorkout('d3', 'Giorno 3 (Full Body)', 3),
      makeWorkout('d4', 'Giorno 4 (Opzionale)', 4),
    ]);

    // Last completed session was 9 days ago (previous week) on Day 2
    service.recentSessions.set([
      {
        id: 's1',
        workout_id: 'd1',
        started_at: '2026-12-09T10:00:00Z',
        completed_at: '2026-12-09T11:00:00Z',
        duration_minutes: 60,
        notes: null,
      },
      {
        id: 's2',
        workout_id: 'd2',
        started_at: '2026-12-12T10:00:00Z',
        completed_at: '2026-12-12T11:00:00Z',
        duration_minutes: 60,
        notes: null,
      },
    ]);

    // Must pick latest by completed_at (d2), NOT first array element (d1), and NOT reset to d1!
    expect(service.lastCompletedSession()?.id).toBe('s2');
    expect(service.recommendedWorkoutId()).toBe('d3');
  });

  it('wraps around cleanly to the first workout after completing the last workout', () => {
    const service = setupService();
    service.workouts.set([
      makeWorkout('d1', 'Giorno 1', 1),
      makeWorkout('d2', 'Giorno 2', 2),
      makeWorkout('d3', 'Giorno 3', 3),
    ]);

    service.recentSessions.set([
      {
        id: 's-last',
        workout_id: 'd3',
        started_at: '2026-12-01T10:00:00Z',
        completed_at: '2026-12-01T11:00:00Z',
        duration_minutes: 55,
        notes: null,
      },
    ]);

    expect(service.recommendedWorkoutId()).toBe('d1');
  });
});

describe('WorkoutService manual selection persistence (#20)', () => {
  function setupService(): WorkoutService {
    TestBed.configureTestingModule({
      providers: [
        { provide: SupabaseService, useValue: { client: { from: vi.fn() } } },
        {
          provide: AuthService,
          useValue: {
            session: signal(null),
            isOfflineSession: signal(false),
            hasValidSession: vi.fn().mockResolvedValue(false),
          },
        },
      ],
    });
    return TestBed.inject(WorkoutService);
  }

  beforeEach(() => {
    localStorage.removeItem(SELECTED_WORKOUT_STORAGE_KEY);
    localStorage.removeItem('fittracker_offline_queue');
  });

  afterEach(() => {
    localStorage.removeItem(SELECTED_WORKOUT_STORAGE_KEY);
    localStorage.removeItem('fittracker_offline_queue');
  });

  it('persists manual selection across service recreation and overrides rotation', () => {
    const first = setupService();
    const workouts = [
      makeWorkout('d1', 'Giorno 1', 1),
      makeWorkout('d2', 'Giorno 2', 2),
      makeWorkout('d3', 'Giorno 3', 3),
    ];
    first.workouts.set(workouts);
    first.recentSessions.set([
      {
        id: 's1',
        workout_id: 'd2',
        started_at: '2026-12-20T10:00:00Z',
        completed_at: '2026-12-20T11:00:00Z',
        duration_minutes: 60,
        notes: null,
      },
    ]);

    expect(first.recommendedWorkoutId()).toBe('d3');
    first.setSelectedWorkoutId('d1');
    expect(first.activeHeroWorkout()?.id).toBe('d1');
    expect(localStorage.getItem(SELECTED_WORKOUT_STORAGE_KEY)).toBe('d1');

    // Simulate leaving Home and recreating service / app reload
    TestBed.resetTestingModule();
    const recreated = setupService();
    recreated.workouts.set(workouts);
    recreated.recentSessions.set(first.recentSessions());

    expect(recreated.selectedWorkoutId()).toBe('d1');
    expect(recreated.activeHeroWorkout()?.id).toBe('d1');
  });

  it('restores recommended workout when clearSelectedWorkoutId is called', () => {
    const service = setupService();
    service.workouts.set([
      makeWorkout('d1', 'Giorno 1', 1),
      makeWorkout('d2', 'Giorno 2', 2),
      makeWorkout('d3', 'Giorno 3', 3),
    ]);
    service.recentSessions.set([
      {
        id: 's1',
        workout_id: 'd2',
        started_at: '2026-12-20T10:00:00Z',
        completed_at: '2026-12-20T11:00:00Z',
        duration_minutes: 60,
        notes: null,
      },
    ]);

    service.setSelectedWorkoutId('d1');
    expect(service.activeHeroWorkout()?.id).toBe('d1');

    service.clearSelectedWorkoutId();
    expect(service.selectedWorkoutId()).toBeNull();
    expect(service.activeHeroWorkout()?.id).toBe('d3');
    expect(localStorage.getItem(SELECTED_WORKOUT_STORAGE_KEY)).toBeNull();
  });

  it('clears manual selection when completing a session and advances rotation', async () => {
    const service = setupService();
    service.isOnline.set(false);
    service.workouts.set([
      makeWorkout('d1', 'Giorno 1', 1),
      makeWorkout('d2', 'Giorno 2', 2),
      makeWorkout('d3', 'Giorno 3', 3),
    ]);
    service.recentSessions.set([
      {
        id: 's-now',
        workout_id: 'd1',
        started_at: '2026-12-27T10:00:00Z',
        completed_at: null,
        duration_minutes: null,
        notes: null,
      },
    ]);
    service.activeSession.set(service.recentSessions()[0]);
    service.setSelectedWorkoutId('d1');

    await service.completeSession('s-now', undefined, 50);

    expect(service.selectedWorkoutId()).toBeNull();
    expect(localStorage.getItem(SELECTED_WORKOUT_STORAGE_KEY)).toBeNull();
    expect(service.activeHeroWorkout()?.id).toBe('d2');
  });

  it('preserves manual selection when discarding an empty session', async () => {
    const service = setupService();
    service.isOnline.set(false);
    service.workouts.set([
      makeWorkout('d1', 'Giorno 1', 1),
      makeWorkout('d2', 'Giorno 2', 2),
    ]);
    service.activeSession.set({
      id: 's-empty',
      workout_id: 'd2',
      started_at: '2026-12-27T10:00:00Z',
      completed_at: null,
      duration_minutes: null,
      notes: null,
    });
    service.setSelectedWorkoutId('d2');

    await service.discardSession('s-empty');

    expect(service.selectedWorkoutId()).toBe('d2');
    expect(localStorage.getItem(SELECTED_WORKOUT_STORAGE_KEY)).toBe('d2');
    expect(service.activeHeroWorkout()?.id).toBe('d2');
  });

  it('falls back to recommended workout if selected id is missing from active workouts', () => {
    const service = setupService();
    service.workouts.set([
      makeWorkout('d1', 'Giorno 1', 1),
      makeWorkout('d2', 'Giorno 2', 2),
      makeWorkout('d3', 'Giorno 3', 3),
    ]);
    service.recentSessions.set([
      {
        id: 's1',
        workout_id: 'd2',
        started_at: '2026-12-20T10:00:00Z',
        completed_at: '2026-12-20T11:00:00Z',
        duration_minutes: 60,
        notes: null,
      },
    ]);

    service.setSelectedWorkoutId('archived-id');
    expect(service.activeHeroWorkout()?.id).toBe('d3');
  });
});
