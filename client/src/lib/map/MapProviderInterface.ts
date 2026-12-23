/**
 * Defines the contract between the map facade and a map engine.
 *
 * `MapProvider` lists the calls that an engine implements. `MarkerLocation`
 * and `MapOptions` are the data that those calls take. Each call below
 * states its contract once.
 */
import type { LocationId } from '../types';
import type { TileStatus } from './tileStatus';

/** Describes one provider on the map. */
export interface MarkerLocation {
  /** Identifies the marker. Click callbacks report it. */
  id: LocationId;
  /** Gives the latitude in degrees. */
  lat: number;
  /** Gives the longitude in degrees. */
  lng: number;
  /** Selects the colour of the marker in the `colorMap` of `addMarkers`, as the cost type. */
  type: string;
  /** Opens the marker announcement with the provider name. */
  name: string;
  /** Adds plain-words service text to the marker announcement. */
  service?: string;
  /** Ends the marker's aria-label with the street address in plain words
   * (name, service in plain words, address). */
  address?: string;
}

/** Configures `MapProvider.init`. The provider supplies the default of an absent field. */
export interface MapOptions {
  /** Centres the start view, as `[lat, lng]`. */
  center?: [number, number];
  /** Sets the start zoom. */
  zoom?: number;
  /** Sets the lowest zoom that the map allows. */
  minZoom?: number;
  /** Sets the highest zoom that the map allows. */
  maxZoom?: number;
  /** Names the map region for assistive technology, announced once when
   * the map receives focus. */
  ariaLabel?: string;
}

/**
 * Lists the calls of a map engine.
 *
 * @remarks
 * Each registration call (`onMarkerClick`, `onClusterFocusFirst`,
 * `onMapMove`, `onTileStatus`) keeps one callback. A new registration
 * replaces the previous callback.
 */
export interface MapProvider {
  /**
   * Creates the map in the element that has the `id`.
   *
   * @param containerId - The `id` of an element in the document.
   * @param options - The start settings. The provider supplies each default.
   * @throws Error when no element has the `id`, and when the engine cannot
   *   start, for example when the browser has no WebGL2 context.
   * @remarks
   * A call on a provider that has a map returns.
   */
  init(containerId: string, options?: MapOptions): void;
  /** Removes the map and every marker, and resets the render state. */
  destroy(): void;
  /**
   * Shows the locations as markers.
   *
   * @param locations - The providers in list order. A location without
   *   usable coordinates is left off the map.
   * @param colorMap - A colour for each `type`, with a `default` key for
   *   any other type.
   * @remarks
   * Each call sets the whole marker set, so a new set replaces the
   * previous one. Before the map exists, the call returns.
   */
  addMarkers(locations: MarkerLocation[], colorMap: Record<string, string>): void;
  /** Removes every marker and cluster from the map. */
  clearMarkers(): void;
  /**
   * Moves the camera to a point.
   *
   * @param lat - Latitude in degrees.
   * @param lng - Longitude in degrees.
   * @param zoom - The target zoom. The provider supplies the default.
   */
  flyTo(lat: number, lng: number, zoom?: number): void;
  /**
   * Fits the camera to the bounding box of the points.
   *
   * @param locations - The points. An empty array leaves the camera in place.
   * @param padding - Pixels around the box. The provider supplies the default.
   */
  fitBounds(locations: Array<{ lat: number; lng: number }>, padding?: number): void;
  /**
   * Draws a walking route between two points and fits the view to it.
   *
   * @param fromLat - Start latitude in degrees.
   * @param fromLng - Start longitude in degrees.
   * @param toLat - End latitude in degrees.
   * @param toLng - End longitude in degrees.
   * @returns A promise that resolves when the route is drawn, and also when
   *   the route request fails. A failure goes to `console.error`.
   * @remarks
   * A new call removes the previous route first.
   */
  showRoute(fromLat: number, fromLng: number, toLat: number, toLng: number): Promise<void>;
  /** Removes the route line. */
  clearRoute(): void;
  /**
   * Marks one location as selected. A new call replaces the previous mark.
   *
   * @param locationId - The `id` of a location.
   */
  highlightMarker(locationId: LocationId): void;
  /** Removes the selected mark. */
  clearHighlight(): void;
  /**
   * Registers the marker click callback.
   *
   * @param callback - Receives the `id` of the clicked location.
   */
  onMarkerClick(callback: (locationId: LocationId) => void): void;
  /**
   * Registers the callback for a cluster that cannot expand further.
   *
   * @param callback - Receives the member ids in list order. Activation of
   *   such a cluster moves focus to the first list entry of the cluster.
   *   The page owns the list, so the page owns the focus.
   */
  onClusterFocusFirst(callback: (locationIds: LocationId[]) => void): void;
  /**
   * Registers the callback for the end of each camera move.
   *
   * @param callback - Receives the view bounds in degrees and the zoom.
   */
  onMapMove(
    callback: (bounds: { north: number; south: number; east: number; west: number; zoom: number }) => void,
  ): void;
  /**
   * Registers the tile-load outcome callback.
   *
   * @param callback - Receives `ready` when a tile has arrived and the map
   *   is idle. Receives `failed` when the map is idle with errors and no
   *   tile, when the style fails, or when tiles stall. A status that is
   *   already decided runs the callback at once.
   */
  onTileStatus(callback: (status: TileStatus) => void): void;
  /** Returns the name of the engine. */
  getProviderName(): string;
}
