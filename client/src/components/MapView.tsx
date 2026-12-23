/**
 * @fileoverview MapView.tsx
 *
 * The map as the pages use it. This file starts it, keeps it in step with the list, and
 * explains what happened when it fails.
 *
 * A map needs a fast connection and a fairly new browser, and not everyone has those. Every
 * message here says the same thing: the list still works.
 */

import type { LocationId } from '../lib/types';
import { useEffect, useRef, useState } from 'react';
import { MapFacade } from '../lib/map/MapFacade';
import { mapAriaLabel } from '../lib/map/mapAriaLabel';
import { isWebGLFailure } from '../lib/map/webglSupport';
import { MARKER_COLORS } from '../lib/types';
import './MapView.css';

/** What the map shows about a place. */
interface LocationData {
  /** The place's name tag. */
  id: LocationId;
  /** How far north it is, in degrees. */
  lat: number;
  /** How far east it is, in degrees. */
  lng: number;
  /** Its cost group, which picks the color. */
  type: string;
  /** Its name. */
  name: string;
  /** What it does, in plain words, for people who listen to the map. */
  service?: string;
}

/** What the map needs from its page. */
interface MapViewProps {
  /** The places to show. */
  locations: LocationData[];
  /** Runs when a place is picked on the map. */
  onMarkerClick?: (locationId: LocationId) => void;
  /**
   * Runs when a group of places cannot be spread out any further, with the places in list
   * order.
   */
  onClusterFocusFirst?: (locationIds: LocationId[]) => void;
  /** Runs when the visitor finishes moving the map. */
  onMapMove?: (bounds: { north: number; south: number; east: number; west: number }) => void;
  /** The place whose details are open. */
  selectedLocationId?: LocationId | null;
  /**
   * The place the mouse is over in the list. It stands out on the map for as long as the mouse
   * is there.
   */
  hoveredLocationId?: LocationId | null;
  /** An extra style for the page. */
  className?: string;
  /** What a screen reader calls the map. */
  mapLabel?: string;
  /**
   * What went wrong while loading the places, if anything did. A map without places would be an
   * empty promise, so a message takes its spot.
   */
  providersError?: string | null;
  /** The number that goes with that problem, for a visitor to mention in feedback. */
  providersRequestId?: string | null;
  /** Runs when the visitor wants to load the places again. */
  onRetryProviders?: () => void;
  /** Whether the search found nothing. The map then says so. */
  noResults?: boolean;
}

/**
 * How the map is doing.
 *
 * - `loading`: on its way.
 * - `ready`: all is well.
 * - `tile-failed`: the places are there, and the background is not.
 * - `failed`: it could not start.
 * - `webgl-failed`: this browser cannot draw maps.
 * - `empty`: there is nothing to show.
 */
type MapStatus = 'loading' | 'ready' | 'tile-failed' | 'failed' | 'webgl-failed' | 'empty';

/** What we say when only the background is missing. */
const TILE_FAILURE_TITLE = 'The map background did not load';
/** What still works, and what to try. */
const TILE_FAILURE_BODY =
  'The list still shows all the providers — use the list to find one. Check your connection, then try the map again.';
/** What we say when the map could not start. */
const MAP_FAILURE_TITLE = 'The map did not load';
/** What still works, and what to try. */
const MAP_FAILURE_BODY =
  'The list still shows all the providers — use the list to find one. Try the map again.';
/** What we say when this browser cannot draw maps. */
const WEBGL_FAILURE_TITLE =
  'Your browser cannot show the map. The list below still shows all providers.';
/** What still works. There is no "try again" here, because trying again would not help. */
const WEBGL_FAILURE_BODY =
  'The list still shows all the providers — use the list to find one.';
/** What we say when the search found nothing. */
const EMPTY_TITLE = 'No providers match this search';
/** What to try instead. */
const EMPTY_BODY = 'Try a different search or clear a filter — the map shows only providers that match.';
/** What we say when the places could not be loaded. */
const PROVIDERS_FAILURE_TITLE = 'The providers did not load';
/** What to try. */
const PROVIDERS_FAILURE_BODY = 'The map has nothing to show. Try loading the providers again.';

