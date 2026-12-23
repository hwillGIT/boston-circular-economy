/**
 * @fileoverview providerDetail.test.ts
 *
 * Checks that a place's own page talks about what the visitor came for: their search, their
 * answers, or simply the place itself.
 */

import { describe, expect, it } from 'vitest';
import type { Location } from '../lib/types';
import type { JourneyState } from './journeyState';
import { adaptProvider, providerContext, registrationContext } from './providerDetail';

/** A visitor who answered nothing. */
const empty: JourneyState = { items: [], locationInput: '' };
/** A visitor who answered every question. */
const complete: JourneyState = {
  goal: 'repair',
  items: [{ id: 'a', type: 'Computer or phone', brand: '', model: '' }],
  priority: 'money',
  travelMode: 'walk',
  locationInput: '02124',
  willingDistance: 5,
};
/** An address of the search page. */
const link = { zipcode: '02124', radius: 5, category: 'electronics', 'service-type': 'repair' };

/** Makes a shop that does one thing. */
const provider = (activity: string): Location => ({
  id: '1',
  name: 'Test Shop',
  lat: 42.3,
  lng: -71.06,
  address: '1 Test St',
  type: 'professional',
  activities: [activity],
  services: [{ id: 9, location_id: '1', activity, item_category: 'electronics' }],
});

/** How we work out where the visitor came from. */
describe('providerContext', () => {
  it('takes the search link first, whatever the journey holds', () => {
    expect(providerContext(link, empty).kind).toBe('search');
    expect(providerContext(link, { ...complete, goal: 'recycle' }).kind).toBe('search');
  });

  it('takes a complete journey when the link carries no search', () => {
    expect(providerContext({}, complete).kind).toBe('journey');
  });

  it('opens the listing alone with no search and no complete journey', () => {
    expect(providerContext({}, empty).kind).toBe('listing');
    expect(providerContext({ zipcode: '02124' }, { goal: 'repair', items: [], locationInput: '' }).kind).toBe(
      'listing',
    );
  });
});

/** Which of a shop's services the page shows. */
describe('adaptProvider', () => {
  it('filters a search visitor by the search, and ignores the journey', () => {
    const context = providerContext(link, empty);
    expect(adaptProvider(provider('repair_paid'), context, { ...empty, goal: 'recycle' })?.name).toBe('Test Shop');
  });

  it('filters a journey visitor by the journey', () => {
    expect(adaptProvider(provider('recycle'), { kind: 'journey' }, complete)).toBeUndefined();
  });

  it.each([
    ['repair_paid', 'Repair provider'],
    ['donation_drop', 'Reuse provider'],
    ['recycle', 'Recycling option'],
  ])('shows a %s listing with no item filter', (activity, optionType) => {
    const option = adaptProvider(provider(activity), { kind: 'listing' }, empty);
    expect(option?.optionType).toBe(optionType);
  });
});

/** What is remembered with a sign-up, so the pages after it lead back to the right list. */
describe('registrationContext', () => {
  const journey = {
    goal: 'repair' as const,
    priority: 'money' as const,
    travelMode: 'walk' as const,
    locationInput: '02124',
    willingDistance: 5,
    items: [{ id: 'a', type: 'Computer or phone', brand: 'Sony', model: 'X1' }],
  };
  /** An address of the search page. */
  const link = { zipcode: '02124', radius: 5, category: 'electronics', 'service-type': 'repair' };

  it('keeps the search link, whatever the journey holds', () => {
    expect(registrationContext(link, journey)).toEqual({ kind: 'search', link });
  });

  it('keeps the results address and the first item of a complete journey', () => {
    expect(registrationContext({}, journey)).toEqual({
      kind: 'journey',
      results: {
        goal: 'repair',
        items: 'electronics',
        priority: 'money',
        travelMode: 'walk',
        location: '02124',
        distance: 5,
      },
      item: { type: 'Computer or phone', brand: 'Sony', model: 'X1' },
    });
  });

  it('names the listing alone for an incomplete journey', () => {
    expect(registrationContext({}, { ...journey, priority: undefined })).toEqual({
      kind: 'listing',
    });
  });
});
