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
 * The server body type, `FeedbackInput` in `schema.py`, requires `reaction`, which is `'like'` or
 * `'dislike'`. It takes `message` as a string or `null`, with no length limit. It holds no field for
 * `category`, `contact_email`, or `location_id`, and the route ignores extra fields.
 *
 * Status: a body gets 422 when it has no `reaction`, another `reaction`, or a `message` that is
 * neither a string nor `null`. The message then starts with `API 422: `. The body of this module
 * holds no `reaction`, so it gets 422. A valid server body gets 501, and the message starts with
 * `API 501: `. The route has no storage code yet, so the server stores no report.
 *
 * Other module: `client/src/api/feedback.ts` holds `useSubmitFeedback`, which posts the server
 * `FeedbackInput` body through `openapi-fetch`. That is a different module, and nothing calls it.
 */

import { API_BASE, fetchJSON } from './client';

/**
 * The kind of a report. `'provider'` is a report about one listing. `'tool'` is a report about the
 * app, such as a page that does not work.
 *
 * `pages/feedback.tsx` reads the kind from the URL and offers a different list of categories for
 * each kind. It uses `'tool'` when the URL has no `kind` or a value other than these two.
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
 * Pairing and run time: the type exists at compile time only, and it allows any `kind` with any
 * optional field. `pages/feedback.tsx` decides which fields go with which kind. `submitFeedback`
 * sends what `JSON.stringify` keeps of the object, extra properties included, and states the rules.
 *
 * Validity beyond the types, such as category words, message length, email shape, and whether the
 * listing exists, belongs to `pages/feedback.tsx`. The module header states what the server body
 * type holds.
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
 * of the report. `status` and `created_at` are strings. The page reads `id` only.
 *
 * No server code in this branch returns a record or defines `status` or `created_at`, so the four
 * fields are the type only. The client does not check them, and the response decides what the caller gets, as `submitFeedback` states.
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
 *   - A status outside 200 to 299 rejects with `ApiError`. For this server, the message reads
 *     `API `, the status, `: ` and the status text, then ` — ` and the body text, and `code` is
 *     `'UNKNOWN'`. A response with a string `error.message` gives that message, and its string
 *     `error.code` or `'UNKNOWN'`, as `client.ts` states. The module header states which bodies
 *     this server answers with 422 and with 501.
 *   - A status of 204 rejects with `TypeError`, because `fetchJSON` gives `undefined`. A JSON `null`
 *     body rejects with `TypeError` in the same way.
 *   - A circular value in `input`, or a `BigInt`, rejects with `TypeError`. This happens before the
 *     token read, so the token is not read and `fetch` is not called.
 *   - A body that is empty or not JSON on a status from 200 to 299 other than 204 rejects with
 *     `SyntaxError`. A `fetch` that rejects, or a token read that throws, gives that error to the
 *     caller. `client.ts` states these cases.
 * @remarks Failure residue: a call that reaches `fetch`, after `JSON.stringify` and the token read,
 *   sends one request. After a rejection of such a call, a second call with the same input sends a
 *   second `POST` with the same body text. A rejection by `fetch`, a `SyntaxError`, or a
 *   `TypeError` for a 204 does not show whether the server received the first request.
 *
 *   After a rejection, `pages/feedback.tsx` keeps every field of the form and enables the button
 *   again. It shows the error message when the error is an `Error` and its message is not empty and
 *   does not start with `API `. Otherwise it shows `We could not send your feedback. Try again.` A
 *   result of `undefined` makes the page read `record.id` of `undefined`. That throws a `TypeError`
 *   whose message does not start with `API `, so the page shows that message.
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
