/**
 * @fileoverview MapLibreProvider.ts
 *
 * Think of this file as the driver behind the remote control in `MapFacade.ts`. It does the
 * real work with the MapLibre software: it draws the background, places a button for each
 * place, groups buttons that sit too close together, and reports when something goes wrong.
 *
 * Every marker is a real button in the page, not a picture painted on the map. That is what
 * lets people reach the places with a keyboard and hear them with a screen reader.
 */

import type { LocationId } from '../types';
import 'maplibre-gl/dist/maplibre-gl.css';
import * as maplibregl from 'maplibre-gl';
import { setWorkerUrl } from 'maplibre-gl';
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url';

// MapLibre does its heavy work in a second file, away from the page, so scrolling stays smooth.
// It has to be told where that file is. The `?worker&url` at the end of the import makes Vite
// pack everything it needs. With `?url` alone a part is missing, and the background never
// loads.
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

/**
 * How long we wait for the background before we say it is not coming: 30 seconds. Without a
 * limit, a stuck map would look like it is loading forever.
 */
const TILE_STALL_MS = 30000;

/**
 * How long we wait after the first sign of trouble with the map's design: 5 seconds. A slow
 * connection often recovers by then. Without its design, a map can show nothing.
 */
const STYLE_ERROR_GRACE_MS = 5000;

/** Boston, in our order of north first and then east. */
const DEFAULT_CENTER: [number, number] = [42.3601, -71.0589];

/** The name under which the map keeps our places. */
const PROVIDER_SOURCE_ID = 'providers';
/** The name of the invisible layer that holds the groups. */
const PROVIDER_CLUSTERS_LAYER_ID = 'providers-clusters';
/** The name of the invisible layer that holds the single places. */
const PROVIDER_SINGLES_LAYER_ID = 'providers-singles';
/** Places closer than this many pixels are shown as one group. */
const CLUSTER_RADIUS = 50;
/** Up to this zoom level places can be grouped. Any closer, and each one gets its own button. */
const CLUSTER_MAX_ZOOM = 14;

/**
 * One button to draw: a single place, or a group with its count. `sortKey` is its position in
 * the list, so the Tab key visits the map in the same order as the list.
 */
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
 * The driver itself. One of these runs one map.
 *
 * It remembers which places the page asked for, and works out from that what to draw. When the
 * visitor moves the map, the groups change, so the buttons are drawn again.
 */
export class MapLibreProvider implements MapProvider {
  /** The map, once it has been drawn. */
  private map: maplibregl.Map | null = null;
  /** The buttons of single places, found by name tag. */
  private markers: Map<LocationId, maplibregl.Marker> = new Map();
  /**
   * The buttons of groups on the screen.
   *
   * They sit in a plain pile without name tags. During a zoom, two groups can carry the same
   * number for a moment, and a list by number would lose one of them.
   */
  private clusterMarkers: Set<maplibregl.Marker> = new Set();
  /** The name under which the map keeps the walking route. */
  private routeSourceId = 'route';
  /** The name of the line that draws it. */
  private routeLayerId = 'route-line';
  /** A route that arrived before the map was ready, waiting for its turn. */
  private pendingRoute: Array<[number, number]> | null = null;
  /** How many pieces of the background have arrived. */
  private tileLoaded = 0;
  /** How many pieces failed. */
  private tileErrored = 0;
  /** Our latest verdict on the background. */
  private tileStatus: TileStatus = 'pending';
  /** Who wants to hear that verdict. */
  private tileStatusHandler?: (status: TileStatus) => void;
  /** The clock for a background that never arrives. */
  private tileStallTimer: ReturnType<typeof setTimeout> | null = null;
  /** The clock that starts at the first sign of trouble. */
  private styleErrorTimer: ReturnType<typeof setTimeout> | null = null;
  /** Whether the map's design has arrived. */
  private styleLoaded = false;
  /** Whether we have given up on the design. */
  private styleFailed = false;
  /** Whether the map has gone quiet at least once. */
  private idleSettled = false;
  /** Who wants to hear that a place was picked. */
  private markerClickHandler?: (id: LocationId) => void;
  /** Who wants to hear about a group that cannot be spread out. */
  private clusterFocusHandler?: (locationIds: LocationId[]) => void;
  /** Who wants to hear that the map has moved. */
  private mapMoveHandler?: (bounds: {
    north: number;
    south: number;
    east: number;
    west: number;
    zoom: number;
  }) => void;
  /** The chosen place, if there is one. */
  private highlightedMarkerId: LocationId | null = null;
  /**
   * The places the page asked for, in list order. Everything on the map is worked out from
   * this, so the map and the list always agree.
   */
  private locations: MarkerLocation[] = [];
  /** The same places, found by name tag. */
  private locationsById: Map<LocationId, MarkerLocation> = new Map();
  /** The color for each cost group. */
  private colorMap: Record<string, string> = {};
  /**
   * A fingerprint of the last set of places. A page often asks for the same set again, and then
   * there is nothing to redraw.
   */
  private locationsSignature = '';
  /**
   * A fingerprint of the buttons on the screen. When it has not changed we leave the buttons
   * alone, so nobody loses their place while using the keyboard.
   */
  private lastRenderSignature = '';
  /**
   * Counts changes to the places. A drawing that took a while checks this number first, and
   * steps aside if newer places have come in.
   */
  private refreshSeq = 0;

