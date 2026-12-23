/**
 * @fileoverview locations.test.ts
 *
 * Checks how we find places: which ones match, which are closest, and what happens when the
 * server has nothing to give.
 */

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { geocodeZip, getAllLocations, getLocation, getLocations, getNearbyLocations } from './locations';

/** A service and the kind of items it is for. */
type ServicePair = [activity: string, item_category: string];

/** Makes a place the way the server sends it. */
function place(id: string, lat: number, postcode: string | null, services: ServicePair[]) {
  return {
    id,
    name: `Shop ${id}`,
    lat,
    lon: -71.1,
    address: { street: '1 Test St', city: 'Boston', state: 'MA', postcode },
    contact: { phone: '617-555-0100', email: null, website: null, social: null },
    availability: { opening_hours: null, is_persistent: true },
    last_verified: null,
    services: services.map(([activity, item_category]) => ({ activity, item_category })),
  };
}

/**
 * Repairs clothes, in the south. The three shops lie on one line from south to north. A step of
 * 0.01 is about 0.7 miles.
 */
const TAILOR = place('tailor', 42.3, '02130', [['repair_paid', 'clothing']]);
/**
 * Takes clothes and sells shoes, a little further north. Nobody wrote down its ZIP code, which
 * happens a lot in real data.
 */
const THRIFT = place('thrift', 42.31, null, [['donation_drop', 'clothing'], ['resale_buy', 'shoes']]);
/** Repairs shoes and sells clothes, far to the north. It must not turn up for "clothing repair". */
const COBBLER = place('cobbler', 42.4, '02144', [['repair_paid', 'shoes'], ['resale_buy', 'clothing']]);

/** Pretends to be the server, with these places. */
function serve(results: unknown[], status = 200) {
  const body = status === 200 ? { results } : { detail: 'Location data is not available yet.' };
  vi.stubGlobal('fetch', vi.fn().mockImplementation(async () => Response.json(body, { status })));
}

/** Searches, and gives the name tags of what was found. */
const ids = async (filters: Parameters<typeof getLocations>[0]) =>
  (await getLocations(filters)).data.map((location) => location.id);

beforeEach(() => {
  vi.stubGlobal('localStorage', { getItem: () => null });
  serve([COBBLER, THRIFT, TAILOR]);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

/** Getting places from the server and into the shape the screens use. */
describe('reading the directory', () => {
  it('asks the one route the server has', async () => {
    await getAllLocations();
    expect(fetch).toHaveBeenCalledTimes(1);
    expect(fetch).toHaveBeenCalledWith('/api/v1/search', expect.anything());
  });

  it('turns a server result into the location the screens read', async () => {
    expect(await getLocation('tailor')).toMatchObject({
      id: 'tailor',
      name: 'Shop tailor',
      address: '1 Test St, Boston, MA, 02130',
      lng: -71.1,
      phone: '617-555-0100',
      website: undefined,
      type: 'professional',
      activities: ['repair_paid'],
    });
  });

  it('rejects with 404 for a provider that is no longer listed', async () => {
    await expect(getLocation('gone')).rejects.toMatchObject({ status: 404, code: 'NOT_FOUND' });
  });

  it('passes on the 503 of a server with no data', async () => {
    serve([], 503);
    await expect(getAllLocations()).rejects.toMatchObject({ status: 503 });
  });
});

/** Finding the right places. */
describe('filters', () => {
  it('needs one service to match the activity and the category together', async () => {
    expect(await ids({ 'service-type': 'repair', category: 'clothing' })).toEqual(['tailor']);
    expect(await ids({ activity: 'repair_free,repair_paid', category: 'shoes' })).toEqual(['cobbler']);
  });

  it('measures from the ZIP code, nearest first, and includes a place with no ZIP code', async () => {
    const { data } = await getLocations({ zipcode: '02130', radius: 2 });
    // The middle of Jamaica Plain is closer to the thrift shop than to the tailor.
    expect(data.map((location) => location.id)).toEqual(['thrift', 'tailor']);
    expect(data[0].distanceMiles).toBeCloseTo(0.77, 1);
  });

  it('finds places near a ZIP code that has none of its own', async () => {
    // Nobody in this list is in Dorchester, and people there want to repair things too.
    expect(await ids({ zipcode: '02124', radius: 3 })).toEqual(['tailor', 'thrift']);
  });

  it('keeps far places when the search has a ZIP code and no radius', async () => {
    expect(await ids({ zipcode: '02130' })).toEqual(['thrift', 'tailor', 'cobbler']);
  });

  it('says so when a ZIP code is not in Massachusetts', async () => {
    // The search page looks for this code.
    await expect(getLocations({ zipcode: '99999' })).rejects.toMatchObject({ code: 'ZIP_NOT_COVERED' });
  });

  it('pages the matches and counts them all', async () => {
    const { data, meta } = await getLocations({ page: 2, limit: 2 });
    expect(data.map((location) => location.id)).toEqual(['tailor']);
    expect(meta).toEqual({ page: 2, limit: 2, total: 3 });
  });
});

/** Measuring from a spot on the map instead of a ZIP code. */
describe('places near a point', () => {
  it('uses a radius in meters', async () => {
    const { data, meta } = await getNearbyLocations(42.3, -71.1, 2000);
    expect(data.map((location) => location.id)).toEqual(['tailor', 'thrift']);
    expect(meta.total).toBe(2);
  });

  it('gives the middle of a ZIP code', async () => {
    expect(await geocodeZip('02124')).toEqual({ zipcode: '02124', lat: 42.2847, lon: -71.0715 });
  });
});
