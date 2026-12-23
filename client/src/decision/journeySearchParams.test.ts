/**
 * @fileoverview journeySearchParams.test.ts
 *
 * Checks that answers survive the trip into a web address and back. A link someone sends to a
 * friend has to show the friend the same list.
 */

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  hydrateJourneyFromSearch,
  journeyFromSearchParams,
  parseDecisionSearchParams,
  saveSharedSearch,
  searchParamsFromJourney,
  sharedResultsSearch,
  type DecisionSearchParams,
} from './journeySearchParams';
import type { JourneyState } from './journeyState';

/** A visitor who answered every question. */
const completeJourney: JourneyState = {
  goal: 'repair',
  condition: 'broken',
  intent: 'keep',
  repairMode: 'shop',
  items: [{ id: 'a', type: 'Clothing or textiles', brand: '', model: '' }],
  priority: 'money',
  travelMode: 'transit',
  locationInput: '02124',
  willingDistance: 5,
};

/** What we pick out of an address before checking it. */
describe('parseDecisionSearchParams', () => {
  it('keeps string values and accepts a numeric distance', () => {
    expect(
      parseDecisionSearchParams({
        goal: 'repair',
        condition: 'broken',
        intent: 'keep',
        repairMode: 'shop',
        items: 'clothing,tools',
        priority: 'money',
        travelMode: 'walk',
        location: '02131',
        distance: 5,
      }),
    ).toEqual({
      goal: 'repair',
      condition: 'broken',
      intent: 'keep',
      repairMode: 'shop',
      items: 'clothing,tools',
      priority: 'money',
      travelMode: 'walk',
      location: '02131',
      distance: 5,
    });
  });

  it('drops values of the wrong type', () => {
    expect(parseDecisionSearchParams({ goal: 42, condition: 7, intent: true, repairMode: 9, distance: true })).toEqual({
      goal: undefined,
      condition: undefined,
      intent: undefined,
      repairMode: undefined,
      items: undefined,
      priority: undefined,
      travelMode: undefined,
      location: undefined,
      distance: undefined,
    });
  });
});

/** Which answers are taken over, and which nonsense is left behind. */
describe('journeyFromSearchParams', () => {
  it('reads every valid field, including a numeric distance', () => {
    const patch = journeyFromSearchParams({
      goal: 'repair',
      condition: 'broken',
      intent: 'keep',
      repairMode: 'shop',
      items: 'clothing,tools',
      priority: 'money',
      travelMode: 'walk',
      location: '02131',
      distance: 5,
    });
    expect(patch.goal).toBe('repair');
    expect(patch.condition).toBe('broken');
    expect(patch.intent).toBe('keep');
    expect(patch.repairMode).toBe('shop');
    expect(patch.items?.map((item) => item.type)).toEqual(['Clothing or textiles', 'Tool']);
    expect(patch.priority).toBe('money');
    expect(patch.travelMode).toBe('walk');
    expect(patch.locationInput).toBe('02131');
    expect(patch.willingDistance).toBe(5);
  });

  it('rejects an invalid repair mode and keeps the rest', () => {
    const patch = journeyFromSearchParams({ repairMode: 'teleport', items: 'clothing' });
    expect(patch.repairMode).toBeUndefined();
    expect(patch.items?.map((item) => item.type)).toEqual(['Clothing or textiles']);
  });

  it('rejects an invalid condition and intent and keeps the rest', () => {
    const patch = journeyFromSearchParams({
      condition: 'shiny',
      intent: 'hoard',
      items: 'clothing',
    });
    expect(patch.condition).toBeUndefined();
    expect(patch.intent).toBeUndefined();
    expect(patch.items?.map((item) => item.type)).toEqual(['Clothing or textiles']);
  });

  it('reads a string distance', () => {
    expect(journeyFromSearchParams({ distance: '10' }).willingDistance).toBe(10);
  });

  it('ignores an invalid goal and keeps the rest', () => {
    const patch = journeyFromSearchParams({ goal: 'banana', items: 'clothing' });
    expect(patch.goal).toBeUndefined();
    expect(patch.items?.map((item) => item.type)).toEqual(['Clothing or textiles']);
  });

  it('drops unknown item slugs and yields no items patch when none are known', () => {
    expect(journeyFromSearchParams({ items: 'banana,clothing' }).items?.map((i) => i.type)).toEqual(
      ['Clothing or textiles'],
    );
    expect(journeyFromSearchParams({ items: 'banana' }).items).toBeUndefined();
  });

  it('rejects a distance outside the allowed set', () => {
    expect(journeyFromSearchParams({ distance: 7 }).willingDistance).toBeUndefined();
    expect(journeyFromSearchParams({ distance: 'banana' }).willingDistance).toBeUndefined();
  });

  it('rejects an invalid priority and travel mode', () => {
    const patch = journeyFromSearchParams({ priority: 'fast', travelMode: 'jetpack' });
    expect(patch.priority).toBeUndefined();
    expect(patch.travelMode).toBeUndefined();
  });
});