  /**
   * Draws the map and starts listening to it.
   *
   * It checks that the browser can draw maps, sets the name that screen readers use, moves the
   * zoom buttons ahead of the markers so that the Tab key reaches them first, and starts the
   * clock for a background that never comes.
   */
  init(containerId: string, options?: MapOptions): void {
    if (this.map) return;

    const container = document.getElementById(containerId);
    if (!container) {
      throw new Error(`Map container '${containerId}' not found.`);
    }

    const center = options?.center || DEFAULT_CENTER;
    const zoom = options?.zoom || 13;

    // Check first whether this browser can draw maps at all.
    if (!isWebGLAvailable()) {
      throw new Error(WEBGL_UNAVAILABLE_MESSAGE);
    }
    this.map = new maplibregl.Map({
      container,
      style: MAP_STYLE_URL,
      // Put our own thank-you line in before the map shows up.
      transformStyle: correctMapAttribution,
      center: [center[1], center[0]],
      zoom,
      minZoom: options?.minZoom,
      maxZoom: options?.maxZoom ?? MAP_MAX_ZOOM,
      // The thank-you line itself is switched on by default.
    });

    // Give the map a name that screen readers can say.
    container.setAttribute('role', 'region');
    container.setAttribute(
      'aria-label',
      options?.ariaLabel ?? 'Map of providers. The list has the same providers in text.',
    );

    this.map.addControl(new maplibregl.NavigationControl({ showCompass: false }), 'bottom-left');

    // MapLibre puts the zoom buttons after the markers. With the Tab key, people would have to
    // pass every single place before they could zoom. We move the buttons to the front. On the
    // screen, nothing changes.
    const mapContainer = this.map.getContainer();
    const controlContainer = mapContainer.querySelector('.maplibregl-control-container');
    const canvasContainer = mapContainer.querySelector('.maplibregl-canvas-container');
    if (controlContainer && canvasContainer) {
      mapContainer.insertBefore(controlContainer, canvasContainer);
    }

    // Four signals tell us how the background is doing: `load` (the design is here), `data` (a
    // piece arrived), `error` (a piece failed), and `idle` (all is quiet).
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
      // From now on, places can be grouped.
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
      // Without its design the map stays empty. Give it a few more seconds before we call it a
      // failure.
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
    // A stuck map sends no signal at all. This clock notices the silence.
    this.clearTileStallTimer();
    this.tileStallTimer = setTimeout(() => {
      if (this.tileStatus === 'pending') {
        this.tileStatus = 'failed';
        this.tileStatusHandler?.('failed');
      }
    }, TILE_STALL_MS);

    // Moving the map can change the groups, so look at the buttons again. If nothing changed,
    // they stay as they are.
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

  /**
   * Checks how the background is doing, and tells the page when the verdict changes.
   *
   * A background that arrives late can still turn "failed" back into "ready".
   */
  private reportTileStatus(): void {
    if (!this.map) return;
    // This check says "all pieces arrived" even when there were none to begin with. So it only
    // counts once the design is here and nothing has failed.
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

  /** Stops the clock for a background that never arrives. */
  private clearTileStallTimer(): void {
    if (this.tileStallTimer) {
      clearTimeout(this.tileStallTimer);
      this.tileStallTimer = null;
    }
  }

  /** Stops the clock that began at the first sign of trouble. */
  private clearStyleErrorTimer(): void {
    if (this.styleErrorTimer) {
      clearTimeout(this.styleErrorTimer);
      this.styleErrorTimer = null;
    }
  }

  /**
   * Remembers who wants the verdict on the background, and gives it right away when it is
   * already known.
   */
  onTileStatus(callback: (status: TileStatus) => void): void {
    this.tileStatusHandler = callback;
    if (this.tileStatus !== 'pending') {
      callback(this.tileStatus);
    }
  }

  /**
   * Takes the map down and forgets everything about it: clocks, places, buttons, and the chosen
   * place.
   */
  destroy(): void {
    this.clearTileStallTimer();
    this.clearStyleErrorTimer();
    this.tileStatus = 'pending';
    this.pendingRoute = null;
    // Someone may still be drawing. Changing this number tells them to stop.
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

  /** Finds our places inside the map. They can only be there once the map's design has loaded. */
  private getProviderSource(): maplibregl.GeoJSONSource | undefined {
    if (!this.map) return undefined;
    return this.map.getSource(PROVIDER_SOURCE_ID) as
      | maplibregl.GeoJSONSource
      | undefined;
  }

  /**
   * Hands our places to the map, once, so that it can group them.
   *
   * MapLibre only groups what it draws, so our places sit in two invisible layers. The buttons
   * that visitors see are put on top afterwards.
   */
  private ensureProviderSource(): void {
    if (!this.map || !this.styleLoaded) return;
    if (this.getProviderSource()) return;
    this.map.addSource(PROVIDER_SOURCE_ID, {
      type: 'geojson',
      data: locationsToFeatureCollection(this.locations),
      cluster: true,
      clusterRadius: CLUSTER_RADIUS,
      clusterMaxZoom: CLUSTER_MAX_ZOOM,
      // MapLibre normally lets tiles overlap a little. A place on the edge would then be
      // counted twice. Without overlap, the numbers on the groups always add up.
      buffer: 0,
    });
    // These two layers are invisible. MapLibre only works out groups for layers it draws, and
    // our real buttons go on top of them.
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

  /**
   * Runs when the map's design has arrived. Until then every place had its own button. Now they
   * can be grouped.
   */
  private onStyleReady(): void {
    this.ensureProviderSource();
    const source = this.getProviderSource();
    if (source) {
      source.setData(locationsToFeatureCollection(this.locations));
    }
    void this.refreshMarkers();
  }

  /**
   * Shows a new set of places.
   *
   * Before the map's design has loaded, each place gets a plain button. That way the places
   * appear even if the background never does.
   */
  addMarkers(locations: MarkerLocation[], colorMap: Record<string, string>): void {
    if (!this.map) return;

    // The page often hands us the same places again. Doing nothing is the fastest answer.
    const signature = JSON.stringify(locations);
    if (signature === this.locationsSignature && colorMap === this.colorMap) return;
    this.locationsSignature = signature;

    this.locations = locations;
    this.locationsById = new Map(locations.map((loc) => [loc.id, loc]));
    this.colorMap = colorMap;
    // Anyone who is still drawing the old places should stop.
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

    // The design is not here yet, so places cannot be grouped. Show each one on its own for
    // now.
    this.renderFallbackSingles();
  }

  /**
   * Draws one button for every place, with no groups. This is the simple version that works
   * while the map is still loading, and when grouping fails.
   */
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

  /**
   * Draws the buttons for what is in view now: single places, and groups with a count.
   *
   * 1. Ask the map what is in view.
   * 2. Drop the doubles, which appear when a place sits on the edge of two tiles.
   * 3. Stop if nothing has changed.
   * 4. Put everything in list order.
   * 5. Draw the new buttons, and give the keyboard back to the button that had it.
   */
  private async refreshMarkers(): Promise<void> {
    if (!this.map) return;
    const seq = this.refreshSeq;

    if (!this.styleLoaded || !this.getProviderSource()) {
      this.renderFallbackSingles();
      return;
    }

    // Ask only for what is on the screen. The other way to ask also gives groups from earlier
    // zoom levels, and would count places twice.
    let features: GeoJSON.Feature[] | undefined;
    try {
      features = this.map.queryRenderedFeatures({
        layers: [PROVIDER_CLUSTERS_LAYER_ID, PROVIDER_SINGLES_LAYER_ID],
      }) as GeoJSON.Feature[];
    } catch {
      features = undefined;
    }
    // The layers are not ready yet. Show single places until they are.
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

    // A place on the edge of two tiles comes back twice. Keep the first one.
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

    // A group takes the position of its first place in the list. Finding that place takes a
    // moment, and the places can change in the meantime.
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

    // Someone may be using the keyboard on one of these buttons. Remember which one, and put
    // them back there afterwards.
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

  /** Clears every button off the map. */
  private removeAllButtons(): void {
    this.markers.forEach((marker) => marker.remove());
    this.markers.clear();
    this.clusterMarkers.forEach((marker) => marker.remove());
    this.clusterMarkers.clear();
  }

  /**
   * Writes what a screen reader says for a place: its name, what it does, its address, and
   * "selected" when it is the chosen one.
   */
  private markerAriaLabel(loc: MarkerLocation, selected: boolean): string {
    const parts = [loc.name];
    if (loc.service) parts.push(loc.service);
    if (loc.address) parts.push(loc.address);
    let label = parts.join(', ');
    if (selected) label += ', selected';
    return label;
  }

  /**
   * Builds the button for one place: a colored dot, the name, and a "Selected" tag for the
   * chosen one. The dot is hidden from screen readers, because color tells them nothing.
   */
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
    // Half green, half blue is a gradient, and `background-color` cannot show one.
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

  /** Builds the button for a group, with the number of places on it. */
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

  /**
   * Decides how long a camera move takes, or zero for a jump. `cameraMotion.ts` holds the
   * reasons.
   */
  private cameraDuration(ms: number): number {
    return cameraDurationMs(ms, { styleLoaded: this.styleLoaded });
  }

  /**
   * Runs when a visitor presses a group. It moves closer until the group splits up. When it
   * never will, it goes to the first place in the list.
   */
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
      // If the map cannot say when this group splits up, treat it as one that never does.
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

  /**
   * Tells the page which places are in a group, in list order, so that it can move to the first
   * one.
   */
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
    // The first one here is also the first one in the list.
    const ordered = this.locations
      .map((loc) => loc.id)
      .filter((id) => memberIds.includes(id));
    if (ordered.length > 0) {
      this.clusterFocusHandler?.(ordered);
    }
  }

  /** Takes every place off the map and forgets them. */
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

  /** Moves the view to one spot, close enough to see the street. */
  flyTo(lat: number, lng: number, zoom = 15): void {
    if (!this.map) return;
    // The map jumps instead of flying when the visitor prefers that.
    this.map.flyTo({
      center: [lng, lat],
      zoom,
      duration: this.cameraDuration(1500),
    });
  }

  /** Zooms so that all the given places fit. For a single place, it stops at street level. */
  fitBounds(locations: Array<{ lat: number; lng: number }>, padding = 50): void {
    if (!this.map || locations.length === 0) return;

    // The smallest box that holds every place. A single place would zoom in endlessly, so there
    // is a limit.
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
   * Asks a free routing service for the way on foot, and draws it.
   *
   * The route is an extra. When the service does not answer, the visitor simply sees no line. A
   * route that arrives before the map is ready waits.
   */
  async showRoute(fromLat: number, fromLng: number, toLat: number, toLng: number): Promise<void> {
    if (!this.map) return;

    this.clearRoute();

    try {
      // This service wants east first and then north.
      const response = await fetch(
        `https://router.project-osrm.org/route/v1/walking/${fromLng},${fromLat};${toLng},${toLat}?overview=full&geometries=geojson`,
      );
      if (!response.ok) throw new Error('Route calculation failed');

      const data = await response.json();
      if (data.routes && data.routes.length > 0) {
        const coordinates = data.routes[0].geometry.coordinates as Array<[number, number]>;
        // The line has to wait until the map's design has loaded.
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

  /** Draws the route as a dashed blue line and zooms so that all of it fits. */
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
      // Zoom so that the whole way is visible.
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

  /** Removes the route, and forgets any that was still waiting. */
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
   * Makes one place stand out and brings it to the front.
   *
   * The choice is remembered even when the place is not on the screen, so it still stands out
   * when the visitor moves back to it.
   */
  highlightMarker(locationId: LocationId): void {
    // Remember the choice even if the place is not on the screen. Its button will stand out
    // when it comes back.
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

  /** Lets go of the chosen place and gives it back its normal look. */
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

  /** Remembers who wants to hear that a place was picked. */
  onMarkerClick(callback: (locationId: LocationId) => void): void {
    this.markerClickHandler = callback;
  }

  /** Remembers who wants to hear about a group that cannot be spread out. */
  onClusterFocusFirst(callback: (locationIds: LocationId[]) => void): void {
    this.clusterFocusHandler = callback;
  }

  /** Remembers who wants to hear that the map has moved. */
  onMapMove(
    callback: (bounds: { north: number; south: number; east: number; west: number; zoom: number }) => void,
  ): void {
    this.mapMoveHandler = callback;
  }

  /** The name of this map software. */
  getProviderName(): string {
    return 'maplibre';
  }
}
