/**
 * Implements `MapProvider` with MapLibre.
 *
 * The provider owns one `maplibre-gl` map and the HTML buttons drawn on
 * it. The `MapProvider` interface is imperative, so the provider calls
 * `maplibre-gl` directly. All providers live in one clustered GeoJSON
 * source. Two invisible circle layers make the source produce tiles, and
 * the buttons are rebuilt from the features those layers render.
 *
 * @remarks
 * A button takes keyboard focus, activates with Enter and Space, and
 * carries an `aria-label`. Tab order runs through the zoom control, the
 * attribution toggle, the canvas, and then the markers in list order.
 * A cluster sorts by its first member in the list.
 *
 * Before the style loads no source exists, so each mappable provider
 * gets its own button. The `load` event switches the map to clustered
 * buttons.
 */
import type { LocationId } from '../types';
import 'maplibre-gl/dist/maplibre-gl.css';
import * as maplibregl from 'maplibre-gl';
import { setWorkerUrl } from 'maplibre-gl';
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url';

// MapLibre v6 is ESM-only with no default export, so the provider uses
// a namespace import. The worker is a module file with a sibling,
// `maplibre-gl-shared.mjs`. The `?worker&url` suffix sends it through the
// Vite worker pipeline, which emits the sibling too. Plain `?url` emits
// the worker alone, and vector tiles then fail to load. `setWorkerUrl`
// runs once at module load, before any map exists.
setWorkerUrl(workerUrl);
import type { MapProvider, MapOptions, MarkerLocation } from './MapProviderInterface';
import { MAP_STYLE_URL, MAP_MAX_ZOOM, correctMapAttribution } from './mapStyle';
import { decideTileStatus, type TileStatus } from './tileStatus';
import {
  hasUsableCoordinates,
  locationsToFeatureCollection,
  toLngLat,
} from './mapGeojson';
import {
  clusterAriaLabel,
  clusterCountText,
  firstMemberInListOrder,
  resolveClusterActivation,
} from './clusterActivation';
import { cameraDurationMs } from './cameraMotion';
import { isWebGLAvailable, WEBGL_UNAVAILABLE_MESSAGE } from './webglSupport';

/** Bounds the wait, in milliseconds, for the tile status to leave
 * `pending`. A decided status clears the timer. At the end of the wait the
 * status becomes `failed`, so a hung map reports instead of loading
 * without end. */
const TILE_STALL_MS = 30000;

/** Sets the wait, in milliseconds, after the first error while the
 * style is unloaded. The sources live in the style, so no tile can
 * arrive without it, and a style still unloaded after the wait counts as
 * failed. A style
 * that loads in time cancels the timer. */
const STYLE_ERROR_GRACE_MS = 5000;

/** Centres the map on Boston, in `[lat, lng]` order like
 * `MapOptions.center`. `init` swaps it to the `[lng, lat]` order of
 * MapLibre. */
const DEFAULT_CENTER: [number, number] = [42.3601, -71.0589];

/** Identifies the one GeoJSON source of providers and its two layers,
 * and sets its clustering. Providers within `CLUSTER_RADIUS` pixels (the MapLibre
 * default) merge into one count up to zoom `CLUSTER_MAX_ZOOM`. From zoom
 * 15 up every provider is its own feature. */
const PROVIDER_SOURCE_ID = 'providers';
const PROVIDER_CLUSTERS_LAYER_ID = 'providers-clusters';
const PROVIDER_SINGLES_LAYER_ID = 'providers-singles';
const CLUSTER_RADIUS = 50;
const CLUSTER_MAX_ZOOM = 14;

/** Describes one button to render: a provider, or a cluster with its
 * member count. `sortKey` is the list position that orders the buttons. */
type RenderItem =
  | { kind: 'single'; location: MarkerLocation; sortKey: number }
  | {
      kind: 'cluster';
      clusterId: number;
      count: number;
      lngLat: [number, number];
      sortKey: number;
    };

/**
 * `MapProvider` over `maplibre-gl`. One instance owns at most one map.
 *
 * @remarks
 * Render model: `locations` and `colorMap` hold what the map shows.
 * `refreshMarkers` rebuilds the buttons from the rendered features after
 * `idle`, `moveend`, a `sourcedata` event of the provider source, and
 * each data change. Two guards limit rebuilds. `lastRenderSignature`
 * skips a rebuild when the visible set is the same, and `refreshSeq`
 * drops a rebuild that awaited cluster leaves while new data arrived.
 *
 * `destroy` leaves the instance ready for another `init`. The registered
 * callbacks stay on the instance.
 */
