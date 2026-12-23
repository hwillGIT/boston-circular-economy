/**
 * @fileoverview streaks.test.ts
 *
 * Checks how weeks are counted, above all around New Year, when simple sums go wrong.
 */

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { getCurrentWeek, recordActivity } from './streaks';

/** A pretend browser store. */
const stored = new Map<string, string>();

beforeEach(() => {
  stored.clear();
  vi.useFakeTimers();
  vi.stubGlobal('localStorage', {
    getItem: (key: string) => stored.get(key) ?? null,
    setItem: (key: string, value: string) => stored.set(key, value),
  });
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

/** The name of a week on tricky dates. */
describe('getCurrentWeek', () => {
  it.each([
    ['2026-12-31T12:00:00Z', '2026-W53'],
    ['2027-01-03T23:59:59Z', '2026-W53'],
    ['2027-01-04T12:00:00Z', '2027-W1'],
    ['2027-12-31T12:00:00Z', '2027-W52'],
    ['2026-01-05T12:00:00Z', '2026-W2'],
  ])('gives the ISO week at %s', (now, week) => {
    vi.setSystemTime(new Date(now));
    expect(getCurrentWeek()).toBe(week);
  });
});

/** Whether a streak survives the turn of the year. */
describe('recordActivity', () => {
  it('keeps the streak from the last week of 2026 into 2027', () => {
    stored.set(
      'bce_eco_streak',
      JSON.stringify({ currentStreak: 4, longestStreak: 4, lastActiveWeek: '2026-W53', weeklyHistory: ['2026-W53'] }),
    );
    vi.setSystemTime(new Date('2027-01-05T12:00:00Z'));
    expect(recordActivity().currentStreak).toBe(5);
  });
});
