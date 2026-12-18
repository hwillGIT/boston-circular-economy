/**
 * Weekly activity streak.
 *
 * Counts the consecutive weeks in which the visitor logged an activity. The
 * record is one JSON value in `localStorage` under `bce_eco_streak`. A week is
 * a string such as `2026-W11`, from `getCurrentWeek`.
 *
 * After each write by `recordActivity`, `lastActiveWeek` is in `weeklyHistory`
 * and `longestStreak` is at least `currentStreak`. This holds when the stored
 * counts are finite numbers. Reads do not validate the stored value. A
 * malformed record is returned as it is, or makes `recordActivity` throw.
 *
 * Nothing in the module limits the size of `weeklyHistory`, locks the key, or
 * deletes the key. It registers no `storage` listener. The module has no
 * tests: no test file imports it.
 *
 * `components/ActivityLogForm.tsx` calls `recordActivity` after its
 * `logActivity` call succeeds. Nothing outside this module calls
 * `getStreakData` or `getCurrentWeek`.
 */

/**
 * The stored streak record.
 */
export interface StreakData {
  currentStreak: number;
  longestStreak: number;
  /** A week string from `getCurrentWeek`, or `''` when no activity is recorded. */
  lastActiveWeek: string;
  /** Week strings in the order they were recorded, oldest first. It is not sorted. */
  weeklyHistory: string[];
}

const STREAK_KEY = 'bce_eco_streak';

/**
 * Returns the week label for the current moment from the system clock, without
 * touching the store.
 *
 * @returns A string `YYYY-Wn`. `YYYY` is the year of the Thursday of that week.
 *   `n` is 1 to 53 and has no zero padding: `2026-W2`, not `2026-W02`. A week
 *   starts on Monday at 00:00 UTC, whatever the time zone of the device. Early
 *   January and late December can belong to the neighbour year: `2027-01-01`
 *   is in `2026-W53`.
 * @remarks It follows ISO 8601 week numbering, with one fault. Take the year of
 *   the Thursday of the week. If that year starts on a Friday (UTC), the number
 *   is one too high at any time after 00:00:00.000 UTC. Those years include
 *   2021 and 2027. In them `W1` appears only at exactly 00:00:00.000 UTC, and
 *   the last week of a 52-week year reads `W53`.
 *
 *   No date range is promised. `YYYY` is the UTC year printed as it is, with no
 *   padding and a `-` sign when negative: `999-W24`, `10000-W24`. An invalid
 *   clock gives `NaN-WNaN`. Years 0 to 99 and the earliest date give a wrong or
 *   `NaN` week number.
 *
 * @example
 * // Clock set to 2026-03-09T12:00:00Z
 * getCurrentWeek(); // '2026-W11'
 * // Clock set to 2026-01-05T12:00:00Z
 * getCurrentWeek(); // '2026-W2'
 * // Clock set to 2027-01-04T12:00:00Z (ISO 8601 week 1 of 2027)
 * getCurrentWeek(); // '2027-W2'
 * // Clock set to 2027-01-04T00:00:00.000Z
 * getCurrentWeek(); // '2027-W1'
 */
export function getCurrentWeek(): string {
  const d = new Date();
  d.setUTCDate(d.getUTCDate() + 4 - (d.getUTCDay() || 7));
  const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
  const weekNo = Math.ceil(((d.getTime() - yearStart.getTime()) / 86400000 + 1) / 7);
  return `${d.getUTCFullYear()}-W${weekNo}`;
}