export class MapLibreProvider implements MapProvider {
  private map: maplibregl.Map | null = null;
  private markers: Map<LocationId, maplibregl.Marker> = new Map();
  // The cluster buttons on screen. A Set holds them because a cluster id
  // is unique only inside one zoom level, and two levels render at once
  // during a zoom. A map keyed by id lets the second button overwrite the
  // first, which orphans the first element in the DOM.
  private clusterMarkers: Set<maplibregl.Marker> = new Set();
  private routeSourceId = 'route';
  private routeLayerId = 'route-line';
  private pendingRoute: Array<[number, number]> | null = null;
  // Count tile loads and errors. `decideTileStatus` turns the counts
  // into `ready` or `failed`. A tile that arrives after a failure turns
  // the status to `ready` again.
  private tileLoaded = 0;
  private tileErrored = 0;
  private tileStatus: TileStatus = 'pending';
  private tileStatusHandler?: (status: TileStatus) => void;
  private tileStallTimer: ReturnType<typeof setTimeout> | null = null;
  private styleErrorTimer: ReturnType<typeof setTimeout> | null = null;
  private styleLoaded = false;
  private styleFailed = false;
  private idleSettled = false;
  private markerClickHandler?: (id: LocationId) => void;
  private clusterFocusHandler?: (locationIds: LocationId[]) => void;
  private mapMoveHandler?: (bounds: {
    north: number;
    south: number;
    east: number;
    west: number;
    zoom: number;
  }) => void;
  private highlightedMarkerId: LocationId | null = null;
  // The providers on the map in list order, and their colours. Source
  // data and buttons both derive from this array, so the map holds the
  // same set in the same order as the list.
  private locations: MarkerLocation[] = [];
  private locationsById: Map<LocationId, MarkerLocation> = new Map();
  private colorMap: Record<string, string> = {};
  // The last set given to `addMarkers`, as JSON. The same JSON with the
  // same `colorMap` object returns early, which avoids re-tiling the
  // source for an unchanged set.
  private locationsSignature = '';
  // What is on the map: ids for singles, id and count for clusters, or a
  // `fallback:` id list. A render with the same signature rebuilds
  // nothing, so keyboard focus stays on its button. `refreshSeq` grows
  // with each data change, and a render that awaited cluster leaves
  // across a change is dropped.
  private lastRenderSignature = '';
  private refreshSeq = 0;

  /**
   * Creates the map in the container and registers its listeners.
   *
   * @param containerId - The `id` of an element in the document.
   * @param options - `center` is `[lat, lng]` and defaults to Boston.
   *   `zoom` defaults to 13, and a `zoom` of 0 also gives 13. `minZoom`
   *   passes through. `maxZoom` defaults to `MAP_MAX_ZOOM`, and a `maxZoom`
   *   of 0 stays 0. `ariaLabel` defaults to a label that points to the list.
   * @throws Error when no element has the id.
   * @throws Error with `WEBGL_UNAVAILABLE_MESSAGE` when the probe finds no
   *   WebGL2 context. Errors of the map constructor reach the caller too.
   * @remarks
   * Steps:
   * 1. A call on an instance that has a map returns.
   * 2. The container lookup, then the WebGL probe, run before the engine
   *    starts. Either throw ends `init` before the map exists.
   * 3. The map is built with the style URL and `correctMapAttribution`
   *    as `transformStyle`. The attribution control keeps its default.
   * 4. The container gets `role="region"` and the label.
   * 5. A navigation control without a compass goes bottom left, and its
   *    container moves ahead of the canvas container for tab order.
   * 6. Tile counts and flags reset. Listeners register for `load`,
   *    `data`, `error`, and `idle`.
   * 7. The stall timer starts. After `TILE_STALL_MS` in `pending`, the
   *    status becomes `failed` and the tile callback runs.
   * 8. Listeners register for `moveend` and `sourcedata`.
   *
   * @example
   * provider.init('map', { zoom: 0, minZoom: 3, maxZoom: 0, center: [10, 20] });
   * // Map options: center [20, 10], zoom 13, minZoom 3, maxZoom 0
   */
  init(containerId: string, options?: MapOptions): void {
    if (this.map) return;

    const container = document.getElementById(containerId);
    if (!container) {
      throw new Error(`Map container '${containerId}' not found.`);
    }

    const center = options?.center || DEFAULT_CENTER;
    const zoom = options?.zoom || 13;

    // Step 2: probe WebGL before the engine loads. The map constructor
    // also throws without WebGL.
    if (!isWebGLAvailable()) {
      throw new Error(WEBGL_UNAVAILABLE_MESSAGE);
    }
    this.map = new maplibregl.Map({
      container,
      style: MAP_STYLE_URL,
      // Step 3: the TileJSON attribution lacks the em dash, so the style
      // is corrected before it commits. The links stay.
      transformStyle: correctMapAttribution,
      center: [center[1], center[0]],
      zoom,
      minZoom: options?.minZoom,
      maxZoom: options?.maxZoom ?? MAP_MAX_ZOOM,
      // The attribution control keeps its default (on) and renders the
      // attribution of the style TileJSON.
    });

    // Step 4: one accessible name on the container, the element Tab
    // reaches.
    container.setAttribute('role', 'region');
    container.setAttribute(
      'aria-label',
      options?.ariaLabel ?? 'Map of providers. The list has the same providers in text.',
    );

    this.map.addControl(new maplibregl.NavigationControl({ showCompass: false }), 'bottom-left');

    // Step 5: MapLibre puts the control container after the canvas
    // container, so Tab would meet every marker before the zoom control.
    // Moving the control container ahead of the canvas container fixes the
    // order: zoom controls, attribution toggle, canvas, markers. The
    // controls are absolutely positioned, so the screen layout stays.
    const mapContainer = this.map.getContainer();
    const controlContainer = mapContainer.querySelector('.maplibregl-control-container');
    const canvasContainer = mapContainer.querySelector('.maplibregl-canvas-container');
    if (controlContainer && canvasContainer) {
      mapContainer.insertBefore(controlContainer, canvasContainer);
    }

    // Step 6: four events feed the tile-load outcome. `load` marks the
    // style ready, `data` with `content` one tile arrived, `error` one
    // tile, glyph, or sprite failed, and `idle` the tiles in view settled.
    // `areTilesLoaded()` backs up the loaded count.
    this.tileLoaded = 0;
    this.tileErrored = 0;
    this.tileStatus = 'pending';
    this.styleLoaded = false;
    this.styleFailed = false;
    this.idleSettled = false;
    this.map.on('load', () => {
      this.styleLoaded = true;
      this.clearStyleErrorTimer();
      this.reportTileStatus();
      // Only a loaded style can hold the provider source, so the map
      // switches from one button per provider to clusters here.
      this.onStyleReady();
    });
    this.map.on('data', (e) => {
      if (e.dataType === 'source' && e.sourceDataType === 'content') {
        this.tileLoaded += 1;
        this.reportTileStatus();
      }
    });
    this.map.on('error', () => {
      this.tileErrored += 1;
      // A style that errors and stays unloaded produces no tile, so it
      // gets the grace period and then counts as failed.
      if (!this.styleLoaded && !this.styleErrorTimer) {
        this.styleErrorTimer = setTimeout(() => {
          this.styleErrorTimer = null;
          if (!this.styleLoaded) {
            this.styleFailed = true;
            this.reportTileStatus();
          }
        }, STYLE_ERROR_GRACE_MS);
      }
      this.reportTileStatus();
    });
    this.map.on('idle', () => {
      this.idleSettled = true;
      this.reportTileStatus();
      void this.refreshMarkers();
    });
    // Step 7: arm the stall timer. A stalled map stays silent, `idle`
    // included, and the timer turns that wait into `failed`.
    this.clearTileStallTimer();
    this.tileStallTimer = setTimeout(() => {
      if (this.tileStatus === 'pending') {
        this.tileStatus = 'failed';
        this.tileStatusHandler?.('failed');
      }
    }, TILE_STALL_MS);

    // A pan or zoom changes which clusters exist, so the buttons rebuild
    // when the move settles. The signature guard in `refreshMarkers` skips
    // a move that changes nothing visible.
    this.map.on('moveend', () => {
      void this.refreshMarkers();
      if (this.mapMoveHandler && this.map) {
        const bounds = this.map.getBounds();
        this.mapMoveHandler({
          north: bounds.getNorth(),
          south: bounds.getSouth(),
          east: bounds.getEast(),
          west: bounds.getWest(),
          zoom: this.map.getZoom(),
        });
      }
    });
    this.map.on('sourcedata', (e) => {
      if (e.sourceId === PROVIDER_SOURCE_ID) {
        void this.refreshMarkers();
      }
    });
  }

