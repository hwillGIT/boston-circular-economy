/**
 * Puts one module-level map provider behind a fixed set of calls.
 *
 * The module holds three pieces of state: the provider name (`maplibre`
 * at load), the provider instance (created on demand), and one error
 * handler. The state persists until `destroy` or `setProvider` replaces
 * the instance.
 *
 * @remarks
 * Error paths come in two kinds:
 * - A wrapped call (`addMarkers`, `clearMarkers`, `flyTo`, `fitBounds`,
 *   `showRoute`, `clearRoute`, `highlightMarker`, `clearHighlight`,
 *   `onMarkerClick`, `onClusterFocusFirst`, `onMapMove`) catches each
 *   error. It writes the error to `console.warn`, then to the handler.
 * - An unwrapped call (`setProvider`, `init`, `destroy`, `onTileStatus`)
 *   lets the error reach its caller.
 */
import type { LocationId } from '../types';
import type { MapProvider, MapOptions, MarkerLocation } from './MapProviderInterface';
import { createProvider, getAvailableProviders } from './MapProviderFactory';
import type { TileStatus } from './tileStatus';

let currentProviderName = 'maplibre';
let providerInstance: MapProvider | null = null;
let errorHandler: ((err: unknown) => void) | undefined;

/**
 * Returns the provider instance that wrapped calls act on.
 *
 * @throws Error when no instance exists. The check tests the instance, so
 *   an instance whose `init` failed or has not run passes.
 */
function ensureProvider(): MapProvider {
  if (!providerInstance) {
    throw new Error('MapFacade not initialized. Call init() first.');
  }
  return providerInstance;
}

/** Writes the error to `console.warn`, then passes it to the handler if one is set. */
function reportError(e: unknown): void {
  console.warn(e);
  errorHandler?.(e);
}

/**
 * Forwards each map call to the current provider.
 *
 * @example
 * MapFacade.getProviderInfo(); // { current: 'maplibre', available: ['maplibre'] }
 * MapFacade.addMarkers([], {}); // before any provider exists:
 * // console.warn gets one Error, and the handler set by onError gets the same Error.
 */
