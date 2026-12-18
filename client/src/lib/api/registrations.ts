/**
 * Registration requests.
 *
 * A registration is a request that holds a name and a contact for one provider. The contact is a
 * phone number or an email address. The provider confirms by phone, as the form tells the visitor.
 * `createRegistration` sends one `POST` and `listRegistrations` sends one `GET`, both through
 * `fetchJSON`. `client.ts` states how `API_BASE` is chosen from `VITE_API_URL`, the headers, the
 * bearer token, and the error types.
 *
 * Users: `decision/RegistrationForm.tsx` calls `createRegistration`. `pages/confirmation.tsx` and
 * `pages/repair-form.tsx` call `listRegistrations`. All three import through the `lib/api` barrel.
 *
 * Server: the server defines no registration route, and no server code names registrations. With
 * the default `API_BASE`, `POST /api/v1/registrations` and `GET /api/v1/registrations` get status
 * 404 with the body `{"detail":"Not Found"}`. Each call then rejects with `ApiError`, `code` is
 * `'UNKNOWN'`, and the message is `API 404: Not Found — {"detail":"Not Found"}` when the status
 * text is `Not Found`. `client.ts` states the error-body rule for other servers. With this server,
 * no call in this branch records a registration.
 */

import { API_BASE, fetchJSON } from './client';

/**
 * A registration as a response describes it.
 *
 * Fields: `id` is the registration number. `location_id` is the provider id. `name` and `contact`
 * are the text that the visitor gave. `created_at` is a string.
 *
 * Readers: `RegistrationForm` reads `id` from the result of `createRegistration`, and puts it in
 * the `/confirmation` URL. `pages/confirmation.tsx` compares `row.id` with the id in the URL, and
 * shows `name` and `contact`. `pages/repair-form.tsx` makes the same comparison and reads `name`
 * and `contact`. No caller reads `location_id` or `created_at`.
 *
 * The type exists at compile time only. The client does not check a response against it, so the
 * response decides which fields exist. `createRegistration` and `listRegistrations` state what they
 * return when `data` has another shape.
 */
export interface Registration {
  id: number;
  location_id: number;
  name: string;
  contact: string;
  created_at: string;
}

/**
 * The request that `createRegistration` sends.
 *
 * Required fields: `location_id` is the provider id. `name` is the visitor name. `contact` is a
 * phone number or an email address.
 *
 * Validity beyond the types: `RegistrationForm` requires a `name` that is not empty after trimming.
 * It requires a `contact` that `isPlausibleContact` accepts: at least 7 digits, or an email shape.
 * It sends the trimmed `name` and `contact`. `pages/options/$optionId.tsx` renders the form after
 * `getLocation` returned the listing, and that page owns the check that the provider exists.
 * `createRegistration` checks none of these.
 *
 * Run time: an empty string, an extra property, and a missing property go into the body as
 * `JSON.stringify` writes them, as `createRegistration` states.
 *
 * @example
 * const input: CreateRegistrationInput = { location_id: 12, name: 'Denise', contact: '617-555-0100' };
 */
export interface CreateRegistrationInput {
  location_id: number;
  name: string;
  contact: string;
}

/**
 * Sends one registration request as a `POST` and returns the `data` property of the response.
 *
 * Request: one `fetchJSON` call to `${API_BASE}/registrations` with `method: 'POST'` and
 * `body: JSON.stringify(input)`. `fetchJSON` adds the headers, and the bearer token when one is
 * stored.
 *
 * Body: `JSON.stringify` decides the text. It sends the properties in their order, and leaves out a
 * property whose value is `undefined`. It writes `NaN` and `Infinity` as `null`, and a `Date` as an
 * ISO string. The table shows the body text that was run.
 *
 * | Input | Body text |
 * | --- | --- |
 * | `{ location_id: 12, name: 'D', contact: undefined }` | `{"location_id":12,"name":"D"}` |
 * | `{ contact: 'c', name: 'n', location_id: 1, extra: 'e' }` | `{"contact":"c","name":"n","location_id":1,"extra":"e"}` |
 * | `location_id: NaN`, or `contact: Infinity` | `"location_id":null`, or `"contact":null` |
 * | `name: new Date('2026-12-01T10:00:00Z')` | `"name":"2026-12-01T10:00:00.000Z"` |
 * | `null` | `null` |
 * | `undefined` | No body. The `POST` is still sent. |
 *
 * @param input - The request. Not mutated. A frozen object is accepted.
 * @returns A promise of `raw.data`, where `raw` is the parsed response. `data` is returned as it
 *   is, whatever its type: a string stays a string, and `null` stays `null`. A response without
 *   `data`, such as a bare record, gives `undefined`. Other properties of the response, such as
 *   `meta`, are discarded.
 * @throws A promise rejection, by cause.
 *   - A status outside 200 to 299 rejects with `ApiError`. The module header states what this
 *     server answers.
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
 *   `RegistrationForm` catches every error from this call and shows `Your request could not be
 *   recorded. Check your connection and try again.` It keeps the name and contact fields, enables
 *   the button again, and does not move to `/confirmation`. A result of `undefined` makes the form
 *   read `registration.id` of `undefined`. That throws a `TypeError` inside the same `try`, so the
 *   form shows the same sentence.
 *
 *   Overlap: two calls at once send two `POST` requests, and the promises settle in the order of the
 *   responses. The form disables the button while the call runs. `handleSubmit` does not read
 *   `submitting`, so the disabled button is the only guard.
 *
 * @example
 * // Mock fetch answers 201 with {"data":{"id":7,"location_id":12,"name":"Denise","contact":"617-555-0100","created_at":"2026-12-01T10:00:00Z"}}.
 * // The stand-in localStorage returns the token 'tok-1'.
 * await createRegistration({ location_id: 12, name: 'Denise', contact: '617-555-0100' });
 * // { id: 7, location_id: 12, name: 'Denise', contact: '617-555-0100', created_at: '2026-12-01T10:00:00Z' }
 * // The mock fetch received:
 * // ['/api/v1/registrations', { method: 'POST',
 * //   body: '{"location_id":12,"name":"Denise","contact":"617-555-0100"}',
 * //   headers: { 'Content-Type': 'application/json', Authorization: 'Bearer tok-1' } }]
 * // Mock fetch answers 404 with {"detail":"Not Found"}: rejects with ApiError, status 404,
 * // code 'UNKNOWN'.
 */
