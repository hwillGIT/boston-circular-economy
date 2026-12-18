/**
 * Activity log calls.
 *
 * Four functions call the API through `fetchJSON`. `getActivities` and `getImpactStats` read.
 * `logActivity` sends `POST` and `deleteActivity` sends `DELETE`. `computeImpactStats` is local: it
 * makes no call and touches no storage.
 *
 * Calls: headers, the bearer token and the error types come from `fetchJSON`, and `client.ts`
 * states them. `getActivities`, `logActivity` and `getImpactStats` expect a response of the form
 * `{ data }` and return `data` only. They discard any other field. `deleteActivity` returns nothing.
 *
 * Invariants: the module keeps no state and no cache. It makes no retry, sets no idempotency key
 * and uses no lock. It writes nothing to storage, and it validates neither its input nor a response.
 *
 * Server: the server in this branch defines no `/activities` route. Its `router.py` holds `/ping`,
 * `/search` and `/feedback` only. No Python file in `server/src` mentions `co2_saved` or `credits`.
 *
 * Users: only `components/ActivityLogForm.tsx` calls this module. It calls `logActivity`, through
 * the `lib/api` barrel. Nothing calls the other four functions. No test file covers this module.
 */

import type { Activity, ImpactStats } from '../types';
import { API_BASE, fetchJSON } from './client';

/**
 * The input type of `logActivity`: an `Activity` without `id`, `co2_saved` and `credits`.
 *
 * Required fields: `date`, `action` and `item`, which are strings, and `savings`, a number.
 * Optional fields: `location_id` (number), `location_name` (string) and `notes` (string).
 *
 * The type exists at compile time only. At run time `logActivity` sends the properties that
 * `JSON.stringify` keeps, including an `id`, a `co2_saved` or a `credits` that is present anyway.
 * Nothing in this module checks a value. No server code in this branch derives `co2_saved` or
 * `credits`, because the branch has no `/activities` route.
 *
 * @example
 * // A valid input. The omitted fields are not part of the type:
 * const input: NewActivityInput = { date: '2026-12-01T10:00:00.000Z', action: 'repair', item: 'Toaster', savings: 10 };
 */
export type NewActivityInput = Omit<Activity, 'id' | 'co2_saved' | 'credits'>;

/* ── Activities ── */

