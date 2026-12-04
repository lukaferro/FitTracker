import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { TimerService } from './timer.service';

describe('TimerService', () => {
  let service: TimerService;

  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-12-04T12:00:00Z'));
    TestBed.configureTestingModule({});
    service = TestBed.inject(TimerService);
  });

  afterEach(() => {
    service.skip();
    vi.useRealTimers();
  });

  it('starts countdown and formats MM:SS properly', () => {
    service.start(90, 'Panca Inclinata');
    expect(service.isActive()).toBe(true);
    expect(service.isRunning()).toBe(true);
    expect(service.remainingSeconds()).toBe(90);
    expect(service.formattedTime()).toBe('01:30');
    expect(service.exerciseName()).toBe('Panca Inclinata');
    expect(service.isUrgent()).toBe(false);
  });

  it('marks timer as urgent in the last 5 seconds and completes at 0', () => {
    service.start(10, 'Lat Machine');
    vi.advanceTimersByTime(5000);
    expect(service.remainingSeconds()).toBe(5);
    expect(service.isUrgent()).toBe(true);

    vi.advanceTimersByTime(5200);
    expect(service.isActive()).toBe(false);
    expect(service.isRunning()).toBe(false);
    expect(service.remainingSeconds()).toBe(0);
  });

  it('supports addSeconds (+15 / -15) and skip', () => {
    service.start(60);
    service.addSeconds(15);
    expect(service.remainingSeconds()).toBe(75);
    expect(service.totalSeconds()).toBe(75);

    service.addSeconds(-15);
    expect(service.remainingSeconds()).toBe(60);

    service.skip();
    expect(service.isActive()).toBe(false);
    expect(service.remainingSeconds()).toBe(0);
  });
});
