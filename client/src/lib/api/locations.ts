/**
 * Location reads.
 *
 * Five `GET` calls read the provider directory. Every call goes through `fetchJSON` and puts
 * `API_BASE` before its path, so each call carries the `Authorization` header when `localStorage`
 * holds `bce_token`. `client.ts` states how `API_BASE` is chosen from `VITE_API_URL`, the headers,
 * the bearer token, and the error types. Every function except `geocodeZip` passes each response
 * row through `normalizeLocation` in `../types`.
 *
 * Users: `hooks/useExploreLocations.ts` calls `getAllLocations`. `pages/results.tsx`,
 * `pages/search.tsx`, and `pages/search/index.tsx` call `getLocations`. `pages/decide/join.tsx`
 * calls it too, and imports `./locations` directly. `pages/options/$optionId.tsx`,
 * `pages/confirmation.tsx`, `pages/repair-form.tsx`, and `pages/feedback.tsx` call `getLocation`.
 *
 * Imports: the other callers import through the `lib/api` barrel. No page or hook calls
 * `getNearbyLocations` or `geocodeZip`.
 *
 * Server: the server defines no `/locations` route. With the default `API_BASE`, every call here
 * gets status 404 with the body `{"detail":"Not Found"}`. The call then rejects with `ApiError`,
 * `code` is `'UNKNOWN'`, and the message is `API 404: Not Found — {"detail":"Not Found"}` when the
 * status text is `Not Found`. `client.ts` states the error-body rule for other servers.
 *
 * Shared cases: a status of 204 and a JSON `null` body reject with `TypeError`, because each function
 * reads `data` of the response. A body that is empty or not JSON on another status from 200 to 299
 * rejects with `SyntaxError`. A `fetch` that rejects, or a token read that throws, gives that error
 * to the caller. A call that reaches `fetch` sends one `GET`. A second call after a rejection sends
 * a second `GET` with the same URL. Two calls at once send two `GET` requests, and the promises
 * settle in the order of the responses.
 */

import type { MergedLocation, Location } from '../types';
import { normalizeLocation } from '../types';
import { API_BASE, fetchJSON, type PaginatedResponse } from './client';

/**
 * The filters of `getLocations`. Every field is optional.
 *
 * - `page`, `limit`: numbers. The search pages send `limit: 100`, and `pages/decide/join.tsx`
 *   sends `limit: 1`. No caller sends `page`.
 * - `activity`: an activity name, or several names joined by `,`. `pages/results.tsx` sends the
 *   joined names of the goal, such as `repair_free,repair_paid`.
 * - `category`: an item category. The search pages send one of `shoes`, `electronics`, `clothing`,
 *   `books`, `furniture`, or `tools`. `checkSearchParams` in `decision/searchParams.ts` owns that
 *   check.
 * - `data_source`: a source name. No caller sends it.
 * - `zipcode`: a five-digit ZIP, as a string. `pages/results.tsx` tests `/^\d{5}$/` before it
 *   sends one. The search pages send the ZIP that `checkSearchParams` accepted.
 * - `radius`: a distance in miles. `checkSearchParams` accepts a number above 0 and up to 50.
 * - `'service-type'`: `repair`, `reuse`, or `donate`. `checkSearchParams` owns that check.
 * - `all`: `true` asks for every match. `getAllLocations` and `pages/results.tsx` send it.
 *
 * Validity beyond the types: this module checks no field. No server code in this branch defines
 * what a field filters. `getLocations` states which values reach the query text.
 */
export interface LocationFilters {
  page?: number;
  limit?: number;
  activity?: string;
  category?: string;
  data_source?: string;
  zipcode?: string;
  radius?: number;
  'service-type'?: string;
  all?: boolean;
}

