/**
 * Tracks the weekly activity streak.
 *
 * Counts the consecutive weeks in which the visitor logged an activity. The
 * record is one JSON value in `localStorage` under `bce_eco_streak`. A week is
 * a string such as `2026-W11`, from `getCurrentWeek`.
 *
 * After each write by `recordActivity`, `lastActiveWeek` is in `weeklyHistory`
 * and `longestStreak` is at least `currentStreak`. This holds when the stored
 * counts are finite numbers.
 */

/**
 * Holds the stored streak record.
 */
export interface StreakData {
  currentStreak: number;
  longestStreak: number;
  /** Holds a week string from `getCurrentWeek`, or `''` before any activity. */
  lastActiveWeek: string;
  /** Lists week strings in the order they were recorded, oldest first. */
  weeklyHistory: string[];
}

const STREAK_KEY = 'bce_eco_streak';

/**
 * Returns the week label for the current moment from the system clock.
 *
 * @returns A string `YYYY-Wn`. `YYYY` is the year of the Thursday of that week.
 *   Outside the clock cases below, `n` is 1 to 53 as a plain number, such as
 *   `2026-W2`. A week starts on Monday at 00:00 UTC, whatever the time zone of
 *   the device. Early January and late December can belong to the neighbour
 *   year: `2027-01-01` is in `2026-W53`.
 * @remarks It follows ISO 8601 week numbering, with one fault. The fault
 *   depends on the year of the Thursday of the week. If that year starts on a
 *   Friday (UTC), the number is one too high at any time after 00:00:00.000
 *   UTC. Those years include 2021 and 2027. In them `W1` appears only at
 *   exactly 00:00:00.000 UTC, and the last week of a 52-week year reads `W53`.
 *
 *   Clock cases: `YYYY` is the UTC year as a plain number, with a `-` sign when
 *   negative: `999-W24`, `-1-W25`, `10000-W24`. A valid `Date` runs from
 *   `-271821-04-20T00:00:00.000Z` to `+275760-09-13T00:00:00.000Z`. The final
 *   instant that gives `-271821-WNaN` is `-271820-01-02T23:59:59.999Z`, and
 *   every earlier valid instant gives it too. The first instant after it is
 *   `-271820-01-03T00:00:00.000Z`, which gives `-271820-W1`.
 *
 *   Years 0 to 99 give a label `y-Wn`. `n` is a negative integer from -99137 to
 *   -99084. The year `y` in the label is correct.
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
 * // Clock set to -271821-04-20T00:00:00.000Z
 * getCurrentWeek(); // '-271821-WNaN'
 * // Clock set to +275760-09-13T00:00:00.000Z
 * getCurrentWeek(); // '275760-W37'
 * // Clock set to one millisecond outside either end
 * getCurrentWeek(); // 'NaN-WNaN'
 * // Clock set to 0050-06-15T12:00:00Z, the year 50
 * getCurrentWeek(); // '50-W-99113'
 */
export function getCurrentWeek(): string {
  const d = new Date();
  d.setUTCDate(d.getUTCDate() + 4 - (d.getUTCDay() || 7));
  const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
  const weekNo = Math.ceil(((d.getTime() - yearStart.getTime()) / 86400000 + 1) / 7);
  return `${d.getUTCFullYear()}-W${weekNo}`;
}

