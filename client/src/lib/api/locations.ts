/**
 * Location reads.
 *
 * Five `GET` calls read the provider directory. Every call goes through
 * `fetchJSON` and puts `API_BASE` before its path, so each call carries the
 * `Authorization` header when `localStorage` holds `bce_token`. `API_BASE` is
 * `VITE_API_URL` when set, else `/api/v1`. Every function except `geocodeZip`
 * passes each response row through `normalizeLocation` in `../types`.
 *
 * Shared cases: a status of 204 and a JSON `null` body reject with `TypeError`,
 * because each function reads `data` of the response. A body that is empty or
 * not JSON on another status from 200 to 299 rejects with `SyntaxError`. A
 * `fetch` that rejects, or a token read that throws, gives that error to the
 * caller. A call that reaches `fetch` sends one `GET`. Two calls at once send
 * two `GET` requests, and the promises settle in the order of the responses.
 */

import type { MergedLocation, Location } from '../types';
import { normalizeLocation } from '../types';
import { API_BASE, fetchJSON, type PaginatedResponse } from './client';

/**
 * The filters of `getLocations`. Every field is optional.
 *
 * - `page`, `limit`: numbers.
 * - `activity`: an activity name, or several names joined by `,`.
 * - `category`: an item category.
 * - `data_source`: a source name.
 * - `zipcode`: a five-digit ZIP, as a string.
 * - `radius`: a distance in miles.
 * - `'service-type'`: `repair`, `reuse`, or `donate`.
 * - `all`: `true` asks for every match.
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
 * The steps run in this order:
 *
 * 1. Query. `URLSearchParams` writes the query, in this order: `page`, `limit`,
 *    `activity`, `category`, `data_source`, `zipcode`, `radius`, `service-type`,
 *    `all`. A field is sent when its value is truthy. `radius` is sent when it
 *    is not `undefined`, so `0`, `NaN`, `null`, and `''` are sent. `all` writes
 *    `all=true` for any truthy value. Only the properties of `LocationFilters`
 *    reach the query.
 * 2. Request. One `fetchJSON` call to `${API_BASE}/locations`, with the query
 *    when any field qualifies. The table gives the URL for each input.
 * 3. Rows. Each row of `raw.data` goes through `normalizeLocation`.
 * 4. Result. The call returns `{ data, meta }`.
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
 * | `{ all: false }`, `{ activity: null, page: null, all: null }` | `/locations` |
 * | `{ foo: 'bar', activity: 'x' }` | `/locations?activity=x` |
 * | `{ page: Symbol('s') }`, `{ radius: Symbol('s') }` | `/locations?page=Symbol%28s%29`, `/locations?radius=Symbol%28s%29` |
 * | every field set | `/locations?page=2&limit=50&activity=repair_paid&category=clothing&data_source=osm&zipcode=02131&radius=3&service-type=repair&all=true` |
 *
 * @param filters - The filters. The object passed in stays unchanged, even when
 *   frozen. Defaults to `{}`.
 * @returns A promise of `{ data, meta }`. `data` is a new array that holds one new `Location` for
 *   each row of `raw.data`, in the order of the response. `meta` is `raw.meta` as it is, and the
 *   property is `undefined` when the response has none. Other properties of the response are
 *   discarded. A response with `data: []` gives `data: []`.
 *
 *   Step 3 sets the fields of each `Location`. `name` is `'Unknown Location'`
 *   when the row has none. `address` joins
 *   `street`, `city`, `state`, and `postcode` with `, `, or is
 *   `'Address not available'`. `lng` comes from `lon`, and `distanceMiles` from
 *   `distance_miles`, and it is `undefined` when the row has none. `activities`
 *   lists each service activity once.
 *
 *   Type: `type` is `'bcyf'` for the source `bcyf`, or for a name that contains
 *   `bcyf` in any letter case. Otherwise it is `'community'` when every service
 *   is free, `'professional'` when every service is paid, `'mixed'` when both
 *   occur, and `'unknown'` in every other case. `cost_tier` is `'free'` or
 *   `'paid'` when every service agrees, else `undefined`.
 * @throws A promise rejection, by cause.
 *   - `filters` of `null` rejects with `TypeError` before the token read. So
 *     does a `Symbol` as the value of `activity`, `category`, `data_source`,
 *     `zipcode`, or `'service-type'`.
 *   - A status outside 200 to 299 rejects with `ApiError`.
 *   - A response with `data` missing, or `data` that is `null`, rejects with
 *     `TypeError`. A bare array body does the same. A `data` that is an object
 *     or a string rejects with `TypeError`. A row that is `null` rejects with
 *     `TypeError`.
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
 * Gets every location in one call, and returns the rows.
 *
 * Request: `getLocations({ all: true })`, which sends `GET ${API_BASE}/locations?all=true`.
 *
 * @returns A promise of the `data` array of `getLocations`: a new array of new `Location` objects
 *   for each call, which is `[]` for `data: []`. The response `meta` is discarded.
 * @throws A promise rejection with the causes of `getLocations`.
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
 * The steps run in this order:
 *
 * 1. Path. The id is written into `${API_BASE}/locations/${id}` by template
 *    interpolation, as its string form. A `Symbol` rejects with `TypeError`
 *    before the token read and before `fetch`. The table shows the path for
 *    each value.
 * 2. Request. One `fetchJSON` call to that path.
 * 3. Result. The call returns `normalizeLocation(raw.data)`.
 *
 * | `id` | Path after `${API_BASE}` |
 * | --- | --- |
 * | `1` | `/locations/1` |
 * | `0`, `-3`, `1.5` | `/locations/0`, `/locations/-3`, `/locations/1.5` |
 * | `NaN`, `Infinity`, `1e21` | `/locations/NaN`, `/locations/Infinity`, `/locations/1e+21` |
 * | `'a/b?c#d'` | `/locations/a/b?c#d` |
 * | `'1 2'` | `/locations/1 2` |
 * | `''` | `/locations/` |
 * | `undefined`, `null` | `/locations/undefined`, `/locations/null` |
 * | `10n` | `/locations/10` |
 *
 * @param id - The location id. Any other value goes into the path as the table
 *   shows.
 * @returns A promise of `normalizeLocation(raw.data)`, a new `Location`.
 *   Properties of the response other than `data` are discarded. A `data` that
 *   is `{}`, or an array, gives the placeholder `Location` of a `{}` row.
 * @throws A promise rejection, by cause.
 *   - A status outside 200 to 299 rejects with `ApiError`.
 *   - A response with `data` missing or `null` rejects with `TypeError`. A bare row, with no
 *     `data`, does the same.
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
 * The steps run in this order:
 *
 * 1. Query. `radiusM` takes its default of 2000 when it is `undefined`. Each
 *    value is written into
 *    `${API_BASE}/locations/nearby?lat=${lat}&lng=${lng}&radius_m=${radiusM}`
 *    by template interpolation, as its string form. A `Symbol` in any argument
 *    rejects with `TypeError` before the token read and before `fetch`. The
 *    table shows the text for each input.
 * 2. Request. One `fetchJSON` call to that URL.
 * 3. Rows. Each row of `raw.data` goes through `normalizeLocation`.
 * 4. Result. The call returns `{ data, meta }`.
 *
 * | Arguments | Query text |
 * | --- | --- |
 * | `42.3601, -71.0589` | `lat=42.3601&lng=-71.0589&radius_m=2000` |
 * | `42.3601, -71.0589, 5000` | `lat=42.3601&lng=-71.0589&radius_m=5000` |
 * | `42.3601, -71.0589, undefined` | `lat=42.3601&lng=-71.0589&radius_m=2000` |
 * | `1, 2, null` | `lat=1&lng=2&radius_m=null` |
 * | `1, 2, 0`, `1, 2, -5`, `1, 2, NaN` | `radius_m=0`, `radius_m=-5`, `radius_m=NaN` |
 * | `NaN, Infinity` | `lat=NaN&lng=Infinity&radius_m=2000` |
 * | `-0, 0` | `lat=0&lng=0&radius_m=2000` |
 * | `undefined, null` | `lat=undefined&lng=null&radius_m=2000` |
 * | `'1&x=2', '3#4', '5 6'` | `lat=1&x=2&lng=3#4&radius_m=5 6` |
 *
 * @param lat - Written to `lat` as it is.
 * @param lng - Written to `lng` as it is.
 * @param radiusM - The search radius, the `radius_m` query value, in meters. Defaults to 2000. An
 *   explicit `undefined` gives the default.
 * @returns A promise of `{ data, meta }`. `data` is a new array of new
 *   `Location` objects, one for each row. `meta` is `raw.meta` as it is, with
 *   any extra properties, and the property is `undefined` when the response has
 *   none. `data: []` gives `data: []`.
 * @throws A promise rejection, by cause.
 *   - A status outside 200 to 299 rejects with `ApiError`.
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
 * The steps run in this order:
 *
 * 1. Query. `encodeURIComponent` encodes the ZIP. A `Symbol` rejects with
 *    `TypeError` before the token read and before `fetch`. The table shows the
 *    text for each input.
 * 2. Request. One `fetchJSON` call to
 *    `${API_BASE}/locations/geocode?zipcode=` and the encoded ZIP.
 * 3. Result. The call returns `raw.data`.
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
 * @param zipcode - A ZIP as a string. Any other value goes into the query as the table shows.
 * @returns A promise of `raw.data`, as it is, whatever its type. A response with a `data` object
 *   gives that object with all its properties. A response without `data`, such as a bare record,
 *   gives `undefined`. A `data` of `null` or a string stays as it is. Other properties of the
 *   response are discarded.
 * @throws A promise rejection, by cause.
 *   - A status outside 200 to 299 rejects with `ApiError`.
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