/**
 * Gets the locations that match the filters as a `GET`, and returns the rows with the response
 * `meta`.
 *
 * Request: one `fetchJSON` call to `${API_BASE}/locations`, with a query when any field below
 * qualifies. `URLSearchParams` writes the query, in this order: `page`, `limit`, `activity`,
 * `category`, `data_source`, `zipcode`, `radius`, `service-type`, `all`. A field is sent when its
 * value is truthy.
 *
 * Exceptions: `radius` is sent when it is not `undefined`, so `0`, `NaN`, `null`, and `''` are
 * sent. `all` writes `all=true` for any truthy value. A property that is not in `LocationFilters`
 * is ignored. The table shows the URLs that were run.
 *
 * | `filters` | URL after `${API_BASE}` |
 * | --- | --- |
 * | `undefined`, `{}` | `/locations` |
 * | `{ page: 2 }`, `{ page: '3' }` | `/locations?page=2`, `/locations?page=3` |
 * | `{ page: 0 }`, `{ page: NaN }`, `{ limit: 0 }` | `/locations` |
 * | `{ page: -1 }`, `{ page: 1.5 }` | `/locations?page=-1`, `/locations?page=1.5` |
 * | `{ activity: '' }`, `{ zipcode: '' }`, `{ 'service-type': '' }` | `/locations` |
 * | `{ activity: 'a&b=c d#e+f' }` | `/locations?activity=a%26b%3Dc+d%23e%2Bf` |
 * | `{ activity: ['a', 'b'] }` | `/locations?activity=a%2Cb` |
 * | `{ radius: 0 }`, `{ radius: NaN }`, `{ radius: null }` | `/locations?radius=0`, `radius=NaN`, `radius=null` |
 * | `{ radius: '' }`, `{ radius: undefined }` | `/locations?radius=`, `/locations` |
 * | `{ all: true }`, `{ all: 1 }`, `{ all: 'false' }` | `/locations?all=true` |
 * | `{ all: false }`, `{ activity: null, page: null }` | `/locations` |
 * | `{ foo: 'bar', activity: 'x' }` | `/locations?activity=x` |
 * | `{ page: Symbol('s') }` | `/locations?page=Symbol%28s%29` |
 * | every field set | `/locations?page=2&limit=50&activity=repair_paid&category=clothing&data_source=osm&zipcode=02131&radius=3&service-type=repair&all=true` |
 *
 * @param filters - The filters. Not mutated, and a frozen object is accepted. Defaults to `{}`.
 * @returns A promise of `{ data, meta }`. `data` is a new array that holds one new `Location` for
 *   each row of `raw.data`, in the order of the response. `meta` is `raw.meta` as it is, and the
 *   property is `undefined` when the response has none. Other properties of the response are
 *   discarded. A response with `data: []` gives `data: []`.
 *
 *   `normalizeLocation` in `../types` decides each row. `name` is `'Unknown Location'` when the row
 *   has none. `address` joins `street`, `city`, `state`, and `postcode` with `, `, or is
 *   `'Address not available'`. `lng` comes from `lon`, and `distanceMiles` from `distance_miles`,
 *   and it is `undefined` when the row has none. `activities` lists each service activity once.
 *
 *   Type: `type` is `'bcyf'` for the source `bcyf` or a name that contains `bcyf`. Otherwise it is
 *   `'community'` when every service is free, `'professional'` when every service is paid,
 *   `'mixed'` when both occur, and `'unknown'` in every other case. `cost_tier` is `'free'` or
 *   `'paid'` when every service agrees, else `undefined`. A row of `{}` gives the placeholders
 *   `'Unknown Location'` and `'Address not available'`, the type `'unknown'`, and `activities: []`.
 * @throws A promise rejection, by cause.
 *   - `filters` of `null` rejects with `TypeError` before the token read. So does a `Symbol` as the
 *     value of `activity`, `category`, `data_source`, `zipcode`, or `'service-type'`. The call sends
 *     no request. A `Symbol` in `page`, `limit`, or `radius` is written as `Symbol(s)`.
 *   - A status outside 200 to 299 rejects with `ApiError`. The module header states what this
 *     server answers.
 *   - A response with `data` missing, or `data` that is `null`, rejects with `TypeError`. A bare
 *     array body does the same. A `data` that is an object or a string rejects with `TypeError`
 *     (`raw.data.map is not a function`). A row that is `null` rejects with `TypeError`.
 * @remarks Callers: `pages/search.tsx` and `pages/search/index.tsx` read `response.meta.total`. A
 *   response without `meta` makes that read throw `TypeError`, which each page catches and shows
 *   its fixed load-error sentence. Both pages show a ZIP-specific sentence when the error message
 *   contains `not covered by the listings`, and the 404 message of this server does not contain it.
 *
 *   Other callers: `pages/decide/join.tsx` reads `meta.total` and ignores any rejection. `pages/results.tsx` calls
 *   again without `zipcode` when the call with `zipcode` rejects. Every caller page sets a
 *   `cancelled` flag in the effect cleanup, and ignores a response that arrives late.
 *
 * @example
 * // Mock fetch answers 200 with {"data":[{"id":1,"name":"Test Tailor","lat":42.27,"lon":-71.16,
 * //   "street":"1 Test St","city":"Roslindale","state":"MA","postcode":"02131","distance_miles":0.4,
 * //   "services":[{"id":9,"location_id":1,"activity":"repair_paid","item_category":"clothing"}]}],
 * //   "meta":{"page":1,"limit":10,"total":25}}.
 * // The stand-in localStorage returns the token 'tok-1'.
 * const { data, meta } = await getLocations({ zipcode: '02131', radius: 3, limit: 10 });
 * // data[0].name // 'Test Tailor'
 * // data[0].address // '1 Test St, Roslindale, MA, 02131'
 * // data[0].type // 'professional'
 * // data[0].cost_tier // 'paid'
 * // data[0].distanceMiles // 0.4
 * // meta // { page: 1, limit: 10, total: 25 }
 * // The mock fetch received:
 * // ['/api/v1/locations?limit=10&zipcode=02131&radius=3',
 * //   { headers: { 'Content-Type': 'application/json', Authorization: 'Bearer tok-1' } }]
 */
