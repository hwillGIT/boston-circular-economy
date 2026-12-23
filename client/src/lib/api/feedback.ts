/**
 * Sends a feedback report.
 *
 * `submitFeedback` sends one report about a listing or about the tool, as a
 * `POST` through `fetchJSON`.
 *
 * Server: with the default `API_BASE`, the URL is `POST /api/v1/feedback`,
 * which the server defines. The server body type, `FeedbackInput` in
 * `schema.py`, requires `reaction`, which is `'like'` or `'dislike'`. It takes
 * `message` as a string or `null` of any length. It holds `reaction` and
 * `message`, and the route ignores other fields.
 *
 * Status: a body gets 422 when it has no `reaction`, another `reaction`, or a
 * `message` that is neither a string nor `null`. The message then starts with
 * `API 422: `. The body of this module omits `reaction`, so the server answers
 * 422. A valid server body gets 501, and the message starts with `API 501: `.
 */

import type { LocationId } from '../types';
import { API_BASE, fetchJSON } from './client';

/**
 * Names the kind of a report. `'provider'` is a report about one listing. `'tool'` is a report
 * about the app, such as a page that does not work.
 */
export type FeedbackKind = 'provider' | 'tool';

/**
 * Holds the report that `submitFeedback` sends.
 *
 * Required fields:
 *
 * Optional fields:
 * - `location_id`: the listing id, as text.
 * - `source_page`: the page that the visitor came from, a string.
 * - `contact_email`: an address for a reply, a string.
 * - `request_id`: the reference code of a failed request, a string.
 *
 * Pairing and run time: the type exists at compile time only, and it allows any
 * `kind` with any optional field. `submitFeedback` sends what `JSON.stringify`
 * keeps of the object, extra properties included, and states the rules.
 *
 * @example
 * const input: CreateFeedbackInput = { kind: 'provider', location_id: 12, category: 'closed', message: 'Shut since May' };
 */
export interface CreateFeedbackInput {
  kind: FeedbackKind;
  location_id?: LocationId;
  source_page?: string;
  category: string;
  message: string;
  contact_email?: string;
  request_id?: string;
}

/**
 * Types the record that `submitFeedback` returns.
 *
 * Fields: `id` is the report number.
 *
 * The response decides what the caller gets.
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
 * The steps run in this order:
 *
 * 1. Body. `JSON.stringify(input)` makes the body text. It writes the
 *    properties in their order, and leaves out a property whose value is
 *    `undefined`. The table below gives examples.
 * 2. Request. `fetchJSON` sends the `POST` to `${API_BASE}/feedback` with that
 *    body.
 * 3. Result. The call returns `raw.data` of the response.
 *
 * | Input | Body text |
 * | --- | --- |
 * | `{ kind: 'tool', category: 'other', message: 'm', source_page: undefined }` | `{"kind":"tool","category":"other","message":"m"}` |
 * | `{ message: 'm', category: 'c', kind: 'tool', reaction: 'like' }` | `{"message":"m","category":"c","kind":"tool","reaction":"like"}` |
 * | `location_id: NaN`, or `Infinity` | `"location_id":null` |
 * | `message: new Date('2026-12-01T10:00:00Z')` | `"message":"2026-12-01T10:00:00.000Z"` |
 * | `null` | `null` |
 * | `undefined` | The `POST` is sent without a body. |
 *
 * @param input - The report. It stays unchanged.
 * @returns A promise of `raw.data`, where `raw` is the parsed response. `data`
 *   is returned as it is. A response without `data`, such as a bare record or
 *   an array, gives `undefined`. Other properties of the response, such as
 *   `meta`, are discarded.
 * @throws A promise rejection, by cause.
 *   - A status outside 200 to 299 rejects with `ApiError`. For this server,
 *     `code` is `'UNKNOWN'`. The message reads `API `, the status, `: ` and
 *     the status text, then ` — ` and the body text.
 *   - A status of 204 rejects with `TypeError`, because `fetchJSON` gives `undefined`. A JSON `null`
 *     body rejects with `TypeError` in the same way.
 *   - A circular value in `input`, or a `BigInt`, rejects with `TypeError` in
 *     step 1, before the token read and before the `fetch` call.
 *   - A body that is empty or not JSON on a status from 200 to 299 other than
 *     204 rejects with `SyntaxError`. A `fetch` that rejects, or a token read
 *     that throws, gives that error to the caller.
 * @remarks Failure residue: a call that reaches `fetch`, after `JSON.stringify`
 *   and the token read, sends one request. After a rejection of such a call, a
 *   second call with the same input sends a second `POST` with the same body
 *   text. After a `fetch` rejection, the first request may have reached the
 *   server.
 *
 *   Overlap: two calls at once send two `POST` requests, and the promises
 *   settle in the order of the responses.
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
