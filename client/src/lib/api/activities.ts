/**
 * Activity log calls.
 *
 * `getActivities` and `getImpactStats` read from the API. `logActivity` sends
 * `POST` and `deleteActivity` sends `DELETE`. `computeImpactStats` is local and
 * reads its argument. The four network calls go through `fetchJSON`. Calls at
 * once start independent requests, and the promises settle in the order of the
 * responses.
 */

import type { Activity, ImpactStats } from '../types';
import { API_BASE, fetchJSON } from './client';

/**
 * The input type of `logActivity`: an `Activity` without `id`, `co2_saved` and `credits`.
 *
 * @example
 * // A valid input:
 * const input: NewActivityInput = { date: '2026-12-01T10:00:00.000Z', action: 'repair', item: 'Toaster', savings: 10 };
 */
export type NewActivityInput = Omit<Activity, 'id' | 'co2_saved' | 'credits'>;

/* ── Activities ── */

/**
 * Reads the activity list from the API.
 *
 * Request: a `GET` to `${API_BASE}/activities` through `fetchJSON`.
 *
 * @returns A promise of `res.data`, which is the `data` property of the parsed response. The value
 *   is returned as it is, whatever its type. A response without `data`, such as a bare array, gives
 *   `undefined`. Other properties of the response are discarded.
 * @throws A promise rejection, by cause.
 *   - A status outside 200 to 299 rejects with `ApiError`.
 *   - A status of 204 rejects with `TypeError`, because `fetchJSON` gives `undefined`. A JSON
 *     `null` body rejects with `TypeError` in the same way.
 *   - A status from 200 to 299 other than 204 with an empty or non-JSON body rejects with
 *     `SyntaxError`.
 *   - A `fetch` that rejects gives that error to the caller.
 *
 * @example
 * // Mock fetch answers 200 with {"data":[{"id":1}],"meta":{"page":1}}:
 * await getActivities(); // [{ id: 1 }], and fetch received '/api/v1/activities'
 * // Mock fetch answers 204: rejects with TypeError.
 */
export async function getActivities(): Promise<Activity[]> {
  const res = await fetchJSON<{ data: Activity[] }>(`${API_BASE}/activities`);
  return res.data;
}

/**
 * Sends a new activity to the API with `POST`.
 *
 * The steps run in this order:
 *
 * 1. Body. `JSON.stringify(activity)` makes the body, by the rules of
 *    `JSON.stringify`. A body it cannot write, such as a circular value or a
 *    `BigInt`, rejects with `TypeError` before the token read and before
 *    `fetch`.
 *    - A property of `undefined`, a function or a symbol is left out. A `null`
 *      stays.
 *    - `NaN` and `Infinity` become `null`. A `Date` becomes its ISO string, and
 *      an invalid `Date` becomes `null`. A `toJSON` method is used.
 *    - An input of `null` sends the body `null`. An input of `undefined` sends
 *      a request with no body.
 * 2. Request. `fetchJSON` on `${API_BASE}/activities` with `method: 'POST'` and
 *    that body.
 * 3. Result. The call returns `res.data` of the response.
 *
 * @param activity - The activity to log, which stays unchanged.
 * @returns A promise of `res.data`, as for `getActivities`.
 * @throws A promise rejection, by cause.
 *   - A body that `JSON.stringify` cannot write rejects with `TypeError`, as
 *     step 1 says.
 *   - A status outside 200 to 299 rejects with `ApiError`. The other cases are
 *     those of `getActivities`.
 *
 *   Unknown outcome: a request may reach a server, and then the response fails.
 *   The 204, non-JSON and network-failure cases are of this kind. A rejection
 *   leaves the stored state of the activity unknown. A second call sends a
 *   second `POST`.
 *
 * @example
 * // Mock fetch answers 200 with {"data":{"id":9},"meta":1}; the stand-in localStorage has no token:
 * await logActivity({ date: '2026-12-01T10:00:00.000Z', action: 'repair', item: 'Toaster', savings: 10 }); // { id: 9 }
 * // fetch received '/api/v1/activities' and
 * // { method: 'POST', body: '{"date":"2026-12-01T10:00:00.000Z","action":"repair","item":"Toaster","savings":10}',
 * //   headers: { 'Content-Type': 'application/json' } }
 * // Mock fetch answers 204: rejects with TypeError.
 */
export async function logActivity(activity: NewActivityInput): Promise<Activity> {
  const res = await fetchJSON<{ data: Activity }>(`${API_BASE}/activities`, {
    method: 'POST',
    body: JSON.stringify(activity),
  });
  return res.data;
}

