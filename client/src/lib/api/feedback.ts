/**
 * Feedback report call.
 *
 * `submitFeedback` sends one report about a listing or about the tool, as a `POST` through
 * `fetchJSON`. `client.ts` states how `API_BASE` is chosen from `VITE_API_URL`, the headers, the
 * bearer token, and the error types.
 *
 * Users: only `pages/feedback.tsx` calls this module. It imports `submitFeedback` and
 * `FeedbackKind` through the `lib/api` barrel.
 *
 * Server: with the default `API_BASE`, the URL is `POST /api/v1/feedback`, which the server defines.
 * The server body type, `FeedbackInput` in `schema.py`, requires `reaction` (`like` or `dislike`)
 * and takes an optional `message`. The body of this module holds `kind`, `category` and `message`,
 * and no `reaction`, so the server answers 422. A body that holds `reaction` gets 501. The route
 * has no storage code yet, so the server stores no report.
 *
 * Other module: `client/src/api/feedback.ts` holds `useSubmitFeedback`, which posts the server
 * `FeedbackInput` body through `openapi-fetch`. That is a different module, and nothing calls it.
 *
 * @module api/feedback
 */

import { API_BASE, fetchJSON } from './client';

/**
 * The kind of a report. `'provider'` is a report about one listing. `'tool'` is a report about the
 * app, such as a page that does not work.
 *
 * `pages/feedback.tsx` reads the kind from the URL, uses `'tool'` when the URL has none, and offers
 * a different list of categories for each kind.
 */
export type FeedbackKind = 'provider' | 'tool';

/**
 * The report that `submitFeedback` sends.
 *
 * Required fields:
 * - `kind`: the kind of report.
 * - `category`: a string. `pages/feedback.tsx` sends one of five words for `'provider'`:
 *   `wrong-hours`, `wrong-address`, `wrong-services`, `closed`, `other`. It sends one of four for
 *   `'tool'`: `page-not-working`, `hard-to-use`, `wrong-information`, `other`.
 * - `message`: a string. The page sends the trimmed text, from 1 to 2,000 characters.
 *
 * Optional fields:
 * - `location_id`: the listing id, a number. The page sends it for `'provider'` when the id is an
 *   integer above 0. The page shows an error state when `getLocation` does not find the listing.
 * - `source_page`: the page that the visitor came from, a string. The page sends it for `'tool'`
 *   when the link that opened the form names a page.
 * - `contact_email`: an address for a reply, a string. The page sends the trimmed text when it is
 *   not empty and `looksLikeEmail` accepts it.
 * - `request_id`: the reference code of a failed request, a string. The page sends the trimmed text
 *   when it is not empty. No server code reads or logs it.
 *
 * Pairing: the type allows any `kind` with any optional field. `pages/feedback.tsx` decides which
 * fields go with which kind, and `submitFeedback` sends whatever the object holds.
 *
 * Run time: the type exists at compile time only. Any property that the object holds is sent,
 * including `reaction`, which is the field that the server requires. A value outside the types is
 * sent as it is.
 *
 * Validity beyond the types, such as category words, message length, email shape, and whether the
 * listing exists, belongs to `pages/feedback.tsx`. The server body type holds no field for these.
 *
 * @example
 * const input: CreateFeedbackInput = { kind: 'provider', location_id: 12, category: 'closed', message: 'Shut since May' };
 */
export interface CreateFeedbackInput {
  kind: FeedbackKind;
  location_id?: number;
  source_page?: string;
  category: string;
  message: string;
  contact_email?: string;
  request_id?: string;
}

/**
 * The record that `submitFeedback` is typed to return.
 *
 * Fields: `id` is the report number, and `pages/feedback.tsx` shows it as `#id`. `kind` is the kind
 * of the report. `status` and `created_at` are strings, and no server code in this branch defines
 * their values. The page reads `id` only.
 *
 * No server code in this branch returns a record, so the four fields are the type only. The client
 * does not check them, and the response decides what the caller gets, as `submitFeedback` states.
 */
export interface FeedbackRecord {
  id: number;
  kind: FeedbackKind;
  status: string;
  created_at: string;
}

