/**
 * Renders the map area: a MapLibre map behind the `MapFacade`, with the loading, failure and
 * empty states of the map area.
 *
 * The component starts the map once in its container, shows the providers as markers, and
 * reports clicks and moves to the parent. It replaces the map with a message while the provider
 * fetch has failed or matched nothing.
 */
import type { LocationId } from '../lib/types';
import { useEffect, useRef, useState } from 'react';
import { MapFacade } from '../lib/map/MapFacade';
import { mapAriaLabel } from '../lib/map/mapAriaLabel';
import { isWebGLFailure } from '../lib/map/webglSupport';
import { MARKER_COLORS } from '../lib/types';
import './MapView.css';

/** Describes one provider on the map. */
interface LocationData {
  id: LocationId;
  lat: number;
  lng: number;
  /** Cost kind. It selects the marker colour from `MARKER_COLORS`. */
  type: string;
  name: string;
  /** Adds service text in plain words to the marker announcement. */
  service?: string;
}

interface MapViewProps {
  /** Lists the providers to mark. The first non-empty set also sets the initial view. */
  locations: LocationData[];
  /** Receives the id of the clicked marker. */
  onMarkerClick?: (locationId: LocationId) => void;
  /**
   * Fires when a cluster at the maximum zoom is activated. It cannot expand further, so the call
   * carries the member ids in list order and the page focuses the first list entry.
   */
  onClusterFocusFirst?: (locationIds: LocationId[]) => void;
  /** Receives the view bounds in degrees at the end of each camera move. The call also carries `zoom`. */
  onMapMove?: (bounds: { north: number; south: number; east: number; west: number }) => void;
  /** Selects a provider by id. The camera flies to it and its marker stays highlighted. */
  selectedLocationId?: LocationId | null;
  /** Marks the hovered provider by id. Its highlight takes precedence over the selected one. */
  hoveredLocationId?: LocationId | null;
  /** Adds class names to the wrapper. Defaults to `''`. */
  className?: string;
  /** Names the map region for assistive technology. The map sets it when it starts. */
  mapLabel?: string;
  /**
   * Holds the failure text of the provider fetch. A non-empty value stops the map and shows the
   * providers failure message in the map area. The value acts as a flag: the message text is fixed.
   */
  providersError?: string | null;
  /** Holds the request id of the failed load, when the server gave one. It shows under the
   * failure message as `Reference`. */
  providersRequestId?: string | null;
  /** Fires on the `Try again` button of the providers failure message. The page owns the fetch and its
   * retry. Absent, the message shows `providersError` and no button. */
  onRetryProviders?: () => void;
  /** `true` when the fetch finished with no matching provider. The map stops and the empty message shows in the map area. */
  noResults?: boolean;
}

/**
 * Names what the map area shows.
 *
 * - `loading`: the shimmer with the words `Loading map...` until the tiles report.
 * - `ready`: the map is live.
 * - `tile-failed`: the tiles in view all errored. The map and its markers stay live under a notice.
 * - `failed`: the map failed to start, or a map call failed after it started.
 * - `webgl-failed`: the browser lacks WebGL, so the map engine stays unloaded.
 * - `empty`: the query matched nothing, so no map started.
 */
type MapStatus = 'loading' | 'ready' | 'tile-failed' | 'failed' | 'webgl-failed' | 'empty';

// The words of each state. A failure message states what still works, which is the list,
// and the next step.
const TILE_FAILURE_TITLE = 'The map background did not load';
const TILE_FAILURE_BODY =
  'The list still shows all the providers — use the list to find one. Check your connection, then try the map again.';
const MAP_FAILURE_TITLE = 'The map did not load';
const MAP_FAILURE_BODY =
  'The list still shows all the providers — use the list to find one. Try the map again.';
const WEBGL_FAILURE_TITLE =
  'Your browser cannot show the map. The list below still shows all providers.';
const WEBGL_FAILURE_BODY =
  'The list still shows all the providers — use the list to find one.';
const EMPTY_TITLE = 'No providers match this search';
const EMPTY_BODY = 'Try a different search or clear a filter — the map shows only providers that match.';
const PROVIDERS_FAILURE_TITLE = 'The providers did not load';
const PROVIDERS_FAILURE_BODY = 'The map has nothing to show. Try loading the providers again.';