  // Decides the tile status from the counts and calls the handler on a
  // change. Settled means the style loaded and the map went idle, or the
  // style failed outright. A settle that brings a tile clears a failure.
  private reportTileStatus(): void {
    if (!this.map) return;
    // `areTilesLoaded()` adds one tile only for a loaded style without
    // errors, because it is vacuously true when no style exists. The
    // `data` events are the primary count.
    const loaded =
      this.tileLoaded +
      (this.styleLoaded && this.tileErrored === 0 && this.map.areTilesLoaded() ? 1 : 0);
    const decided = decideTileStatus({
      loaded,
      errored: this.tileErrored,
      settled: (this.styleLoaded && this.idleSettled) || this.styleFailed,
    });
    if (decided === 'pending') return;
    this.clearTileStallTimer();
    if (decided !== this.tileStatus) {
      this.tileStatus = decided;
      this.tileStatusHandler?.(decided);
    }
  }

  private clearTileStallTimer(): void {
    if (this.tileStallTimer) {
      clearTimeout(this.tileStallTimer);
      this.tileStallTimer = null;
    }
  }

  private clearStyleErrorTimer(): void {
    if (this.styleErrorTimer) {
      clearTimeout(this.styleErrorTimer);
      this.styleErrorTimer = null;
    }
  }

  /**
   * Registers the callback for the tile-load outcome.
   *
   * @param callback - Receives `ready` when a tile has arrived and the
   *   map is idle. It receives `failed` when idle comes with errors and
   *   no tile, when the style fails, or when the stall timer ends. A tile
   *   that arrives later turns `failed` into `ready`.
   * @remarks
   * A new registration replaces the previous callback. When the status is
   * already `ready` or `failed`, the callback runs at once with it.
   *
   * @example
   * // Stub run, style loaded, one `error` event, then `idle`:
   * provider.onTileStatus((status) => seen.push(status));
   * // seen: ['failed']
   * // After a `data` content event and `idle` instead: ['ready']
   */
  onTileStatus(callback: (status: TileStatus) => void): void {
    this.tileStatusHandler = callback;
    if (this.tileStatus !== 'pending') {
      callback(this.tileStatus);
    }
  }

  /**
   * Removes the map and resets the render state.
   *
   * @remarks
   * Steps:
   * 1. Both timers clear and the tile status returns to `pending`.
   * 2. The pending route is dropped, and `refreshSeq` grows so that a
   *    render awaiting cluster leaves stops.
   * 3. The map is removed and the reference cleared.
   * 4. The button sets, the locations, and the signatures empty.
   * 5. `styleLoaded` returns to false, and the highlight clears.
   *
   * Registered callbacks and the stored `colorMap` stay. A call on an
   * instance without a map completes steps 1, 2, 4, and 5.
   */
  destroy(): void {
    this.clearTileStallTimer();
    this.clearStyleErrorTimer();
    this.tileStatus = 'pending';
    this.pendingRoute = null;
    // A render that awaits cluster leaves checks `refreshSeq` after the
    // await, so the increment stops it from applying to a removed map.
    this.refreshSeq += 1;
    this.lastRenderSignature = '';
    if (this.map) {
      this.map.remove();
      this.map = null;
    }
    this.markers.clear();
    this.clusterMarkers.clear();
    this.locations = [];
    this.locationsById.clear();
    this.locationsSignature = '';
    this.styleLoaded = false;
    this.clearHighlight();
  }