/**
 * Sends one feedback report as a `POST` and returns the `data` property of the response.
 *
 * Request: one `fetchJSON` call to `${API_BASE}/feedback` with `method: 'POST'` and
 * `body: JSON.stringify(input)`. `fetchJSON` adds the headers, and the bearer token when one is
 * stored.
 *
 * Body: `JSON.stringify` decides the text. It sends the properties in their order, and leaves out a
 * property whose value is `undefined`. It writes `NaN` and `Infinity` as `null`, and a `Date` as an
 * ISO string. The table shows the body text that was run.
 *
 * | Input | Body text |
 * | --- | --- |
 * | `{ kind: 'tool', category: 'other', message: 'm', source_page: undefined }` | `{"kind":"tool","category":"other","message":"m"}` |
 * | `{ message: 'm', category: 'c', kind: 'tool', reaction: 'like' }` | `{"message":"m","category":"c","kind":"tool","reaction":"like"}` |
 * | `location_id: NaN`, or `Infinity` | `"location_id":null` |
 * | `message: new Date('2026-12-01T10:00:00Z')` | `"message":"2026-12-01T10:00:00.000Z"` |
 * | `null` | `null` |
 * | `undefined` | No body. The `POST` is still sent. |
 *
 * @param input - The report. Not mutated.
 * @returns A promise of `raw.data`, where `raw` is the parsed response. `data` is returned as it
 *   is, whatever its type: a string stays a string, and `null` stays `null`. A response without
 *   `data`, such as a bare record or an array, gives `undefined`. Other properties of the response,
 *   such as `meta`, are discarded.
 * @throws A promise rejection, by cause.
 *   - A status outside 200 to 299 rejects with `ApiError`. For the body of this module, this
 *     server answers 422. The message reads `API 422: ` and the status text, then ` — ` and the
 *     body text, and `code` is `'UNKNOWN'`. A body that holds `reaction` gets 501, and its message
 *     starts with `API 501: `.
 *   - A status of 204 rejects with `TypeError`, because `fetchJSON` gives `undefined`. A JSON `null`
 *     body rejects with `TypeError` in the same way.
 *   - A circular value in `input`, or a `BigInt`, rejects with `TypeError`. This happens before the
 *     token read, so the token is not read and `fetch` is not called.
 *   - A body that is empty or not JSON on a status from 200 to 299 other than 204 rejects with
 *     `SyntaxError`. A `fetch` that rejects, or a token read that throws, gives that error to the
 *     caller. `client.ts` states these cases.
 * @remarks Failure residue: one call sends one `POST`. After any rejection, a second call with the
 *   same input sends a second `POST` with the same body text.
 *   A rejection by `fetch`, a `SyntaxError`, or a `TypeError` for a 204 does not show whether the
 *   server received the first request.
 *
 *   After a rejection, `pages/feedback.tsx` keeps every field of the form and enables the button
 *   again. It shows the error message when the message is not empty and does not start with `API `.
 *   Otherwise it shows `We could not send your feedback. Try again.` A result of `undefined` makes
 *   the page read `record.id` of `undefined`. That throws a `TypeError` whose message does not start
 *   with `API `, so the page shows that message.
 *
 *   Overlap: two calls at once send two `POST` requests, and the promises settle in the order of the
 *   responses. The page disables the button while the call runs. `handleSubmit` does not read
 *   `sending`, so the disabled button is the only guard.
 *
 * @example
 * // Mock fetch answers 201 with {"data":{"id":7,"kind":"provider","status":"new","created_at":"2026-12-01T10:00:00Z"}}.
 * // The stand-in localStorage returns the token 'tok-1'.
 * await submitFeedback({ kind: 'provider', location_id: 12, category: 'closed', message: 'Shut since May' });
 * // { id: 7, kind: 'provider', status: 'new', created_at: '2026-12-01T10:00:00Z' }
 * // The mock fetch received:
 * // ['/api/v1/feedback', { method: 'POST',
 * //   body: '{"kind":"provider","location_id":12,"category":"closed","message":"Shut since May"}',
 * //   headers: { 'Content-Type': 'application/json', Authorization: 'Bearer tok-1' } }]
 * // Mock fetch answers 422 with {"detail":[...]} and no `reaction` in the input: rejects with
 * // ApiError, status 422, code 'UNKNOWN'.
 */
export async function submitFeedback(input: CreateFeedbackInput): Promise<FeedbackRecord> {
  const raw = await fetchJSON<{ data: FeedbackRecord }>(`${API_BASE}/feedback`, {
    method: 'POST',
    body: JSON.stringify(input),
  });
  return raw.data;
}