/**
 * Renders the map wrapper with its status attributes and the state for the current status.
 *
 * @remarks
 * The wrapper carries `data-map-status`, `data-map-zoom` and `data-highlighted-location-id`.
 *
 * The component runs these steps:
 * 1. The start effect runs on mount and again after a retry, a `providersError` change or a
 *    `noResults` change. It starts the map, or sets `empty`, or returns.
 * 2. The status moves to `ready` or `tile-failed` when the tiles report.
 * 3. While the map is live, five effects run in the order of the source. They write the region
 *    label, add the markers, fit the view once, set the highlight and fly to the selection.
 * 4. The render picks the state: the providers failure message wins over every other state, and
 *    the map container renders otherwise.
 */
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
  // Each retry click adds 1. The start effect depends on it, so a retry starts a fresh map.
  const [attempt, setAttempt] = useState(0);
  // The map starts at zoom 13, the provider default, and each move reports the new zoom. The
  // wrapper exposes the value as `data-map-zoom`.
  const [zoom, setZoom] = useState<number>(13);
  // `true` once the view has fitted the first non-empty set of locations. Later location
  // changes leave the view where the visitor put it.
  const fittedRef = useRef(false);

  useEffect(() => {
    // Start steps: 1. a fetch failure ends the effect before any map call.
    if (providersError) return;
    // 2. An empty result sets `empty` and starts no map. A later query that matches changes
    // `noResults`, and the effect runs again and starts the map.
    if (noResults) {
      setStatus('empty');
      return;
    }
    if (!mapContainerRef.current) return;

    // 3. A new start resets the status and the one-time fit, then gives the container a
    // random id, which `MapFacade.init` takes as its target.
    setStatus('loading');
    fittedRef.current = false;
    const containerId = 'map-container-' + Math.random().toString(36).substring(2, 9);
    mapContainerRef.current.id = containerId;

    // 4. A failed map call reports here as well as to the console, so the failure shows in text.
    MapFacade.onError(() => {
      setStatus('failed');
    });
    // 5. The tile callback registers before `init`. Init returns before the tiles arrive, and
    // the status stays `loading` until this callback reports `ready` or `failed`.
    MapFacade.onTileStatus((tileStatus) => {
      if (tileStatus === 'ready') setStatus('ready');
      else if (tileStatus === 'failed') setStatus('tile-failed');
    });

    // 6. Init errors set a failure status. A missing WebGL gets its own state.
    try {
      MapFacade.init(containerId, mapLabel ? { ariaLabel: mapLabel } : undefined);
    } catch (err) {
      console.error('Failed to initialize map', err);
      // The WebGL state shows its message alone, because a retry meets the same missing capability.
      setStatus(isWebGLFailure(err) ? 'webgl-failed' : 'failed');
    }

    // 7. The cleanup destroys the map and clears the error handler.
    return () => {
      MapFacade.destroy();
      MapFacade.onError(undefined);
    };
    // The dependencies are the retry counter and the two flags. `mapLabel` is read at
    // start only, and a label change leaves the running map as it is.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [attempt, providersError, noResults]);

  // The map is live after the tiles report, including a tile failure, because the markers
  // are DOM elements that work without tiles.
  const mapLive = status === 'ready' || status === 'tile-failed';

  // Region label: the provider sets the static label at init. Once providers arrive, the
  // container label becomes `mapAriaLabel(count)`, so a screen reader hears the provider count.
  // The count is the dependency, because the array is a new object on every render.
  useEffect(() => {
    if (!mapLive || locations.length === 0 || !mapContainerRef.current) return;
    mapContainerRef.current.setAttribute('aria-label', mapAriaLabel(locations.length));
  }, [mapLive, locations.length]);

  useEffect(() => {
    if (!mapLive) return;

    // Feed steps: 1. draw the markers coloured by `type`, 2. register the click callbacks that
    // the parent supplied, 3. register the move callback.
    MapFacade.addMarkers(locations, MARKER_COLORS);

    if (onMarkerClick) {
      MapFacade.onMarkerClick(onMarkerClick);
    }

    if (onClusterFocusFirst) {
      MapFacade.onClusterFocusFirst(onClusterFocusFirst);
    }

    // The move callback always registers: it stores the zoom for `data-map-zoom` and then
    // forwards the bounds to the parent when `onMapMove` is set.
    MapFacade.onMapMove((bounds) => {
      setZoom(bounds.zoom);
      onMapMove?.(bounds);
    });
  }, [locations, mapLive, onMarkerClick, onClusterFocusFirst, onMapMove]);

  // Fit once: the locations arrive after the map starts, so the effect waits for the first
  // non-empty set. The provider caps the fit at its maximum zoom.
  useEffect(() => {
    if (!mapLive || locations.length === 0 || fittedRef.current) return;
    fittedRef.current = true;
    MapFacade.fitBounds(locations);
  }, [locations, mapLive]);

  // One highlight serves the list-to-map sync: the hovered id wins, then the selected id,
  // then none.
  const highlightedId = hoveredLocationId ?? selectedLocationId ?? null;
  useEffect(() => {
    if (!mapLive) return;

    if (highlightedId) {
      MapFacade.highlightMarker(highlightedId);
    } else {
      MapFacade.clearHighlight();
    }
  }, [highlightedId, mapLive]);

  // Fly steps: 1. Keep the latest locations in a ref after each render. 2. Fly when the
  // selection changes or the map becomes live with a selection. The array is a new object on
  // every render, so as an effect dependency it would restart the flight each render.
  const locationsRef = useRef(locations);
  useEffect(() => {
    locationsRef.current = locations;
  });

  useEffect(() => {
    if (!mapLive || !selectedLocationId) return;

    // The flight ends at zoom 16 on the selected provider.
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
        // The words are the state: `role="status"` announces them with the shimmer.
        <div className="map-view-shimmer" role="status">
          Loading map...
        </div>
      )}
      {status === 'tile-failed' && !providersError && (
        // A strip across the top of the map. The markers under it stay live.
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
        // A plain statement in body text, in the place of the map.
        <div className="map-view-empty" role="status">
          <p className="map-view-empty-title">{EMPTY_TITLE}</p>
          <p>{EMPTY_BODY}</p>
        </div>
      )}
      {providersError ? (
        <div className="map-view-error" role="alert">
          <p className="map-view-error-title">{PROVIDERS_FAILURE_TITLE}</p>
          <p>{onRetryProviders ? PROVIDERS_FAILURE_BODY : providersError}</p>
          {providersRequestId && <p>Reference: {providersRequestId}</p>}
          {onRetryProviders && (
            <button type="button" className="map-view-retry" onClick={onRetryProviders}>
              Try again
            </button>
          )}
        </div>
      ) : (
        // `tabIndex={-1}` lets a script focus the container, as a skip link does, while the
        // container stays out of the Tab order. The map controls and markers follow it.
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
