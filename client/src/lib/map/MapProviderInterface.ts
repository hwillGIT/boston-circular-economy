/**
 * @fileoverview MapProviderInterface.ts
 *
 * Think of this file as the job description for map software. Anything that can do everything
 * on this list can be our map. The remote control in `MapFacade.ts` relies on the list, and
 * `MapLibreProvider.ts` does the work.
 */

import type { LocationId } from '../types';
import type { TileStatus } from './tileStatus';

/** What the map needs to know about one place to draw it and to describe it out loud. */
export interface MarkerLocation {
  /** The place's name tag, handed back when the visitor picks it. */
  id: LocationId;
  /** How far north it is, in degrees. */
  lat: number;
  /** How far east it is, in degrees. Boston's are negative, since it lies west of London. */
  lng: number;
  /** Its cost group, which picks the color. */
  type: string;
  /** Its name, shown on the marker and read out first by a screen reader. */
  name: string;
  /** What it does, in plain words, for a screen reader. */
  service?: string;
  /** Its street address, for a screen reader. */
  address?: string;
}

/**
 * How the map should look when it opens. Leave something out and the map picks a sensible
 * start.
 */
export interface MapOptions {
  /** The middle of the first view, north first and then east. */
  center?: [number, number];
  /** How close the first view is. A bigger number is closer. */
  zoom?: number;
  /** The farthest out a visitor can go. */
  minZoom?: number;
  /** The closest in a visitor can go. */
  maxZoom?: number;
  /** What a screen reader calls the map. */
  ariaLabel?: string;
}

/**
 * Everything a map has to be able to do.
 *
 * Each "tell me when" request remembers one listener. Asking again replaces the earlier one.
 */
export interface MapProvider {
  /**
   * Draws the map in the part of the page with this name. It fails when that part is missing,
   * or when the browser cannot draw maps.
   */
  init(containerId: string, options?: MapOptions): void;
  /** Takes the map down and forgets everything on it. */
  destroy(): void;
  /**
   * Shows these places, in the colors given for each cost group. A place without a known spot
   * is left off.
   */
  addMarkers(locations: MarkerLocation[], colorMap: Record<string, string>): void;
  /** Takes every place off the map. */
  clearMarkers(): void;
  /** Moves the view to one spot. */
  flyTo(lat: number, lng: number, zoom?: number): void;
  /**
   * Zooms so that all of these places fit, with some room around the edge. No places means no
   * movement.
   */
  fitBounds(locations: Array<{ lat: number; lng: number }>, padding?: number): void;
  /** Draws a walking route between two spots and zooms to it. */
  showRoute(fromLat: number, fromLng: number, toLat: number, toLng: number): Promise<void>;
  /** Removes the walking route. */
  clearRoute(): void;
  /** Makes one place stand out, and lets go of the one before it. */
  highlightMarker(locationId: LocationId): void;
  /** Lets go of the chosen place. */
  clearHighlight(): void;
  /** Calls back when the visitor picks a place. */
  onMarkerClick(callback: (locationId: LocationId) => void): void;
  /**
   * Calls back when a group of places cannot be spread out any further, with the places in list
   * order. The page owns the list, so the page decides where to move the visitor.
   */
  onClusterFocusFirst(callback: (locationIds: LocationId[]) => void): void;
  /** Calls back when the visitor finishes moving the map, with the area in view. */
  onMapMove(
    callback: (bounds: { north: number; south: number; east: number; west: number; zoom: number }) => void,
  ): void;
  /**
   * Calls back when the background has arrived, or when it clearly never will. If that is
   * already known, the answer comes right away.
   */
  onTileStatus(callback: (status: TileStatus) => void): void;
  /** Says what this map software is called. */
  getProviderName(): string;
}
