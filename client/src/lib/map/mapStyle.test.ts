/**
 * @fileoverview mapStyle.test.ts
 *
 * Checks the thank-you line on the map. The license of the map data asks for it, so it has to
 * be there and read well.
 */

import { describe, expect, it } from 'vitest';
import type { StyleSpecification } from 'maplibre-gl';
import {
  MAP_ATTRIBUTION_HTML,
  MAP_ATTRIBUTION_TEXT,
  correctMapAttribution,
} from './mapStyle';

/** What the line says, and that nothing else about the map changes. */
describe('map attribution wording (S12.2)', () => {
  /** Makes a map design with one source, like the real one. */
  const styleWithSource = (attribution?: string): StyleSpecification =>
    ({
      version: 8,
      sources: {
        openmaptiles: {
          type: 'vector',
          url: 'https://tiles.openfreemap.org/planet',
          ...(attribution ? { attribution } : {}),
        },
        ne2_shaded: {
          type: 'raster',
          tiles: ['https://tiles.openfreemap.org/natural_earth/ne2sr/{z}/{x}/{y}.png'],
          tileSize: 256,
        },
      },
      layers: [],
    }) as unknown as StyleSpecification;

  it('renders the em dash the TileJSON omits, keeping its links', () => {
    expect(MAP_ATTRIBUTION_TEXT).toBe('OpenFreeMap © OpenMapTiles — Data from OpenStreetMap');
    const text = MAP_ATTRIBUTION_HTML.replace(/<[^>]+>/g, '').replace(/&copy;/g, '©');
    expect(text).toBe(MAP_ATTRIBUTION_TEXT);
    expect(MAP_ATTRIBUTION_HTML).toContain('href="https://openfreemap.org"');
    expect(MAP_ATTRIBUTION_HTML).toContain('href="https://www.openmaptiles.org/"');
    expect(MAP_ATTRIBUTION_HTML).toContain(
      'href="https://www.openstreetmap.org/copyright"',
    );
  });

  it('sets the corrected attribution on the openmaptiles source', () => {
    const out = correctMapAttribution(
      undefined,
      styleWithSource(
        '<a href="https://openfreemap.org">OpenFreeMap</a> Data from OpenStreetMap',
      ),
    );
    const source = (out.sources as Record<string, { attribution?: string }>).openmaptiles;
    expect(source.attribution).toBe(MAP_ATTRIBUTION_HTML);
  });

  it('leaves every other source and the rest of the style untouched', () => {
    const input = styleWithSource();
    const out = correctMapAttribution(undefined, input);
    expect(out.version).toBe(8);
    expect(out.layers).toEqual([]);
    const sources = out.sources as Record<string, Record<string, unknown>>;
    expect(sources.ne2_shaded).toEqual(input.sources.ne2_shaded);
    expect(sources.openmaptiles.type).toBe('vector');
    expect(sources.openmaptiles.url).toBe('https://tiles.openfreemap.org/planet');
    // The design we passed in has to stay as it was. We get a changed copy.
    expect(
      (input.sources as Record<string, { attribution?: string }>).openmaptiles.attribution,
    ).toBeUndefined();
  });

  it('passes a style with no openmaptiles source through unchanged', () => {
    const input = {
      version: 8,
      sources: {},
      layers: [],
    } as unknown as StyleSpecification;
    expect(correctMapAttribution(undefined, input)).toBe(input);
  });
});