/**
 * Reads the streak record from `localStorage` and stores nothing, not even the default.
 *
 * @returns With no stored value, or an empty string, the default record
 *   `{ currentStreak: 0, longestStreak: 0, lastActiveWeek: '', weeklyHistory: [] }`.
 *   With any other stored value, the result of `JSON.parse`, with no check of
 *   its fields. A stored text of `{}`, `null`, `0`, `[]` or `"x"` comes back as
 *   that parsed value, not as a `StreakData`. The default record, a parsed
 *   object, and a parsed array are new objects on each call. A parsed primitive
 *   (`null`, `0`, `"x"`, `true`) is returned as that primitive.
 * @throws SyntaxError when the stored text is not valid JSON.
 * @throws ReferenceError when `localStorage` is not defined. Otherwise whatever
 *   access to `localStorage` or `getItem` throws. Nothing catches it.
 *
 * @example
 * // localStorage holds
 * // bce_eco_streak = '{"currentStreak":2,"longestStreak":5,"lastActiveWeek":"2026-W11","weeklyHistory":["2026-W10","2026-W11"]}'
 * getStreakData();
 * // { currentStreak: 2, longestStreak: 5, lastActiveWeek: '2026-W11', weeklyHistory: ['2026-W10', '2026-W11'] }
 * // localStorage has no bce_eco_streak
 * getStreakData();
 * // { currentStreak: 0, longestStreak: 0, lastActiveWeek: '', weeklyHistory: [] }
 */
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
 * Records one activity in the current week and saves the streak record.
 *
 * The streak continues, and `currentStreak` goes up by 1, in two cases. The
 * current week is the same year and the next number after `lastActiveWeek`.
 * Or `lastActiveWeek` is week 52 or higher of the previous year and the
 * current week is week 1. In every other case `currentStreak` becomes 1. This
 * includes a week that is earlier than `lastActiveWeek`, and an empty or
 * unreadable `lastActiveWeek`. `longestStreak` keeps the larger value.
 *
 * `lastActiveWeek` that is absent, `null`, `false`, zero, or an empty string
 * counts as no earlier week: it is not parsed and the streak resets. Any
 * other `lastActiveWeek` is split at `-W`, and the first two parts are read
 * with `Number`. Padding, spaces, and hex forms read as their number, and parts
 * after the second are ignored. A part that is missing, or that `Number` cannot
 * read, gives `NaN` and the streak resets. Fractions and week 0 compare as the
 * numbers they are.
 *
 * @returns The record after the call, a new object on each call. When
 *   `lastActiveWeek` is already the current week, it returns the stored record
 *   with no change and no write, whatever its other fields hold. Otherwise
 *   it sets `lastActiveWeek` to the current week and appends the week to
 *   `weeklyHistory`, unless the list has it. Then it writes the record to
 *   `localStorage` and returns it. Changing the returned object does not
 *   change the store.
 * @throws SyntaxError when the stored text is not valid JSON.
 * @throws TypeError when the stored value is `null`, a number, a string, or a
 *   boolean. Also when `weeklyHistory` is missing or not an array, or a truthy
 *   `lastActiveWeek` is not a string, unless the stored week is the current
 *   week. This happens before the write.
 *   A string `weeklyHistory` that contains the current week as text does not
 *   throw: `includes` finds it, no entry is added, and the call writes.
 * @throws ReferenceError when `localStorage` is not defined. Otherwise whatever
 *   access to `localStorage`, `getItem`, or `setItem` throws, for example when
 *   the quota is full. Nothing catches it.
 * @remarks Failure residue: after any throw the stored record keeps its old
 *   value, and the new streak is lost.
 *
 *   Overlap: the call reads the record, then writes it back, with no lock. Two
 *   calls in the same tab run one after the other, and the second one sees the
 *   first. Two tabs can read the same record, and the last write wins. The
 *   write of the other tab is lost.
 *
 *   Count types: the call does not validate counts and does not throw for them.
 *   In the continue case `currentStreak + 1` follows the JavaScript `+` rule: a
 *   string, array, or object count joins as text, so `'2'` becomes `'21'`.
 *   `null` and `false` add as 0, `true` as 1, and a missing count gives `NaN`.
 *   In the reset case `currentStreak` is the number 1. `longestStreak` is
 *   `Math.max` of both counts, each read with `Number`. It is always a number
 *   after a write, and `NaN` when a count cannot be read.
 *
 *   Count values: a missing `currentStreak` gives `NaN` in both counts in the
 *   continue case. In the reset case it gives 1 and keeps `longestStreak`. A
 *   missing `longestStreak` becomes `NaN` in both cases. The call returns `NaN`
 *   and infinite counts as they are, and `JSON.stringify` saves them as `null`.
 *   No clamp, rounding, or limit applies. Fractional and negative counts count
 *   up from their value, and a count of 2^53 or more can stay the same after
 *   adding 1.
 *
 *   History: `weeklyHistory` keeps every entry in place, including duplicates,
 *   unsorted entries, and entries that are not strings. The check for the
 *   current week uses strict equality on each entry, so an entry that is not
 *   the current week string never matches. The list has no limit, and the call
 *   appends at most one entry. 150 weeks of calls give 150 entries.
 *
 *   Other fields: unknown fields of the stored object are kept as they are, in
 *   the saved record and in the same-week return.
 *
 * @example
 * // Clock set to 2026-03-16T12:00:00Z (week 2026-W12). localStorage holds
 * // bce_eco_streak = '{"currentStreak":2,"longestStreak":5,"lastActiveWeek":"2026-W11","weeklyHistory":["2026-W10","2026-W11"]}'
 * recordActivity();
 * // { currentStreak: 3, longestStreak: 5, lastActiveWeek: '2026-W12', weeklyHistory: ['2026-W10', '2026-W11', '2026-W12'] }
 * // Same clock, and the record is currentStreak 3, longestStreak 5,
 * // lastActiveWeek '2026-W05', weeklyHistory ['2026-W05']
 * recordActivity();
 * // { currentStreak: 1, longestStreak: 5, lastActiveWeek: '2026-W12', weeklyHistory: ['2026-W05', '2026-W12'] }
 * // Same clock, and a second call in the same week
 * recordActivity();
 * // the same record, with no write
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
