/**
 * @fileoverview locations.ts
 *
 * Think of this file as a librarian for places. The server hands over the whole catalog in one
 * go, and this file finds what a visitor asked for: the right service, near the right ZIP code,
 * closest first.
 *
 * The server may take over some of this work one day. Then only this file changes, and no page
 * notices.
 */

import type { components } from '../../api/schema';
import { SERVICE_TYPE_ACTIVITIES, type ServiceType } from '../activities';
import { normalizeLocation, type Location, type LocationId, type MergedLocation } from '../types';
import {
  BostonZipCentroidResolver,
  CompositeZipCentroidResolver,
  ListingZipCentroidResolver,
  MassachusettsZipCentroidResolver,
  type Point,
} from '../zip/zipCentroids';
import { ApiError, API_BASE, fetchJSON } from './client';

/** One place as the server sends it. */
type SearchResult = components['schemas']['SearchResult'];

/** The size of the Earth, needed to measure distance on a round surface. */
const EARTH_RADIUS_MILES = 3958.8;
/** Turns miles into meters. */
const METERS_PER_MILE = 1609.344;

/**
 * What a visitor is looking for. Leave a field out and it does not narrow the search. A place
 * has to match everything that is filled in.
 *
 * - `page`, `limit`: which part of a long list to give.
 * - `category`: the kind of item, such as "clothing".
 * - `service-type`: "repair", "reuse", or "donate".
 */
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

/**
 * Measures the distance between two spots in a straight line, as a bird would fly. Walking
 * takes longer.
 */
function milesBetween(a: Point, b: Point): number {
  const rad = (degrees: number) => (degrees * Math.PI) / 180;
  const h =
    Math.sin(rad(b.lat - a.lat) / 2) ** 2 +
    Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(rad(b.lon - a.lon) / 2) ** 2;
  return 2 * EARTH_RADIUS_MILES * Math.asin(Math.sqrt(h));
}

/**
 * Lays out one place the way the rest of the screens expect it. The server groups the address
 * and contact details, and the screens want them side by side.
 */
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

/** Fetches the whole catalog of places. */
async function loadDirectory(): Promise<MergedLocation[]> {
  const { results } = await fetchJSON<{ results: SearchResult[] }>(`${API_BASE}/search`);
  return results.map(toMergedLocation);
}

/**
 * Finds the middle of a ZIP code. A ZIP code does not need any places of its own for this, so
 * people in every neighborhood can see what is near them.
 *
 * We ask our own list of Boston neighborhoods first, then the official list for Massachusetts,
 * and then guess from the places we list. When nobody knows the ZIP code, the search stops with
 * the code `ZIP_NOT_COVERED`, and the pages show a message of their own.
 */
async function zipCentre(directory: MergedLocation[], zipcode: string): Promise<Point> {
  const centre = await new CompositeZipCentroidResolver([
    new BostonZipCentroidResolver(),
    new MassachusettsZipCentroidResolver(),
    new ListingZipCentroidResolver(directory),
  ]).resolve(zipcode);
  if (!centre) {
    throw new ApiError(400, 'ZIP_NOT_COVERED', `ZIP ${zipcode} is not in Massachusetts.`, null);
  }
  return centre;
}

/** Measures how far each place is from a spot, and puts the nearest first. */
function byDistance(directory: MergedLocation[], from: Point): MergedLocation[] {
  return directory
    .map((row) => ({ ...row, distance_miles: milesBetween(from, row) }))
    .sort((a, b) => a.distance_miles - b.distance_miles);
}

/**
 * Says whether a place offers what the visitor wants, all in one service.
 *
 * A shop that repairs shoes and sells clothing does both halves of "clothing repair" without
 * doing that, so one single service has to match everything.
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
 * Gives the places that match a search.
 *
 * It hands over 100 at a time unless told otherwise, or every match when `all` is set.
 * `meta.total` always counts every match, so a page can say "showing 100 of 240".
 */
export async function getLocations(
  filters: LocationFilters = {},
): Promise<{ data: Location[]; meta: { page: number; limit: number; total: number } }> {
  const directory = await loadDirectory();
  const { zipcode, radius } = filters;
  const placed = zipcode ? byDistance(directory, await zipCentre(directory, zipcode)) : directory;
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

/** Gives every place there is. */
export async function getAllLocations(): Promise<Location[]> {
  return (await getLocations({ all: true })).data;
}

/** Gives one place, or an error when it is no longer listed. */
export async function getLocation(id: LocationId): Promise<Location> {
  const row = (await loadDirectory()).find((candidate) => candidate.id === id);
  if (!row) throw new ApiError(404, 'NOT_FOUND', 'This provider is no longer listed.', null);
  return normalizeLocation(row);
}

/**
 * Gives the places around a spot, nearest first. The default reach is 2,000 meters, about a
 * 25-minute walk.
 */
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

/** Gives the middle of a ZIP code. */
export async function geocodeZip(zipcode: string): Promise<{ zipcode: string } & Point> {
  return { zipcode, ...(await zipCentre(await loadDirectory(), zipcode)) };
}
