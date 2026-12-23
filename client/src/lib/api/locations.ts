/**
 * Reads the provider directory for every screen.
 *
 * The server gives one route, `GET /search`, which returns every provider. This file turns each
 * result into the `Location` that the screens use, and does the filtering, the distances, and the
 * ZIP code centres. When the server takes over one of those jobs, only this file changes.
 *
 * Every function rejects with the error of `fetchJSON` when the request fails.
 */

import type { components } from '../../api/schema';
import { SERVICE_TYPE_ACTIVITIES, type ServiceType } from '../activities';
import { normalizeLocation, type Location, type LocationId, type MergedLocation } from '../types';
import { ApiError, API_BASE, fetchJSON } from './client';

type SearchResult = components['schemas']['SearchResult'];

const EARTH_RADIUS_MILES = 3958.8;
const METERS_PER_MILE = 1609.344;

/** Narrows `getLocations`. Every field is optional, and a provider must match them all. */
export interface LocationFilters {
  page?: number;
  limit?: number;
  /** One activity name, or several joined by `,`. */
  activity?: string;
  category?: string;
  /** Five digits. Adds a distance to each provider and sorts the nearest first. */
  zipcode?: string;
  /** Miles from the centre of `zipcode`. Ignored without `zipcode`. */
  radius?: number;
  'service-type'?: string;
  /** Returns every match, with no paging. */
  all?: boolean;
}

type Point = { lat: number; lon: number };

/** Gives the straight-line distance in miles. */
function milesBetween(a: Point, b: Point): number {
  const rad = (degrees: number) => (degrees * Math.PI) / 180;
  const h =
    Math.sin(rad(b.lat - a.lat) / 2) ** 2 +
    Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(rad(b.lon - a.lon) / 2) ** 2;
  return 2 * EARTH_RADIUS_MILES * Math.asin(Math.sqrt(h));
}

/** Flattens one server result into the record that `normalizeLocation` reads. */
function toMergedLocation(result: SearchResult): MergedLocation {
  const { address, contact, availability } = result;
  return {
    id: result.id,
    name: result.name,
    lat: result.lat,
    lon: result.lon,
    street: address.street ?? undefined,
    city: address.city ?? undefined,
    state: address.state ?? undefined,
    postcode: address.postcode ?? undefined,
    phone: contact.phone ?? undefined,
    website: contact.website ?? undefined,
    opening_hours: availability.opening_hours ?? undefined,
    last_verified: result.last_verified ?? undefined,
    services: result.services.map((service, index) => ({
      id: index,
      location_id: result.id,
      ...service,
    })),
  };
}

async function loadDirectory(): Promise<MergedLocation[]> {
  const { results } = await fetchJSON<{ results: SearchResult[] }>(`${API_BASE}/search`);
  return results.map(toMergedLocation);
}

/**
 * Finds the middle of the providers listed under a ZIP code, which stands in for the centre of the
 * ZIP code. The results pages match the words of this error to show their own message.
 */
function zipCentre(directory: MergedLocation[], zipcode: string): Point & { count: number } {
  const inZip = directory.filter((row) => row.postcode?.startsWith(zipcode));
  if (inZip.length === 0) {
    throw new ApiError(400, 'ZIP_NOT_COVERED', `ZIP ${zipcode} is not covered by the listings.`, null);
  }
  const mean = (key: keyof Point) => inZip.reduce((sum, row) => sum + row[key], 0) / inZip.length;
  return { lat: mean('lat'), lon: mean('lon'), count: inZip.length };
}

/** Adds the distance from a point to each provider, nearest first. */
function byDistance(directory: MergedLocation[], from: Point): MergedLocation[] {
  return directory
    .map((row) => ({ ...row, distance_miles: milesBetween(from, row) }))
    .sort((a, b) => a.distance_miles - b.distance_miles);
}

/**
 * Tells whether one service of a provider matches every service filter at once. A shop that
 * repairs shoes and sells clothing does not match a search for clothing repair.
 */
function offers(row: MergedLocation, filters: LocationFilters): boolean {
  const named = filters.activity?.split(',').filter(Boolean);
  const ofType = filters['service-type']
    ? (SERVICE_TYPE_ACTIVITIES[filters['service-type'] as ServiceType] ?? [])
    : undefined;
  if (!named?.length && !ofType && !filters.category) return true;
  return (row.services ?? []).some(
    (service) =>
      (!named?.length || named.includes(service.activity)) &&
      (!ofType || ofType.includes(service.activity)) &&
      (!filters.category || service.item_category === filters.category),
  );
}

/**
 * Gets the providers that match the filters.
 *
 * @returns One page of providers, 100 unless `limit` says otherwise, or every match with `all`.
 *   `meta.total` counts every match.
 * @throws `ApiError` with status 400 when no provider is listed under `zipcode`.
 */
export async function getLocations(
  filters: LocationFilters = {},
): Promise<{ data: Location[]; meta: { page: number; limit: number; total: number } }> {
  const directory = await loadDirectory();
  const { zipcode, radius } = filters;
  const placed = zipcode ? byDistance(directory, zipCentre(directory, zipcode)) : directory;
  const matches = placed.filter(
    (row) =>
      offers(row, filters) &&
      (radius === undefined || row.distance_miles === undefined || row.distance_miles <= radius),
  );

  const page = filters.page ?? 1;
  const limit = filters.all ? matches.length : (filters.limit ?? 100);
  const start = filters.all ? 0 : (page - 1) * limit;
  return {
    data: matches.slice(start, start + limit).map(normalizeLocation),
    meta: { page, limit, total: matches.length },
  };
}

/** Gets every provider. */
export async function getAllLocations(): Promise<Location[]> {
  return (await getLocations({ all: true })).data;
}

/**
 * Gets one provider.
 *
 * @throws `ApiError` with status 404 when the directory has no provider with this id.
 */
export async function getLocation(id: LocationId): Promise<Location> {
  const row = (await loadDirectory()).find((candidate) => candidate.id === id);
  if (!row) throw new ApiError(404, 'NOT_FOUND', 'This provider is no longer listed.', null);
  return normalizeLocation(row);
}

/** Gets the providers within `radiusM` meters of a point, nearest first. */
export async function getNearbyLocations(
  lat: number,
  lng: number,
  radiusM: number = 2000,
): Promise<{ data: Location[]; meta: { limit: number; total: number } }> {
  const near = byDistance(await loadDirectory(), { lat, lon: lng }).filter(
    (row) => (row.distance_miles ?? 0) * METERS_PER_MILE <= radiusM,
  );
  return { data: near.map(normalizeLocation), meta: { limit: near.length, total: near.length } };
}

/** Gets the centre of a ZIP code and the number of providers it is averaged from. */
export async function geocodeZip(
  zipcode: string,
): Promise<{ zipcode: string; lat: number; lon: number; count: number }> {
  return { zipcode, ...zipCentre(await loadDirectory(), zipcode) };
}
