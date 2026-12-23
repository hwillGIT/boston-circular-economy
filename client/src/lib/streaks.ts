/**
 * @fileoverview streaks.ts
 *
 * Think of this file as a sticker chart. Each week in which a visitor repairs or reuses
 * something earns a sticker, and we count how many weeks in a row they have managed.
 *
 * The chart lives in the visitor's own browser. Clearing the browser clears the chart.
 */

/**
 * The sticker chart itself.
 *
 * - `currentStreak`: weeks in a row, up to the latest one.
 * - `longestStreak`: the visitor's personal best.
 */
export interface StreakData {
  currentStreak: number;
  longestStreak: number;
  /** The latest week with a sticker, such as `2026-W11`. Empty before the first one. */
  lastActiveWeek: string;
  /** Every week with a sticker, oldest first. */
  weeklyHistory: string[];
}

/** Where the chart is kept in the browser. */
const STREAK_KEY = 'bce_eco_streak';

/**
 * Gives this week a name, such as `2026-W11`.
 *
 * Weeks start on Monday and follow the international calendar, in which a week belongs to the
 * year that holds its Thursday. That is why January 1 can still be in the last week of the old
 * year.
 */
export function getCurrentWeek(): string {
  const d = new Date();
  // Forget the time of day. Late in the evening it would otherwise round up into the next week.
  d.setUTCHours(0, 0, 0, 0);
  d.setUTCDate(d.getUTCDate() + 4 - (d.getUTCDay() || 7));
  const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
  const weekNo = Math.ceil(((d.getTime() - yearStart.getTime()) / 86400000 + 1) / 7);
  return `${d.getUTCFullYear()}-W${weekNo}`;
}

/** Reads the sticker chart, or hands out a blank one to a first-time visitor. */
export function getStreakData(): StreakData {
  const data = localStorage.getItem(STREAK_KEY);
  if (data) {
    return JSON.parse(data);
  }
  return {
    currentStreak: 0,
    longestStreak: 0,
    lastActiveWeek: '',
    weeklyHistory: [],
  };
}

/**
 * Adds this week's sticker and updates the count.
 *
 * A second activity in the same week changes nothing, since a week earns one sticker. Missing a
 * week starts the count again at one. The turn of the year is handled with care, because week
 * 52 or 53 is followed by week 1.
 */
export function recordActivity(): StreakData {
  const data = getStreakData();
  const currentWeek = getCurrentWeek();

  if (data.lastActiveWeek === currentWeek) {
    return data;
  }

  let streakContinues = false;
  if (data.lastActiveWeek) {
    const [lastYear, lastWeek] = data.lastActiveWeek.split('-W').map(Number);
    const [currYear, currWeek] = currentWeek.split('-W').map(Number);

    if (currYear === lastYear && currWeek === lastWeek + 1) {
      streakContinues = true;
    } else if (currYear === lastYear + 1 && lastWeek >= 52 && currWeek === 1) {
      streakContinues = true;
    }
  }

  data.currentStreak = streakContinues ? data.currentStreak + 1 : 1;
  data.longestStreak = Math.max(data.longestStreak, data.currentStreak);
  data.lastActiveWeek = currentWeek;

  if (!data.weeklyHistory.includes(currentWeek)) {
    data.weeklyHistory.push(currentWeek);
  }

  localStorage.setItem(STREAK_KEY, JSON.stringify(data));
  return data;
}
