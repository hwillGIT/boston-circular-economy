/**
 * @fileoverview mapStyle.ts
 *
 * Chooses how the map looks, how close it can get, and whom we thank for it.
 *
 * The background comes from OpenFreeMap, which is free and needs no key. Its data comes from
 * OpenStreetMap, whose license asks us to say so on the map.
 */

import type { TransformStyleFunction } from 'maplibre-gl';

/** Where the design of the map lives: a light, quiet one, so our markers stand out. */
export const MAP_STYLE_URL = 'https://tiles.openfreemap.org/styles/positron';

/** The thank-you line without links. */
export const MAP_ATTRIBUTION_TEXT = 'OpenFreeMap © OpenMapTiles — Data from OpenStreetMap';

/** The thank-you line that appears on the map, with a link to each project. */
export const MAP_ATTRIBUTION_HTML =
  '<a href="https://openfreemap.org" target="_blank">OpenFreeMap</a> ' +
  '<a href="https://www.openmaptiles.org/" target="_blank">&copy; OpenMapTiles</a> — Data from ' +
  '<a href="https://www.openstreetmap.org/copyright" target="_blank">OpenStreetMap</a>';

/**
 * Puts our thank-you line on the map.
 *
 * The one that comes with the background runs two credits together. This tidies it up before
 * the map is drawn, and leaves everything else as it was.
 */
export const correctMapAttribution: TransformStyleFunction = (
  _previous,
  next,
) => {
  // Find the part of the design that carries the thank-you line.
  const source = next.sources['openmaptiles'];
  // This design does not have that part, so there is nothing to tidy up.
  if (!source) return next;
  // Give back a copy with our own line in it.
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
 * The closest a visitor can get.
 *
 * The background has no more detail beyond level 14, so the map stretches it a little. Two
 * extra levels are enough to tell neighbors on one street apart without everything turning
 * blurry.
 */
export const MAP_MAX_ZOOM = 16;
