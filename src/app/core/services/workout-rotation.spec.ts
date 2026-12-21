import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { describe, expect, it, vi } from 'vitest';
import { WorkoutWithExercises } from '../models';
import { AuthService } from './auth.service';
import { SupabaseService } from './supabase.service';
import { WorkoutService } from './workout.service';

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