  /** Returns the provider source, which exists once the style has loaded. */
  private getProviderSource(): maplibregl.GeoJSONSource | undefined {
    if (!this.map) return undefined;
    return this.map.getSource(PROVIDER_SOURCE_ID) as
      | maplibregl.GeoJSONSource
      | undefined;
  }

  private ensureProviderSource(): void {
    if (!this.map || !this.styleLoaded) return;
    if (this.getProviderSource()) return;
    this.map.addSource(PROVIDER_SOURCE_ID, {
      type: 'geojson',
      data: locationsToFeatureCollection(this.locations),
      cluster: true,
      clusterRadius: CLUSTER_RADIUS,
      clusterMaxZoom: CLUSTER_MAX_ZOOM,
      // Buffer 0 (the MapLibre default is 128). With a buffer, a provider
      // near a tile edge is clustered in the neighbouring tile too, and
      // both views of it render. With buffer 0 each provider belongs to one
      // tile, so the buttons account for each provider once. A group that
      // straddles a tile edge splits into two clusters, and the counts sum
      // to the exact total.
      buffer: 0,
    });
    // Two layers, one for clusters and one for singles, reference the
    // source. They paint nothing (opacity 0), and the HTML buttons are the
    // visible markers. A source without a layer generates no tiles, and
    // `queryRenderedFeatures`, which `refreshMarkers` reads, returns only
    // features of rendered layers.
    this.map.addLayer({
      id: PROVIDER_CLUSTERS_LAYER_ID,
      type: 'circle',
      source: PROVIDER_SOURCE_ID,
      filter: ['has', 'point_count'],
      paint: { 'circle-opacity': 0, 'circle-radius': 5 },
    });
    this.map.addLayer({
      id: PROVIDER_SINGLES_LAYER_ID,
      type: 'circle',
      source: PROVIDER_SOURCE_ID,
      filter: ['!', ['has', 'point_count']],
      paint: { 'circle-opacity': 0, 'circle-radius': 5 },
    });
  }

  private onStyleReady(): void {
    this.ensureProviderSource();
    const source = this.getProviderSource();
    if (source) {
      source.setData(locationsToFeatureCollection(this.locations));
    }
    void this.refreshMarkers();
  }

  /**
   * Shows the locations as buttons on the map.
   *
   * @param locations - The providers in list order. The map shows each
   *   provider whose coordinates are finite and not both 0.
   * @param colorMap - A colour by `type`, with a `default` key for any
   *   other type.
   * @remarks
   * Steps:
   * 1. Without a map, the call returns.
   * 2. The same JSON for `locations` and the same `colorMap` object
   *    return. A new `colorMap` object runs the next steps. Existing
   *    buttons keep their colour until a rebuild, because the render
   *    signature holds ids and counts.
   * 3. The locations, the index by id, and the colours are stored, and
   *    `refreshSeq` grows.
   * 4. A loaded style gets the source, `setData`, and a render of
   *    clustered buttons. Before `load`, each mappable provider gets one
   *    button, and `load` switches the map to clusters.
   *
   * @example
   * // Stub run, style not loaded, three providers, one at (0, 0):
   * provider.addMarkers(locations, { community: '#059669', default: '#111111' });
   * // buttons: single:1 'A, repair, 1 St' (#059669), single:3 'C' (#111111)
   */
  addMarkers(locations: MarkerLocation[], colorMap: Record<string, string>): void {
    if (!this.map) return;

    // Step 2: a caller may rebuild an equal array on every render. A
    // re-set of the source for equal data would re-tile the worker.
    const signature = JSON.stringify(locations);
    if (signature === this.locationsSignature && colorMap === this.colorMap) return;
    this.locationsSignature = signature;

    this.locations = locations;
    this.locationsById = new Map(locations.map((loc) => [loc.id, loc]));
    this.colorMap = colorMap;
    // Step 3: new data invalidates any render in flight.
    this.refreshSeq += 1;

    if (this.styleLoaded) {
      this.ensureProviderSource();
      const source = this.getProviderSource();
      if (source) {
        source.setData(locationsToFeatureCollection(locations));
      }
      void this.refreshMarkers();
      return;
    }

    // Step 4, no style: the source cannot exist, so no clusters can be
    // read. The fallback gives each mappable provider a button, and a
    // failed background keeps the markers.
    this.renderFallbackSingles();
  }

  /** Renders one button per mappable provider in list order. It serves
   * before the style loads and when the source cannot be read. */
  private renderFallbackSingles(): void {
    if (!this.map) return;
    const mappable = this.locations.filter((loc) =>
      hasUsableCoordinates(loc.lat, loc.lng),
    );
    const signature = `fallback:${mappable.map((loc) => loc.id).join(',')}`;
    if (signature === this.lastRenderSignature) return;
    this.lastRenderSignature = signature;
    this.removeAllButtons();
    mappable.forEach((loc) => {
      if (!this.map) return;
      const marker = new maplibregl.Marker({
        element: this.createSingleButton(loc),
        anchor: 'center',
      })
        .setLngLat(toLngLat(loc.lat, loc.lng))
        .addTo(this.map);
      this.markers.set(loc.id, marker);
    });
  }