/** Draws the map, or a message in its spot. */
export default function MapView({
  locations,
  onMarkerClick,
  onClusterFocusFirst,
  onMapMove,
  selectedLocationId,
  hoveredLocationId,
  className = '',
  mapLabel,
  providersError,
  providersRequestId,
  onRetryProviders,
  noResults,
}: MapViewProps) {
  const mapContainerRef = useRef<HTMLDivElement>(null);
  const [status, setStatus] = useState<MapStatus>('loading');
  // Goes up by one with every "Try again", which starts a fresh map.
  const [attempt, setAttempt] = useState(0);
  // How close the map is. It is also written on the page as `data-map-zoom`, which helps when
  // testing in a browser.
  const [zoom, setZoom] = useState<number>(13);
  // Turns `true` once the map has zoomed to fit the places. After that we leave the view alone.
  const fittedRef = useRef(false);

  /**
   * Starts the map, and takes it down again when the visitor leaves. Pressing "Try again" runs
   * this from the start.
   */
  useEffect(() => {
    // Without places, a map makes no sense.
    if (providersError) return;
    // Nothing was found, so say that. The map starts as soon as another search finds something.
    if (noResults) {
      setStatus('empty');
      return;
    }
    if (!mapContainerRef.current) return;

    // Begin with a clean slate, and give this spot on the page a name that the map software can
    // find.
    setStatus('loading');
    fittedRef.current = false;
    const containerId = 'map-container-' + Math.random().toString(36).substring(2, 9);
    mapContainerRef.current.id = containerId;

    // Tell the visitor when something goes wrong, and not only the developer tools.
    MapFacade.onError(() => {
      setStatus('failed');
    });
    // Ask for news about the background before starting, or we could miss it.
    MapFacade.onTileStatus((tileStatus) => {
      if (tileStatus === 'ready') setStatus('ready');
      else if (tileStatus === 'failed') setStatus('tile-failed');
    });

    // Start the map, and find out why if it cannot.
    try {
      MapFacade.init(containerId, mapLabel ? { ariaLabel: mapLabel } : undefined);
    } catch (err) {
      console.error('Failed to initialize map', err);
      // An old browser gets its own message, because trying again will not help there.
      setStatus(isWebGLFailure(err) ? 'webgl-failed' : 'failed');
    }

    // Clean up when the visitor leaves the page.
    return () => {
      MapFacade.destroy();
      MapFacade.onError(undefined);
    };
    // A new map starts for a retry, a failed load, or an empty search. A new label alone is no
    // reason to start over.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [attempt, providersError, noResults]);

  // Markers are part of the page and not of the background, so they work even when the
  // background is missing.
  const mapLive = status === 'ready' || status === 'tile-failed';

  /** Tells screen readers how many places the map shows, as soon as we know. */
  useEffect(() => {
    if (!mapLive || locations.length === 0 || !mapContainerRef.current) return;
    mapContainerRef.current.setAttribute('aria-label', mapAriaLabel(locations.length));
  }, [mapLive, locations.length]);

  /** Puts the places on the map whenever they change, and listens for picks and moves. */
  useEffect(() => {
    if (!mapLive) return;

    // Draw the places first, then listen for what the visitor does with them.
    MapFacade.addMarkers(locations, MARKER_COLORS);

    if (onMarkerClick) {
      MapFacade.onMarkerClick(onMarkerClick);
    }

    if (onClusterFocusFirst) {
      MapFacade.onClusterFocusFirst(onClusterFocusFirst);
    }

    // Always note how close the map is. Tell the page about the move only if it wants to know.
    MapFacade.onMapMove((bounds) => {
      setZoom(bounds.zoom);
      onMapMove?.(bounds);
    });
  }, [locations, mapLive, onMarkerClick, onClusterFocusFirst, onMapMove]);

  /**
   * Zooms to fit all the places, the first time only. After that the view belongs to the
   * visitor.
   */
  useEffect(() => {
    if (!mapLive || locations.length === 0 || fittedRef.current) return;
    fittedRef.current = true;
    MapFacade.fitBounds(locations);
  }, [locations, mapLive]);

  // Only one place can stand out. The one under the mouse goes before the chosen one.
  const highlightedId = hoveredLocationId ?? selectedLocationId ?? null;
  /** Makes the right place stand out: the one under the mouse, or else the chosen one. */
  useEffect(() => {
    if (!mapLive) return;

    if (highlightedId) {
      MapFacade.highlightMarker(highlightedId);
    } else {
      MapFacade.clearHighlight();
    }
  }, [highlightedId, mapLive]);

  // The list of places is a new object each time the page redraws. Keeping it here means the
  // map does not fly off again every time.
  const locationsRef = useRef(locations);
  /** Keeps the newest list of places at hand for the effect below, without starting it again. */
  useEffect(() => {
    locationsRef.current = locations;
  });

  /** Flies to a place when the visitor picks it. */
  useEffect(() => {
    if (!mapLive || !selectedLocationId) return;

    // Close enough to see the street and the houses next to it.
    const selectedLoc = locationsRef.current.find((l) => l.id === selectedLocationId);
    if (selectedLoc) {
      MapFacade.flyTo(selectedLoc.lat, selectedLoc.lng, 16);
    }
  }, [selectedLocationId, mapLive]);

  return (
    <div
      className={`map-view-wrapper ${className}`}
      data-highlighted-location-id={highlightedId ?? undefined}
      data-map-zoom={zoom}
      data-map-status={status}
    >
      {status === 'loading' && !providersError && (
        // The gray shimmer means nothing to a screen reader, so this says it in words.
        <div className="map-view-shimmer" role="status">
          Loading map...
        </div>
      )}
      {status === 'tile-failed' && !providersError && (
        // A strip at the top. The markers below it still work.
        <div className="map-view-notice" role="alert">
          <p className="map-view-notice-title">{TILE_FAILURE_TITLE}</p>
          <p>{TILE_FAILURE_BODY}</p>
          <button type="button" className="map-view-retry" onClick={() => setAttempt((n) => n + 1)}>
            Try the map again
          </button>
        </div>
      )}
      {status === 'failed' && !providersError && (
        <div className="map-view-error" role="alert">
          <p className="map-view-error-title">{MAP_FAILURE_TITLE}</p>
          <p>{MAP_FAILURE_BODY}</p>
          <button type="button" className="map-view-retry" onClick={() => setAttempt((n) => n + 1)}>
            Try the map again
          </button>
        </div>
      )}
      {status === 'webgl-failed' && !providersError && (
        <div className="map-view-error" role="alert">
          <p className="map-view-error-title">{WEBGL_FAILURE_TITLE}</p>
          <p>{WEBGL_FAILURE_BODY}</p>
        </div>
      )}
      {status === 'empty' && !providersError && (
        // Plain words in the spot where the map would be.
        <div className="map-view-empty" role="status">
          <p className="map-view-empty-title">{EMPTY_TITLE}</p>
          <p>{EMPTY_BODY}</p>
        </div>
      )}
      {providersError ? (
        <div className="map-view-error" role="alert">
          <p className="map-view-error-title">{PROVIDERS_FAILURE_TITLE}</p>
          <p>{onRetryProviders ? PROVIDERS_FAILURE_BODY : providersError}</p>
          {providersRequestId && <p>Reference code: {providersRequestId}</p>}
          {onRetryProviders && (
            <button type="button" className="map-view-retry" onClick={onRetryProviders}>
              Try again
            </button>
          )}
        </div>
      ) : (
        // `tabIndex={-1}` lets our own code move the keyboard here, without adding a stop for
        // people who use Tab.
        <div
          ref={mapContainerRef}
          className="map-view-container"
          tabIndex={-1}
          style={{ visibility: mapLive ? 'visible' : 'hidden' }}
        />
      )}
    </div>
  );
}