export async function createRegistration(input: CreateRegistrationInput): Promise<Registration> {
  const raw = await fetchJSON<{ data: Registration }>(`${API_BASE}/registrations`, {
    method: 'POST',
    body: JSON.stringify(input),
  });
  return raw.data;
}

/**
 * Gets the registration requests for one provider as a `GET` and returns the `data` property of the
 * response.
 *
 * Request: one `fetchJSON` call with the URL alone, so the request is a `GET`. The URL is
 * `${API_BASE}/registrations?location_id=` and the text of `locationId`. The id is written as
 * `String` writes it, with no encoding step. The table shows the query text that was run.
 *
 * | `locationId` | Query text |
 * | --- | --- |
 * | `12` | `location_id=12` |
 * | `0`, `-3`, `1.5` | `location_id=0`, `location_id=-3`, `location_id=1.5` |
 * | `NaN`, `Infinity` | `location_id=NaN`, `location_id=Infinity` |
 * | `'a&b=c#d'` | `location_id=a&b=c#d` |
 * | `'x y'` | `location_id=x y` |
 * | `''` | `location_id=` |
 * | `undefined`, `null` | `location_id=undefined`, `location_id=null` |
 *
 * @param locationId - The provider id. A positive whole number from both caller pages, which
 *   validate the id before the call. Any other value goes into the URL as the table shows.
 * @returns A promise of `raw.data`, where `raw` is the parsed response. `data` is returned as it
 *   is, whatever its type: an object, a string, or an empty array `[]` stays as it is. A response
 *   without `data`, such as a bare array, gives `undefined`. Other properties of the response, such
 *   as `meta`, are discarded. The call does not filter rows by `locationId`.
 * @throws A promise rejection, by cause.
 *   - A status outside 200 to 299 rejects with `ApiError`. The module header states what this
 *     server answers.
 *   - A status of 204 rejects with `TypeError`, because `fetchJSON` gives `undefined`. A JSON `null`
 *     body rejects with `TypeError` in the same way.
 *   - A body that is empty or not JSON on a status from 200 to 299 other than 204 rejects with
 *     `SyntaxError`. A `fetch` that rejects, or a token read that throws, gives that error to the
 *     caller. `client.ts` states these cases.
 * @remarks Failure residue: a second call after a rejection sends a second `GET` with the same
 *   URL.
 *
 *   Overlap: two calls at once send two `GET` requests, and the promises settle in the order of the
 *   responses. A caller page sets a `cancelled` flag in the effect cleanup and ignores a response
 *   that arrives late.
 *
 *   Callers: `pages/confirmation.tsx` and `pages/repair-form.tsx` call `.find` on the result to get
 *   the row with the id from the URL. A result of `undefined`, or a `data` that is not an array,
 *   makes `.find` throw a `TypeError`. Each page catches it and shows its `load-error` state. A row
 *   that is not in the list makes `/confirmation` show its `not-found` state. `/repair-form`
 *   leaves the name and contact fields blank and shows the form.
 *
 * @example
 * // Mock fetch answers 200 with {"data":[{"id":7,"location_id":12,"name":"Denise","contact":"617-555-0100","created_at":"2026-12-01T10:00:00Z"}]}.
 * // The stand-in localStorage returns the token 'tok-1'.
 * await listRegistrations(12);
 * // [{ id: 7, location_id: 12, name: 'Denise', contact: '617-555-0100', created_at: '2026-12-01T10:00:00Z' }]
 * // The mock fetch received:
 * // ['/api/v1/registrations?location_id=12',
 * //   { headers: { 'Content-Type': 'application/json', Authorization: 'Bearer tok-1' } }]
 * // Mock fetch answers 200 with {"data":[]}: the result is [].
 */
export async function listRegistrations(locationId: number): Promise<Registration[]> {
  const raw = await fetchJSON<{ data: Registration[] }>(
    `${API_BASE}/registrations?location_id=${locationId}`,
  );
  return raw.data;
}