/**
 * Reads the activity list from the API.
 *
 * Request: `fetchJSON` on `${API_BASE}/activities`, with no options and no query. It is a `GET`,
 * and `fetch` receives no `method` property.
 *
 * @returns A promise of `res.data`, which is the `data` property of the parsed response. The value
 *   is returned as it is, whatever its type. A response without `data`, such as a bare array, gives
 *   `undefined`. Other properties of the response are discarded.
 * @throws A promise rejection, by cause. Each case below was run.
 *   - A status outside 200 to 299 rejects with `ApiError`.
 *   - A status of 204 rejects with `TypeError`, because `fetchJSON` gives `undefined` and the code
 *     reads `data` from it. A JSON `null` body rejects with `TypeError` in the same way.
 *   - A status from 200 to 299 other than 204 with an empty or non-JSON body rejects with
 *     `SyntaxError`.
 *   - A `fetch` that rejects gives that error to the caller.
 * @remarks Nothing calls this function. Two calls at once make two independent requests, with no
 *   shared state.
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
 * Request: `fetchJSON` on `${API_BASE}/activities` with `method: 'POST'` and
 * `body: JSON.stringify(activity)`. No other option is set.
 *
 * Body: the rules are those of `JSON.stringify`, and each was run.
 * - A property of `undefined`, a function or a symbol is left out. A `null` stays.
 * - An extra property stays, including `id`, `co2_saved` and `credits`.
 * - `NaN` and `Infinity` become `null`. A `Date` becomes its ISO string, and an invalid `Date`
 *   becomes `null`. A `toJSON` method is used.
 * - A circular value or a `BigInt` makes `JSON.stringify` throw `TypeError`. The call then rejects
 *   before the token read and before `fetch`, so no request is sent.
 * - An input of `null` sends the body `null`. An input of `undefined` sends a request with no body.
 *
 * @param activity - The activity to log. Not mutated and not checked.
 * @returns A promise of `res.data`: the `data` property of the parsed response, as it is. A
 *   response without `data` gives `undefined`. Other properties of the response are discarded.
 * @throws A promise rejection, by cause. Each case below was run.
 *   - A status outside 200 to 299 rejects with `ApiError`. A status of 404 is one of these.
 *   - A status of 204 rejects with `TypeError`, as for `getActivities`. A JSON `null` body does the
 *     same.
 *   - A status from 200 to 299 other than 204 with an empty or non-JSON body rejects with
 *     `SyntaxError`.
 *   - A `fetch` that rejects gives that error to the caller.
 *   - A body that `JSON.stringify` cannot write rejects with `TypeError`, as stated above.
 * @remarks Failure residue: a failed call leaves no state in this module and writes nothing to
 *   storage. Once the body is written, it reads `bce_token` once and sends one request, with no
 *   retry. A body that `JSON.stringify` cannot write, and a token read that throws, send no request.
 *
 *   Caller: `ActivityLogForm` calls `recordActivity` only after this call succeeds. The streak does
 *   not change on a failure.
 *
 *   Unknown outcome: a request may reach a server, and then the response fails. The 204, non-JSON
 *   and network-failure cases are of this kind. The rejection does not tell the caller whether the
 *   server stored the activity. The request has no idempotency key, so a second call sends a second `POST`.
 *
 *   Overlap: two calls at once start two requests. There is no lock, no shared state and no check
 *   for the same input. The promises settle in the order of the responses. The submit button of
 *   `ActivityLogForm` is disabled while a call runs. The submit handler does not check that state.
 *
 *   Limits: runs used a mock `fetch` and a stand-in `localStorage`. No server and no browser ran.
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
 * Request: `fetchJSON` on `${API_BASE}/activities/${id}` with `method: 'DELETE'`. The `id` is
 * written into the URL by template interpolation, with no encoding and no check. A `Symbol` rejects
 * with `TypeError` before the token read and before `fetch`, so no request is sent.
 *
 * @param id - The activity id, a number or a string.
 * @returns A promise of `undefined`. The response is awaited and then discarded. A status of 204,
 *   and a status from 200 to 299 with JSON of any shape, both give `undefined`.
 * @throws A promise rejection, by cause. Each case below was run.
 *   - A status outside 200 to 299 rejects with `ApiError`. A status of 404 is one of these.
 *   - A status from 200 to 299 other than 204 with an empty or non-JSON body rejects with
 *     `SyntaxError`. The server may have deleted the activity.
 *   - A `fetch` that rejects gives that error to the caller.
 * @remarks URL by `id`, as run: `5` gives `/api/v1/activities/5`, `'7'` gives `.../7`, and `0`
 *   gives `.../0`. `''` gives `/api/v1/activities/`. `'a/b'` gives `.../a/b`, `'a b'` keeps the space,
 *   and `'..'` gives `/api/v1/activities/..`. `'1?x=2'` and `'1#frag'` keep the `?` and the `#`.
 *   Values outside the type are written as text: `null`, `undefined` and `NaN` give `.../null`,
 *   `.../undefined` and `.../NaN`, and `{}` gives `.../[object Object]`.
 *
 *   Failure residue: a failed call leaves no state in this module and writes nothing to storage.
 *   It reads `bce_token` once and sends one request, with no retry. A token read that throws sends
 *   no request. After a rejection the caller cannot tell whether the server deleted the activity. A repeated call sends a repeated `DELETE`.
 *   A server that answers 404 to the second call makes it reject with `ApiError`.
 *
 *   Overlap: two calls at once, or a call beside `logActivity`, start independent requests. There
 *   is no lock and no ordering between them. The promises settle in the order of the responses.
 *
 *   Limits: runs used a mock `fetch`. No server and no browser ran. Nothing calls this function.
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
 * Request: `fetchJSON` on `${API_BASE}/activities/stats`, with no options and no query. It is a
 * `GET`. The envelope, the return cases and the throw cases are those of `getActivities`. A status
 * of 204 rejects with `TypeError`.
 *
 * @returns A promise of `res.data`, as it is. The code does not check that it has the four
 *   `ImpactStats` fields.
 * @remarks The result is the server value. `computeImpactStats` is a separate local sum. No code
 *   calls both, compares them or falls back from one to the other. Nothing calls this function.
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
 * @param activities - The activities, in any order. Not mutated, and neither are the entries.
 * @returns A new object each time:
 *   - `items_diverted`: the number of entries.
 *   - `co2_prevented`: the sum of `co2_saved`, with a falsy value counted as 0.
 *   - `money_saved`: the sum of `savings`, with a falsy value counted as 0.
 *   - `credits_earned`: the sum of `credits`, with a falsy value counted as 0.
 *
 *   An empty array gives four zeros. An entry that has none of the three fields counts in
 *   `items_diverted` only. `undefined`, `NaN`, `null`, `''` and `false` count as 0. A negative
 *   value is added as it is. Sums of fractions carry floating-point error: `0.1 + 0.2` gives
 *   `0.30000000000000004`.
 * @throws `TypeError` when `activities` has no `reduce` method, as for `null`, `undefined`, a plain
 *   object, a `Map`, a `Set` and a string. It also throws `TypeError` when an entry is `null` or
 *   `undefined`. A number or a string as an entry counts as one entry with 0 for each sum. A hole in
 *   a sparse array is skipped. A typed array has `reduce`, so `new Int32Array([1, 2])` gives
 *   `items_diverted` of 2 and three zeros.
 * @remarks The code uses `||` and `+`, so a value outside the type changes the result. A string
 *   such as `'5'` is joined as text: one entry gives `co2_prevented` of `'05'`, a string. `true`
 *   counts as 1. An object `{}` gives `'0[object Object]'`. `Infinity` gives `Infinity`.
 *
 *   Input fields: the fields are `co2_saved`, `savings` and `credits`. An input that uses the
 *   output names, such as `items_diverted` and `co2_prevented`, gives `items_diverted` of 1 and
 *   zeros for the rest. Nothing calls this function.
 *
 * @example
 * computeImpactStats([{ id: 1, date: 'd', action: 'repair', item: 'Toaster', co2_saved: 4.5, savings: 10, credits: 3 }]);
 * // { items_diverted: 1, co2_prevented: 4.5, money_saved: 10, credits_earned: 3 }
 * computeImpactStats([]); // { items_diverted: 0, co2_prevented: 0, money_saved: 0, credits_earned: 0 }
 * computeImpactStats([{ items_diverted: 1, co2_prevented: 5, money_saved: 10, credits_earned: 5 }]);
 * // { items_diverted: 1, co2_prevented: 0, money_saved: 0, credits_earned: 0 }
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