/**
 * Reads the streak record from `localStorage`; an empty store stays empty.
 *
 * @returns With no stored value, or an empty string, the default record
 *   `{ currentStreak: 0, longestStreak: 0, lastActiveWeek: '', weeklyHistory: [] }`.
 *   With any other stored value, the result of `JSON.parse`, with the fields as
 *   stored. A stored text of `{}`, `null`, `0`, `[]` or `"x"` comes back as
 *   that parsed value. The default record, a parsed object, and a parsed array
 *   are new objects on each call.
 * @throws SyntaxError when the stored text is not valid JSON.
 * @throws ReferenceError when `localStorage` is not defined. Otherwise whatever
 *   access to `localStorage` or `getItem` throws.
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
 * current week is the same year and the next number after `lastActiveWeek`. Or
 * `lastActiveWeek` is week 52 or higher of the previous year and the current
 * week is week 1. In every other case `currentStreak` becomes 1. This includes
 * a week that is earlier than `lastActiveWeek`.
 *
 * A `lastActiveWeek` that is absent, `null`, `false`, zero, or an empty string
 * counts as no earlier week, and the streak resets. Any other `lastActiveWeek`
 * is split at `-W`, and the first two parts are read with `Number`. Padding,
 * spaces, hex forms, fractions, and week 0 read and compare as the numbers they
 * are. An empty or space-only part reads as 0, so `2026-W` is week 0 of 2026
 * and continues when the current week is `2026-W1`. A string without `-W` has
 * one part, so its week is missing, reads as `NaN`, and the streak resets. Any
 * other part that `Number` cannot read also gives `NaN` and a reset.
 *
 * @returns The record after the call, a new object on each call.
 * @throws SyntaxError when the stored text is not valid JSON.
 * @throws TypeError when the stored value is `null`, a number, a string, or a
 *   boolean. Also when `weeklyHistory` is missing or not an array, or a truthy
 *   `lastActiveWeek` is not a string, unless the stored week is the current
 *   week. Also for the count case under Count throw. A string `weeklyHistory`
 *   that contains the current week as text completes: `includes` finds it and
 *   the call writes.
 * @throws ReferenceError when `localStorage` is not defined. Otherwise whatever
 *   access to `localStorage`, `getItem`, or `setItem` throws, for example when
 *   the quota is full.
 * @remarks The steps run in this order:
 *   1. {@link getStreakData} reads the stored record.
 *   2. {@link getCurrentWeek} gives the current week.
 *   3. When `lastActiveWeek` is already the current week, the call returns the
 *      stored record as read. The store stays as it was, whatever its other
 *      fields hold.
 *   4. The streak continues or resets, by the rules above.
 *   5. `currentStreak` becomes its old value plus 1 when the streak continues,
 *      and 1 otherwise.
 *   6. `longestStreak` becomes the larger of its old value and `currentStreak`.
 *   7. `lastActiveWeek` becomes the current week.
 *   8. The current week is appended to `weeklyHistory`, unless the list has it.
 *   9. The record is written to `localStorage` and returned.
 *
 *   Failure residue: after any throw the stored record keeps its old
 *   value, and the new streak is lost.
 *
 *   Overlap: the call reads the record, then writes it back. Two calls in the
 *   same tab run one after the other, and the second one sees the first. Two
 *   tabs can read the same record, and the last write wins.
 *
 *   Count types: in the continue case `currentStreak + 1` follows the
 *   JavaScript `+` rule: a string, array, or object count joins as text, so
 *   `'2'` becomes `'21'`. `null` and `false` add as 0, `true` as 1, and a
 *   missing count gives `NaN`. In the reset case `currentStreak` is the number
 *   1.
 *
 *   Count throw: a count that JavaScript cannot turn into a primitive value
 *   throws a `TypeError`. Examples: an object with a non-function `toString`
 *   key, or an array that holds one. An object without that key converts to
 *   text: `{}` adds as `'[object Object]1'` and reads as `NaN`. `currentStreak`
 *   throws in the continue case, where the call reads it, and `longestStreak`
 *   throws in both cases.
 *
 *   Reset case: `longestStreak` becomes `Math.max(longestStreak, 1)`, with the
 *   old value read as a number. A value that reads below 1 gives 1. That
 *   includes 0, negatives, `null`, `false`, `''`, space-only text, and `[]`. A
 *   readable value of 1 or more is kept as that number: the string `'9'` gives
 *   9. A value that cannot be read gives `NaN`: missing, `'abc'`, or `{}`.
 *
 *   Count values: a missing `currentStreak` gives `NaN` in both counts in the
 *   continue case, and 1 in the reset case. A missing `longestStreak` becomes
 *   `NaN` in both cases. A `NaN` or infinite result is returned as it is, and
 *   `JSON.stringify` saves it as `null`.
 *
 *   History: `weeklyHistory` keeps every entry in place, including duplicates,
 *   unsorted entries, and entries that are not strings. The check for the
 *   current week uses strict equality on each entry, so an entry matches when
 *   it equals the current week string. The call appends at most one entry.
 *
 *   Other fields: unknown fields of the stored object are kept as they are in
 *   the saved record.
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
 * // the same record, left in the store as it was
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
