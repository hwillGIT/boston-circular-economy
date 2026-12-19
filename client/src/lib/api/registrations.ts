/**
 * Sends and lists registration requests.
 *
 * A registration is a request that holds a name and a contact for one provider.
 * The provider confirms a registration by phone. Every call goes through
 * `fetchJSON`.
 */

import { API_BASE, fetchJSON } from './client';

/**
 * Describes a registration as a response carries it.
 *
 * Fields: `id` is the registration number. `location_id` is the provider id. `name` and `contact`
 * are the text that the visitor gave.
 *
 * The type exists at compile time only. The response decides which fields
 * exist.
 */
export interface Registration {
  id: number;
  location_id: number;
  name: string;
  contact: string;
  created_at: string;
}

/**
 * Holds the request that `createRegistration` sends.
 *
 * Required fields: `location_id` is the provider id. `name` is the visitor name. `contact` is a
 * phone number or an email address.
 *
 * Validity beyond the types: `RegistrationForm` requires a `name` with at least
 * one character after trimming. It requires a `contact` that
 * `isPlausibleContact` accepts: at least 7 digits, or an email shape. It sends
 * the trimmed `name` and `contact`. This function sends the input untrimmed.
 *
 * An empty string, an extra property, and a missing property go into the body
 * as `JSON.stringify` writes them.
 *
 * @example
 * const input: CreateRegistrationInput = { location_id: 12, name: 'Visitor', contact: '617-555-0100' };
 */
export interface CreateRegistrationInput {
  location_id: number;
  name: string;
  contact: string;
}

/**
 * Sends one registration request as a `POST` and returns the `data` property of the response.
 *
 * The steps run in this order:
 *
 * 1. Body. `JSON.stringify(input)` makes the body text. It writes the
 *    properties in their order, and leaves out a property whose value is
 *    `undefined`. The table below gives examples.
 * 2. Request. One `fetchJSON` call to `${API_BASE}/registrations` with
 *    `method: 'POST'` and that body.
 * 3. Result. The call returns `raw.data` of the response.
 *
 * | Input | Body text |
 * | --- | --- |
 * | `{ location_id: 12, name: 'D', contact: undefined }` | `{"location_id":12,"name":"D"}` |
 * | `{ contact: 'c', name: 'n', location_id: 1, extra: 'e' }` | `{"contact":"c","name":"n","location_id":1,"extra":"e"}` |
 * | `location_id: NaN`, or `contact: Infinity` | `"location_id":null`, or `"contact":null` |
 * | `name: new Date('2026-12-01T10:00:00Z')` | `"name":"2026-12-01T10:00:00.000Z"` |
 * | `null` | `null` |
 * | `undefined` | The `POST` is sent without a body. |
 *
 * @param input - The request. The input stays unchanged. A frozen object is
 *   accepted.
 * @returns A promise of `raw.data`, where `raw` is the parsed response. `data`
 *   is returned as it is, whatever its type. A response without `data`, such as
 *   a bare record, gives `undefined`. Other properties of the response, such as
 *   `meta`, are discarded.
 * @throws A promise rejection, by cause.
 *   - A status outside 200 to 299 rejects with `ApiError`.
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
 *   text. After a rejection by `fetch`, the server may have received the first
 *   request.
 *
 *   Overlap: two calls at once send two `POST` requests, and the promises
 *   settle in the order of the responses.
 *
 * @example
 * // Mock fetch answers 201 with {"data":{"id":7,"location_id":12,"name":"Visitor","contact":"617-555-0100","created_at":"2026-12-01T10:00:00Z"}}.
 * // The stand-in localStorage returns the token 'tok-1'.
 * await createRegistration({ location_id: 12, name: 'Visitor', contact: '617-555-0100' });
 * // { id: 7, location_id: 12, name: 'Visitor', contact: '617-555-0100', created_at: '2026-12-01T10:00:00Z' }
 * // The mock fetch received:
 * // ['/api/v1/registrations', { method: 'POST',
 * //   body: '{"location_id":12,"name":"Visitor","contact":"617-555-0100"}',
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
 * The steps run in this order:
 *
 * 1. URL. The URL is `${API_BASE}/registrations?location_id=` and the text of
 *    `locationId`. The id goes into the URL as plain text by template
 *    interpolation. A `Symbol` rejects with `TypeError` before the token read
 *    and before `fetch`. The table below shows the text for each value.
 * 2. Request. One `fetchJSON` call with the URL alone, so the request is a
 *    `GET`.
 * 3. Result. The call returns `raw.data` of the response.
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
 * @param locationId - The provider id. The expected value is a positive whole
 *   number. Any other value goes into the URL as the table shows.
 * @returns A promise of `raw.data`, where `raw` is the parsed response. `data`
 *   is returned as it is, whatever its type. A response without `data`, such as
 *   a bare array, gives `undefined`. Other properties of the response, such as
 *   `meta`, are discarded.
 * @throws A promise rejection, by cause.
 *   - A status outside 200 to 299 rejects with `ApiError`.
 *   - A status of 204 rejects with `TypeError`, because `fetchJSON` gives `undefined`. A JSON `null`
 *     body rejects with `TypeError` in the same way.
 *   - A body that is empty or not JSON on a status from 200 to 299 other than
 *     204 rejects with `SyntaxError`. A `fetch` that rejects, or a token read
 *     that throws, gives that error to the caller.
 * @remarks Failure residue: a second call after a rejection sends a second `GET` with the same
 *   URL.
 *
 *   Overlap: two calls at once send two `GET` requests, and the promises settle
 *   in the order of the responses.
 *
 * @example
 * // Mock fetch answers 200 with {"data":[{"id":7,"location_id":12,"name":"Visitor","contact":"617-555-0100","created_at":"2026-12-01T10:00:00Z"}]}.
 * // The stand-in localStorage returns the token 'tok-1'.
 * await listRegistrations(12);
 * // [{ id: 7, location_id: 12, name: 'Visitor', contact: '617-555-0100', created_at: '2026-12-01T10:00:00Z' }]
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