export async function getLocations(
  filters: LocationFilters = {},
): Promise<{ data: Location[]; meta: { page: number; limit: number; total: number } }> {
  const params = new URLSearchParams();
  if (filters.page) params.set('page', String(filters.page));
  if (filters.limit) params.set('limit', String(filters.limit));
  if (filters.activity) params.set('activity', filters.activity);
  if (filters.category) params.set('category', filters.category);
  if (filters.data_source) params.set('data_source', filters.data_source);
  if (filters.zipcode) params.set('zipcode', filters.zipcode);
  if (filters.radius !== undefined) params.set('radius', String(filters.radius));
  if (filters['service-type']) params.set('service-type', filters['service-type']);
  if (filters.all) params.set('all', 'true');

  const qs = params.toString();
  const raw = await fetchJSON<PaginatedResponse<MergedLocation>>(
    `${API_BASE}/locations${qs ? '?' + qs : ''}`,
  );

  return {
    data: raw.data.map(normalizeLocation),
    meta: raw.meta,
  };
}

/**
 * Gets every location in one call, and returns the rows without `meta`.
 *
 * Request: `getLocations({ all: true })`, which sends `GET ${API_BASE}/locations?all=true`.
 *
 * @returns A promise of the `data` array of `getLocations`: a new array of new `Location` objects
 *   for each call, which is `[]` for `data: []`. The response `meta` is discarded.
 * @throws A promise rejection with the causes of `getLocations`. A response without `data` rejects
 *   with `TypeError`.
 * @remarks Callers: `hooks/useExploreLocations.ts` shows its fixed error sentence for any
 *   rejection, and keeps the request id from `requestIdOf`. A retry in that hook does not cancel
 *   the earlier call, so the last response to arrive sets the state.
 *
 * @example
 * // Mock fetch answers 200 with {"data":[<one row, as in getLocations>],"meta":{"page":1,"limit":1,"total":1}}.
 * (await getAllLocations()).map((l) => l.name); // ['Test Tailor']
 * // The mock fetch received the URL '/api/v1/locations?all=true'.
 * // Mock fetch answers 200 with {"data":[]}: the result is [].
 */
export async function getAllLocations(): Promise<Location[]> {
  const res = await getLocations({ all: true });
  return res.data;
}

