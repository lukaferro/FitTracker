import { describe, expect, it } from 'vitest';
import { formatRestTime } from './workout.model';

describe('formatRestTime', () => {
  it('formats seconds into M:SS', () => {
    expect(formatRestTime(90)).toBe('1:30');
    expect(formatRestTime(120)).toBe('2:00');
    expect(formatRestTime(45)).toBe('0:45');
    expect(formatRestTime(5)).toBe('0:05');
    expect(formatRestTime(0)).toBe('0:00');
  });

  it('handles negative or non-finite values safely', () => {
    expect(formatRestTime(-15)).toBe('0:00');
    expect(formatRestTime(Number.NaN)).toBe('0:00');
  });
});