  /** Rebuilds the buttons from the clustered source, in list order.
   * A city zoom yields cluster buttons and a street zoom yields one
   * button per provider in view. Steps: read the rendered features,
   * de-duplicate, compare the signature, read the cluster leaves for
   * list order, then rebuild and restore focus. */
  private async refreshMarkers(): Promise<void> {
    if (!this.map) return;
    const seq = this.refreshSeq;

    if (!this.styleLoaded || !this.getProviderSource()) {
      this.renderFallbackSingles();
      return;
    }

    // The features rendered at the current zoom in the current viewport,
    // from the two invisible layers. `querySourceFeatures` would return
    // every tile the source has loaded, including cached tiles of other
    // zooms, and count one provider in several clusters.
    let features: GeoJSON.Feature[] | undefined;
    try {
      features = this.map.queryRenderedFeatures({
        layers: [PROVIDER_CLUSTERS_LAYER_ID, PROVIDER_SINGLES_LAYER_ID],
      }) as GeoJSON.Feature[];
    } catch {
      features = undefined;
    }
    // A failed read means the layers are not there yet. One button per
    // provider shows meanwhile, and `sourcedata` or `idle` re-renders
    // the clustered buttons.
    if (features === undefined) {
      this.renderFallbackSingles();
      return;
    }

    const items: RenderItem[] = [];
    for (const feature of features) {
      const props = (feature.properties ?? {}) as Record<string, unknown>;
      const geometry = feature.geometry;
      if (!geometry || geometry.type !== 'Point') continue;
      const lngLat = geometry.coordinates as [number, number];
      if (props.cluster === true) {
        const clusterId = props.cluster_id;
        const count = props.point_count;
        if (typeof clusterId !== 'number' || typeof count !== 'number') continue;
        items.push({ kind: 'cluster', clusterId, count, lngLat, sortKey: Number.POSITIVE_INFINITY });
      } else {
        const id = props.id;
        if (typeof id !== 'string') continue;
        const location = this.locationsById.get(id);
        if (!location) continue;
        items.push({
          kind: 'single',
          location,
          sortKey: this.locations.findIndex((loc) => loc.id === id),
        });
      }
    }

    // De-duplicate: a rendered feature comes back once per tile that
    // holds it. A single is the same provider by id. A cluster is the
    // same cluster by member count and centre, which every tile copy
    // shares.
    const deduped: RenderItem[] = [];
    const seenSingles = new Set<LocationId>();
    const seenClusters = new Set<string>();
    for (const item of items) {
      if (item.kind === 'single') {
        if (seenSingles.has(item.location.id)) continue;
        seenSingles.add(item.location.id);
        deduped.push(item);
      } else {
        const key = `${item.count}@${item.lngLat[0]},${item.lngLat[1]}`;
        if (seenClusters.has(key)) continue;
        seenClusters.add(key);
        deduped.push(item);
      }
    }
    items.length = 0;
    items.push(...deduped);

    const signature = `cluster:${items
      .map((item) =>
        item.kind === 'cluster'
          ? `c${item.clusterId}:${item.count}`
          : `s${item.location.id}`,
      )
      .join(',')}`;
    if (signature === this.lastRenderSignature) return;

    // A cluster sorts by the list position of its first member, so Tab
    // order is list order. The leaf read is async, and a render is stale
    // when `refreshSeq` changed during it.
    const source = this.getProviderSource();
    if (source) {
      await Promise.all(
        items
          .filter(
            (item): item is Extract<RenderItem, { kind: 'cluster' }> =>
              item.kind === 'cluster',
          )
          .map(async (item) => {
            try {
              const leaves = await source.getClusterLeaves(item.clusterId, item.count, 0);
              const memberIds = leaves
                .map((leaf) => (leaf.properties as Record<string, unknown> | null)?.id)
                .filter((id): id is LocationId => typeof id === 'string');
              const orderedIds = this.locations.map((loc) => loc.id);
              const first = firstMemberInListOrder(memberIds, orderedIds);
              item.sortKey = first === null ? Number.POSITIVE_INFINITY : orderedIds.indexOf(first);
            } catch {
              item.sortKey = Number.POSITIVE_INFINITY;
            }
          }),
      );
    }
    if (!this.map || seq !== this.refreshSeq) return;

    items.sort((a, b) => a.sortKey - b.sortKey);
    this.lastRenderSignature = signature;

    // Focus survives the rebuild: the new button with the same marker key
    // takes focus, so a Tab walk continues where it was.
    const active = document.activeElement as HTMLElement | null;
    const focusedKey =
      active && active.dataset && active.dataset.markerKey
        ? active.dataset.markerKey
        : null;

    this.removeAllButtons();
    items.forEach((item) => {
      if (!this.map) return;
      if (item.kind === 'single') {
        const marker = new maplibregl.Marker({
          element: this.createSingleButton(item.location),
          anchor: 'center',
        })
          .setLngLat(toLngLat(item.location.lat, item.location.lng))
          .addTo(this.map);
        this.markers.set(item.location.id, marker);
      } else {
        const marker = new maplibregl.Marker({
          element: this.createClusterButton(item.clusterId, item.count, item.lngLat),
          anchor: 'center',
        })
          .setLngLat(item.lngLat)
          .addTo(this.map);
        this.clusterMarkers.add(marker);
      }
    });

    if (focusedKey) {
      const replacement = document.querySelector<HTMLElement>(
        `[data-marker-key="${focusedKey}"]`,
      );
      replacement?.focus({ preventScroll: true });
    }
  }