/**
 * Gets one location by id as a `GET`, and returns it as a `Location`.
 *
 * Request: one `fetchJSON` call to `${API_BASE}/locations/${id}`. The id is written into the path
 * by template interpolation, with no encoding. A `Symbol` rejects with `TypeError` before the token
 * read and before `fetch`. The table shows the paths that were run.
 *
 * | `id` | Path after `${API_BASE}` |
 * | --- | --- |
 * | `12` | `/locations/12` |
 * | `0`, `-3`, `1.5` | `/locations/0`, `/locations/-3`, `/locations/1.5` |
 * | `NaN`, `Infinity`, `1e21` | `/locations/NaN`, `/locations/Infinity`, `/locations/1e+21` |
 * | `'a/b?c#d'` | `/locations/a/b?c#d` |
 * | `'1 2'` | `/locations/1 2` |
 * | `''` | `/locations/` |
 * | `undefined`, `null` | `/locations/undefined`, `/locations/null` |
 * | `10n` | `/locations/10` |
 *
 * @param id - The location id. A positive whole number from every caller page, which validates the
 *   id before the call. Any other value goes into the path as the table shows.
 * @returns A promise of `normalizeLocation(raw.data)`, a new `Location`. `getLocations` states the
 *   rules of `normalizeLocation`. Properties of the response other than `data` are discarded. A
 *   `data` that is `{}`, or an array, gives the placeholder location: `name` is `'Unknown
 *   Location'`, `address` is `'Address not available'`, `type` is `'unknown'`, and `activities`
 *   is `[]`.
 * @throws A promise rejection, by cause.
 *   - A status outside 200 to 299 rejects with `ApiError`. The module header states what this
 *     server answers.
 *   - A response with `data` missing or `null` rejects with `TypeError`. A bare row, with no
 *     `data`, does the same.
 * @remarks Callers: each caller page calls it in an effect with a `cancelled` flag, and ignores a
 *   late response. A rejection, such as the 404 of this server, shows the page error state.
 *   `/options/$optionId` shows `This preview listing could not be loaded.` The other three pages
 *   set `load-error`. `/options/$optionId` also shows an error when `adaptRepairOptions` returns no
 *   option for the listing.
 *
 * @example
 * // Mock fetch answers 200 with {"data":{"id":1,"name":"Test Tailor","lat":42.27,"lon":-71.16,
 * //   "street":"1 Test St","city":"Roslindale","state":"MA","postcode":"02131",
 * //   "services":[{"id":9,"location_id":1,"activity":"repair_paid","item_category":"clothing"}]}}.
 * const location = await getLocation(1);
 * // location.name // 'Test Tailor'
 * // location.address // '1 Test St, Roslindale, MA, 02131'
 * // location.type // 'professional'
 * // location.lng // -71.16
 * // The mock fetch received the URL '/api/v1/locations/1'.
 * // Mock fetch answers 404 with {"detail":"Not Found"}: rejects with ApiError, status 404.
 */
export async function getLocation(id: number): Promise<Location> {
  const raw = await fetchJSON<{ data: MergedLocation }>(`${API_BASE}/locations/${id}`);
  return normalizeLocation(raw.data);
}

/**
 * Gets the locations near a point as a `GET`, and returns the rows with the response `meta`.
 *
 * Request: one `fetchJSON` call to
 * `${API_BASE}/locations/nearby?lat=${lat}&lng=${lng}&radius_m=${radiusM}`. Each value is written
 * by template interpolation, with no encoding. A `Symbol` in any argument rejects with `TypeError`
 * before the token read and before `fetch`. The table shows the query text that was run.
 *
 * | Arguments | Query text |
 * | --- | --- |
 * | `42.3601, -71.0589` | `lat=42.3601&lng=-71.0589&radius_m=2000` |
 * | `42.3601, -71.0589, 5000` | `lat=42.3601&lng=-71.0589&radius_m=5000` |
 * | `1, 2, undefined` | `lat=1&lng=2&radius_m=2000` |
 * | `1, 2, null` | `lat=1&lng=2&radius_m=null` |
 * | `1, 2, 0`, `1, 2, -5`, `1, 2, NaN` | `radius_m=0`, `radius_m=-5`, `radius_m=NaN` |
 * | `NaN, Infinity` | `lat=NaN&lng=Infinity&radius_m=2000` |
 * | `-0, 0` | `lat=0&lng=0&radius_m=2000` |
 * | `undefined, null` | `lat=undefined&lng=null&radius_m=2000` |
 * | `'1&x=2', '3#4', '5 6'` | `lat=1&x=2&lng=3#4&radius_m=5 6` |
 *
 * @param lat - The latitude.
 * @param lng - The longitude.
 * @param radiusM - The search radius, the `radius_m` query value, in meters. Defaults to 2000. An
 *   explicit `undefined` gives the default.
 * @returns A promise of `{ data, meta }`. `data` is a new array of new `Location` objects, one for
 *   each row. `getLocations` states the rules of `normalizeLocation`. `distanceMiles` of a row is
 *   its `distance_miles`, and it is `undefined` when the row has none. `meta` is `raw.meta` as it
 *   is, with any extra properties, and the property is `undefined` when the response has none.
 *   `data: []` gives `data: []`.
 * @throws A promise rejection, by cause.
 *   - A status outside 200 to 299 rejects with `ApiError`. The module header states what this
 *     server answers.
 *   - A response with `data` missing, `null`, or an object rejects with `TypeError`.
 *
 * @example
 * // Mock fetch answers 200 with {"data":[<one row with distance_miles 0.4, as in getLocations>],
 * //   "meta":{"limit":100,"total":3}}.
 * const { data, meta } = await getNearbyLocations(42.27, -71.16, 8000);
 * // data[0].name // 'Test Tailor'
 * // data[0].distanceMiles // 0.4
 * // meta // { limit: 100, total: 3 }
 * // The mock fetch received the URL '/api/v1/locations/nearby?lat=42.27&lng=-71.16&radius_m=8000'.
 */
