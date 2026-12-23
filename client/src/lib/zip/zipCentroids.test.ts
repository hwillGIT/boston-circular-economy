/**
 * @fileoverview zipCentroids.test.ts
 *
 * Checks that we find the middle of a ZIP code, that we ask the sources in the right order, and
 * that one broken source does not spoil the answer.
 */

import { describe, expect, it, vi } from 'vitest';
import {
  BostonZipCentroidResolver,
  CompositeZipCentroidResolver,
  ListingZipCentroidResolver,
  MassachusettsZipCentroidResolver,
} from './zipCentroids';
import centers from './massachusettsZipCenters.json';

/** Every ZIP code in Boston that is an area on a map. */
const BOSTON = (
  '02108 02109 02110 02111 02113 02114 02115 02116 02118 02119 02120 02121 02122 02124 02125 02126 ' +
  '02127 02128 02129 02130 02131 02132 02134 02135 02136 02163 02199 02203 02210 02215'
).split(' ');

/** Asking one source after the other. */
describe('asking several sources', () => {
  it('takes the first answer and does not bother the others', async () => {
    const later = { resolve: vi.fn() };
    const first = { resolve: async () => ({ lat: 1, lon: 2 }) };
    expect(await new CompositeZipCentroidResolver([first, later]).resolve('02124')).toEqual({ lat: 1, lon: 2 });
    expect(later.resolve).not.toHaveBeenCalled();
  });

  it('goes on when a source does not know, and says so when nobody does', async () => {
    const unsure = { resolve: async () => null };
    const sure = { resolve: async () => ({ lat: 1, lon: 2 }) };
    expect(await new CompositeZipCentroidResolver([unsure, sure]).resolve('02124')).toEqual({ lat: 1, lon: 2 });
    expect(await new CompositeZipCentroidResolver([unsure]).resolve('99999')).toBeNull();
  });
});

/** The lists themselves. A wrong number here would send people the wrong way. */
describe('the two lists', () => {
  const both = new CompositeZipCentroidResolver([
    new BostonZipCentroidResolver(),
    new MassachusettsZipCentroidResolver(),
  ]);

  it.each(BOSTON)('knows Boston ZIP code %s', async (zipCode) => {
    const point = await both.resolve(zipCode);
    expect(point?.lat).toBeGreaterThan(42.22);
    expect(point?.lat).toBeLessThan(42.4);
    expect(point?.lon).toBeGreaterThan(-71.2);
    expect(point?.lon).toBeLessThan(-70.98);
  });

  it('agrees with the Census list to within a mile and a half', async () => {
    // One degree north is 69 miles. One degree east is about 51 miles at this height.
    for (const [zipCode, [lat, lon]] of Object.entries(centers as Record<string, number[]>)) {
      const ours = await new BostonZipCentroidResolver().resolve(zipCode);
      if (ours) expect(Math.hypot((ours.lat - lat) * 69, (ours.lon - lon) * 51), zipCode).toBeLessThan(1.5);
    }
  });

  it('knows a town far from Boston', async () => {
    expect(await both.resolve('01201')).toEqual({ lat: expect.closeTo(42.45, 1), lon: expect.closeTo(-73.26, 1) });
  });
});

/** Guessing from the places we list. */
describe('guessing from places', () => {
  it('averages the places in the ZIP code, and reads the longer form too', async () => {
    const guess = new ListingZipCentroidResolver([
      { lat: 42, lon: -71, postcode: '02205' },
      { lat: 43, lon: -72, postcode: '02205-1234' },
      { lat: 10, lon: 10, postcode: null },
    ]);
    expect(await guess.resolve('02205')).toEqual({ lat: 42.5, lon: -71.5 });
    expect(await guess.resolve('02124')).toBeNull();
  });
});