/** How answers are written into an address. */
describe('searchParamsFromJourney', () => {
  it('round-trips a complete journey', () => {
    const params = searchParamsFromJourney(completeJourney);
    expect(params).toEqual({
      goal: 'repair',
      condition: 'broken',
      intent: 'keep',
      repairMode: 'shop',
      items: 'clothing',
      priority: 'money',
      travelMode: 'transit',
      location: '02124',
      distance: 5,
    });
    const back = journeyFromSearchParams(params);
    expect(back.goal).toBe('repair');
    expect(back.condition).toBe('broken');
    expect(back.intent).toBe('keep');
    expect(back.repairMode).toBe('shop');
    expect(back.items?.map((item) => item.type)).toEqual(['Clothing or textiles']);
    expect(back.priority).toBe('money');
    expect(back.travelMode).toBe('transit');
    expect(back.locationInput).toBe('02124');
    expect(back.willingDistance).toBe(5);
  });

  it('round-trips every item type the items step offers', () => {
    const types = [
      'Television',
      'Computer or phone',
      'Clothing or textiles',
      'Tool',
      'Shoes',
      'Other item',
    ];
    for (const type of types) {
      const params = searchParamsFromJourney({
        items: [{ id: 'x', type, brand: '', model: '' }],
        locationInput: '',
      });
      expect(params.items).toBeDefined();
      expect(journeyFromSearchParams(params).items?.[0].type).toBe(type);
    }
  });

  it('omits empty fields', () => {
    expect(searchParamsFromJourney({ items: [], locationInput: '' })).toEqual({});
  });

  it('keeps distance as a number so the URL stays clean', () => {
    const params: DecisionSearchParams = searchParamsFromJourney(completeJourney);
    expect(typeof params.distance).toBe('number');
  });
});

/** What happens to the notepad when an address brings new answers. */
describe('hydrateJourneyFromSearch', () => {
  /** A pretend browser store. */
  const stored = new Map<string, string>();
  /** Makes an item with a brand. */
  const item = (id: string, type: string, brand: string) => ({ id, type, brand, model: '' });
  /** Puts items on the notepad, as if the visitor had typed them earlier. */
  const seed = (items: JourneyState['items']) =>
    stored.set('boston-repair-journey', JSON.stringify({ items, locationInput: '' }));
  /** Reads the items that are on the notepad now. */
  const items = () => JSON.parse(stored.get('boston-repair-journey') ?? '{}').items;

  beforeEach(() => {
    stored.clear();
    vi.stubGlobal('window', {
      sessionStorage: {
        getItem: (key: string) => stored.get(key) ?? null,
        setItem: (key: string, value: string) => stored.set(key, value),
      },
      dispatchEvent: () => true,
    });
  });
  afterEach(() => vi.unstubAllGlobals());

  it('keeps the brand and model of the items that the URL names', () => {
    seed([item('a', 'Television', 'Sony')]);
    hydrateJourneyFromSearch({ items: 'television' });
    expect(items()).toEqual([item('a', 'Television', 'Sony')]);
  });

  it('gives items of one type their own details, in order', () => {
    seed([item('a', 'Television', 'Sony'), item('b', 'Television', 'LG')]);
    hydrateJourneyFromSearch({ items: 'television,shoes,television' });
    expect(items().map((entry: { type: string; brand: string }) => [entry.type, entry.brand])).toEqual([
      ['Television', 'Sony'],
      ['Shoes', ''],
      ['Television', 'LG'],
    ]);
  });

  it('drops the stored items that the URL does not name', () => {
    seed([item('a', 'Television', 'Sony'), item('b', 'Tool', 'Acme')]);
    hydrateJourneyFromSearch({ items: 'tools' });
    expect(items()).toEqual([item('b', 'Tool', 'Acme')]);
  });
});

/** What happens when the browser refuses to store anything. */
describe('saveSharedSearch', () => {
  /** What the browser already had before it was full. */
  const stored = JSON.stringify(completeJourney);
  /** Pretends the browser's store is full. */
  const rejectWrites = () =>
    vi.stubGlobal('window', {
      sessionStorage: {
        getItem: () => stored,
        setItem: () => {
          throw new DOMException('full', 'QuotaExceededError');
        },
      },
      dispatchEvent: () => true,
    });

  afterEach(() => vi.unstubAllGlobals());

  it('reports a rejected write of another journey', () => {
    rejectWrites();
    expect(saveSharedSearch({ goal: 'reuse' })).toBe(false);
  });

  it('accepts a link that needs no write', () => {
    rejectWrites();
    expect(saveSharedSearch({ goal: 'repair' })).toBe(true);
    expect(saveSharedSearch({})).toBe(true);
  });
});

/** When a bare address gets the answers added to it. */
describe('sharedResultsSearch', () => {
  it('gives the journey parameters to a bare address with a complete journey', () => {
    expect(sharedResultsSearch(parseDecisionSearchParams({}), completeJourney)).toEqual(
      searchParamsFromJourney(completeJourney),
    );
  });

  it('keeps an address that holds a parameter', () => {
    const search = parseDecisionSearchParams({ goal: 'reuse' });
    expect(sharedResultsSearch(search, completeJourney)).toBeUndefined();
  });

  it('keeps a bare address with an incomplete journey', () => {
    const search = parseDecisionSearchParams({});
    expect(sharedResultsSearch(search, { ...completeJourney, priority: undefined })).toBeUndefined();
  });
});
