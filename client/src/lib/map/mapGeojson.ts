/**
 * Converts marker locations to the GeoJSON that the provider source holds.
 *
 * `MarkerLocation` holds `lat` and `lng`. GeoJSON orders a position as
 * longitude, then latitude. `toLngLat` makes that swap. A wrong order
 * silently moves every provider to a wrong place. A location
 * without usable coordinates leaves the collection.
 */
import type { LocationId } from '../types';
import type { FeatureCollection, Point } from 'geojson';
import type { MarkerLocation } from './MapProviderInterface';

/**
 * Orders a latitude and a longitude as a GeoJSON position.
 *
 * @param lat - Latitude in degrees.
 * @param lng - Longitude in degrees.
 * @returns `[lng, lat]`. The values pass through unchanged.
 *
 * @example
 * toLngLat(42.36, -71.06); // [-71.06, 42.36]
 */
export function toLngLat(lat: number, lng: number): [number, number] {
  return [lng, lat];
}

/**
 * Tests whether a coordinate pair can place a provider on the map.
 *
 * @param lat - Latitude in degrees.
 * @param lng - Longitude in degrees.
 * @returns `true` when both values are finite and the pair is not
 *   (0, 0). `false` for `NaN`, `Infinity`, `-Infinity`, and for (0, 0).
 * @remarks
 * The pair (0, 0) is the Atlantic Ocean off Ghana, so the check treats it
 * as a placeholder. A pair with one zero, such as (0, 5), is usable.
 *
 * @example
 * hasUsableCoordinates(42.36, -71.06); // true
 * hasUsableCoordinates(0, 0); // false
 * hasUsableCoordinates(0, 5); // true
 * hasUsableCoordinates(NaN, 1); // false
 */
export function hasUsableCoordinates(lat: number, lng: number): boolean {
  return Number.isFinite(lat) && Number.isFinite(lng) && !(lat === 0 && lng === 0);
}

/** Carries the marker data of one provider feature. */
export interface ProviderFeatureProperties {
  /** Identifies the marker. */
  id: LocationId;
  /** Opens the marker announcement in plain words. */
  name: string;
  /** Adds plain-words address text to the marker announcement. `undefined` when the location has none. */
  address?: string;
  /** Adds plain-words service text to the marker announcement. `undefined` when the location has none. */
  service?: string;
  /** Picks the colour of the marker, as the cost type. */
  type: string;
}

/** Collects GeoJSON `Point` features that carry `ProviderFeatureProperties`. */
export type ProviderFeatureCollection = FeatureCollection<
  Point,
  ProviderFeatureProperties
>;

/**
 * Converts marker locations to a GeoJSON feature collection.
 *
 * @param locations - The locations in list order. The array stays
 *   unchanged.
 * @returns A new collection with one `Point` feature for each location
 *   that passes `hasUsableCoordinates`. The features keep the input order,
 *   so the source order matches the list order. Each position comes from
 *   `toLngLat`. Each feature carries `id`, `name`, `address`, `service`
 *   and `type`. An empty input, or an input with no usable location,
 *   gives `{ type: 'FeatureCollection', features: [] }`.
 *
 * @example
 * locationsToFeatureCollection([
 *   { id: 7, lat: 42.36, lng: -71.06, type: 'community', name: 'A', service: 'repair', address: '1 St' },
 *   { id: 8, lat: 0, lng: 0, type: 'x', name: 'Z' },
 * ]);
 * // { type: 'FeatureCollection', features: [{ type: 'Feature',
 * //   geometry: { type: 'Point', coordinates: [-71.06, 42.36] },
 * //   properties: { id: 7, name: 'A', address: '1 St', service: 'repair', type: 'community' } }] }
 * locationsToFeatureCollection([]); // { type: 'FeatureCollection', features: [] }
 */
export function locationsToFeatureCollection(
  locations: MarkerLocation[],
): ProviderFeatureCollection {
  return {
    type: 'FeatureCollection',
    features: locations
      // Step 1: keep the locations that can be placed.
      .filter((loc) => hasUsableCoordinates(loc.lat, loc.lng))
      // Step 2: build one feature for each kept location, with the
      // position from `toLngLat` and the five properties.
      .map((loc) => ({
        type: 'Feature',
        geometry: {
          type: 'Point',
          coordinates: toLngLat(loc.lat, loc.lng),
        },
        properties: {
          id: loc.id,
          name: loc.name,
          address: loc.address,
          service: loc.service,
          type: loc.type,
        },
      })),
  };
}
