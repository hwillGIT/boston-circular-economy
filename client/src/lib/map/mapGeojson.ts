/**
 * @fileoverview mapGeojson.ts
 *
 * Rewrites our places in GeoJSON, the format that map software reads.
 */

import type { LocationId } from '../types';
import type { FeatureCollection, Point } from 'geojson';
import type { MarkerLocation } from './MapProviderInterface';

/**
 * Swaps the two numbers of a spot.
 *
 * We say north first, and GeoJSON says east first. Mixing them up would put Boston near
 * Antarctica, so every swap happens in this one place.
 */
export function toLngLat(lat: number, lng: number): [number, number] {
  return [lng, lat];
}

/**
 * Says whether we know where a place is. Two zeros usually mean "nobody filled this in", since
 * that spot is in the ocean off Africa.
 */
export function hasUsableCoordinates(lat: number, lng: number): boolean {
  return Number.isFinite(lat) && Number.isFinite(lng) && !(lat === 0 && lng === 0);
}

/** What travels along with each spot, so the map can draw and describe the place. */
export interface ProviderFeatureProperties {
  /** The place's name tag. */
  id: LocationId;
  /** Its name, which a screen reader says first. */
  name: string;
  /** Its street address in plain words, if we have one. */
  address?: string;
  /** What it does in plain words, if we know. */
  service?: string;
  /** Its cost group, which picks the color. */
  type: string;
}

/** A whole set of places in the map's format. */
export type ProviderFeatureCollection = FeatureCollection<
  Point,
  ProviderFeatureProperties
>;

/**
 * Rewrites a list of places for the map, in the same order. Places we cannot locate are left
 * out here and still appear in the list.
 */
export function locationsToFeatureCollection(
  locations: MarkerLocation[],
): ProviderFeatureCollection {
  return {
    type: 'FeatureCollection',
    features: locations
      // Leave out places we cannot locate.
      .filter((loc) => hasUsableCoordinates(loc.lat, loc.lng))
      // Rewrite the others, one by one.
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