/**
 * Sends a `DELETE` for one activity.
 *
 * The steps run in this order:
 *
 * 1. URL. The `id` goes into `${API_BASE}/activities/${id}` as raw text by
 *    template interpolation. A `Symbol` rejects with `TypeError` before the
 *    token read and before `fetch`.
 * 2. Request. `fetchJSON` on that URL with `method: 'DELETE'`.
 * 3. Result. The response body is discarded.
 *
 * @param id - The activity id, a number or a string.
 * @returns A promise of `undefined`. The response body is discarded, so a status of 204 and a
 *   status from 200 to 299 with JSON of any shape both give `undefined`.
 * @throws A promise rejection, by cause.
 *   - A status outside 200 to 299 rejects with `ApiError`.
 *   - A status from 200 to 299 other than 204 with an empty or non-JSON body rejects with
 *     `SyntaxError`.
 *   - A `fetch` that rejects gives that error to the caller.
 * @remarks URL by `id`: `5` gives `/api/v1/activities/5`, `'a/b'` gives
 *   `.../a/b`, and `null` gives `.../null`.
 *
 *   After a rejection, whether the server deleted the activity is unknown. A
 *   repeated call sends a repeated `DELETE`.
 *
 * @example
 * // Mock fetch answers 204, and the stand-in localStorage has no token:
 * await deleteActivity(5); // undefined
 * // fetch received '/api/v1/activities/5' and
 * // { method: 'DELETE', headers: { 'Content-Type': 'application/json' } }
 * // Mock fetch answers 404 with {"error":{"code":"NOT_FOUND","message":"Activity not found"}}:
 * // rejects with ApiError, status 404, code 'NOT_FOUND', message 'Activity not found'.
 */
export async function deleteActivity(id: number | string): Promise<void> {
  await fetchJSON<unknown>(`${API_BASE}/activities/${id}`, { method: 'DELETE' });
}

/* ── Impact Stats ── */

/**
 * Reads the impact statistics from the API.
 *
 * Request: a `GET` to `${API_BASE}/activities/stats` through `fetchJSON`.
 *
 * @returns A promise of `res.data`, as for `getActivities`.
 *
 * @example
 * // Mock fetch answers 200 with {"data":{"items_diverted":2,"co2_prevented":6,"money_saved":12.25,"credits_earned":4}}:
 * await getImpactStats(); // the same object as data, and fetch received '/api/v1/activities/stats'
 */
export async function getImpactStats(): Promise<ImpactStats> {
  const res = await fetchJSON<{ data: ImpactStats }>(`${API_BASE}/activities/stats`);
  return res.data;
}

/**
 * Sums a list of activities into impact statistics.
 *
 * @param activities - The activities, in any order; the list and its entries
 *   stay unchanged.
 * @returns A new object each time:
 *   - `items_diverted`: the number of entries. `reduce` skips a hole in a
 *     sparse array.
 *   - `co2_prevented`: the sum of `co2_saved`.
 *   - `money_saved`: the sum of `savings`.
 *   - `credits_earned`: the sum of `credits`.
 *
 *   Each sum counts a falsy field as 0: `undefined`, `NaN`, `null`, `''` and
 *   `false`. An empty array gives four zeros. An entry with all three fields
 *   absent adds 1 to `items_diverted` and 0 to each sum.
 * @throws `TypeError` when `activities` has no `reduce` method, or when an
 *   entry is `null` or `undefined`.
 *
 * @example
 * computeImpactStats([{ id: 1, date: 'd', action: 'repair', item: 'Toaster', co2_saved: 4.5, savings: 10, credits: 3 }]);
 * // { items_diverted: 1, co2_prevented: 4.5, money_saved: 10, credits_earned: 3 }
 * computeImpactStats([]); // { items_diverted: 0, co2_prevented: 0, money_saved: 0, credits_earned: 0 }
 * computeImpactStats([{ items_diverted: 1, co2_prevented: 5, money_saved: 10, credits_earned: 5 }]);
 * // The sums are 0, because the input fields are co2_saved, savings and credits:
 * // { items_diverted: 1, co2_prevented: 0, money_saved: 0, credits_earned: 0 }
 * computeImpactStats([{ co2_saved: 1 }, , { co2_saved: 1 }]);
 * // A hole is skipped: { items_diverted: 2, co2_prevented: 2, money_saved: 0, credits_earned: 0 }
 */
export function computeImpactStats(activities: Activity[]): ImpactStats {
  return activities.reduce(
    (acc, a) => ({
      items_diverted: acc.items_diverted + 1,
      co2_prevented: acc.co2_prevented + (a.co2_saved || 0),
      money_saved: acc.money_saved + (a.savings || 0),
      credits_earned: acc.credits_earned + (a.credits || 0),
    }),
    { items_diverted: 0, co2_prevented: 0, money_saved: 0, credits_earned: 0 },
  );
}