export async function getNearbyLocations(
  lat: number,
  lng: number,
  radiusM: number = 2000,
): Promise<{ data: Location[]; meta: { limit: number; total: number } }> {
  const raw = await fetchJSON<{
    data: MergedLocation[];
    meta: { limit: number; total: number };
  }>(`${API_BASE}/locations/nearby?lat=${lat}&lng=${lng}&radius_m=${radiusM}`);
  return { data: raw.data.map(normalizeLocation), meta: raw.meta };
}

/**
 * Gets the centre point of a ZIP as a `GET`, and returns the `data` property of the response.
 *
 * Request: one `fetchJSON` call to
 * `${API_BASE}/locations/geocode?zipcode=` and `encodeURIComponent` of the ZIP. A `Symbol` rejects
 * with `TypeError` before the token read and before `fetch`. The table shows the query text that
 * was run.
 *
 * | `zipcode` | Query text |
 * | --- | --- |
 * | `'02131'` | `zipcode=02131` |
 * | `''` | `zipcode=` |
 * | `' 02131 '` | `zipcode=%2002131%20` |
 * | `'0&zipcode=99#x'` | `zipcode=0%26zipcode%3D99%23x` |
 * | `'1+2'`, `'1/2?3'` | `zipcode=1%2B2`, `zipcode=1%2F2%3F3` |
 * | `2131`, `2131.5` | `zipcode=2131`, `zipcode=2131.5` |
 * | `undefined`, `null` | `zipcode=undefined`, `zipcode=null` |
 *
 * @param zipcode - A five-digit ZIP as a string. The function checks no shape. The caller pages
 *   that use `getLocations` check the ZIP with `/^\d{5}$/` or `checkSearchParams`.
 * @returns A promise of `raw.data`, as it is, whatever its type. A response with a `data` object
 *   gives that object with all its properties. A response without `data`, such as a bare record,
 *   gives `undefined`. A `data` of `null` or a string stays as it is. Other properties of the
 *   response are discarded.
 * @throws A promise rejection, by cause.
 *   - A status outside 200 to 299 rejects with `ApiError`. With this server, a ZIP that the
 *     listings do not cover gets the 404 that every path gets. The module header states it.
 *
 * @example
 * // Mock fetch answers 200 with {"data":{"zipcode":"02131","lat":42.27,"lon":-71.16,"count":12}}.
 * // The stand-in localStorage returns the token 'tok-1'.
 * await geocodeZip('02131'); // { zipcode: '02131', lat: 42.27, lon: -71.16, count: 12 }
 * // The mock fetch received:
 * // ['/api/v1/locations/geocode?zipcode=02131',
 * //   { headers: { 'Content-Type': 'application/json', Authorization: 'Bearer tok-1' } }]
 * // Mock fetch answers 404 with {"detail":"Not Found"}: rejects with ApiError, status 404.
 */
export async function geocodeZip(
  zipcode: string,
): Promise<{ zipcode: string; lat: number; lon: number; count: number }> {
  const raw = await fetchJSON<{
    data: { zipcode: string; lat: number; lon: number; count: number };
  }>(`${API_BASE}/locations/geocode?zipcode=${encodeURIComponent(zipcode)}`);
  return raw.data;
}