  private removeAllButtons(): void {
    this.markers.forEach((marker) => marker.remove());
    this.markers.clear();
    this.clusterMarkers.forEach((marker) => marker.remove());
    this.clusterMarkers.clear();
  }

  /** Builds the marker announcement: name, service, and address joined
   * with `, `, plus `, selected` for the picked marker. */
  private markerAriaLabel(loc: MarkerLocation, selected: boolean): string {
    const parts = [loc.name];
    if (loc.service) parts.push(loc.service);
    if (loc.address) parts.push(loc.address);
    let label = parts.join(', ');
    if (selected) label += ', selected';
    return label;
  }

  /** Creates one button per provider. The visible text is the name, and the
   * `aria-label` adds service and address. The dot colour is
   * `colorMap[type]`, then `colorMap.default`, then `#64748B`. A picked
   * button gets the `marker-highlighted` class and a `Selected` tag. */
  private createSingleButton(loc: MarkerLocation): HTMLButtonElement {
    const color = this.colorMap[loc.type] || this.colorMap.default || '#64748B';
    const selected = this.highlightedMarkerId === loc.id;

    const el = document.createElement('button');
    el.type = 'button';
    el.className = 'maplibre-marker';
    el.dataset.markerKey = `single:${loc.id}`;
    el.dataset.locationId = String(loc.id);
    el.setAttribute('aria-label', this.markerAriaLabel(loc, selected));
    const dot = document.createElement('span');
    dot.className = 'marker-dot';
    dot.setAttribute('aria-hidden', 'true');
    // Set `background`, which accepts the gradient of the `mixed` colour
    // and a solid colour alike. `background-color` takes a solid colour alone.
    dot.style.background = color;
    const name = document.createElement('span');
    name.className = 'marker-name';
    name.textContent = loc.name;
    const tag = document.createElement('span');
    tag.className = 'marker-selected-tag';
    tag.textContent = 'Selected';
    el.append(dot, name, tag);
    if (selected) {
      el.classList.add('marker-highlighted');
    }

    el.addEventListener('click', () => {
      if (this.markerClickHandler) {
        this.markerClickHandler(loc.id);
      }
    });
    return el;
  }

  /** Creates one button per cluster, with the count as text, such as
   * `12 providers`. A click runs `activateCluster`. */
  private createClusterButton(
    clusterId: number,
    count: number,
    lngLat: [number, number],
  ): HTMLButtonElement {
    const el = document.createElement('button');
    el.type = 'button';
    el.className = 'maplibre-marker maplibre-cluster';
    el.dataset.markerKey = `cluster:${clusterId}`;
    el.dataset.clusterId = String(clusterId);
    el.dataset.pointCount = String(count);
    el.setAttribute('aria-label', clusterAriaLabel(count));
    const label = document.createElement('span');
    label.className = 'marker-cluster-count';
    label.textContent = clusterCountText(count);
    el.appendChild(label);

    el.addEventListener('click', () => {
      void this.activateCluster(clusterId, lngLat, count);
    });
    return el;
  }

  /** Returns the camera duration: 0 under reduced motion or before the
   * style loads, otherwise `ms`. Every move before the style loads is
   * instant. */
  private cameraDuration(ms: number): number {
    return cameraDurationMs(ms, { styleLoaded: this.styleLoaded });
  }

  /** Zooms to the expansion zoom of the cluster, centred on it. When
   * the cluster cannot expand further, focus goes to its first list
   * entry. Mouse and keyboard take the same path. */
  private async activateCluster(
    clusterId: number,
    lngLat: [number, number],
    count: number,
  ): Promise<void> {
    if (!this.map) return;
    const source = this.getProviderSource();
    if (!source) return;
    let expansionZoom: number;
    try {
      expansionZoom = await source.getClusterExpansionZoom(clusterId);
    } catch {
      // An unknown expansion zoom counts as no expansion, so the click
      // still moves focus.
      expansionZoom = Number.POSITIVE_INFINITY;
    }
    if (!this.map) return;
    const decision = resolveClusterActivation({
      currentZoom: this.map.getZoom(),
      expansionZoom,
      maxZoom: MAP_MAX_ZOOM,
    });
    if (decision.action === 'focus-first') {
      await this.focusFirstClusterMember(clusterId, count);
      return;
    }
    this.map.easeTo({
      center: lngLat,
      zoom: decision.zoom,
      duration: this.cameraDuration(500),
    });
  }

  private async focusFirstClusterMember(clusterId: number, count: number): Promise<void> {
    const source = this.getProviderSource();
    if (!source) return;
    let memberIds: LocationId[] = [];
    try {
      const leaves = await source.getClusterLeaves(clusterId, count, 0);
      memberIds = leaves
        .map((leaf) => (leaf.properties as Record<string, unknown> | null)?.id)
        .filter((id): id is LocationId => typeof id === 'string');
    } catch {
      memberIds = [];
    }
    // List order, so the first entry is the one the list shows first.
    const ordered = this.locations
      .map((loc) => loc.id)
      .filter((id) => memberIds.includes(id));
    if (ordered.length > 0) {
      this.clusterFocusHandler?.(ordered);
    }
  }

