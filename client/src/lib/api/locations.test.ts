import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { geocodeZip, getAllLocations, getLocation, getLocations, getNearbyLocations } from './locations';

type ServicePair = [activity: string, item_category: string];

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

// 0.01 degrees of latitude is about 0.69 miles.
const TAILOR = place('tailor', 42.3, '02130', [['repair_paid', 'clothing']]);
const THRIFT = place('thrift', 42.31, null, [['donation_drop', 'clothing'], ['resale_buy', 'shoes']]);
const COBBLER = place('cobbler', 42.4, '02144', [['repair_paid', 'shoes'], ['resale_buy', 'clothing']]);

function serve(results: unknown[], status = 200) {
  const body = status === 200 ? { results } : { detail: 'Location data is not available yet.' };
  vi.stubGlobal('fetch', vi.fn().mockImplementation(async () => Response.json(body, { status })));
}

const ids = async (filters: Parameters<typeof getLocations>[0]) =>
  (await getLocations(filters)).data.map((location) => location.id);

beforeEach(() => {
  vi.stubGlobal('localStorage', { getItem: () => null });
  serve([COBBLER, THRIFT, TAILOR]);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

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

describe('filters', () => {
  it('needs one service to match the activity and the category together', async () => {
    expect(await ids({ 'service-type': 'repair', category: 'clothing' })).toEqual(['tailor']);
    expect(await ids({ activity: 'repair_free,repair_paid', category: 'shoes' })).toEqual(['cobbler']);
  });

  it('measures from the ZIP code, nearest first, and includes a place with no ZIP code', async () => {
    const { data } = await getLocations({ zipcode: '02130', radius: 2 });
    expect(data.map((location) => location.id)).toEqual(['tailor', 'thrift']);
    expect(data[1].distanceMiles).toBeCloseTo(0.69, 1);
  });

  it('keeps far places when the search has a ZIP code and no radius', async () => {
    expect(await ids({ zipcode: '02130' })).toEqual(['tailor', 'thrift', 'cobbler']);
  });

  it('says when no provider is listed under a ZIP code', async () => {
    // The search page matches these words.
    await expect(getLocations({ zipcode: '99999' })).rejects.toThrow('not covered by the listings');
  });

  it('pages the matches and counts them all', async () => {
    const { data, meta } = await getLocations({ page: 2, limit: 2 });
    expect(data.map((location) => location.id)).toEqual(['tailor']);
    expect(meta).toEqual({ page: 2, limit: 2, total: 3 });
  });
});

describe('places near a point', () => {
  it('uses a radius in meters', async () => {
    const { data, meta } = await getNearbyLocations(42.3, -71.1, 2000);
    expect(data.map((location) => location.id)).toEqual(['tailor', 'thrift']);
    expect(meta.total).toBe(2);
  });

  it('gives the middle of the places listed under a ZIP code', async () => {
    expect(await geocodeZip('02144')).toEqual({ zipcode: '02144', lat: 42.4, lon: -71.1, count: 1 });
  });
});
