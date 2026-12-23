/**
 * @fileoverview MapFacade.ts
 *
 * Think of this file as the remote control for the map. The pages press buttons such as "show
 * these places" or "fly over there", and never need to know which map software is behind the
 * screen. If we switch to another one, the buttons stay the same.
 *
 * A map can fail for reasons nobody can fix, such as an old browser. The remote control reports
 * that and carries on, because the list of places still works without a map.
 */

import type { LocationId } from '../types';
import type { MapProvider, MapOptions, MarkerLocation } from './MapProviderInterface';
import { createProvider, getAvailableProviders } from './MapProviderFactory';
import type { TileStatus } from './tileStatus';

/** Which map software is in use right now. */
let currentProviderName = 'maplibre';
/** The map itself, once there is one. */
let providerInstance: MapProvider | null = null;
/** Who wants to hear about map problems. The page sets this so it can tell the visitor. */
let errorHandler: ((err: unknown) => void) | undefined;

/** Hands over the map, or complains when someone presses a button before the map is there. */
function ensureProvider(): MapProvider {
  if (!providerInstance) {
    throw new Error('MapFacade not initialized. Call init() first.');
  }
  return providerInstance;
}

/** Notes a map problem for developers, then tells the page. */
function reportError(e: unknown): void {
  console.warn(e);
  errorHandler?.(e);
}

/**
 * The buttons of the remote control.
 *
 * Most of them catch their own problems, so a broken map can never take the rest of the page
 * down with it.
 */
export const MapFacade = {
  /**
   * Switches to another kind of map software. The old map is taken down first, so two never run
   * at once.
   */
  setProvider(name: string, options?: Record<string, unknown>): void {
    if (name === currentProviderName && providerInstance) return;

    if (providerInstance) {
      providerInstance.destroy();
    }

    currentProviderName = name;
    providerInstance = createProvider(name, options);
  },

  /**
   * Puts the map into a spot on the page.
   *
   * This is the one button that passes problems on to the page, because the page has to show
   * something else in that spot.
   */
  init(containerId: string, options?: MapOptions): void {
    if (!providerInstance) {
      providerInstance = createProvider(currentProviderName);
    }
    providerInstance.init(containerId, options);
  },

  /** Takes the map down when the visitor leaves the page, which frees up memory. */
  destroy(): void {
    if (providerInstance) {
      providerInstance.destroy();
      providerInstance = null;
    }
  },

  /** Names who should hear about problems with the other buttons. */
  onError(handler: ((err: unknown) => void) | undefined): void {
    errorHandler = handler;
  },

  /**
   * Asks to be told whether the background of the map arrived. The page uses this to say "the
   * map could not load" instead of leaving an empty gray square.
   */
  onTileStatus(callback: (status: TileStatus) => void): void {
    if (!providerInstance) {
      providerInstance = createProvider(currentProviderName);
    }
    providerInstance.onTileStatus(callback);
  },

  /** Puts the places on the map, colored by cost. */
  addMarkers(locations: MarkerLocation[], colorMap: Record<string, string>): void {
    try {
      ensureProvider().addMarkers(locations, colorMap);
    } catch (e) {
      reportError(e);
    }
  },

  /** Takes every place off the map. */
  clearMarkers(): void {
    try {
      ensureProvider().clearMarkers();
    } catch (e) {
      reportError(e);
    }
  },

  /** Moves the view to one spot. */
  flyTo(lat: number, lng: number, zoom?: number): void {
    try {
      ensureProvider().flyTo(lat, lng, zoom);
    } catch (e) {
      reportError(e);
    }
  },

  /** Zooms so that all the given places fit on the screen. */
  fitBounds(locations: Array<{ lat: number; lng: number }>, padding?: number): void {
    try {
      ensureProvider().fitBounds(locations, padding);
    } catch (e) {
      reportError(e);
    }
  },

  /** Draws a walking route between two spots. */
  async showRoute(fromLat: number, fromLng: number, toLat: number, toLng: number): Promise<void> {
    try {
      await ensureProvider().showRoute(fromLat, fromLng, toLat, toLng);
    } catch (e) {
      reportError(e);
    }
  },

  /** Removes the walking route. */
  clearRoute(): void {
    try {
      ensureProvider().clearRoute();
    } catch (e) {
      reportError(e);
    }
  },

  /** Makes one place stand out as the chosen one. Only one can be chosen at a time. */
  highlightMarker(locationId: LocationId): void {
    try {
      ensureProvider().highlightMarker(locationId);
    } catch (e) {
      reportError(e);
    }
  },

  /** Lets go of the chosen place. */
  clearHighlight(): void {
    try {
      ensureProvider().clearHighlight();
    } catch (e) {
      reportError(e);
    }
  },

  /** Asks to be told when the visitor picks a place on the map. */
  onMarkerClick(callback: (locationId: LocationId) => void): void {
    try {
      ensureProvider().onMarkerClick(callback);
    } catch (e) {
      reportError(e);
    }
  },

  /**
   * Asks to be told when a group of places cannot be spread out any further. The page then
   * moves to the first of them in the list.
   */
  onClusterFocusFirst(callback: (locationIds: LocationId[]) => void): void {
    try {
      ensureProvider().onClusterFocusFirst(callback);
    } catch (e) {
      reportError(e);
    }
  },

  /** Asks to be told whenever the visitor finishes moving the map, with the area now in view. */
  onMapMove(
    callback: (bounds: { north: number; south: number; east: number; west: number; zoom: number }) => void,
  ): void {
    try {
      ensureProvider().onMapMove(callback);
    } catch (e) {
      reportError(e);
    }
  },

  /** Says which map software is in use, and which others could be. */
  getProviderInfo(): { current: string; available: string[] } {
    return {
      current: currentProviderName,
      available: getAvailableProviders(),
    };
  },
};