  /**
   * Removes every button and empties the source.
   *
   * @remarks
   * The locations, the signatures, and the highlight reset. `refreshSeq`
   * grows, so a render in flight stops. The colour map stays.
   *
   * @example
   * // Stub run, style loaded, providers on the map:
   * provider.clearMarkers(); // source `providers` gets setData with 0 features; 0 buttons
   */
  clearMarkers(): void {
    this.removeAllButtons();
    const source = this.getProviderSource();
    if (source) {
      source.setData(locationsToFeatureCollection([]));
    }
    this.locations = [];
    this.locationsById.clear();
    this.locationsSignature = '';
    this.refreshSeq += 1;
    this.lastRenderSignature = '';
    this.clearHighlight();
  }

  /**
   * Moves the camera to a point.
   *
   * @param lat - Latitude in degrees.
   * @param lng - Longitude in degrees.
   * @param zoom - Target zoom. Defaults to 15.
   * @remarks
   * The move takes 1500 ms, or 0 ms (a jump) under reduced motion or
   * before the style loads. Without a map the call returns.
   *
   * @example
   * // Stub run: flyTo(42, -71) before load, then flyTo(42, -71, 10) after.
   * // { center: [-71, 42], zoom: 15, duration: 0 }
   * // { center: [-71, 42], zoom: 10, duration: 1500 }
   */
  flyTo(lat: number, lng: number, zoom = 15): void {
    if (!this.map) return;
    // Step 2: `cameraDuration` jumps when an animated fly would not
    // arrive (style unloaded) or the user prefers reduced motion.
    this.map.flyTo({
      center: [lng, lat],
      zoom,
      duration: this.cameraDuration(1500),
    });
  }

  /**
   * Fits the camera to the bounding box of the points.
   *
   * @param locations - The points. An empty array returns without a move.
   * @param padding - Pixels around the box. Defaults to 50.
   * @remarks
   * The zoom caps at `MAP_MAX_ZOOM`, so a single point stops at street
   * level. The move takes 500 ms, or 0 ms under reduced motion or before
   * the style loads.
   *
   * @example
   * // Stub run: fitBounds([{ lat: 1, lng: 2 }, { lat: 3, lng: -4 }]) after load.
   * // bounds [[-4, 1], [2, 3]], { padding: 50, maxZoom: 16, duration: 500 }
   */
  fitBounds(locations: Array<{ lat: number; lng: number }>, padding = 50): void {
    if (!this.map || locations.length === 0) return;

    // The box runs from the smallest to the largest longitude and
    // latitude. `maxZoom` caps a single provider at street level.
    const lngs = locations.map((loc) => loc.lng);
    const lats = locations.map((loc) => loc.lat);
    this.map.fitBounds(
      [
        [Math.min(...lngs), Math.min(...lats)],
        [Math.max(...lngs), Math.max(...lats)],
      ],
      { padding, maxZoom: MAP_MAX_ZOOM, duration: this.cameraDuration(500) },
    );
  }

  /**
   * Draws a walking route and fits the view to it.
   *
   * @param fromLat - Start latitude.
   * @param fromLng - Start longitude.
   * @param toLat - End latitude.
   * @param toLng - End longitude.
   * @remarks
   * Steps:
   * 1. Without a map, the call returns.
   * 2. `clearRoute` removes the previous route, so the old line goes
   *    before the new request starts.
   * 3. A GET to the Open Source Routing Machine (OSRM) walking endpoint,
   *    with coordinates as `lng,lat` and
   *    `overview=full&geometries=geojson`.
   * 4. A response that is not ok, a network error, or a parse error is
   *    logged with `console.error` and the call resolves. The failure
   *    stays with the provider.
   * 5. A response without routes draws nothing.
   * 6. Before the style loads, the first route's coordinates wait in
   *    `pendingRoute` and draw on `load`.
   * 7. Otherwise `drawRoute` adds the line and fits the view.
   *
   * Two calls that wait for `load` draw once, with the coordinates of the
   * last response.
   *
   * @example
   * // Stub fetch, style loaded:
   * await provider.showRoute(42.3, -71.1, 42.4, -71.0);
   * // GET https://router.project-osrm.org/route/v1/walking/-71.1,42.3;-71,42.4?overview=full&geometries=geojson
   * // map: addSource 'route', addLayer 'route-line', fitBounds with padding 50
   */
  async showRoute(fromLat: number, fromLng: number, toLat: number, toLng: number): Promise<void> {
    if (!this.map) return;

    this.clearRoute();

    try {
      // OSRM takes coordinates as lng,lat.
      const response = await fetch(
        `https://router.project-osrm.org/route/v1/walking/${fromLng},${fromLat};${toLng},${toLat}?overview=full&geometries=geojson`,
      );
      if (!response.ok) throw new Error('Route calculation failed');

      const data = await response.json();
      if (data.routes && data.routes.length > 0) {
        const coordinates = data.routes[0].geometry.coordinates as Array<[number, number]>;
        // A source cannot be added before the style loads, so the route
        // waits for `load`.
        if (!this.map.isStyleLoaded()) {
          this.pendingRoute = coordinates;
          this.map.once('load', () => {
            if (this.pendingRoute) {
              const pending = this.pendingRoute;
              this.pendingRoute = null;
              this.drawRoute(pending);
            }
          });
          return;
        }
        this.drawRoute(coordinates);
      }
    } catch (err) {
      console.error('Error fetching route:', err);
    }
  }