export const MapFacade = {
  /**
   * Selects the provider by name and creates its instance.
   *
   * @param name - A key of the provider table, matched in lower case.
   * @param options - Forwarded to `createProvider`.
   * @remarks
   * Steps:
   * 1. A call with the current name and an existing instance returns.
   * 2. The existing instance is destroyed.
   * 3. The stored name becomes `name`, then `createProvider` runs.
   *
   * An unknown name makes step 3 throw. The destroyed instance stays
   * stored and the stored name stays `name`. After a `destroy`, the next
   * `init` throws the same error until `setProvider('maplibre')` runs.
   * @throws Error from `createProvider` for an unknown name.
   *
   * @example
   * MapFacade.setProvider('google'); // throws
   * MapFacade.getProviderInfo(); // { current: 'google', available: ['maplibre'] }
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
   * Creates the provider if none exists, then starts the map in a container.
   *
   * @param containerId - Matches the `id` attribute of an element in the document.
   * @param options - Map options, passed to the provider.
   * @remarks
   * The provider name is the stored one. Provider errors reach the caller:
   * a missing container throws and leaves the created instance stored.
   * A second call on a started map returns without effect.
   *
   * @example
   * MapFacade.init('nope'); // throws; the instance stays stored
   * MapFacade.addMarkers([], {}); // no report: the instance exists and has no map
   */
  init(containerId: string, options?: MapOptions): void {
    if (!providerInstance) {
      providerInstance = createProvider(currentProviderName);
    }
    providerInstance.init(containerId, options);
  },

  /**
   * Destroys the provider instance and clears the stored reference.
   * Without an instance the call returns. The stored name stays.
   *
   * @example
   * MapFacade.destroy();
   * MapFacade.addMarkers([], {}); // console.warn and the handler each receive one Error
   */
  destroy(): void {
    if (providerInstance) {
      providerInstance.destroy();
      providerInstance = null;
    }
  },

  /**
   * Sets the handler that wrapped calls report errors to.
   *
   * @param handler - Receives each error a wrapped call catches, after
   *   the `console.warn` write. `undefined` clears the handler.
   */
  onError(handler: ((err: unknown) => void) | undefined): void {
    errorHandler = handler;
  },

  /**
   * Registers the tile-load outcome callback on the provider.
   *
   * @param callback - Receives `ready` or `failed`. The provider replays
   *   an outcome that was already decided.
   * @remarks
   * Creates the provider if none exists, as `init` does, so a callback
   * registered before `init` receives every outcome. Provider creation
   * errors reach the caller.
   *
   * @example
   * // Stub run: callback registered, style loaded, one `error` event, then `idle`.
   * // callback receives 'failed'. A `data` content event before `idle` gives 'ready'.
   */
  onTileStatus(callback: (status: TileStatus) => void): void {
    if (!providerInstance) {
      providerInstance = createProvider(currentProviderName);
    }
    providerInstance.onTileStatus(callback);
  },

  /** Shows the locations as markers, coloured by `type` through `colorMap`. */
  addMarkers(locations: MarkerLocation[], colorMap: Record<string, string>): void {
    try {
      ensureProvider().addMarkers(locations, colorMap);
    } catch (e) {
      reportError(e);
    }
  },

  /** Removes every marker and cluster from the map. */
  clearMarkers(): void {
    try {
      ensureProvider().clearMarkers();
    } catch (e) {
      reportError(e);
    }
  },

  /** Moves the camera to a point. `zoom` is the provider default when omitted. */
  flyTo(lat: number, lng: number, zoom?: number): void {
    try {
      ensureProvider().flyTo(lat, lng, zoom);
    } catch (e) {
      reportError(e);
    }
  },

  /** Fits the camera to the bounding box of the points. `padding` is the provider default when omitted. */
  fitBounds(locations: Array<{ lat: number; lng: number }>, padding?: number): void {
    try {
      ensureProvider().fitBounds(locations, padding);
    } catch (e) {
      reportError(e);
    }
  },

  /**
   * Draws a walking route between two points.
   *
   * @remarks
   * The provider catches its own route failures and writes them to
   * `console.error`, so the handler receives only the missing-instance
   * error.
   */
  async showRoute(fromLat: number, fromLng: number, toLat: number, toLng: number): Promise<void> {
    try {
      await ensureProvider().showRoute(fromLat, fromLng, toLat, toLng);
    } catch (e) {
      reportError(e);
    }
  },

  /** Removes the route line. */
  clearRoute(): void {
    try {
      ensureProvider().clearRoute();
    } catch (e) {
      reportError(e);
    }
  },

  /** Marks one location as selected. A new call replaces the previous mark. */
  highlightMarker(locationId: LocationId): void {
    try {
      ensureProvider().highlightMarker(locationId);
    } catch (e) {
      reportError(e);
    }
  },

  /** Removes the selected mark. */
  clearHighlight(): void {
    try {
      ensureProvider().clearHighlight();
    } catch (e) {
      reportError(e);
    }
  },

  /**
   * Registers the marker click callback on the current instance.
   *
   * @param callback - Receives the `id` of the clicked location. A new
   *   registration replaces the previous callback of the instance.
   */
  onMarkerClick(callback: (locationId: LocationId) => void): void {
    try {
      ensureProvider().onMarkerClick(callback);
    } catch (e) {
      reportError(e);
    }
  },

  /**
   * Registers the callback for a cluster that cannot expand further.
   *
   * @param callback - Receives the member `id` values in list order.
   */
  onClusterFocusFirst(callback: (locationIds: LocationId[]) => void): void {
    try {
      ensureProvider().onClusterFocusFirst(callback);
    } catch (e) {
      reportError(e);
    }
  },

  /**
   * Registers the callback for the end of each camera move.
   *
   * @param callback - Receives the view bounds in degrees and the zoom.
   */
  onMapMove(
    callback: (bounds: { north: number; south: number; east: number; west: number; zoom: number }) => void,
  ): void {
    try {
      ensureProvider().onMapMove(callback);
    } catch (e) {
      reportError(e);
    }
  },

  /** Returns the stored provider name and the names the factory offers. */
  getProviderInfo(): { current: string; available: string[] } {
    return {
      current: currentProviderName,
      available: getAvailableProviders(),
    };
  },
};
