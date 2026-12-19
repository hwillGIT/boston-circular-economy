/**
 * Tile style, attribution, and zoom ceiling of the map.
 *
 * The style is OpenFreeMap `positron`, at
 * `https://tiles.openfreemap.org/styles/positron`. OpenFreeMap serves it
 * without a key or an account. Positron is a quiet background, so the
 * provider markers stand out on it.
 *
 * The URL names the stable style. The style JSON resolves the current
 * TileJSON, and the TileJSON points at a tile path with a build date,
 * `planet/<date>_<time>_pt/{z}/{x}/{y}.pbf`. The date changes with each
 * data build.
 *
 * MapLibre renders the attribution from the TileJSON. The TileJSON wording
 * is "OpenFreeMap © OpenMapTiles Data from OpenStreetMap", which omits
 * the dash between "© OpenMapTiles" and "Data from".
 * `correctMapAttribution` sets the `openmaptiles` source attribution to
 * `MAP_ATTRIBUTION_HTML`, which keeps the TileJSON links and adds the
 * dash. MapLibre extends the TileJSON with the style source options in
 * `loadTileJson`, so the attribution of the style source is the one that
 * renders.
 */
import type { TransformStyleFunction } from 'maplibre-gl';

/** The OpenFreeMap `positron` style document, which the map fetches. */
export const MAP_STYLE_URL = 'https://tiles.openfreemap.org/styles/positron';

/** The plain-text form of `MAP_ATTRIBUTION_HTML`. */
export const MAP_ATTRIBUTION_TEXT = 'OpenFreeMap © OpenMapTiles — Data from OpenStreetMap';

/** The attribution that the map renders: the TileJSON linked wording
 * with an em dash before "Data from". The links are the TileJSON links
 * to OpenFreeMap, © OpenMapTiles, and the OpenStreetMap copyright page. */
export const MAP_ATTRIBUTION_HTML =
  '<a href="https://openfreemap.org" target="_blank">OpenFreeMap</a> ' +
  '<a href="https://www.openmaptiles.org/" target="_blank">&copy; OpenMapTiles</a> — Data from ' +
  '<a href="https://www.openstreetmap.org/copyright" target="_blank">OpenStreetMap</a>';

/**
 * Sets the corrected attribution on the `openmaptiles` source of a style.
 *
 * Passed as the `transformStyle` option of the map. It runs on the fetched
 * style document before the style commits, on the first load and on each
 * later `setStyle`.
 *
 * @param _previous - The style that the map holds before the change.
 * @param next - The fetched style document. The object stays unchanged.
 * @returns A new style whose `openmaptiles` source has the attribution
 *   `MAP_ATTRIBUTION_HTML`. Every other source and field is carried over.
 *   A style with no `openmaptiles` source comes back as `next` itself, so
 *   a source that has its own attribution keeps it.
 *
 * @example
 * const style = { version: 8, sources: { openmaptiles: { type: 'vector', attribution: 'old' } }, layers: [] };
 * correctMapAttribution(undefined, style).sources.openmaptiles.attribution === MAP_ATTRIBUTION_HTML; // true
 * style.sources.openmaptiles.attribution; // 'old'
 * const bare = { version: 8, sources: { x: { type: 'raster' } }, layers: [] };
 * correctMapAttribution(undefined, bare) === bare; // true
 */
export const correctMapAttribution: TransformStyleFunction = (
  _previous,
  next,
) => {
  // Step 1: find the source that carries the OpenMapTiles attribution.
  const source = next.sources['openmaptiles'];
  // Step 2: a style without it needs no change, and `next` returns.
  if (!source) return next;
  // Step 3: copy the style and the sources, and replace the attribution
  // of the one source.
  return {
    ...next,
    sources: {
      ...next.sources,
      openmaptiles: {
        ...source,
        attribution: MAP_ATTRIBUTION_HTML,
      },
    },
  };
};

/**
 * The highest zoom that the map allows, which is 16.
 *
 * The TileJSON `maxzoom` is 14, and a request for a zoom 15 tile returns
 * status 200 with an empty body. Above 14, MapLibre overzooms the zoom 14
 * vector tiles. It redraws the same geometry at a larger scale, and labels
 * and lines stay sharp. Providers merge into clusters up to zoom 14
 * (`CLUSTER_MAX_ZOOM` of the provider), so zoom 15 and 16 give each
 * provider its own button. Both levels depend on the overzoom.
 */
export const MAP_MAX_ZOOM = 16;