  /** Adds the route line, then fits the view to its coordinates with
   * padding 50. */
  private drawRoute(coordinates: Array<[number, number]>): void {
    if (!this.map) return;
    this.map.addSource(this.routeSourceId, {
      type: 'geojson',
      data: {
        type: 'Feature',
        properties: {},
        geometry: { type: 'LineString', coordinates },
      },
    });
    this.map.addLayer({
      id: this.routeLayerId,
      type: 'line',
      source: this.routeSourceId,
      paint: {
        'line-color': '#3B82F6',
        'line-width': 4,
        'line-opacity': 0.7,
        'line-dasharray': [10, 10],
      },
    });
    const source = this.map.getSource(this.routeSourceId);
    if (source && source.type === 'geojson') {
      // Fit the view to the route.
      const lngs = coordinates.map((c) => c[0]);
      const lats = coordinates.map((c) => c[1]);
      this.map.fitBounds(
        [
          [Math.min(...lngs), Math.min(...lats)],
          [Math.max(...lngs), Math.max(...lats)],
        ],
        { padding: 50 },
      );
    }
  }

  /**
   * Removes the route line and any route waiting for `load`.
   * Without a map the call returns.
   *
   * @example
   * // Stub run, after showRoute drew a route:
   * provider.clearRoute(); // layers left: providers-clusters, providers-singles; source left: providers
   */
  clearRoute(): void {
    if (!this.map) return;
    this.pendingRoute = null;
    if (this.map.getLayer(this.routeLayerId)) {
      this.map.removeLayer(this.routeLayerId);
    }
    if (this.map.getSource(this.routeSourceId)) {
      this.map.removeSource(this.routeSourceId);
    }
  }

  /**
   * Marks one provider as selected.
   *
   * @param locationId - The `id` of a provider. A call with the stored
   *   id returns. A different id first clears the previous mark.
   * @remarks
   * The id is stored even when no button for it is on the map, for
   * example inside a cluster or outside the view. A button that renders
   * later takes the mark as the class `marker-highlighted` and an
   * `aria-label` that ends with `, selected`. A button already on the
   * map also gets z-index 1000.
   *
   * @example
   * // Stub run, style not loaded, provider 3 named 'C':
   * provider.highlightMarker(3); // aria-label 'C, selected'
   * provider.highlightMarker(99); // provider 3 returns to 'C'
   */
  highlightMarker(locationId: LocationId): void {
    // The stored id outlives the button: the class applies in
    // `createSingleButton` when the button renders.
    if (this.highlightedMarkerId === locationId) return;
    this.clearHighlight();
    this.highlightedMarkerId = locationId;

    const marker = this.markers.get(locationId);
    if (marker) {
      const el = marker.getElement();
      el.classList.add('marker-highlighted');
      el.style.zIndex = '1000';
      const loc = this.locationsById.get(locationId);
      if (loc) {
        el.setAttribute('aria-label', this.markerAriaLabel(loc, true));
      }
    }
  }

  /** Removes the mark from the selected button and forgets the id. */
  clearHighlight(): void {
    if (this.highlightedMarkerId !== null) {
      const marker = this.markers.get(this.highlightedMarkerId);
      if (marker) {
        const el = marker.getElement();
        el.classList.remove('marker-highlighted');
        el.style.zIndex = '';
        const loc = this.locationsById.get(this.highlightedMarkerId);
        if (loc) {
          el.setAttribute('aria-label', this.markerAriaLabel(loc, false));
        }
      }
    }
    this.highlightedMarkerId = null;
  }

  /**
   * Registers the marker click callback. A new registration replaces the
   * previous one.
   *
   * @param callback - Receives the provider `id`.
   *
   * @example
   * // Stub run: click on the button of provider 1.
   * provider.onMarkerClick((id) => clicked.push(id)); // clicked: [1]
   */
  onMarkerClick(callback: (locationId: LocationId) => void): void {
    this.markerClickHandler = callback;
  }

  /**
   * Registers the callback for a cluster that cannot expand further. A new
   * registration replaces the previous one.
   *
   * @param callback - Receives the member ids in list order.
   *
   * @example
   * // Stub run: zoom 16, list order 1, 3, cluster leaves 3 and 1, click on the cluster.
   * // callback receives [1, 3]; the camera does not move.
   */
  onClusterFocusFirst(callback: (locationIds: LocationId[]) => void): void {
    this.clusterFocusHandler = callback;
  }

  /**
   * Registers the callback for the end of each move. A new registration
   * replaces the previous one.
   *
   * @param callback - Receives the view bounds in degrees and the zoom.
   *
   * @example
   * // Stub run, stub bounds, zoom 16, `moveend` fires:
   * // callback receives { north: 43, south: 42, east: -71, west: -72, zoom: 16 }
   */
  onMapMove(
    callback: (bounds: { north: number; south: number; east: number; west: number; zoom: number }) => void,
  ): void {
    this.mapMoveHandler = callback;
  }

  /** Returns `'maplibre'`. */
  getProviderName(): string {
    return 'maplibre';
  }
}
